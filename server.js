import express from 'express';
import nodemailer from 'nodemailer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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

  const smtpUser = String(process.env.SMTP_USER || '').trim();
  const fromAddress = sanitizeHeaderText(process.env.SMTP_FROM || `LEYECO III Requisition System <${smtpUser}>`, 200);
  const subject = sanitizeHeaderText(`[LEYECO III] ${title}`, 180);

  const htmlBody = `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;padding:20px;background:#f8fafc;color:#0f172a;">
      <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:24px;box-shadow:0 8px 20px rgba(15,23,42,0.06);">
        <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#d97706;margin-bottom:6px;">
          LEYECO III Requisition System
        </div>
        <h2 style="margin:0 0 12px;font-size:18px;color:#0f172a;">${escapeHtml(title)}</h2>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.55;color:#334155;">${escapeHtml(message)}</p>
        ${ref || stage ? `
        <div style="background:#f1f5f9;border-radius:10px;padding:10px 14px;font-size:13px;color:#334155;margin-bottom:14px;">
          ${ref ? `<div><strong>Reference:</strong> ${escapeHtml(ref)}</div>` : ''}
          ${stage ? `<div><strong>Current Stage:</strong> ${escapeHtml(stage)}</div>` : ''}
        </div>` : ''}
        <div style="font-size:12px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:12px;">
          This is an automated notification from LEYECO III Requisition System.
        </div>
      </div>
    </div>
  `;

  try {
    await transporter.sendMail({
      from: fromAddress,
      to: recipients.join(', '),
      subject,
      text: `${title}\n\n${message}${ref ? `\nReference: ${ref}` : ''}${stage ? `\nStage: ${stage}` : ''}\n\n— LEYECO III Requisition System`,
      html: htmlBody,
    });
    return res.status(200).json({ success: true, configured: true, sentToCount: recipients.length });
  } catch (err) {
    console.error('SMTP email send failed:', err && err.message ? err.message : err);
    return res.status(502).json({ success: false, configured: true, error: 'Failed to deliver notification email.' });
  }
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
