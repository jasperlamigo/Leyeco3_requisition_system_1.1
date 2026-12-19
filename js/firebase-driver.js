/**
 * LEYECO III Requisition System — Firebase (Firestore) Driver
 * ---------------------------------------------------------------------------
 * Used automatically by js/data-service.js when running in Google AI Studio or
 * any static preview host where PHP + MySQL is not available.
 *
 * Uses Firestore REST API when valid Firebase config is present (in
 * js/firebase-config.js or /firebase-applet-config.json), and maintains a
 * synchronized local collection mirror using identical field names so previewing
 * in AI Studio works immediately even before Firestore keys are entered.
 *
 * Exposes window.LeyecoFirebaseBridge for JSON export/import with
 * php/sync/firebase_mysql_sync.php.
 */
(function (global) {
  'use strict';

  const DRIVER_DB_KEY = 'leyeco_firebase_mirror_v1';
  const SESSION_KEY = 'leyeco_firebase_session_v1';
  const CURRENT_USER_KEY = 'leyeco_current_user';

  let resolvedConfig = null;
  let configChecked = false;
  let lastMergedAdminUsers = [];

  function nowIso() {
    return new Date().toISOString().slice(0, 19).replace('T', ' ');
  }

  function displayNow() {
    return new Date().toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function displayDate() {
    return new Date().toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
    });
  }

  function jsonRes(status, data) {
    return global.LeyecoData.makeResponse(status, data, 'application/json');
  }

  function parseBody(init) {
    if (!init || !init.body) return {};
    if (typeof init.body === 'object') return init.body;
    try {
      return JSON.parse(String(init.body));
    } catch (e) {
      return {};
    }
  }

  function generateSecureSixDigitCode() {
    const arr = new Uint32Array(1);
    if (global.crypto?.getRandomValues) {
      global.crypto.getRandomValues(arr);
    } else {
      arr[0] = Math.floor(Math.random() * 900000);
    }
    return String(100000 + (arr[0] % 900000));
  }

  function getAdminEmails(db) {
    const emailRe = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    const set = new Set();
    const scan = (list) => {
      if (!Array.isArray(list)) return;
      list.forEach((u) => {
        if (!u || !u.email) return;
        const st = String(u.status || 'active').toLowerCase();
        const role = String(u.role || '').toLowerCase();
        const sec = String(u.secondary_role || '').toLowerCase();
        if (st === 'active' && (role === 'admin' || role === 'super_admin' || sec === 'admin')) {
          const cleaned = String(u.email).trim().toLowerCase();
          if (emailRe.test(cleaned)) set.add(cleaned);
        }
      });
    };
    scan(db?.users);
    scan(lastMergedAdminUsers);
    if (!set.size) {
      set.add('jaspernarido75@gmail.com');
    }
    return Array.from(set);
  }

  async function dispatchNotificationEmail({ to, title, message, ref = '', stage = '', actions = [] }) {
    const recipients = Array.from(
      new Set(
        (Array.isArray(to) ? to : to ? [to] : [])
          .map((e) => String(e || '').trim().toLowerCase())
          .filter(Boolean)
      )
    );
    if (!recipients.length || !message) return { sent: false, configured: false };
    try {
      const res = await global.fetch('/api/notifications/email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'LeyecoApp',
        },
        body: JSON.stringify({
          to: recipients,
          title: String(title || 'LEYECO III Notification'),
          message: String(message),
          ref: String(ref || ''),
          stage: String(stage || ''),
          actions: Array.isArray(actions) ? actions : [],
        }),
      });
      const data = await res.json().catch(() => null);
      return {
        sent: Boolean(res.ok && data && data.success),
        configured: Boolean(data && data.configured),
      };
    } catch (e) {
      return { sent: false, configured: false };
    }
  }

  /* --------------------------------------------------------------------------
   * Firebase Modular SDK Bridge Helper
   * ----------------------------------------------------------------------- */
  async function getCloudSdk() {
    const sdk = global.LeyecoFirebaseSDK;
    if (!sdk) return null;
    try {
      await sdk.ready;
    } catch (e) {
      return null;
    }
    return sdk;
  }

  async function callServerDb(subPath, init) {
    if (typeof global.fetch !== 'function') {
      return { ok: false, network: true };
    }
    const candidates = [];
    if (global.LeyecoData?.rootUrl) {
      try {
        candidates.push(new URL(`api/db/${subPath}`, global.LeyecoData.rootUrl).href);
      } catch (_e) {
        // ignore URL construction error
      }
    }
    const relPath = `/api/db/${subPath}`;
    if (!candidates.includes(relPath)) {
      candidates.push(relPath);
    }

    for (const targetUrl of candidates) {
      try {
        const res = await global.fetch(
          targetUrl,
          Object.assign({ credentials: 'same-origin' }, init || {})
        );
        const ct = res.headers?.get?.('content-type') || '';
        if (!ct.includes('application/json')) {
          continue;
        }
        const data = await res.json();
        return { ok: true, res, status: res.status, data };
      } catch (_err) {
        // try next candidate
      }
    }
    return { ok: false, network: true };
  }

  function hasNonSeedFallbackAdmin(db) {
    return (db?.users || []).some(
      (u) =>
        u &&
        Boolean(u.dbBootstrappedAdmin || u.dbBacked || u.uid) &&
        String(u.status || '').toLowerCase() === 'active' &&
        (String(u.role || '').toLowerCase() === 'admin' || String(u.role || '').toLowerCase() === 'super_admin')
    );
  }

  async function syncDocToFirestore() {
    // Legacy REST sync replaced by authenticated Firebase Modular SDK (js/firebase-sdk-bridge.js)
    return false;
  }

  /* --------------------------------------------------------------------------
   * Canonical Collection Store (Mirrors MySQL + Firestore Schemas)
   * ----------------------------------------------------------------------- */
  function readDb() {
    let db = null;
    try {
      db = JSON.parse(localStorage.getItem(DRIVER_DB_KEY) || 'null');
    } catch (e) {
      db = null;
    }
    if (!db || typeof db !== 'object') {
      db = {
        users: [],
        login_history: [],
        password_resets: [],
        specimen_signatures: {},
        signature_change_requests: [],
        audit_logs: [],
        requisitions: [],
        aocs: [],
        purchase_orders: [],
        warehouse_deliveries: [],
        notifications: [],
      };
    }

    if (!Array.isArray(db.users)) db.users = [];

    const Store = global.LeyecoRequisitionStore;
    if (Store) {
      if (!db.specimen_signatures || !Object.keys(db.specimen_signatures).length) {
        db.specimen_signatures = Store.getProfiles ? Store.getProfiles() : {};
      }
      if (!Array.isArray(db.requisitions) || !db.requisitions.length) {
        db.requisitions = Store.getRequisitions ? Store.getRequisitions() : [];
      }
      if (!Array.isArray(db.signature_change_requests) || !db.signature_change_requests.length) {
        db.signature_change_requests = Store.getChangeRequests ? Store.getChangeRequests() : [];
      }
      if (!Array.isArray(db.audit_logs) || !db.audit_logs.length) {
        db.audit_logs = Store.getSigHistory ? Store.getSigHistory() : [];
      }
      if (!Array.isArray(db.aocs) || !db.aocs.length) {
        db.aocs = Store.getAocs ? Store.getAocs() : [];
      }
      if (!Array.isArray(db.purchase_orders) || !db.purchase_orders.length) {
        db.purchase_orders = Store.getPurchaseOrders ? Store.getPurchaseOrders() : [];
      }
      if (!Array.isArray(db.warehouse_deliveries) || !db.warehouse_deliveries.length) {
        db.warehouse_deliveries = Store.getArchiveRecords ? Store.getArchiveRecords() : [];
      }
      if (!Array.isArray(db.notifications) || !db.notifications.length) {
        db.notifications = Store.getNotifications ? Store.getNotifications() : [];
      }
    }

    return db;
  }

  function saveDb(db) {
    try {
      localStorage.setItem(DRIVER_DB_KEY, JSON.stringify(db));
    } catch (e) {
      // ignore storage quota errors
    }
  }

  function getSessionUser(db) {
    try {
      const sess = JSON.parse(localStorage.getItem(CURRENT_USER_KEY) || localStorage.getItem(SESSION_KEY) || 'null');
      if (!sess || !sess.email) return null;
      const fresh = db.users.find((u) => String(u.email).toLowerCase() === String(sess.email).toLowerCase());
      if (fresh) {
        if (fresh.status !== 'active' || !String(fresh.role || '').trim()) {
          return null;
        }
        return {
          id: Number(fresh.id),
          uid: fresh.uid || sess.uid || null,
          full_name: fresh.full_name,
          email: fresh.email,
          department: fresh.department,
          gender: fresh.gender || 'male',
          role: fresh.role,
          secondary_role: fresh.secondary_role || '',
          status: fresh.status,
          avatarDataUrl: fresh.avatar_url || sess.avatarDataUrl || null,
          loginSessionId: sess.loginSessionId || undefined,
        };
      }
      if (sess.status === 'active' && String(sess.role || '').trim()) {
        return {
          id: Number(sess.id) || Date.now(),
          uid: sess.uid || null,
          full_name: sess.full_name || sess.name || sess.email,
          email: sess.email,
          department: sess.department || 'Administration',
          gender: sess.gender || 'male',
          role: sess.role,
          secondary_role: sess.secondary_role || '',
          status: sess.status,
          avatarDataUrl: sess.avatarDataUrl || null,
          loginSessionId: sess.loginSessionId || undefined,
        };
      }
      return null;
    } catch (e) {
      return null;
    }
  }

  function setSessionUser(user) {
    if (!user) {
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(CURRENT_USER_KEY);
      return;
    }
    let preservedSessionId = user.loginSessionId;
    if (!preservedSessionId) {
      try {
        const prev = JSON.parse(localStorage.getItem(CURRENT_USER_KEY) || 'null');
        if (prev && String(prev.email || '').toLowerCase() === String(user.email || '').toLowerCase() && prev.loginSessionId) {
          preservedSessionId = prev.loginSessionId;
        }
      } catch (e) {
        // ignore
      }
    }
    const stamped = Object.assign({}, user, { authSource: 'firebase' }, preservedSessionId ? { loginSessionId: preservedSessionId } : {});
    localStorage.setItem(SESSION_KEY, JSON.stringify(stamped));
    localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(stamped));
  }

  function buildFullState(db, currentUser) {
    return {
      success: true,
      driver: 'firebase',
      user: currentUser,
      profiles: db.specimen_signatures || {},
      userSignatures: db.user_signatures || {},
      requisitions: db.requisitions || [],
      changeRequests: db.signature_change_requests || [],
      sigHistory: db.audit_logs || [],
      aocs: db.aocs || [],
      purchaseOrders: db.purchase_orders || [],
      archive: db.warehouse_deliveries || [],
      notifications: db.notifications || [],
    };
  }

  function addNotificationRecord(db, targetRole, title, message, type = 'info', ref = '', extra = {}) {
    const item = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      targetRole: targetRole || 'All',
      targetUid: String(extra?.targetUid || ''),
      targetEmail: String(extra?.targetEmail || '').trim().toLowerCase(),
      title,
      message,
      type,
      ref: ref || '',
      timestamp: displayNow(),
      read: false,
      readAt: null,
    };
    db.notifications.unshift(item);
    db.notifications = db.notifications.slice(0, 100);
    syncDocToFirestore('notifications', item.id, item);
    return item;
  }

  function isDriverNotifOwnedByUser(notif, user) {
    if (!notif || !user) return false;
    const uUid = String(user.uid || '').trim();
    const uEmail = String(user.email || '').trim().toLowerCase();
    const uRole = String(user.role || '').trim().toLowerCase();
    const uSec = String(user.secondary_role || '').trim().toLowerCase();
    const isAdmin = uRole === 'admin' || uRole === 'super_admin';

    const nUid = String(notif.targetUid || '').trim();
    const nEmail = String(notif.targetEmail || '').trim().toLowerCase();
    const nRef = String(notif.ref || '').trim().toLowerCase();
    const nRole = String(notif.targetRole || '').trim().toLowerCase();
    const nTitle = String(notif.title || '').trim().toLowerCase();

    if (nUid) {
      return Boolean(uUid && nUid === uUid) || Boolean(uEmail && (nEmail === uEmail || nRef === uEmail));
    }
    if (nEmail) {
      return Boolean(uEmail && nEmail === uEmail);
    }
    if (nRole === 'user' || nTitle.includes('account activated') || nTitle.includes('account approved')) {
      return Boolean(uEmail && nRef && nRef === uEmail);
    }
    if (isAdmin) {
      return nRole === 'admin' || nRole === 'all' || !nRole;
    }
    if (nRole === 'all') return true;
    const matchesRole = (r) => {
      if (!r) return false;
      if (nRole === r) return true;
      if (
        (r === 'canvasing' || r === 'canvassing' || r === 'canvasser' || r === 'bac secretary' || r === 'purchaser') &&
        (nRole === 'canvasing' || nRole === 'canvassing' || nRole === 'canvasser' || nRole === 'bac secretary' || nRole === 'purchaser')
      ) {
        return true;
      }
      if (r.includes('bac') && nRole.includes('bac')) return true;
      if ((r === 'warehouse section head' || r === 'warehouse head') && (nRole === 'warehouse section head' || nRole === 'warehouse head')) return true;
      if ((r === 'auditor' || r === 'internal auditor') && (nRole === 'auditor' || nRole === 'internal auditor')) return true;
      return false;
    };
    return matchesRole(uRole) || matchesRole(uSec);
  }

  /* --------------------------------------------------------------------------
   * Unified Route Dispatcher (Mirrors php/auth, php/admin, php/api)
   * ----------------------------------------------------------------------- */
  async function handleFetch(route, init) {
    const method = String((init && init.method) || 'GET').toUpperCase();
    const body = parseBody(init);
    const db = readDb();

    // ---- AUTH ROUTES --------------------------------------------------------
    if (route === 'auth/admin_status') {
      let serverHasAdmin = false;
      let serverKnown = false;
      const srv = await callServerDb('auth/admin-status', { method: 'GET', cache: 'no-store' });
      if (srv.ok && srv.res.ok && srv.data?.success) {
        serverKnown = true;
        serverHasAdmin = Boolean(srv.data.hasDatabaseAdmin);
      }

      let cloudHasAdmin = false;
      let cloudKnown = false;
      const sdk = await getCloudSdk();
      if (sdk && typeof sdk.getAdminBootstrapStatus === 'function') {
        const st = await sdk.getAdminBootstrapStatus().catch(() => ({ known: false, adminExists: false }));
        if (st?.known) {
          cloudKnown = true;
          cloudHasAdmin = Boolean(st.adminExists);
        }
      }

      const fallbackNonSeed = !serverKnown && !cloudKnown ? hasNonSeedFallbackAdmin(db) : false;
      return jsonRes(200, {
        success: true,
        hasDatabaseAdmin: Boolean(serverHasAdmin || cloudHasAdmin || fallbackNonSeed),
        serverKnown,
        cloudKnown,
      });
    }

    if (route === 'auth/session') {
      const existingLocalSess = getSessionUser(db);
      const srvSess = await callServerDb('auth/session', { method: 'GET', cache: 'no-store' });
      const sdk = await getCloudSdk();
      if (sdk && sdk.isSignedIn()) {
        const fbEmail = String(sdk.getAuthUser()?.email || '').toLowerCase();
        const localEmail = String(existingLocalSess?.email || '').toLowerCase();
        // Only sync Firebase Auth profile if no different email/password account is actively signed in
        if (!existingLocalSess || !localEmail || localEmail === fbEmail) {
          try {
            const cloudUser = await sdk.fetchCurrentUserProfile();
            if (cloudUser && cloudUser.status === 'active' && String(cloudUser.role || '').trim()) {
              if (!srvSess.ok || !srvSess.data?.authenticated) {
                const idToken = await sdk.getAuthUser()?.getIdToken?.().catch(() => null);
                if (idToken) {
                  await callServerDb('auth/firebase-session', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'LeyecoApp' },
                    body: JSON.stringify({ idToken }),
                  }).catch(() => {});
                }
              }
              const idx = db.users.findIndex(
                (x) => (x.uid && x.uid === cloudUser.uid) || String(x.email || '').toLowerCase() === String(cloudUser.email || '').toLowerCase()
              );
              if (idx >= 0) {
                db.users[idx] = Object.assign({}, db.users[idx], cloudUser);
              } else {
                db.users.push(cloudUser);
              }
              saveDb(db);
              if (existingLocalSess?.loginSessionId && !cloudUser.loginSessionId) {
                cloudUser.loginSessionId = existingLocalSess.loginSessionId;
              }
              setSessionUser(cloudUser);
              return jsonRes(200, {
                success: true,
                authenticated: true,
                user: cloudUser,
                redirect: global.LeyecoData.roleRedirect(cloudUser.role),
              });
            }
          } catch (e) {
            // Fall back to server / cached session below
          }
        }
      }

      if (srvSess.ok && srvSess.res.ok && srvSess.data?.authenticated && srvSess.data.user) {
        const dbUser = Object.assign({}, srvSess.data.user, {
          loginSessionId: existingLocalSess?.loginSessionId || undefined,
        });
        setSessionUser(dbUser);
        return jsonRes(200, {
          success: true,
          authenticated: true,
          user: dbUser,
          redirect: srvSess.data.redirect || global.LeyecoData.roleRedirect(dbUser.role),
        });
      }

      if (!existingLocalSess) {
        return jsonRes(200, { success: true, authenticated: false, user: null, redirect: '../auth/index.html' });
      }
      return jsonRes(200, {
        success: true,
        authenticated: true,
        user: existingLocalSess,
        redirect: global.LeyecoData.roleRedirect(existingLocalSess.role),
      });
    }

    if (route === 'auth/login') {
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');

      const srvLogin = await callServerDb('auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      if (srvLogin.ok && !srvLogin.data?.notFoundInDb) {
        if (!srvLogin.res.ok || !srvLogin.data?.success) {
          return jsonRes(srvLogin.status, srvLogin.data || { success: false, error: 'Login failed.' });
        }
        const sessionUser = Object.assign({}, srvLogin.data.user, {
          dbBacked: true,
          loginGreetingMode: srvLogin.data.loginGreetingMode || 'none',
        });
        const sdk = await getCloudSdk();
        if (sdk && sdk.isSignedIn()) {
          const fbEmail = String(sdk.getAuthUser()?.email || '').toLowerCase();
          if (fbEmail && fbEmail !== email) {
            await sdk.signOutFirebase().catch(() => {});
          }
        }
        setSessionUser(sessionUser);
        return jsonRes(200, {
          success: true,
          message: srvLogin.data.message || 'Login successful.',
          loginGreetingMode: sessionUser.loginGreetingMode,
          user: sessionUser,
          redirect: srvLogin.data.redirect || global.LeyecoData.roleRedirect(sessionUser.role),
        });
      }

      const u = db.users.find((x) => String(x.email || '').toLowerCase() === email);
      if (!u || !global.LeyecoAuthCrypto?.verifyPassword(u, password)) {
        return jsonRes(401, { success: false, error: 'Invalid email or password.' });
      }
      if (u.status === 'pending' || u.status === 'deactivated') {
        return jsonRes(403, {
          success: false,
          error: 'Account status: Pending Approval. Please wait for the Administrator to activate your account and assign your role.',
        });
      }
      if (u.status !== 'active') {
        return jsonRes(403, { success: false, error: `Your account is ${u.status}. Please contact the Administrator.` });
      }
      if (!String(u.role || '').trim()) {
        return jsonRes(403, {
          success: false,
          error: 'Account status: Pending Approval (No role assigned yet by the Administrator).',
        });
      }

      // If a different Firebase Google account was signed in, sign it out so it never hijacks this portal session
      const sdk = await getCloudSdk();
      if (sdk && sdk.isSignedIn()) {
        const fbEmail = String(sdk.getAuthUser()?.email || '').toLowerCase();
        if (fbEmail && fbEmail !== email) {
          await sdk.signOutFirebase().catch(() => {});
        }
      }

      const prevLoginAt = u.last_login_at || null;
      const prevMs = prevLoginAt ? Date.parse(prevLoginAt) : 0;
      const loginGreetingMode = !prevMs || !Number.isFinite(prevMs)
        ? 'first_login'
        : Date.now() - prevMs >= 30 * 24 * 60 * 60 * 1000
          ? 'welcome_back'
          : 'none';
      u.last_login_at = nowIso();
      const histItem = {
        id: Date.now(),
        full_name: u.full_name,
        email: u.email,
        role: u.role,
        department: u.department,
        method: 'Credentials (Firebase)',
        status: 'Success',
        timestamp: displayNow(),
      };
      db.login_history.unshift(histItem);
      saveDb(db);

      const sessionUser = {
        id: Number(u.id),
        uid: u.uid || null,
        full_name: u.full_name,
        email: u.email,
        department: u.department,
        gender: u.gender || 'male',
        role: u.role,
        secondary_role: u.secondary_role || '',
        status: u.status,
        avatarDataUrl: u.avatar_url || null,
        loginGreetingMode,
      };
      setSessionUser(sessionUser);

      return jsonRes(200, {
        success: true,
        message: 'Login successful.',
        loginGreetingMode,
        user: sessionUser,
        redirect: global.LeyecoData.roleRedirect(sessionUser.role),
      });
    }

    if (route === 'auth/send_reg_code') {
      const srvSend = await callServerDb('auth/send-reg-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: String(body.email || '').trim().toLowerCase() }),
      });
      if (srvSend.ok) {
        return jsonRes(srvSend.status, srvSend.data);
      }
      return jsonRes(503, {
        success: false,
        fallbackRetry: true,
        error: 'Unable to reach the email verification server. Please check that the server is running and try again.',
      });
    }

    if (route === 'auth/verify_reg_code') {
      const srvVerify = await callServerDb('auth/verify-reg-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: String(body.email || '').trim().toLowerCase(),
          code: String(body.code || '').trim(),
        }),
      });
      if (srvVerify.ok) {
        return jsonRes(srvVerify.status, srvVerify.data);
      }
      return jsonRes(503, {
        success: false,
        fallbackRetry: true,
        error: 'Unable to reach the email verification server. Please try again.',
      });
    }

    if (route === 'auth/register') {
      const srvReg = await callServerDb('auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (srvReg.ok) {
        if (srvReg.res.ok && srvReg.data?.adminCreated && srvReg.data.user) {
          addNotificationRecord(
            db,
            'Admin',
            'Administrator Bootstrapped',
            `${srvReg.data.user.full_name} registered as initial Database Administrator.`,
            'info',
            srvReg.data.user.email
          );
          saveDb(db);
        } else if (srvReg.res.ok && srvReg.data?.success) {
          addNotificationRecord(
            db,
            'Admin',
            'New Account Registration',
            `${String(body.full_name || body.name || 'New Staff')} (${String(body.department || '')}) registered as ${String(body.role || 'Requestor')} and is awaiting approval.`,
            'info',
            String(body.email || '').trim().toLowerCase()
          );
          saveDb(db);
        }
        return jsonRes(srvReg.status, srvReg.data);
      }
      return jsonRes(503, {
        success: false,
        fallbackRetry: true,
        emailVerificationRequired: true,
        error: 'Real email verification server is currently unavailable. Registration requires a verified real email address.',
      });
    }

    if (route === 'auth/google_login') {
      const accessToken = String(body.access_token || '').trim();
      if (!accessToken) {
        return jsonRes(400, { success: false, error: 'Missing Google access token.' });
      }
      try {
        const gRes = await global.fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!gRes.ok) {
          return jsonRes(401, { success: false, error: 'Unable to verify your Google / Gmail account.' });
        }
        const profile = await gRes.json();
        const email = String(profile.email || '').trim().toLowerCase();
        if (!email) {
          return jsonRes(401, { success: false, error: 'Google account did not return an email address.' });
        }
        const existing = db.users.find((x) => String(x.email || '').toLowerCase() === email);
        if (!existing) {
          return jsonRes(404, {
            success: false,
            error: `No LEYECO account found for ${profile.email}. Please register first using Create Account.`,
          });
        }
        if (existing.status !== 'active' || !existing.role) {
          return jsonRes(403, {
            success: false,
            error: 'Account status: Pending Approval. Please wait for an Administrator to activate your account.',
          });
        }
        const sess = {
          id: existing.id,
          full_name: existing.full_name,
          email: existing.email,
          department: existing.department,
          gender: existing.gender || 'male',
          role: existing.role,
          secondary_role: existing.secondary_role || '',
          status: existing.status,
          avatarDataUrl: existing.avatar_url || profile.picture || null,
          provider: 'Google',
        };
        setSessionUser(sess);
        return jsonRes(200, {
          success: true,
          user: sess,
          redirect: global.LeyecoData.roleRedirect(sess.role),
        });
      } catch (e) {
        return jsonRes(500, { success: false, error: 'Failed to verify Google account.' });
      }
    }

    if (route === 'auth/social_login') {
      const provider = String(body.provider || 'Google');
      const email = String(body.email || '').trim();
      const password = String(body.password || '');
      const fullName = String(body.full_name || body.name || '').trim();
      const department = String(body.department || '').trim();
      const gender = String(body.gender || '').toLowerCase() === 'female' ? 'female' : 'male';
      const rawRole = String(body.role || '').trim();
      const safeRole = rawRole && rawRole.toLowerCase() !== 'admin' && rawRole.toLowerCase() !== 'super_admin' ? rawRole : 'Requestor';

      const existing = db.users.find((x) => String(x.email).toLowerCase() === email.toLowerCase());
      if (existing) {
        if (!global.LeyecoAuthCrypto?.verifyPassword(existing, password)) {
          return jsonRes(401, { success: false, error: 'Incorrect password for this existing LEYECO account.' });
        }
        if (existing.status !== 'active' || !existing.role) {
          return jsonRes(403, {
            success: false,
            error: 'Account status: Pending Approval. Please wait for an Administrator to activate your account.',
          });
        }
        const sess = {
          id: existing.id,
          full_name: existing.full_name,
          email: existing.email,
          department: existing.department,
          gender: existing.gender || 'male',
          role: existing.role,
          status: existing.status,
          avatarDataUrl: existing.avatar_url || null,
          provider,
        };
        setSessionUser(sess);
        return jsonRes(200, {
          success: true,
          mode: 'login',
          user: sess,
          redirect: global.LeyecoData.roleRedirect(sess.role),
        });
      }

      if (!fullName || !department || password.length < 6) {
        return jsonRes(404, {
          success: false,
          error: 'No existing account found for this email. Please create an account first.',
        });
      }

      const newUser = {
        id: Date.now(),
        full_name: fullName,
        email,
        password_hash: global.LeyecoAuthCrypto ? global.LeyecoAuthCrypto.hashPassword(email, password) : '',
        department,
        gender,
        role: safeRole,
        status: 'pending',
        avatar_url: null,
        created_at: nowIso(),
        last_login_at: null,
      };
      db.users.push(newUser);
      addNotificationRecord(db, 'Admin', `New ${provider} Registration`, `${fullName} (${department}) registered via ${provider}.`, 'info', email);
      saveDb(db);
      syncDocToFirestore('users', newUser.id, newUser);

      const adminEmails = getAdminEmails(db);
      if (adminEmails.length) {
        dispatchNotificationEmail({
          to: adminEmails,
          title: `New ${provider} Account Registration`,
          message: `${fullName} (${department}) registered via ${provider} (${email}) and is awaiting Admin approval.`,
          ref: email,
          stage: 'Pending Admin Approval',
        }).catch(() => {});
      }
      dispatchNotificationEmail({
        to: [email],
        title: 'Registration Received — Pending Admin Approval',
        message: `Hi ${fullName}, your LEYECO III account registration via ${provider} is pending Administrator approval. You will be notified once activated.`,
        ref: email,
        stage: 'Pending Admin Approval',
      }).catch(() => {});

      return jsonRes(201, {
        success: true,
        mode: 'registered_pending',
        user_id: newUser.id,
        message: `Account submitted via ${provider} for ${fullName} (${department}). Status: Pending Approval.`,
      });
    }

    if (route === 'auth/logout') {
      await callServerDb('auth/logout', { method: 'POST' });
      const sdk = await getCloudSdk();
      if (sdk) {
        await sdk.signOutFirebase().catch(() => {});
      }
      setSessionUser(null);
      return jsonRes(200, { success: true });
    }

    if (route === 'auth/record_login_event') {
      const targetEmail = String(body.email || '').trim().toLowerCase();
      const reqMethod = String(body.method || 'Signature Verified');
      const reqStatus = String(body.status || 'Verified');
      let localSigMode = 'none';
      if (reqMethod.toLowerCase().includes('initial signature')) {
        localSigMode = 'first_activation';
      } else if (targetEmail && (reqStatus.toLowerCase() === 'verified' || reqMethod.toLowerCase().includes('signature'))) {
        let lastSigMs = 0;
        (Array.isArray(db.login_history) ? db.login_history : []).forEach((h) => {
          if (String(h?.email || '').trim().toLowerCase() !== targetEmail) return;
          const hMethod = String(h?.method || '').toLowerCase();
          const hStatus = String(h?.status || '').toLowerCase();
          if (hStatus !== 'verified' && !hMethod.includes('signature')) return;
          const ts = Number(h?.id) || Date.parse(h?.timestamp || '') || 0;
          if (ts > lastSigMs) lastSigMs = ts;
        });
        if (lastSigMs > 0 && Date.now() - lastSigMs >= 30 * 24 * 60 * 60 * 1000) {
          localSigMode = 'welcome_back';
        }
      }
      const srvEvt = await callServerDb('auth/login-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const histItem = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        full_name: String(body.full_name || '').trim() || String(body.email || ''),
        email: targetEmail,
        role: String(body.role || '').trim(),
        department: String(body.department || '').trim(),
        method: reqMethod,
        status: reqStatus,
        timestamp: displayNow(),
      };
      if (histItem.email) {
        db.login_history.unshift(histItem);
        db.login_history = db.login_history.slice(0, 300);
        saveDb(db);
      }
      const sdk = await getCloudSdk();
      if (!body.skipCloudWrite && sdk && sdk.isSignedIn() && typeof sdk.recordLoginEvent === 'function') {
        sdk.recordLoginEvent(histItem).catch(() => {});
      }
      if (srvEvt.ok) {
        return jsonRes(srvEvt.status, srvEvt.data);
      }
      return jsonRes(200, { success: true, signatureActivationMode: localSigMode });
    }

    if (route === 'auth/login_history') {
      const activeAccounts = db.users
        .filter((u) => u.status === 'active' && String(u.role || '').trim() !== '')
        .map((u) => ({
          id: u.id,
          full_name: u.full_name,
          email: u.email,
          department: u.department,
          gender: u.gender || 'male',
          role: u.role,
          status: u.status,
          history: db.login_history
            .filter((h) => String(h.email).toLowerCase() === String(u.email).toLowerCase())
            .slice(0, 4),
        }));
      return jsonRes(200, { success: true, accounts: activeAccounts });
    }

    if (route === 'auth/check_email_status') {
      const email = String(body.email || '').trim().toLowerCase();
      const srvChk = await callServerDb('auth/check-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      if (srvChk.ok && srvChk.res.ok && srvChk.data?.inDb) {
        return jsonRes(200, { success: true, active: Boolean(srvChk.data.active) });
      }
      const u = db.users.find((x) => String(x.email || '').toLowerCase() === email);
      const active = Boolean(u && u.status === 'active' && String(u.role || '').trim() !== '');
      return jsonRes(200, { success: true, active });
    }

    if (route === 'auth/forgot_password') {
      const email = String(body.email || '').trim().toLowerCase();
      const srvFp = await callServerDb('auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      if (srvFp.ok && !srvFp.data?.notFoundInDb) {
        return jsonRes(srvFp.status, srvFp.data);
      }
      const u = db.users.find((x) => String(x.email || '').toLowerCase() === email);
      if (!u) return jsonRes(404, { success: false, error: 'No account found for that email address.' });
      if (u.status !== 'active' || !String(u.role || '').trim()) {
        return jsonRes(403, { success: false, error: 'This account is not active. Password reset is only available for active accounts.' });
      }
      const code = generateSecureSixDigitCode();
      db.password_resets.push({
        email: u.email,
        code,
        expiresAt: Date.now() + 15 * 60 * 1000,
        used: false,
      });
      saveDb(db);

      const mailRes = await dispatchNotificationEmail({
        to: [u.email],
        title: 'Password Reset Verification Code',
        message: `Hi ${u.full_name || 'User'}, your 6-digit password reset code is: ${code}. This code expires in 15 minutes. If you did not request a password reset, you can safely ignore this email.`,
        ref: u.email,
        stage: 'Password Recovery',
      });

      if (mailRes.sent) {
        return jsonRes(200, {
          success: true,
          mail_sent: true,
          message: `A 6-digit password reset code has been sent to ${u.email} (expires in 15 minutes).`,
        });
      }

      return jsonRes(200, {
        success: true,
        mail_sent: false,
        dev_reset_code: code,
        message: 'Password reset code generated (preview mode — configure SMTP to deliver via Gmail).',
      });
    }

    if (route === 'auth/reset_password') {
      const email = String(body.email || '').trim().toLowerCase();
      const code = String(body.code || '').trim();
      const password = String(body.password || '');
      const srvRp = await callServerDb('auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code, password }),
      });
      if (srvRp.ok && !srvRp.data?.notFoundInDb) {
        return jsonRes(srvRp.status, srvRp.data);
      }
      const rec = [...db.password_resets].reverse().find(
        (r) => String(r.email).toLowerCase() === email && r.code === code && !r.used && r.expiresAt >= Date.now()
      );
      if (!rec) return jsonRes(400, { success: false, error: 'Invalid or expired reset code.' });
      const u = db.users.find((x) => String(x.email || '').toLowerCase() === email);
      if (!u) return jsonRes(404, { success: false, error: 'Account not found.' });
      rec.used = true;
      u.password_hash = global.LeyecoAuthCrypto ? global.LeyecoAuthCrypto.hashPassword(u.email, password) : u.password_hash;
      saveDb(db);
      syncDocToFirestore('users', u.id, u);

      dispatchNotificationEmail({
        to: [u.email],
        title: 'Password Updated Successfully',
        message: `Hi ${u.full_name || 'User'}, your LEYECO III Requisition System password was just updated. If you did not make this change, contact your Administrator immediately.`,
        ref: u.email,
        stage: 'Account Security',
      }).catch(() => {});

      return jsonRes(200, { success: true, message: 'Password updated successfully! Redirecting to Sign In...' });
    }

    // ---- AUTHENTICATED SESSION CHECK FOR ADMIN & WORKFLOW ROUTES -----------
    const currentUser = getSessionUser(db);
    if (!currentUser) {
      return jsonRes(401, {
        success: false,
        authenticated: false,
        error: 'Session expired or not signed in.',
        redirect: '../auth/index.html?auth=required',
      });
    }

    if (route === 'auth/profile') {
      const action = String(body.action || '');
      const sdk = await getCloudSdk();

      if (action === 'delete_account') {
        const targetEmail = String(currentUser.email || '').trim().toLowerCase();
        const targetId = Number(currentUser.id);
        const targetUid = String(currentUser.uid || '').trim();

        // 1. Delete from Server Accounts DB (sessions, resets, login history, user record)
        await callServerDb('auth/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'delete_account' }),
        }).catch(() => {});

        // 2. Delete all matching records from local mirror DB (users, login history, resets, signatures)
        db.users = (db.users || []).filter((x) => {
          const sameId = Number.isFinite(targetId) && Number(x?.id) === targetId;
          const sameEmail = targetEmail && String(x?.email || '').trim().toLowerCase() === targetEmail;
          const sameUid = targetUid && String(x?.uid || '').trim() === targetUid;
          return !sameId && !sameEmail && !sameUid;
        });
        if (Array.isArray(db.login_history) && targetEmail) {
          db.login_history = db.login_history.filter(
            (h) => String(h?.email || '').trim().toLowerCase() !== targetEmail
          );
        }
        if (Array.isArray(db.password_resets) && targetEmail) {
          db.password_resets = db.password_resets.filter(
            (r) => String(r?.email || '').trim().toLowerCase() !== targetEmail
          );
        }
        if (db.user_signatures && typeof db.user_signatures === 'object') {
          Object.keys(db.user_signatures).forEach((k) => {
            const entry = db.user_signatures[k];
            const keyLower = String(k || '').trim().toLowerCase();
            const entryEmail = String(entry?.email || '').trim().toLowerCase();
            const entryUid = String(entry?.uid || '').trim();
            if (
              (targetEmail && (keyLower === targetEmail || entryEmail === targetEmail)) ||
              (targetUid && (k === targetUid || entryUid === targetUid))
            ) {
              delete db.user_signatures[k];
            }
          });
        }
        saveDb(db);

        // 3. Delete from Cloud Firestore (users/{uid}, user_signatures/{uid}, direct notifications) AND Firebase Auth
        let cloudDeleteResult = null;
        if (sdk && sdk.isSignedIn()) {
          const fbAuthUser = sdk.getAuthUser?.();
          const fbEmail = String(fbAuthUser?.email || '').trim().toLowerCase();
          const fbUid = String(fbAuthUser?.uid || '').trim();
          const matchesSignedInFirebaseUser =
            (!targetEmail || fbEmail === targetEmail) || (targetUid && fbUid === targetUid);
          if (matchesSignedInFirebaseUser) {
            cloudDeleteResult = await sdk.deleteOwnUser().catch(() => null);
          }
          await sdk.signOutFirebase().catch(() => {});
        }

        setSessionUser(null);
        return jsonRes(200, {
          success: true,
          deletedFirestore: Boolean(cloudDeleteResult?.deletedFirestore),
          deletedAuth: Boolean(cloudDeleteResult?.deletedAuth),
          redirect: '../auth/index.html',
          message: 'Account and all associated records permanently removed.',
        });
      }

      if (currentUser.dbBacked) {
        const srvProf = await callServerDb('auth/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (srvProf.ok) {
          if (srvProf.res.ok && srvProf.data?.success && srvProf.data.user) {
            setSessionUser(Object.assign({}, currentUser, srvProf.data.user));
          }
          return jsonRes(srvProf.status, srvProf.data);
        }
      }

      const u = db.users.find((x) => String(x.email).toLowerCase() === String(currentUser.email).toLowerCase());
      if (action === 'upload_avatar' || action === 'delete_avatar') {
        const nextAvatarUrl = action === 'delete_avatar' ? null : (body.avatar_data_url || null);
        if (u) {
          u.avatar_url = nextAvatarUrl;
          saveDb(db);
        }
        if (sdk && sdk.isSignedIn()) {
          await sdk.updateOwnProfile({ avatarUrl: nextAvatarUrl || '' }).catch(() => {});
        }
        currentUser.avatarDataUrl = nextAvatarUrl;
        setSessionUser(currentUser);
        return jsonRes(200, {
          success: true,
          user: currentUser,
          message: nextAvatarUrl ? 'Profile picture saved.' : 'Profile picture deleted.',
        });
      }
      return jsonRes(400, { success: false, error: 'Unsupported profile action.' });
    }

    // ---- ADMIN ROUTES -------------------------------------------------------
    if (route === 'admin/get_users') {
      if (String(currentUser.role).toLowerCase() !== 'admin') {
        return jsonRes(403, { success: false, authorized: false, redirect: global.LeyecoData.roleRedirect(currentUser.role) });
      }
      let dbUsers = null;
      const srvUsers = await callServerDb('admin/users', { method: 'GET', cache: 'no-store' });
      if (srvUsers.ok) {
        if (srvUsers.res.ok && Array.isArray(srvUsers.data?.users)) {
          dbUsers = srvUsers.data.users;
        } else if (currentUser.dbBacked && (srvUsers.status === 401 || srvUsers.status === 403)) {
          return jsonRes(srvUsers.status, srvUsers.data);
        }
      }

      const sdk = await getCloudSdk();
      let cloudUsers = null;
      if (sdk && sdk.isSignedIn()) {
        try {
          cloudUsers = await sdk.fetchAllUsers();
        } catch (err) {
          console.error('Firestore users fetch failed:', err);
        }
      }

      if (dbUsers !== null || Array.isArray(cloudUsers)) {
        const byEmail = new Map();
        (dbUsers || []).forEach((u) => {
          if (u?.email) byEmail.set(String(u.email).toLowerCase(), Object.assign({}, u, { server_id: u.id }));
        });
        (cloudUsers || []).forEach((cu) => {
          if (!cu?.email) return;
          const key = String(cu.email).toLowerCase();
          const prev = byEmail.get(key) || null;
          if (!prev) {
            byEmail.set(key, Object.assign({}, cu));
            return;
          }
          const prevStatus = String(prev.status || 'pending').toLowerCase();
          const cuStatus = String(cu.status || 'pending').toLowerCase();
          const serverDecidedAhead =
            (prevStatus !== 'pending' && cuStatus === 'pending') ||
            (prev.reviewed_via === 'email' && prevStatus !== cuStatus) ||
            (prev.updated_at && cu.updated_at && String(prev.updated_at) > String(cu.updated_at));
          const merged = Object.assign({}, prev, cu, {
            id: prev.id ?? cu.id,
            server_id: prev.server_id !== undefined ? prev.server_id : prev.id,
            uid: cu.uid || prev.uid || null,
          });
          if (serverDecidedAhead) {
            merged.status = prev.status;
            merged.role = prev.role;
            merged.secondary_role = prev.secondary_role ?? '';
            merged.updated_at = prev.updated_at;
            merged.reviewed_via = prev.reviewed_via || null;
            merged.needsCloudSync = Boolean(
              cu.uid &&
                (prev.status !== cu.status ||
                  prev.role !== cu.role ||
                  (prev.secondary_role || '') !== (cu.secondary_role || ''))
            );
          }
          byEmail.set(key, merged);
        });
        const mergedList = Array.from(byEmail.values());
        lastMergedAdminUsers = mergedList;
        return jsonRes(200, { success: true, users: mergedList });
      }

      lastMergedAdminUsers = Array.isArray(db.users) ? db.users.slice() : [];
      return jsonRes(200, { success: true, users: db.users });
    }

    async function resolveAdminTargetUser(payload, sdk) {
      const targetUid = String(payload?.uid || '').trim();
      const targetEmail = String(payload?.email || '').trim().toLowerCase();
      const targetId = payload?.user_id;
      const matches = (x) => {
        if (!x) return false;
        if (targetUid && x.uid && String(x.uid) === targetUid) return true;
        if (targetEmail && x.email && String(x.email).trim().toLowerCase() === targetEmail) return true;
        if (targetId !== undefined && targetId !== null && String(targetId) !== '') {
          if (String(x.id) === String(targetId) || Number(x.id) === Number(targetId)) return true;
          if (x.server_id !== undefined && (String(x.server_id) === String(targetId) || Number(x.server_id) === Number(targetId))) {
            return true;
          }
        }
        return false;
      };

      let found = lastMergedAdminUsers.find(matches) || db.users.find(matches) || null;
      if (!found && sdk && sdk.isSignedIn()) {
        try {
          const freshCloud = await sdk.fetchAllUsers();
          if (Array.isArray(freshCloud)) {
            found = freshCloud.find(matches) || null;
            if (found) {
              const existingIdx = lastMergedAdminUsers.findIndex(
                (x) => x.email && found.email && String(x.email).toLowerCase() === String(found.email).toLowerCase()
              );
              if (existingIdx >= 0) {
                lastMergedAdminUsers[existingIdx] = Object.assign({}, lastMergedAdminUsers[existingIdx], found);
              } else {
                lastMergedAdminUsers.push(found);
              }
            }
          }
        } catch (_err) {
          // ignore fetch fallback errors
        }
      }
      return found;
    }

    if (route === 'admin/login_history') {
      if (String(currentUser.role).toLowerCase() !== 'admin') {
        return jsonRes(403, { success: false, authorized: false, redirect: global.LeyecoData.roleRedirect(currentUser.role) });
      }
      const merged = [];
      const seen = new Set();
      const pushUnique = (lh) => {
        if (!lh || (!lh.email && !lh.full_name)) return;
        const emailNorm = String(lh.email || '').trim().toLowerCase();
        const k = `${emailNorm}|${String(lh.timestamp || '').trim()}|${String(lh.method || '').trim()}`;
        if (seen.has(k)) return;
        seen.add(k);
        merged.push(lh);
      };

      const sdk = await getCloudSdk();
      if (sdk && sdk.isSignedIn() && typeof sdk.fetchLoginHistory === 'function') {
        try {
          const cloudHist = await sdk.fetchLoginHistory();
          if (Array.isArray(cloudHist)) {
            cloudHist.forEach(pushUnique);
          }
        } catch (_err) {
          // fall through to server + local history
        }
      }

      const srvHist = await callServerDb('admin/login-history', { method: 'GET', cache: 'no-store' });
      if (srvHist.ok && srvHist.res.ok && Array.isArray(srvHist.data?.history)) {
        srvHist.data.history.forEach(pushUnique);
      }
      (db.login_history || []).forEach(pushUnique);
      merged.sort((a, b) => Number(b?.id || 0) - Number(a?.id || 0));
      return jsonRes(200, { success: true, history: merged.slice(0, 300) });
    }

    if (route === 'admin/approve_user') {
      if (String(currentUser.role).toLowerCase() !== 'admin') {
        return jsonRes(403, { success: false, authorized: false, redirect: global.LeyecoData.roleRedirect(currentUser.role) });
      }
      const sdk = await getCloudSdk();
      const resolvedTarget = await resolveAdminTargetUser(body, sdk);
      const serverPayload = Object.assign({}, body, {
        user_id: resolvedTarget?.server_id !== undefined ? resolvedTarget.server_id : body.user_id,
        email: body.email || resolvedTarget?.email || '',
        uid: body.uid || resolvedTarget?.uid || '',
        full_name: body.full_name || resolvedTarget?.full_name || '',
        department: body.department || resolvedTarget?.department || '',
        gender: body.gender || resolvedTarget?.gender || 'male',
      });
      const srvApp = await callServerDb('admin/approve-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(serverPayload),
      });
      if (srvApp.ok && srvApp.status !== 404 && (!srvApp.res.ok || srvApp.data?.success)) {
        if (srvApp.res.ok && srvApp.data?.success) {
          const updatedUser = srvApp.data.user || resolvedTarget;
          const targetUid = serverPayload.uid || resolvedTarget?.uid || '';
          if (sdk && sdk.isSignedIn() && targetUid) {
            await sdk
              .adminUpdateUser(targetUid, {
                status: updatedUser?.status || body.status,
                role: updatedUser?.role || body.role,
                secondary_role: updatedUser?.secondary_role ?? body.secondary_role ?? '',
                email: updatedUser?.email || serverPayload.email,
              })
              .catch(() => {});
            if (String(updatedUser?.status || body.status) === 'active' && (updatedUser?.role || body.role)) {
              const roleLabel = `${updatedUser?.role || body.role}${updatedUser?.secondary_role ? ' + ' + updatedUser.secondary_role : ''}`;
              const targetEmail = updatedUser?.email || serverPayload.email || '';
              sdk.createNotification({
                targetRole: 'User',
                targetUid,
                targetEmail,
                title: 'Account Activated',
                message: `Administrator activated your account and assigned role ${roleLabel}.`,
                type: 'info',
                ref: targetEmail,
              }).catch(() => {});
            }
          }
          if (sdk && sdk.isSignedIn() && typeof sdk.dismissRegistrationNotificationsForEmail === 'function') {
            const reviewedEmail = updatedUser?.email || serverPayload.email || '';
            const reviewedStatus = String(updatedUser?.status || body.status || '').toLowerCase();
            if (reviewedEmail && (reviewedStatus === 'active' || reviewedStatus === 'rejected')) {
              sdk.dismissRegistrationNotificationsForEmail(reviewedEmail).catch(() => {});
            }
          }
          return jsonRes(srvApp.status, srvApp.data);
        }
        if (currentUser.dbBacked || srvApp.status !== 401) {
          return jsonRes(srvApp.status, srvApp.data);
        }
      }
      const u =
        db.users.find((x) => Number(x.id) === Number(body.user_id)) ||
        resolvedTarget;
      if (!u) return jsonRes(404, { success: false, error: 'User account not found.' });
      const nextStatus = String(body.status || u.status);
      const nextRole = body.role !== undefined && String(body.role).trim() !== '' ? String(body.role).trim() : u.role;
      const nextSecRole = body.secondary_role !== undefined ? String(body.secondary_role).trim() : (u.secondary_role || '');
      u.status = nextStatus;
      u.role = nextRole;
      u.secondary_role = nextSecRole === nextRole ? '' : nextSecRole;
      if (nextStatus === 'active' && nextRole) {
        const notif = addNotificationRecord(
          db,
          'User',
          'Account Activated',
          `Administrator activated your account and assigned role ${nextRole}${u.secondary_role ? ' + ' + u.secondary_role : ''}.`,
          'info',
          u.email,
          { targetUid: u.uid || '', targetEmail: u.email || '' }
        );
        if (sdk && sdk.isSignedIn()) {
          sdk.createNotification(Object.assign({}, notif, { targetUid: u.uid || '' })).catch(() => {});
        }
      }
      if (sdk && sdk.isSignedIn() && typeof sdk.dismissRegistrationNotificationsForEmail === 'function') {
        const lowerNext = String(nextStatus || '').toLowerCase();
        if (u.email && (lowerNext === 'active' || lowerNext === 'rejected')) {
          sdk.dismissRegistrationNotificationsForEmail(u.email).catch(() => {});
        }
      }
      saveDb(db);
      if (sdk && sdk.isSignedIn() && u.uid) {
        await sdk
          .adminUpdateUser(u.uid, {
            status: u.status,
            role: u.role,
            secondary_role: u.secondary_role,
            email: u.email,
          })
          .catch(() => {});
      }

      if (u.email) {
        const roleLabel = `${u.role || 'Staff'}${u.secondary_role ? ' + ' + u.secondary_role : ''}`;
        const note = String(body.note || '').trim();
        if (nextStatus === 'active') {
          dispatchNotificationEmail({
            to: [u.email],
            title: 'Account Approved & Activated',
            message: `Hi ${u.full_name || 'User'}, your LEYECO III Requisition System account has been approved and activated by the Administrator with the assigned role: ${roleLabel}. You may now sign in to your portal.`,
            ref: u.email,
            stage: 'Account Active',
            actions: [
              {
                label: 'Sign In to Portal',
                url: '/html/auth/index.html',
                variant: 'approve',
              },
            ],
          }).catch(() => {});
        } else if (nextStatus === 'rejected') {
          dispatchNotificationEmail({
            to: [u.email],
            title: 'Account Registration Update',
            message: `Hi ${u.full_name || 'User'}, your LEYECO III account registration was not approved.${note ? ` Reason: ${note}` : ''} Please contact your Administrator if you need assistance.`,
            ref: u.email,
            stage: 'Registration Rejected',
            actions: [
              {
                label: 'Open Login Page',
                url: '/html/auth/index.html',
                variant: 'neutral',
              },
            ],
          }).catch(() => {});
        } else if (nextStatus === 'deactivated' || nextStatus === 'inactive') {
          dispatchNotificationEmail({
            to: [u.email],
            title: 'Account Status Changed to Deactivated',
            message: `Hi ${u.full_name || 'User'}, your LEYECO III Requisition System account has been deactivated by the Administrator. Please contact your Administrator if this was unexpected.`,
            ref: u.email,
            stage: 'Account Deactivated',
            actions: [
              {
                label: 'Open Login Page',
                url: '/html/auth/index.html',
                variant: 'neutral',
              },
            ],
          }).catch(() => {});
        }
      }

      return jsonRes(200, { success: true, message: `Updated ${u.full_name} to '${nextStatus}'${nextRole ? ` (${nextRole})` : ''}.` });
    }

    if (route === 'admin/update_role') {
      if (String(currentUser.role).toLowerCase() !== 'admin') {
        return jsonRes(403, { success: false, authorized: false, redirect: global.LeyecoData.roleRedirect(currentUser.role) });
      }
      const sdk = await getCloudSdk();
      const resolvedTarget = await resolveAdminTargetUser(body, sdk);
      const serverPayload = Object.assign({}, body, {
        user_id: resolvedTarget?.server_id !== undefined ? resolvedTarget.server_id : body.user_id,
        email: body.email || resolvedTarget?.email || '',
        uid: body.uid || resolvedTarget?.uid || '',
        full_name: body.full_name || resolvedTarget?.full_name || '',
        department: body.department || resolvedTarget?.department || '',
        gender: body.gender || resolvedTarget?.gender || 'male',
      });
      const srvRole = await callServerDb('admin/update-role', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(serverPayload),
      });
      if (srvRole.ok && srvRole.status !== 404) {
        if (srvRole.res.ok && srvRole.data?.success) {
          const updatedUser = srvRole.data.user || resolvedTarget;
          const targetUid = serverPayload.uid || resolvedTarget?.uid || '';
          const nextRoleVal = updatedUser?.role || body.role || '';
          const nextSecVal = updatedUser?.secondary_role ?? body.secondary_role ?? '';
          const targetEmailVal = updatedUser?.email || serverPayload.email || '';
          if (sdk && sdk.isSignedIn() && targetUid) {
            await sdk
              .adminUpdateUser(targetUid, {
                role: nextRoleVal,
                secondary_role: nextSecVal,
                email: targetEmailVal,
              })
              .catch(() => {});
            const roleLabel = `${nextRoleVal}${nextSecVal ? ' + ' + nextSecVal : ''}`;
            sdk
              .createNotification({
                targetRole: 'User',
                targetUid,
                targetEmail: targetEmailVal,
                title: 'System Role Updated',
                message: `Administrator updated your LEYECO III system role assignment to ${roleLabel}.`,
                type: 'info',
                ref: targetEmailVal,
              })
              .catch(() => {});
          }
          return jsonRes(srvRole.status, srvRole.data);
        }
        if (currentUser.dbBacked || srvRole.status !== 401) {
          return jsonRes(srvRole.status, srvRole.data);
        }
      }
      const u =
        db.users.find((x) => Number(x.id) === Number(body.user_id)) ||
        resolvedTarget;
      if (!u) return jsonRes(404, { success: false, error: 'User account not found.' });
      u.role = String(body.role || u.role);
      if (body.secondary_role !== undefined) {
        const s = String(body.secondary_role).trim();
        u.secondary_role = s === u.role ? '' : s;
      }
      const roleLabel = `${u.role}${u.secondary_role ? ' + ' + u.secondary_role : ''}`;
      const roleNotif = addNotificationRecord(
        db,
        'User',
        'System Role Updated',
        `Administrator updated your LEYECO III system role assignment to ${roleLabel}.`,
        'info',
        u.email || '',
        { targetUid: u.uid || '', targetEmail: u.email || '' }
      );
      saveDb(db);

      if (u.email) {
        dispatchNotificationEmail({
          to: [u.email],
          title: 'System Role Updated',
          message: `Hi ${u.full_name || 'User'}, the Administrator updated your LEYECO III system role assignment to: ${roleLabel}.`,
          ref: u.email,
          stage: 'Role Assignment',
          actions: [
            {
              label: 'Sign In to Portal',
              url: '/html/auth/index.html',
              variant: 'primary',
            },
          ],
        }).catch(() => {});
      }
      if (sdk && sdk.isSignedIn() && u.uid) {
        await sdk
          .adminUpdateUser(u.uid, {
            role: u.role,
            secondary_role: u.secondary_role,
            email: u.email,
          })
          .catch(() => {});
        sdk.createNotification(Object.assign({}, roleNotif, { targetUid: u.uid || '' })).catch(() => {});
      }
      return jsonRes(200, { success: true, message: `Updated ${u.full_name} role to ${u.role}.` });
    }

    if (route === 'admin/delete_user') {
      if (String(currentUser.role).toLowerCase() !== 'admin') {
        return jsonRes(403, { success: false, authorized: false, redirect: global.LeyecoData.roleRedirect(currentUser.role) });
      }
      const sdk = await getCloudSdk();
      const resolvedTarget = await resolveAdminTargetUser(body, sdk);
      const serverPayload = Object.assign({}, body, {
        user_id: resolvedTarget?.server_id !== undefined ? resolvedTarget.server_id : body.user_id,
        email: body.email || resolvedTarget?.email || '',
        uid: body.uid || resolvedTarget?.uid || '',
      });
      const srvDel = await callServerDb('admin/delete-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(serverPayload),
      });
      if (srvDel.ok && srvDel.status !== 404) {
        if (srvDel.res.ok && srvDel.data?.success) {
          const targetUid = serverPayload.uid || resolvedTarget?.uid || '';
          const targetEmail = String(serverPayload.email || resolvedTarget?.email || '').trim().toLowerCase();
          if (sdk && sdk.isSignedIn()) {
            if (targetUid) await sdk.adminDeleteUser(targetUid).catch(() => {});
            if (targetEmail && typeof sdk.dismissRegistrationNotificationsForEmail === 'function') {
              sdk.dismissRegistrationNotificationsForEmail(targetEmail).catch(() => {});
            }
          }
          const idx = db.users.findIndex(
            (x) =>
              Number(x.id) === Number(body.user_id) ||
              (targetEmail && String(x.email || '').toLowerCase() === targetEmail)
          );
          if (idx >= 0) {
            db.users.splice(idx, 1);
            saveDb(db);
          }
          lastMergedAdminUsers = lastMergedAdminUsers.filter(
            (x) =>
              !(
                (targetUid && x.uid && String(x.uid) === String(targetUid)) ||
                (targetEmail && String(x.email || '').toLowerCase() === targetEmail)
              )
          );
          return jsonRes(srvDel.status, srvDel.data);
        }
        if (currentUser.dbBacked || srvDel.status !== 401) {
          return jsonRes(srvDel.status, srvDel.data);
        }
      }

      const idx = db.users.findIndex(
        (x) =>
          Number(x.id) === Number(body.user_id) ||
          (serverPayload.email && String(x.email || '').toLowerCase() === String(serverPayload.email).toLowerCase())
      );
      const targetUser = idx >= 0 ? db.users[idx] : resolvedTarget;
      if (!targetUser) return jsonRes(404, { success: false, error: 'User account not found.' });
      if (String(targetUser.email || '').toLowerCase() === String(currentUser.email || '').toLowerCase()) {
        return jsonRes(400, { success: false, error: 'You cannot delete your own active Admin account.' });
      }
      if (idx >= 0) {
        db.users.splice(idx, 1);
        saveDb(db);
      }
      const targetUid = serverPayload.uid || targetUser.uid || '';
      const targetEmail = String(serverPayload.email || targetUser.email || '').trim().toLowerCase();
      if (sdk && sdk.isSignedIn()) {
        if (targetUid) {
          await sdk.adminDeleteUser(targetUid).catch(() => {});
        }
        if (targetEmail && typeof sdk.dismissRegistrationNotificationsForEmail === 'function') {
          sdk.dismissRegistrationNotificationsForEmail(targetEmail).catch(() => {});
        }
      }
      lastMergedAdminUsers = lastMergedAdminUsers.filter(
        (x) =>
          !(
            (targetUid && x.uid && String(x.uid) === String(targetUid)) ||
            (targetEmail && String(x.email || '').toLowerCase() === targetEmail)
          )
      );
      return jsonRes(200, {
        success: true,
        deletedUser: targetUser,
        message: `Deleted account ${targetUser.full_name || targetUser.email}.`,
      });
    }

    // ---- WORKFLOW STATE & API ROUTES ----------------------------------------
    if (route === 'api/state' && method === 'GET') {
      const mergeRequisitions = (baseList, incomingList) => {
        const byKey = new Map();
        const put = (r) => {
          if (!r || typeof r !== 'object') return;
          const k = String(r.id || r.rf_control_no || '');
          if (!k) return;
          const prev = byKey.get(k);
          if (!prev) {
            byKey.set(k, r);
            return;
          }
          const prevHist = Array.isArray(prev.approval_history) ? prev.approval_history.length : 0;
          const nextHist = Array.isArray(r.approval_history) ? r.approval_history.length : 0;
          const prevTerm = ['Approved', 'Completed', 'Cancelled', 'Disapproved', 'Returned'].includes(prev.status) ? 1 : 0;
          const nextTerm = ['Approved', 'Completed', 'Cancelled', 'Disapproved', 'Returned'].includes(r.status) ? 1 : 0;
          if (nextHist > prevHist || (nextHist === prevHist && nextTerm >= prevTerm)) {
            byKey.set(k, Object.assign({}, prev, r));
          }
        };
        (Array.isArray(baseList) ? baseList : []).forEach(put);
        (Array.isArray(incomingList) ? incomingList : []).forEach(put);
        return Array.from(byKey.values()).sort((a, b) => Number(b?.id || 0) - Number(a?.id || 0));
      };

      const mergePayloadIntoDb = (sourceState) => {
        if (!sourceState || typeof sourceState !== 'object') return;
        if (sourceState.profiles && Object.keys(sourceState.profiles).length) {
          db.specimen_signatures = Object.assign({}, db.specimen_signatures, sourceState.profiles);
        }
        if (sourceState.userSignatures && typeof sourceState.userSignatures === 'object') {
          db.user_signatures = Object.assign({}, db.user_signatures || {}, sourceState.userSignatures);
        }
        if (Array.isArray(sourceState.requisitions) && sourceState.requisitions.length) {
          db.requisitions = mergeRequisitions(db.requisitions, sourceState.requisitions);
        }
        if (Array.isArray(sourceState.aocs) && sourceState.aocs.length) {
          const aocByReqNo = new Map();
          (Array.isArray(db.aocs) ? db.aocs : []).forEach((a) => {
            if (a && a.reqNo) aocByReqNo.set(String(a.reqNo), a);
          });
          sourceState.aocs.forEach((ca) => {
            if (!ca || !ca.reqNo) return;
            const key = String(ca.reqNo);
            const prev = aocByReqNo.get(key) || {};
            aocByReqNo.set(key, Object.assign({}, prev, ca));
          });
          db.aocs = Array.from(aocByReqNo.values());
        }
        if (Array.isArray(sourceState.purchaseOrders) && sourceState.purchaseOrders.length) {
          const poByReqNo = new Map();
          (Array.isArray(db.purchase_orders) ? db.purchase_orders : []).forEach((p) => {
            if (p && p.reqNo) poByReqNo.set(String(p.reqNo), p);
          });
          sourceState.purchaseOrders.forEach((cp) => {
            if (!cp || !cp.reqNo) return;
            const key = String(cp.reqNo);
            const prev = poByReqNo.get(key) || {};
            poByReqNo.set(key, Object.assign({}, prev, cp, { isCanvassDraft: cp.isCanvassDraft !== false }));
          });
          db.purchase_orders = Array.from(poByReqNo.values());
        }
        if (Array.isArray(sourceState.changeRequests) && sourceState.changeRequests.length) {
          const crMap = new Map();
          (Array.isArray(db.signature_change_requests) ? db.signature_change_requests : []).forEach((x) => {
            if (x && x.id !== undefined) crMap.set(String(x.id), x);
          });
          sourceState.changeRequests.forEach((x) => {
            if (x && x.id !== undefined) crMap.set(String(x.id), Object.assign({}, crMap.get(String(x.id)) || {}, x));
          });
          db.signature_change_requests = Array.from(crMap.values()).sort((a, b) => Number(b?.id || 0) - Number(a?.id || 0));
        }
        if (Array.isArray(sourceState.sigHistory) && sourceState.sigHistory.length) {
          const shMap = new Map();
          (Array.isArray(db.audit_logs) ? db.audit_logs : []).forEach((x) => {
            if (x && x.id !== undefined) shMap.set(String(x.id), x);
          });
          sourceState.sigHistory.forEach((x) => {
            if (x && x.id !== undefined) shMap.set(String(x.id), Object.assign({}, shMap.get(String(x.id)) || {}, x));
          });
          db.audit_logs = Array.from(shMap.values()).sort((a, b) => Number(b?.id || 0) - Number(a?.id || 0));
        }
      };

      let cloudNotifications = null;
      const sdk = await getCloudSdk();
      if (sdk && sdk.isSignedIn()) {
        try {
          const cloudState = await sdk.fetchCloudState(currentUser);
          if (cloudState) {
            mergePayloadIntoDb(cloudState);
            if (Array.isArray(cloudState.notifications)) {
              cloudNotifications = cloudState.notifications;
            }
          }
        } catch (err) {
          console.error('Firestore state pull failed:', err);
        }
      }

      let serverStateNotifications = null;
      try {
        const srvWorkflow = await callServerDb('workflow/state', { method: 'GET', cache: 'no-store' });
        if (srvWorkflow.ok && srvWorkflow.res.ok && srvWorkflow.data?.success) {
          mergePayloadIntoDb(srvWorkflow.data);
          if (Array.isArray(srvWorkflow.data.notifications)) {
            serverStateNotifications = srvWorkflow.data.notifications;
          }
        }
      } catch (_err) {
        // ignore server workflow pull error when offline
      }

      try {
        const mergedMap = new Map();
        const addIfOwned = (item) => {
          if (!item || !isDriverNotifOwnedByUser(item, currentUser)) return;
          const titleLower = String(item.title || '').trim().toLowerCase();
          const refKey = String(item.targetEmail || item.ref || currentUser?.email || '').trim().toLowerCase();
          const dedupeKey = titleLower.includes('account activated')
            ? `acct_activated:${refKey}`
            : String(item.id || `${titleLower}|${refKey}|${item.timestamp || ''}`);
          const prev = mergedMap.get(dedupeKey);
          if (!prev || (item.read && !prev.read)) {
            mergedMap.set(dedupeKey, item);
          }
        };
        if (Array.isArray(serverStateNotifications)) {
          serverStateNotifications.forEach(addIfOwned);
        } else {
          const srvNotif = await callServerDb('notifications', { method: 'GET', cache: 'no-store' });
          if (srvNotif.ok && srvNotif.res.ok && Array.isArray(srvNotif.data?.notifications)) {
            srvNotif.data.notifications.forEach(addIfOwned);
          }
        }
        if (Array.isArray(cloudNotifications)) {
          cloudNotifications.forEach(addIfOwned);
        }
        (db.notifications || []).forEach(addIfOwned);
        db.notifications = Array.from(mergedMap.values())
          .sort((a, b) => Number(b.id || 0) - Number(a.id || 0))
          .slice(0, 80);
        saveDb(db);
      } catch (_err) {
        db.notifications = (db.notifications || []).filter((n) => isDriverNotifOwnedByUser(n, currentUser));
      }
      return jsonRes(200, buildFullState(db, currentUser));
    }

    if (route === 'api/notifications' && method === 'POST') {
      const action = String(body.action || '').trim();
      if (action === 'mark_read') {
        callServerDb('notifications/read', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: Number(body.id) }),
        }).catch(() => {});
      } else if (action === 'mark_all_read') {
        callServerDb('notifications/read', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ all: true }),
        }).catch(() => {});
      } else if (action === 'clear_read') {
        callServerDb('notifications/clear-read', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        }).catch(() => {});
      }
    }

    // For all api/* mutations, mirror the latest state updated by LeyecoRequisitionStore synchronously
    // before building the response so apiPost's applyServerPayload never overwrites localStorage with stale state.
    if (route.startsWith('api/')) {
      const Store = global.LeyecoRequisitionStore;
      if (Store) {
        db.specimen_signatures = Store.getProfiles ? Store.getProfiles() : {};
        db.user_signatures = Store.getUserSignatures ? Store.getUserSignatures() : {};
        db.requisitions = Store.getRequisitions ? Store.getRequisitions() : [];
        db.signature_change_requests = Store.getChangeRequests ? Store.getChangeRequests() : [];
        db.audit_logs = Store.getSigHistory ? Store.getSigHistory() : [];
        db.aocs = Store.getAocs ? Store.getAocs() : [];
        db.purchase_orders = Store.getPurchaseOrders ? Store.getPurchaseOrders() : [];
        db.warehouse_deliveries = Store.getArchiveRecords ? Store.getArchiveRecords() : [];
        db.notifications = (Store.getNotifications ? Store.getNotifications() : []).filter((n) =>
          isDriverNotifOwnedByUser(n, currentUser)
        );
        saveDb(db);
      }
      return jsonRes(200, Object.assign({ success: true, driver: 'firebase' }, buildFullState(db, currentUser)));
    }

    return jsonRes(404, { success: false, error: `Unknown route: ${route}` });
  }

  /* --------------------------------------------------------------------------
   * JSON Export / Import Bridge for php/sync/firebase_mysql_sync.php
   * ----------------------------------------------------------------------- */
  function exportSnapshotJson() {
    const db = readDb();
    const Store = global.LeyecoRequisitionStore;
    return {
      exported_at: nowIso(),
      source: 'firebase',
      users: db.users || [],
      specimen_signatures: Store?.getProfiles ? Store.getProfiles() : db.specimen_signatures || {},
      signature_change_requests: Store?.getChangeRequests ? Store.getChangeRequests() : db.signature_change_requests || [],
      audit_logs: Store?.getSigHistory ? Store.getSigHistory() : db.audit_logs || [],
      requisitions: Store?.getRequisitions ? Store.getRequisitions() : db.requisitions || [],
      aocs: Store?.getAocs ? Store.getAocs() : db.aocs || [],
      purchase_orders: Store?.getPurchaseOrders ? Store.getPurchaseOrders() : db.purchase_orders || [],
      warehouse_deliveries: Store?.getArchiveRecords ? Store.getArchiveRecords() : db.warehouse_deliveries || [],
      notifications: Store?.getNotifications ? Store.getNotifications() : db.notifications || [],
    };
  }

  function importSnapshotJson(snapshot) {
    if (!snapshot || typeof snapshot !== 'object') return false;
    const db = readDb();
    if (Array.isArray(snapshot.users)) db.users = snapshot.users;
    if (snapshot.specimen_signatures) db.specimen_signatures = snapshot.specimen_signatures;
    if (Array.isArray(snapshot.signature_change_requests)) db.signature_change_requests = snapshot.signature_change_requests;
    if (Array.isArray(snapshot.audit_logs)) db.audit_logs = snapshot.audit_logs;
    if (Array.isArray(snapshot.requisitions)) db.requisitions = snapshot.requisitions;
    if (Array.isArray(snapshot.aocs)) db.aocs = snapshot.aocs;
    if (Array.isArray(snapshot.purchase_orders)) db.purchase_orders = snapshot.purchase_orders;
    if (Array.isArray(snapshot.warehouse_deliveries)) db.warehouse_deliveries = snapshot.warehouse_deliveries;
    if (Array.isArray(snapshot.notifications)) db.notifications = snapshot.notifications;
    saveDb(db);
    return true;
  }

  if (global.LeyecoData && typeof global.LeyecoData.registerDriver === 'function') {
    global.LeyecoData.registerDriver('firebase', { fetch: handleFetch });
  }

  global.LeyecoFirebaseBridge = {
    exportSnapshotJson,
    importSnapshotJson,
    readDb,
  };
})(window);
