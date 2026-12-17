import express from 'express';
import nodemailer from 'nodemailer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load local .env file if present without overriding host environment variables
function loadDotEnvFile() {
  try {
    const envPath = path.join(__dirname, '.env');
    if (!fs.existsSync(envPath)) return;
    const raw = fs.readFileSync(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) || process.env[key]) continue;
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      process.env[key] = val;
    }
  } catch {
    // ignore .env read errors
  }
}
loadDotEnvFile();

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '16kb' }));

// Static frontend assets (explicitly scoped so server/config files are never exposed)
const staticDirs = ['assets', 'css', 'html', 'js'];
for (const dir of staticDirs) {
  app.use(`/${dir}`, express.static(path.join(__dirname, dir)));
}

app.get('/manifest.webmanifest', (_req, res) => {
  res.type('application/manifest+json');
  res.sendFile(path.join(__dirname, 'manifest.webmanifest'));
});

app.get('/sw.js', (_req, res) => {
  res.type('application/javascript');
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.join(__dirname, 'sw.js'));
});

app.get('/firebase-applet-config.json', (_req, res) => {
  const configPath = path.join(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(configPath)) {
    return res.sendFile(configPath);
  }
  return res.status(404).type('text/plain').send('Not found');
});

app.get(['/', '/index.html'], (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// ---------------------------------------------------------------------------
// Secure Email Notification Endpoint (/api/notifications/email)
// ---------------------------------------------------------------------------
const EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const emailRateWindowMs = 10 * 60 * 1000;
const emailRateLimitMax = 30;
const emailRateMap = new Map();

let cachedTransporter = null;
let cachedTransporterKey = '';

function escapeHtml(val) {
  return String(val ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function sanitizeHeaderText(val, maxLen = 180) {
  return String(val ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function getSmtpTransporter() {
  const host = String(process.env.SMTP_HOST || '').trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const user = String(process.env.SMTP_USER || '').trim();
  const pass = String(process.env.SMTP_PASS || '').trim();
  if (!host || !user || !pass) return null;

  const key = `${host}|${port}|${user}`;
  if (cachedTransporter && cachedTransporterKey === key) {
    return cachedTransporter;
  }
  cachedTransporterKey = key;
  cachedTransporter = nodemailer.createTransport({
    host,
    port: Number.isFinite(port) && port > 0 ? port : 587,
    secure: port === 465,
    auth: { user, pass },
  });
  return cachedTransporter;
}

function isSameOriginRequest(req) {
  const origin = String(req.headers.origin || '').trim();
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    return Boolean(expectedHost && originHost === expectedHost);
  } catch {
    return false;
  }
}

function checkEmailRateLimit(ipKey) {
  const now = Date.now();
  const prev = emailRateMap.get(ipKey) || [];
  const fresh = prev.filter((ts) => now - ts < emailRateWindowMs);
  if (fresh.length >= emailRateLimitMax) {
    emailRateMap.set(ipKey, fresh);
    return false;
  }
  fresh.push(now);
  emailRateMap.set(ipKey, fresh);
  return true;
}

function resolveRequestOrigin(req) {
  const envBase = String(process.env.PUBLIC_APP_URL || '').trim();
  if (envBase) {
    try {
      return new URL(envBase).origin;
    } catch {
      // fall through to request headers
    }
  }
  const protoRaw = String(req.headers['x-forwarded-proto'] || req.protocol || 'http')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const proto = protoRaw === 'https' ? 'https' : 'http';
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '')
    .split(',')[0]
    .trim();
  if (!host) return `http://localhost:${PORT}`;
  return `${proto}://${host}`;
}

function sanitizeEmailActions(rawActions, origin) {
  if (!Array.isArray(rawActions) || !origin) return [];
  let expectedHost = '';
  try {
    expectedHost = new URL(origin).host.toLowerCase();
  } catch {
    return [];
  }

  const out = [];
  for (const item of rawActions.slice(0, 3)) {
    if (!item || typeof item !== 'object') continue;
    const label = sanitizeHeaderText(item.label || '', 48);
    const rawUrl = String(item.url || '').trim();
    if (!label || !rawUrl || rawUrl.length > 500) continue;

    let resolvedUrl = '';
    try {
      const parsed = rawUrl.startsWith('/')
        ? new URL(rawUrl, origin)
        : new URL(rawUrl);
      if (
        (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
        parsed.host.toLowerCase() === expectedHost
      ) {
        resolvedUrl = parsed.href;
      }
    } catch {
      resolvedUrl = '';
    }
    if (!resolvedUrl) continue;

    const rawVar = String(item.variant || 'primary').toLowerCase();
    const variant = ['approve', 'reject', 'primary', 'neutral'].includes(rawVar) ? rawVar : 'primary';
    out.push({ label, url: resolvedUrl, variant });
  }
  return out;
}

function renderEmailActionsHtml(actions) {
  if (!actions.length) return '';
  const palette = {
    approve: { bg: '#16a34a', color: '#ffffff', border: '#15803d' },
    reject: { bg: '#dc2626', color: '#ffffff', border: '#b91c1c' },
    primary: { bg: '#1d4ed8', color: '#ffffff', border: '#1e40af' },
    neutral: { bg: '#f1f5f9', color: '#0f172a', border: '#cbd5e1' },
  };
  const buttons = actions
    .map((act) => {
      const st = palette[act.variant] || palette.primary;
      return `<a href="${escapeHtml(act.url)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin:4px 8px 4px 0;padding:10px 18px;border-radius:10px;background:${st.bg};color:${st.color};border:1px solid ${st.border};font-size:13px;font-weight:700;text-decoration:none;letter-spacing:0.01em;">${escapeHtml(act.label)}</a>`;
    })
    .join('');
  return `<div style="margin:16px 0 18px;padding-top:4px;">${buttons}</div>`;
}

function renderNotificationEmailHtml({ title, message, ref = '', stage = '', actions = [] }) {
  const safeTitle = sanitizeHeaderText(title || 'LEYECO III Notification', 160);
  const safeMessage = String(message || '').trim().slice(0, 1200);
  const safeRef = sanitizeHeaderText(ref || '', 80);
  const safeStage = sanitizeHeaderText(stage || '', 80);
  const htmlBody = `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;padding:20px;background:#f8fafc;color:#0f172a;">
      <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:24px;box-shadow:0 8px 20px rgba(15,23,42,0.06);">
        <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#d97706;margin-bottom:6px;">
          LEYECO III Requisition System
        </div>
        <h2 style="margin:0 0 12px;font-size:18px;color:#0f172a;">${escapeHtml(safeTitle)}</h2>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.55;color:#334155;">${escapeHtml(safeMessage)}</p>
        ${safeRef || safeStage ? `
        <div style="background:#f1f5f9;border-radius:10px;padding:10px 14px;font-size:13px;color:#334155;margin-bottom:14px;">
          ${safeRef ? `<div><strong>Reference:</strong> ${escapeHtml(safeRef)}</div>` : ''}
          ${safeStage ? `<div><strong>Current Stage:</strong> ${escapeHtml(safeStage)}</div>` : ''}
        </div>` : ''}
        ${renderEmailActionsHtml(actions)}
        <div style="font-size:12px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:12px;">
          This is an automated notification from LEYECO III Requisition System.
        </div>
      </div>
    </div>
  `;
  const actionTextLines = actions.length
    ? `\n\nActions:\n${actions.map((a) => `- ${a.label}: ${a.url}`).join('\n')}`
    : '';
  const textBody = `${safeTitle}\n\n${safeMessage}${safeRef ? `\nReference: ${safeRef}` : ''}${safeStage ? `\nStage: ${safeStage}` : ''}${actionTextLines}\n\n— LEYECO III Requisition System`;
  return { safeTitle, htmlBody, textBody };
}

async function deliverEmailBatch(transporter, { recipients, title, message, ref = '', stage = '', actions = [] }) {
  const smtpUser = String(process.env.SMTP_USER || '').trim();
  const fromAddress = sanitizeHeaderText(process.env.SMTP_FROM || `LEYECO III Requisition System <${smtpUser}>`, 200);
  const { safeTitle, htmlBody, textBody } = renderNotificationEmailHtml({ title, message, ref, stage, actions });
  const subject = sanitizeHeaderText(`[LEYECO III] ${safeTitle}`, 180);
  await transporter.sendMail({
    from: fromAddress,
    to: recipients.join(', '),
    subject,
    text: textBody,
    html: htmlBody,
  });
}

app.get('/api/notifications/email/status', (_req, res) => {
  const host = String(process.env.SMTP_HOST || '').trim();
  const user = String(process.env.SMTP_USER || '').trim();
  const configured = Boolean(getSmtpTransporter());
  res.status(200).json({
    configured,
    host: host || null,
    userHint: user ? user.replace(/(^.{2}).*(@.*$)/, '$1***$2') : null,
  });
});

app.post('/api/notifications/email', async (req, res) => {
  if (req.headers['x-requested-with'] !== 'LeyecoApp' || !isSameOriginRequest(req)) {
    return res.status(403).json({ success: false, error: 'Forbidden request origin.' });
  }

  const clientIp = String(req.ip || req.socket?.remoteAddress || 'unknown');
  if (!checkEmailRateLimit(clientIp)) {
    return res.status(429).json({ success: false, error: 'Too many notification emails sent. Please wait a moment.' });
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const rawRecipients = Array.isArray(body.to) ? body.to : body.to ? [body.to] : [];
  const recipients = Array.from(
    new Set(
      rawRecipients
        .map((e) => String(e || '').trim().toLowerCase())
        .filter((e) => e.length <= 200 && !/[\r\n,;]/.test(e) && EMAIL_RE.test(e))
    )
  ).slice(0, 10);

  const title = sanitizeHeaderText(body.title || 'LEYECO III Notification', 160);
  const message = String(body.message || '').trim().slice(0, 1200);
  const ref = sanitizeHeaderText(body.ref || '', 80);
  const stage = sanitizeHeaderText(body.stage || '', 80);
  const origin = resolveRequestOrigin(req);
  const actions = sanitizeEmailActions(body.actions, origin);

  if (!recipients.length || !message) {
    return res.status(400).json({ success: false, error: 'Valid recipient email(s) and message are required.' });
  }

  const transporter = getSmtpTransporter();
  if (!transporter) {
    return res.status(200).json({
      success: false,
      configured: false,
      message: 'SMTP email settings are not configured yet on the server.',
    });
  }

  try {
    await deliverEmailBatch(transporter, { recipients, title, message, ref, stage, actions });
    return res.status(200).json({ success: true, configured: true, sentToCount: recipients.length });
  } catch (err) {
    console.error('SMTP email send failed:', err && err.message ? err.message : err);
    return res.status(502).json({ success: false, configured: true, error: 'Failed to deliver notification email.' });
  }
});

// ---------------------------------------------------------------------------
// Persistent Account Database (/api/db/*) — Strictly Separated from localStorage
// ---------------------------------------------------------------------------
const ACCOUNTS_DB_PATH = process.env.LEYECO_ACCOUNTS_DB_PATH
  ? path.resolve(process.env.LEYECO_ACCOUNTS_DB_PATH)
  : path.join(__dirname, 'data', 'leyeco_accounts_db.json');
const SESSION_COOKIE_NAME = 'leyeco_sid';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RESET_CODE_TTL_MS = 15 * 60 * 1000;
const dbLargeJsonParser = express.json({ limit: '256kb' });

const ALLOWED_PRIMARY_ROLES = new Set([
  '',
  'Requestor',
  'Department Head',
  'Warehouse Head',
  'Warehouse Section Head',
  'Budget Officer',
  'Auditor',
  'Internal Auditor',
  'General Manager',
  'Canvasing',
  'Canvassing',
  'Canvasser',
  'BAC Member',
  'BAC Vice-Chairperson',
  'BAC Vice -Chairperson',
  'BAC Chairperson',
  'BAC Secretary',
  'Admin',
]);

const ALLOWED_SECONDARY_ROLES = new Set(
  Array.from(ALLOWED_PRIMARY_ROLES).filter((r) => r && r.toLowerCase() !== 'admin')
);

function dbNowIso() {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

function dbDisplayNow() {
  return new Date().toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function ensureDbDir() {
  const dir = path.dirname(ACCOUNTS_DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function loadAccountsDb() {
  try {
    if (!fs.existsSync(ACCOUNTS_DB_PATH)) {
      return { users: [], loginHistory: [], passwordResets: {}, sessions: {}, updatedAt: '' };
    }
    const raw = fs.readFileSync(ACCOUNTS_DB_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      users: Array.isArray(parsed?.users) ? parsed.users : [],
      loginHistory: Array.isArray(parsed?.loginHistory) ? parsed.loginHistory : [],
      passwordResets: parsed?.passwordResets && typeof parsed.passwordResets === 'object' ? parsed.passwordResets : {},
      sessions: parsed?.sessions && typeof parsed.sessions === 'object' ? parsed.sessions : {},
      updatedAt: String(parsed?.updatedAt || ''),
    };
  } catch {
    return { users: [], loginHistory: [], passwordResets: {}, sessions: {}, updatedAt: '' };
  }
}

function saveAccountsDb(db) {
  ensureDbDir();
  const payload = {
    users: Array.isArray(db.users) ? db.users : [],
    loginHistory: Array.isArray(db.loginHistory) ? db.loginHistory.slice(0, 300) : [],
    passwordResets: db.passwordResets || {},
    sessions: db.sessions || {},
    updatedAt: dbNowIso(),
  };
  const tmpPath = `${ACCOUNTS_DB_PATH}.tmp.${process.pid}`;
  fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf8');
  fs.renameSync(tmpPath, ACCOUNTS_DB_PATH);
}

function appendDbLoginHistory(db, entry = {}) {
  if (!db) return;
  if (!Array.isArray(db.loginHistory)) db.loginHistory = [];
  db.loginHistory.unshift({
    id: Date.now() + Math.floor(Math.random() * 1000),
    full_name: String(entry.full_name || 'Staff User').slice(0, 120),
    email: String(entry.email || '').trim().toLowerCase().slice(0, 200),
    role: String(entry.role || '').slice(0, 60),
    department: String(entry.department || '').slice(0, 120),
    method: String(entry.method || 'Credentials').slice(0, 60),
    status: String(entry.status || 'Success').slice(0, 40),
    timestamp: String(entry.timestamp || dbDisplayNow()).slice(0, 64),
    created_at: dbNowIso(),
  });
  db.loginHistory = db.loginHistory.slice(0, 300);
}

function getActiveDbAdmins(db) {
  return (db?.users || []).filter(
    (u) =>
      u &&
      String(u.status || '').toLowerCase() === 'active' &&
      (String(u.role || '').toLowerCase() === 'admin' || String(u.role || '').toLowerCase() === 'super_admin')
  );
}

function hasDatabaseAdmin(db) {
  return getActiveDbAdmins(db).length > 0;
}

function hashDbPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password || ''), salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyDbPassword(account, password) {
  const stored = String(account?.password_hash || '');
  if (!stored) return false;
  if (stored.startsWith('scrypt$')) {
    const parts = stored.split('$');
    if (parts.length !== 3) return false;
    try {
      const expected = Buffer.from(parts[2], 'hex');
      const actual = crypto.scryptSync(String(password || ''), parts[1], expected.length);
      return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
    } catch {
      return false;
    }
  }
  if (stored.startsWith('sha256$v1$')) {
    const material = `${String(account.email || '').trim().toLowerCase()}:${String(password || '')}:LEYECO3-REQUISITION-AUTH-V1`;
    const digest = `sha256$v1$${crypto.createHash('sha256').update(material).digest('hex')}`;
    const bufA = Buffer.from(stored, 'utf8');
    const bufB = Buffer.from(digest, 'utf8');
    return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
  }
  return false;
}

function sanitizeDbUser(u) {
  if (!u || typeof u !== 'object') return null;
  return {
    id: Number(u.id),
    uid: u.uid || null,
    full_name: u.full_name || '',
    email: u.email || '',
    department: u.department || '',
    gender: u.gender === 'female' ? 'female' : 'male',
    role: u.role || '',
    secondary_role: u.secondary_role || '',
    status: u.status || 'pending',
    avatarDataUrl: u.avatar_url || null,
    avatar_url: u.avatar_url || null,
    created_at: u.created_at || '',
    last_login_at: u.last_login_at || null,
    dbBacked: true,
  };
}

function roleRedirectForDb(role) {
  const r = String(role || '').trim().toLowerCase();
  switch (r) {
    case 'admin':
    case 'super_admin':
      return '../admin/dashboard.html';
    case 'department head':
    case 'depthead':
    case 'approver':
      return '../approvals/dept_head.html';
    case 'warehouse head':
    case 'warehouse section head':
    case 'warehousecheck':
      return '../approvals/warehouse_check.html';
    case 'budget officer':
    case 'budget':
      return '../approvals/budget_officer.html';
    case 'internal auditor':
    case 'auditor':
      return '../approvals/auditor.html';
    case 'general manager':
    case 'gm':
      return '../approvals/general_manager.html';
    case 'bac':
    case 'bac member':
    case 'bac member 2':
    case 'bac vice-chairperson':
    case 'bac vice -chairperson':
    case 'bac chairperson':
      return '../bac/abstract.html';
    case 'canvasing':
    case 'canvassing':
    case 'canvasser':
    case 'bac secretary':
    case 'purchaser':
      return '../bac/canvassing.html';
    default:
      return '../requestor/dashboard.html';
  }
}

function parseCookies(req) {
  const out = {};
  const raw = String(req.headers?.cookie || '');
  raw.split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx <= 0) return;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  });
  return out;
}

function pruneExpiredSessions(db) {
  const now = Date.now();
  const entries = Object.entries(db.sessions || {}).filter(
    ([, sess]) => sess && Number(sess.expiresAt) > now
  );
  db.sessions = Object.fromEntries(entries.slice(-100));
}

function issueSessionCookie(res, db, user) {
  pruneExpiredSessions(db);
  const sid = crypto.randomBytes(24).toString('hex');
  db.sessions[sid] = {
    userId: Number(user.id),
    email: String(user.email || '').toLowerCase(),
    expiresAt: Date.now() + SESSION_TTL_MS,
  };
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(sid)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`
  );
}

function clearSessionCookie(req, res, db) {
  const cookies = parseCookies(req);
  const sid = cookies[SESSION_COOKIE_NAME];
  if (sid && db?.sessions && db.sessions[sid]) {
    delete db.sessions[sid];
    saveAccountsDb(db);
  }
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`
  );
}

function resolveDbSessionUser(req, db) {
  const cookies = parseCookies(req);
  const sid = cookies[SESSION_COOKIE_NAME];
  if (!sid || !db?.sessions?.[sid]) return null;
  const sess = db.sessions[sid];
  if (!sess || Number(sess.expiresAt) <= Date.now()) {
    delete db.sessions[sid];
    return null;
  }
  const user = (db.users || []).find((u) => Number(u.id) === Number(sess.userId));
  if (!user || String(user.status || '').toLowerCase() !== 'active') return null;
  return user;
}

async function sendServerNotificationEmail(req, { to, title, message, ref = '', stage = '', actions = [] }) {
  const transporter = getSmtpTransporter();
  if (!transporter) return { sent: false, configured: false };
  const recipients = Array.from(
    new Set(
      (Array.isArray(to) ? to : to ? [to] : [])
        .map((e) => String(e || '').trim().toLowerCase())
        .filter((e) => e.length <= 200 && !/[\r\n,;]/.test(e) && EMAIL_RE.test(e))
    )
  ).slice(0, 10);
  if (!recipients.length || !message) return { sent: false, configured: true };
  const safeActions = sanitizeEmailActions(actions, resolveRequestOrigin(req));
  try {
    await deliverEmailBatch(transporter, { recipients, title, message, ref, stage, actions: safeActions });
    return { sent: true, configured: true };
  } catch {
    return { sent: false, configured: true };
  }
}

app.get('/api/db/auth/admin-status', (_req, res) => {
  const db = loadAccountsDb();
  const activeAdmins = getActiveDbAdmins(db);
  res.status(200).json({
    success: true,
    hasDatabaseAdmin: activeAdmins.length > 0,
    adminCount: activeAdmins.length,
    dbConnected: true,
  });
});

app.post('/api/db/auth/register', (req, res) => {
  if (!isSameOriginRequest(req)) {
    return res.status(403).json({ success: false, error: 'Forbidden request origin.' });
  }
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const fullName = String(body.full_name || body.name || '').trim().slice(0, 120);
  const department = String(body.department || '').trim().slice(0, 120);
  const gender = String(body.gender || '').toLowerCase() === 'female' ? 'female' : 'male';
  const rawRole = String(body.role || '').trim();
  const rawSecRole = String(body.secondary_role || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');

  if (!fullName || !department || !EMAIL_RE.test(email) || password.length < 6) {
    return res.status(400).json({
      success: false,
      error: 'Valid Full Name, Department, Email, and 6+ character Password are required.',
    });
  }

  const db = loadAccountsDb();
  if (db.users.some((u) => String(u?.email || '').toLowerCase() === email)) {
    return res.status(409).json({ success: false, error: 'An account with this email already exists.' });
  }

  const adminExists = hasDatabaseAdmin(db);
  const requestedAdmin =
    rawRole.toLowerCase() === 'admin' ||
    rawRole.toLowerCase() === 'super_admin' ||
    rawSecRole.toLowerCase() === 'admin' ||
    rawSecRole.toLowerCase() === 'super_admin';

  if (requestedAdmin && adminExists) {
    return res.status(403).json({
      success: false,
      hasDatabaseAdmin: true,
      error: 'An Administrator account already exists in the database. Admin registration is disabled.',
    });
  }

  const isBootstrapAdmin = requestedAdmin && !adminExists;
  const safeRole = isBootstrapAdmin
    ? 'Admin'
    : ALLOWED_PRIMARY_ROLES.has(rawRole) && rawRole.toLowerCase() !== 'admin' && rawRole
      ? rawRole
      : 'Requestor';
  const safeSecRole =
    !isBootstrapAdmin && ALLOWED_SECONDARY_ROLES.has(rawSecRole) && rawSecRole !== safeRole ? rawSecRole : '';

  const newUser = {
    id: Date.now() + Math.floor(Math.random() * 1000),
    uid: null,
    full_name: fullName,
    email,
    password_hash: hashDbPassword(password),
    department,
    gender,
    role: safeRole,
    secondary_role: safeSecRole,
    status: isBootstrapAdmin ? 'active' : 'pending',
    avatar_url: null,
    created_at: dbNowIso(),
    last_login_at: null,
  };
  db.users.push(newUser);
  saveAccountsDb(db);

  if (isBootstrapAdmin) {
    sendServerNotificationEmail(req, {
      to: [email],
      title: 'Administrator Account Created & Activated',
      message: `Hi ${fullName}, your LEYECO III Administrator account is now active in the database. The Admin role is now hidden on the registration page for future users.`,
      ref: email,
      stage: 'Administrator Active',
      actions: [{ label: 'Open Admin Portal', url: '/html/auth/index.html', variant: 'approve' }],
    }).catch(() => {});

    return res.status(201).json({
      success: true,
      adminCreated: true,
      hasDatabaseAdmin: true,
      user_id: newUser.id,
      user: sanitizeDbUser(newUser),
      message: `Administrator account created for ${fullName}. Admin role is now hidden for new registrations.`,
    });
  }

  const adminEmails = getActiveDbAdmins(db)
    .map((a) => String(a.email || '').trim().toLowerCase())
    .filter(Boolean);
  const emailParam = encodeURIComponent(email);
  if (adminEmails.length) {
    sendServerNotificationEmail(req, {
      to: adminEmails,
      title: 'New Account Registration Pending Approval',
      message: `${fullName} (${department}) registered with email ${email} requesting the ${safeRole}${safeSecRole ? ' + ' + safeSecRole : ''} role. Please review in the Admin Portal.`,
      ref: email,
      stage: 'Pending Admin Approval',
      actions: [
        { label: '✓ Review & Accept', url: `/html/admin/dashboard.html?view=approvals&ref=${emailParam}&emailAction=accept`, variant: 'approve' },
        { label: '✕ Review & Reject', url: `/html/admin/dashboard.html?view=approvals&ref=${emailParam}&emailAction=reject`, variant: 'reject' },
      ],
    }).catch(() => {});
  }
  sendServerNotificationEmail(req, {
    to: [email],
    title: 'Registration Received — Pending Admin Approval',
    message: `Hi ${fullName}, your LEYECO III Requisition System registration (${department} — ${safeRole}) has been submitted and is currently pending Administrator approval.`,
    ref: email,
    stage: 'Pending Admin Approval',
    actions: [{ label: 'Open Login Portal', url: '/html/auth/index.html', variant: 'primary' }],
  }).catch(() => {});

  return res.status(201).json({
    success: true,
    adminCreated: false,
    hasDatabaseAdmin: adminExists,
    user_id: newUser.id,
    message: `Registration submitted for ${fullName} (${department}). Status: Pending Approval until an Administrator activates your account and assigns your role.`,
  });
});

app.post('/api/db/auth/login', (req, res) => {
  if (!isSameOriginRequest(req)) {
    return res.status(403).json({ success: false, error: 'Forbidden request origin.' });
  }
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  const db = loadAccountsDb();
  const user = db.users.find((u) => String(u?.email || '').toLowerCase() === email);
  if (!user) {
    return res.status(404).json({ success: false, notFoundInDb: true, error: 'Account not found in database.' });
  }
  if (!verifyDbPassword(user, password)) {
    return res.status(401).json({ success: false, error: 'Invalid email or password.' });
  }
  if (user.status === 'pending' || user.status === 'deactivated') {
    return res.status(403).json({
      success: false,
      error: 'Account status: Pending Approval. Please wait for the Administrator to activate your account and assign your role.',
    });
  }
  if (user.status !== 'active') {
    return res.status(403).json({ success: false, error: `Your account is ${user.status}. Please contact the Administrator.` });
  }
  if (!String(user.role || '').trim()) {
    return res.status(403).json({
      success: false,
      error: 'Account status: Pending Approval (No role assigned yet by the Administrator).',
    });
  }

  user.last_login_at = dbNowIso();
  appendDbLoginHistory(db, {
    full_name: user.full_name,
    email: user.email,
    role: user.role,
    department: user.department,
    method: 'Credentials',
    status: 'Success',
  });
  issueSessionCookie(res, db, user);
  saveAccountsDb(db);
  const safeUser = sanitizeDbUser(user);
  return res.status(200).json({
    success: true,
    message: 'Login successful.',
    user: safeUser,
    redirect: roleRedirectForDb(safeUser.role),
    hasDatabaseAdmin: hasDatabaseAdmin(db),
  });
});

app.post('/api/db/auth/logout', (req, res) => {
  const db = loadAccountsDb();
  clearSessionCookie(req, res, db);
  res.status(200).json({ success: true });
});

app.get('/api/db/auth/session', (req, res) => {
  const db = loadAccountsDb();
  const user = resolveDbSessionUser(req, db);
  res.status(200).json({
    success: true,
    authenticated: Boolean(user),
    user: user ? sanitizeDbUser(user) : null,
    redirect: user ? roleRedirectForDb(user.role) : null,
    hasDatabaseAdmin: hasDatabaseAdmin(db),
  });
});

app.post('/api/db/auth/check-email', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const db = loadAccountsDb();
  const user = db.users.find((u) => String(u?.email || '').toLowerCase() === email);
  if (!user) {
    return res.status(200).json({ success: true, inDb: false, exists: false, active: false });
  }
  const active = String(user.status || '').toLowerCase() === 'active' && String(user.role || '').trim() !== '';
  return res.status(200).json({ success: true, inDb: true, exists: true, active });
});

app.post('/api/db/auth/forgot-password', async (req, res) => {
  if (!isSameOriginRequest(req)) {
    return res.status(403).json({ success: false, error: 'Forbidden request origin.' });
  }
  const email = String(req.body?.email || '').trim().toLowerCase();
  const db = loadAccountsDb();
  const user = db.users.find((u) => String(u?.email || '').toLowerCase() === email);
  if (!user) {
    return res.status(404).json({ success: false, notFoundInDb: true, error: 'Email not found in database.' });
  }
  if (user.status !== 'active' || !String(user.role || '').trim()) {
    return res.status(403).json({
      success: false,
      error: 'Only active Administrator-approved accounts can reset their password.',
    });
  }
  const code = String(100000 + crypto.randomInt(0, 900000));
  db.passwordResets[email] = {
    codeHash: crypto.createHash('sha256').update(`${email}:${code}`).digest('hex'),
    expiresAt: Date.now() + RESET_CODE_TTL_MS,
  };
  saveAccountsDb(db);
  const mailResult = await sendServerNotificationEmail(req, {
    to: [email],
    title: 'Password Reset Verification Code',
    message: `Your LEYECO III password reset verification code is: ${code}. Enter this 6-digit code in the Forgot Password page within 15 minutes.`,
    ref: email,
    stage: 'Password Reset',
  });
  return res.status(200).json({
    success: true,
    mail_sent: mailResult.sent,
    emailConfigured: mailResult.configured,
    dev_reset_code: mailResult.configured ? undefined : code,
    message: mailResult.sent
      ? `A 6-digit password reset code has been sent to ${email} (expires in 15 minutes).`
      : 'Password reset code generated (preview mode — configure SMTP to deliver via Gmail).',
  });
});

app.post('/api/db/auth/reset-password', (req, res) => {
  if (!isSameOriginRequest(req)) {
    return res.status(403).json({ success: false, error: 'Forbidden request origin.' });
  }
  const email = String(req.body?.email || '').trim().toLowerCase();
  const code = String(req.body?.code || '').trim();
  const newPassword = String(req.body?.password ?? req.body?.new_password ?? '');
  const db = loadAccountsDb();
  const user = db.users.find((u) => String(u?.email || '').toLowerCase() === email);
  if (!user) {
    return res.status(404).json({ success: false, notFoundInDb: true, error: 'Email not found in database.' });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ success: false, error: 'New password must be at least 6 characters.' });
  }
  const rec = db.passwordResets[email];
  const expectedHash = crypto.createHash('sha256').update(`${email}:${code}`).digest('hex');
  if (!rec || Number(rec.expiresAt) <= Date.now() || rec.codeHash !== expectedHash) {
    return res.status(400).json({ success: false, error: 'Invalid or expired verification code.' });
  }
  user.password_hash = hashDbPassword(newPassword);
  delete db.passwordResets[email];
  saveAccountsDb(db);
  return res.status(200).json({ success: true, message: 'Password updated successfully! Redirecting to Sign In...' });
});

app.post('/api/db/auth/profile', dbLargeJsonParser, (req, res) => {
  if (!isSameOriginRequest(req)) {
    return res.status(403).json({ success: false, error: 'Forbidden request origin.' });
  }
  const db = loadAccountsDb();
  const user = resolveDbSessionUser(req, db);
  if (!user) {
    return res.status(401).json({ success: false, error: 'No active database session.' });
  }
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const action = String(body.action || '').trim();
  if (action === 'upload_avatar' || action === 'delete_avatar' || action === 'update_avatar') {
    const raw =
      action === 'delete_avatar'
        ? ''
        : String(body.avatar_data_url ?? body.avatar_url ?? '');
    if (raw.length > 150000) {
      return res.status(400).json({ success: false, error: 'Profile image is too large.' });
    }
    user.avatar_url = raw || null;
    saveAccountsDb(db);
    return res.status(200).json({
      success: true,
      user: sanitizeDbUser(user),
      message: raw ? 'Profile picture saved.' : 'Profile picture deleted.',
    });
  }
  if (action === 'update_profile') {
    if (body.full_name) user.full_name = String(body.full_name).trim().slice(0, 120);
    if (body.department) user.department = String(body.department).trim().slice(0, 120);
    if (body.gender) user.gender = body.gender === 'female' ? 'female' : 'male';
    saveAccountsDb(db);
    return res.status(200).json({ success: true, user: sanitizeDbUser(user), message: 'Profile updated.' });
  }
  if (action === 'delete_account') {
    db.users = db.users.filter((u) => Number(u.id) !== Number(user.id));
    clearSessionCookie(req, res, db);
    saveAccountsDb(db);
    return res.status(200).json({ success: true, redirect: '../auth/index.html', message: 'Account permanently removed.' });
  }
  return res.status(400).json({ success: false, error: 'Unsupported profile action.' });
});

app.post('/api/db/auth/login-event', (req, res) => {
  if (!isSameOriginRequest(req)) {
    return res.status(403).json({ success: false, error: 'Forbidden request origin.' });
  }
  const db = loadAccountsDb();
  const sessUser = resolveDbSessionUser(req, db);
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const email = String(sessUser?.email || body.email || '').trim().toLowerCase();
  if (!email) {
    return res.status(400).json({ success: false, error: 'Email is required.' });
  }
  appendDbLoginHistory(db, {
    full_name: sessUser?.full_name || body.full_name || email,
    email,
    role: sessUser?.role || body.role || '',
    department: sessUser?.department || body.department || '',
    method: body.method || 'Portal Verification',
    status: body.status || 'Verified',
  });
  saveAccountsDb(db);
  return res.status(200).json({ success: true });
});

app.get('/api/db/admin/login-history', (req, res) => {
  const db = loadAccountsDb();
  const actor = resolveDbSessionUser(req, db);
  if (!actor) {
    return res.status(401).json({ success: false, authorized: false, error: 'Sign in required.' });
  }
  if (String(actor.role || '').toLowerCase() !== 'admin' && String(actor.role || '').toLowerCase() !== 'super_admin') {
    return res.status(403).json({ success: false, authorized: false, redirect: roleRedirectForDb(actor.role) });
  }
  return res.status(200).json({
    success: true,
    history: Array.isArray(db.loginHistory) ? db.loginHistory : [],
  });
});

app.get('/api/db/admin/users', (req, res) => {
  const db = loadAccountsDb();
  const actor = resolveDbSessionUser(req, db);
  if (!actor) {
    return res.status(401).json({ success: false, authorized: false, error: 'Sign in required.' });
  }
  if (String(actor.role || '').toLowerCase() !== 'admin' && String(actor.role || '').toLowerCase() !== 'super_admin') {
    return res.status(403).json({ success: false, authorized: false, redirect: roleRedirectForDb(actor.role) });
  }
  return res.status(200).json({
    success: true,
    users: db.users.map(sanitizeDbUser),
    hasDatabaseAdmin: hasDatabaseAdmin(db),
  });
});

app.post('/api/db/admin/approve-user', (req, res) => {
  if (!isSameOriginRequest(req)) {
    return res.status(403).json({ success: false, error: 'Forbidden request origin.' });
  }
  const db = loadAccountsDb();
  const actor = resolveDbSessionUser(req, db);
  if (!actor) {
    return res.status(401).json({ success: false, authorized: false, error: 'Sign in required.' });
  }
  if (String(actor.role || '').toLowerCase() !== 'admin' && String(actor.role || '').toLowerCase() !== 'super_admin') {
    return res.status(403).json({ success: false, authorized: false, redirect: roleRedirectForDb(actor.role) });
  }
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const target = db.users.find((u) => Number(u.id) === Number(body.user_id));
  if (!target) return res.status(404).json({ success: false, error: 'User account not found.' });
  const nextStatus = ['pending', 'active', 'inactive', 'deactivated', 'rejected'].includes(String(body.status || ''))
    ? String(body.status)
    : target.status;
  const nextRole =
    body.role !== undefined && String(body.role).trim() && ALLOWED_PRIMARY_ROLES.has(String(body.role).trim())
      ? String(body.role).trim()
      : target.role;
  const rawSec = body.secondary_role !== undefined ? String(body.secondary_role).trim() : (target.secondary_role || '');
  const nextSec = ALLOWED_SECONDARY_ROLES.has(rawSec) && rawSec !== nextRole ? rawSec : '';

  target.status = nextStatus;
  target.role = nextRole;
  target.secondary_role = nextSec;
  saveAccountsDb(db);

  if (target.email) {
    const roleLabel = `${target.role || 'Staff'}${target.secondary_role ? ' + ' + target.secondary_role : ''}`;
    const note = String(body.note || '').trim();
    if (nextStatus === 'active') {
      sendServerNotificationEmail(req, {
        to: [target.email],
        title: 'Account Approved & Activated',
        message: `Hi ${target.full_name || 'User'}, your LEYECO III Requisition System account has been approved and activated with role: ${roleLabel}. You may now sign in.`,
        ref: target.email,
        stage: 'Account Active',
        actions: [{ label: 'Sign In to Portal', url: '/html/auth/index.html', variant: 'approve' }],
      }).catch(() => {});
    } else if (nextStatus === 'rejected') {
      sendServerNotificationEmail(req, {
        to: [target.email],
        title: 'Account Registration Update',
        message: `Hi ${target.full_name || 'User'}, your LEYECO III account registration was not approved.${note ? ` Reason: ${note}` : ''}`,
        ref: target.email,
        stage: 'Registration Rejected',
      }).catch(() => {});
    } else if (nextStatus === 'deactivated' || nextStatus === 'inactive') {
      sendServerNotificationEmail(req, {
        to: [target.email],
        title: 'Account Status Updated',
        message: `Hi ${target.full_name || 'User'}, your LEYECO III Requisition System account status is now ${nextStatus}.`,
        ref: target.email,
        stage: `Account ${nextStatus}`,
      }).catch(() => {});
    }
  }

  return res.status(200).json({
    success: true,
    user: sanitizeDbUser(target),
    message: `Updated ${target.full_name} to '${nextStatus}'${nextRole ? ` (${nextRole})` : ''}.`,
  });
});

app.post('/api/db/admin/update-role', (req, res) => {
  if (!isSameOriginRequest(req)) {
    return res.status(403).json({ success: false, error: 'Forbidden request origin.' });
  }
  const db = loadAccountsDb();
  const actor = resolveDbSessionUser(req, db);
  if (!actor) {
    return res.status(401).json({ success: false, authorized: false, error: 'Sign in required.' });
  }
  if (String(actor.role || '').toLowerCase() !== 'admin' && String(actor.role || '').toLowerCase() !== 'super_admin') {
    return res.status(403).json({ success: false, authorized: false, redirect: roleRedirectForDb(actor.role) });
  }
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const target = db.users.find((u) => Number(u.id) === Number(body.user_id));
  if (!target) return res.status(404).json({ success: false, error: 'User account not found.' });
  if (body.role !== undefined && ALLOWED_PRIMARY_ROLES.has(String(body.role).trim())) {
    target.role = String(body.role).trim();
  }
  if (body.secondary_role !== undefined) {
    const rawSec = String(body.secondary_role).trim();
    target.secondary_role = ALLOWED_SECONDARY_ROLES.has(rawSec) && rawSec !== target.role ? rawSec : '';
  }
  saveAccountsDb(db);
  return res.status(200).json({
    success: true,
    user: sanitizeDbUser(target),
    message: `Updated ${target.full_name} role to ${target.role}.`,
  });
});

// Return non-JSON 404 for legacy PHP routes so data-service.js probes fall back cleanly
app.all('/php/*', (_req, res) => {
  res.status(404).type('text/plain').send('PHP runtime not enabled; using client driver.');
});

app.use((_req, res) => {
  res.status(404).type('text/plain').send('Not found');
});

app.listen(PORT, HOST, () => {
  console.log(`LEYECO III Requisition System listening on http://${HOST}:${PORT}`);
});
