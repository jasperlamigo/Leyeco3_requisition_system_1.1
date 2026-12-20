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

  let memoryDb = null;
  let memorySessionUser = null;

  function purgeLegacyMirror() {
    try {
      localStorage.removeItem(DRIVER_DB_KEY);
    } catch (e) {
      // ignore storage errors
    }
  }
  purgeLegacyMirror();

  function createEmptyDb() {
    return {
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

  async function syncDocToFirestore() {
    // Legacy REST sync replaced by authenticated Firebase Modular SDK (js/firebase-sdk-bridge.js)
    return false;
  }

  /* --------------------------------------------------------------------------
   * In-Memory Runtime Collection Cache (NO localStorage DB Persistence)
   * Authoritative source of truth is Firebase Auth + Cloud Firestore.
   * ----------------------------------------------------------------------- */
  function readDb() {
    purgeLegacyMirror();
    if (!memoryDb || typeof memoryDb !== 'object') {
      memoryDb = createEmptyDb();
    }
    const db = memoryDb;
    if (!Array.isArray(db.users)) db.users = [];
    if (!Array.isArray(db.login_history)) db.login_history = [];
    if (!Array.isArray(db.password_resets)) db.password_resets = [];
    if (!Array.isArray(db.notifications)) db.notifications = [];
    return db;
  }

  function saveDb(db) {
    if (db && typeof db === 'object') {
      memoryDb = db;
    }
    purgeLegacyMirror();
  }

  function getSessionUser(db) {
    try {
      const sess = memorySessionUser;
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
    try {
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(CURRENT_USER_KEY);
    } catch (_e) {
      // ignore
    }
    if (!user) {
      memorySessionUser = null;
      return;
    }
    let preservedSessionId = user.loginSessionId;
    if (!preservedSessionId) {
      try {
        preservedSessionId = sessionStorage.getItem('leyeco_login_session_id') || undefined;
      } catch (_e) {
        preservedSessionId = undefined;
      }
    }
    if (!preservedSessionId && memorySessionUser) {
      if (String(memorySessionUser.email || '').toLowerCase() === String(user.email || '').toLowerCase() && memorySessionUser.loginSessionId) {
        preservedSessionId = memorySessionUser.loginSessionId;
      }
    }
    memorySessionUser = Object.assign(
      {},
      user,
      { authSource: 'firebase' },
      preservedSessionId ? { loginSessionId: preservedSessionId } : {}
    );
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

      let serverHasAdmin = false;
      let serverKnown = false;
      if (!cloudHasAdmin) {
        const srv = await callServerDb('auth/admin-status', { method: 'GET', cache: 'no-store' });
        if (srv.ok && srv.res.ok && srv.data?.success) {
          serverKnown = true;
          serverHasAdmin = Boolean(srv.data.hasDatabaseAdmin);
        }
      }

      // Fail-closed: if neither Firestore nor server confirmed admin status, keep Admin registration blocked
      const hasDatabaseAdmin = cloudKnown || serverKnown ? Boolean(cloudHasAdmin || serverHasAdmin) : true;
      return jsonRes(200, {
        success: true,
        hasDatabaseAdmin,
        serverKnown,
        cloudKnown,
      });
    }

    if (route === 'auth/session') {
      const existingLocalSess = getSessionUser(db);
      const sdk = await getCloudSdk();
      if (sdk && sdk.isSignedIn()) {
        try {
          const cloudUser = await sdk.fetchCurrentUserProfile();
          if (cloudUser && cloudUser.status === 'active' && String(cloudUser.role || '').trim()) {
            const srvSess = await callServerDb('auth/session', { method: 'GET', cache: 'no-store' });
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
          // Signed in on Firebase Auth, but Firestore profile is missing/pending/inactive
          setSessionUser(null);
          return jsonRes(200, { success: true, authenticated: false, user: null, redirect: '../auth/index.html' });
        } catch (e) {
          // Do not trust unverified localStorage session on Firestore error
        }
      }

      const srvSess = await callServerDb('auth/session', { method: 'GET', cache: 'no-store' });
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

      // Strictly clear any stale local session when neither Firebase Auth nor server cookie is authenticated
      setSessionUser(null);
      return jsonRes(200, { success: true, authenticated: false, user: null, redirect: '../auth/index.html' });
    }

    if (route === 'auth/login') {
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');

      const sdk = await getCloudSdk();
      if (sdk && typeof sdk.signInWithEmailPassword === 'function') {
        const fbRes = await sdk.signInWithEmailPassword(email, password);
        if (fbRes?.ok && fbRes.user) {
          const sessionUser = Object.assign({}, fbRes.user, {
            authSource: 'firebase',
            loginGreetingMode: fbRes.user.loginGreetingMode || 'none',
          });
          setSessionUser(sessionUser);
          return jsonRes(200, {
            success: true,
            message: 'Login successful.',
            loginGreetingMode: sessionUser.loginGreetingMode,
            user: sessionUser,
            redirect: fbRes.redirect || global.LeyecoData.roleRedirect(sessionUser.role),
          });
        }
        if (fbRes?.pendingApproval) {
          return jsonRes(403, {
            success: false,
            pendingApproval: true,
            pendingUser: {
              full_name: fbRes.fullName || '',
              email: fbRes.email || email,
              department: fbRes.department || '',
              role: fbRes.role || '',
              secondary_role: fbRes.secondaryRole || '',
              status: fbRes.status || 'Pending Approval',
            },
            error: fbRes.error || 'Account status: Pending Approval.',
          });
        }
        if (fbRes?.providerDisabled) {
          return jsonRes(403, {
            success: false,
            providerDisabled: true,
            error: fbRes.error,
          });
        }
        if (fbRes?.emailUnverified || fbRes?.notRegistered) {
          return jsonRes(403, {
            success: false,
            error: fbRes.error,
          });
        }
        return jsonRes(401, {
          success: false,
          error: fbRes?.error || 'Invalid email or password.',
        });
      }

      return jsonRes(503, {
        success: false,
        error: 'Firebase Authentication is unavailable right now. Please refresh and try again.',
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
        return jsonRes(srvReg.status, srvReg.data);
      }
      return jsonRes(503, {
        success: false,
        fallbackRetry: true,
        emailVerificationRequired: true,
        error: 'Real email verification server is currently unavailable. Use Verify with Google to register directly in Firebase.',
      });
    }

    if (route === 'auth/google_login') {
      const sdk = await getCloudSdk();
      if (!sdk || typeof sdk.signInWithGoogle !== 'function') {
        return jsonRes(503, { success: false, error: 'Firebase Google Sign-In is unavailable. Please refresh and try again.' });
      }
      const res = await sdk.signInWithGoogle();
      if (res?.ok && res.user) {
        setSessionUser(res.user);
        return jsonRes(200, {
          success: true,
          user: res.user,
          redirect: res.redirect || global.LeyecoData.roleRedirect(res.user.role),
        });
      }
      return jsonRes(res?.pendingApproval ? 403 : 401, {
        success: false,
        pendingApproval: Boolean(res?.pendingApproval),
        error: res?.error || 'Google Sign-In failed.',
      });
    }

    if (route === 'auth/social_login') {
      return jsonRes(400, {
        success: false,
        error: 'Please use Continue with Google or Create Account via Firebase.',
      });
    }

    if (route === 'auth/logout') {
      await callServerDb('auth/logout', { method: 'POST' });
      const sdk = await getCloudSdk();
      if (sdk) {
        await sdk.signOutFirebase().catch(() => {});
      }
      setSessionUser(null);
      purgeLegacyMirror();
      return jsonRes(200, { success: true });
    }

    if (route === 'auth/record_login_event') {
      const targetEmail = String(body.email || '').trim().toLowerCase();
      const reqMethod = String(body.method || 'Signature Verified');
      const reqStatus = String(body.status || 'Verified');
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
      const sdk = await getCloudSdk();
      if (!body.skipCloudWrite && sdk && sdk.isSignedIn() && typeof sdk.recordLoginEvent === 'function') {
        sdk.recordLoginEvent(histItem).catch(() => {});
      }
      const srvEvt = await callServerDb('auth/login-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (srvEvt.ok) {
        return jsonRes(srvEvt.status, srvEvt.data);
      }
      return jsonRes(200, {
        success: true,
        signatureActivationMode: reqMethod.toLowerCase().includes('initial signature') ? 'first_activation' : 'none',
      });
    }

    if (route === 'auth/login_history') {
      const sdk = await getCloudSdk();
      if (sdk && sdk.isSignedIn() && typeof sdk.fetchAllUsers === 'function' && typeof sdk.fetchLoginHistory === 'function') {
        const [users, history] = await Promise.all([
          sdk.fetchAllUsers().catch(() => []),
          sdk.fetchLoginHistory(200).catch(() => []),
        ]);
        const activeAccounts = (Array.isArray(users) ? users : [])
          .filter((u) => u && u.status === 'active' && String(u.role || '').trim() !== '')
          .map((u) => ({
            id: u.id,
            full_name: u.full_name,
            email: u.email,
            department: u.department,
            gender: u.gender || 'male',
            role: u.role,
            status: u.status,
            history: (Array.isArray(history) ? history : [])
              .filter((h) => String(h.email || '').toLowerCase() === String(u.email || '').toLowerCase())
              .slice(0, 4),
          }));
        return jsonRes(200, { success: true, accounts: activeAccounts });
      }
      return jsonRes(401, { success: false, accounts: [], error: 'Sign in with an authorized Firebase Admin account to view login history.' });
    }

    if (route === 'auth/check_email_status') {
      const email = String(body.email || '').trim().toLowerCase();
      const sdk = await getCloudSdk();
      if (sdk && sdk.isSignedIn()) {
        const fbEmail = String(sdk.getAuthUser()?.email || '').trim().toLowerCase();
        if (fbEmail && fbEmail === email) {
          const prof = await sdk.fetchCurrentUserProfile().catch(() => null);
          const active = Boolean(prof && prof.status === 'active' && String(prof.role || '').trim() !== '');
          return jsonRes(200, { success: true, active });
        }
      }
      const srvChk = await callServerDb('auth/check-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      if (srvChk.ok && srvChk.res.ok && srvChk.data?.inDb) {
        return jsonRes(200, { success: true, active: Boolean(srvChk.data.active) });
      }
      return jsonRes(200, { success: true, active: false });
    }

    if (route === 'auth/forgot_password') {
      const email = String(body.email || '').trim().toLowerCase();
      const sdk = await getCloudSdk();
      if (sdk && typeof sdk.sendFirebasePasswordReset === 'function') {
        const res = await sdk.sendFirebasePasswordReset(email);
        if (res?.ok) {
          return jsonRes(200, {
            success: true,
            firebaseResetLinkSent: true,
            mail_sent: true,
            message: res.message,
          });
        }
        return jsonRes(res?.providerDisabled ? 403 : 400, {
          success: false,
          providerDisabled: Boolean(res?.providerDisabled),
          error: res?.error || 'Unable to send Firebase password reset email.',
        });
      }
      return jsonRes(503, {
        success: false,
        error: 'Firebase Authentication is unavailable right now. Please refresh and try again.',
      });
    }

    if (route === 'auth/reset_password') {
      return jsonRes(400, {
        success: false,
        error: 'Password resets are handled directly via the Firebase password reset link sent to your email inbox.',
      });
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

      if (action === 'upload_avatar' || action === 'delete_avatar') {
        const nextAvatarUrl = action === 'delete_avatar' ? null : (body.avatar_data_url || null);
        if (!sdk || !sdk.isSignedIn() || typeof sdk.updateOwnProfile !== 'function') {
          return jsonRes(503, {
            success: false,
            error: 'Firebase session is required to update profile picture in Cloud Firestore.',
          });
        }
        try {
          await sdk.updateOwnProfile({ avatarUrl: nextAvatarUrl || '' });
        } catch (err) {
          return jsonRes(500, {
            success: false,
            error: err?.message || 'Failed to update profile picture in Cloud Firestore.',
          });
        }
        const u = db.users.find((x) => String(x.email).toLowerCase() === String(currentUser.email).toLowerCase());
        if (u) {
          u.avatar_url = nextAvatarUrl;
          saveDb(db);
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

    // ---- ADMIN ROUTES (STRICTLY CLOUD FIRESTORE AUTHORITATIVE) --------------
    if (route === 'admin/get_users') {
      if (String(currentUser.role).toLowerCase() !== 'admin') {
        return jsonRes(403, { success: false, authorized: false, redirect: global.LeyecoData.roleRedirect(currentUser.role) });
      }
      const sdk = await getCloudSdk();
      if (!sdk || !sdk.isSignedIn() || typeof sdk.fetchAllUsers !== 'function') {
        return jsonRes(503, {
          success: false,
          error: 'Firebase session is required to load the user directory from Cloud Firestore. Please sign in again.',
        });
      }
      try {
        const cloudUsers = await sdk.fetchAllUsers();
        if (!Array.isArray(cloudUsers)) {
          return jsonRes(500, {
            success: false,
            error: 'Unable to load users from Cloud Firestore. Please check your connection and Firestore permissions.',
          });
        }
        lastMergedAdminUsers = cloudUsers.slice();
        return jsonRes(200, { success: true, source: 'firestore', users: cloudUsers });
      } catch (err) {
        console.error('Firestore users fetch failed:', err);
        return jsonRes(500, {
          success: false,
          error: err?.message || 'Unable to load users from Cloud Firestore.',
        });
      }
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
        }
        return false;
      };

      if (sdk && sdk.isSignedIn() && typeof sdk.fetchAllUsers === 'function') {
        try {
          const freshCloud = await sdk.fetchAllUsers();
          if (Array.isArray(freshCloud)) {
            lastMergedAdminUsers = freshCloud.slice();
            return freshCloud.find(matches) || null;
          }
        } catch (_err) {
          // fall through to cached Firestore list from this tab
        }
      }
      return lastMergedAdminUsers.find(matches) || null;
    }

    if (route === 'admin/login_history') {
      if (String(currentUser.role).toLowerCase() !== 'admin') {
        return jsonRes(403, { success: false, authorized: false, redirect: global.LeyecoData.roleRedirect(currentUser.role) });
      }
      const sdk = await getCloudSdk();
      if (!sdk || !sdk.isSignedIn() || typeof sdk.fetchLoginHistory !== 'function') {
        return jsonRes(503, {
          success: false,
          error: 'Firebase session is required to load login history from Cloud Firestore.',
        });
      }
      try {
        const cloudHist = await sdk.fetchLoginHistory();
        const deduped = [];
        const seen = new Set();
        (Array.isArray(cloudHist) ? cloudHist : []).forEach((lh) => {
          if (!lh || (!lh.email && !lh.full_name)) return;
          const k = `${String(lh.email || '').trim().toLowerCase()}|${String(lh.timestamp || '').trim()}|${String(lh.method || '').trim()}`;
          if (seen.has(k)) return;
          seen.add(k);
          deduped.push(lh);
        });
        deduped.sort((a, b) => Number(b?.id || 0) - Number(a?.id || 0));
        return jsonRes(200, { success: true, source: 'firestore', history: deduped.slice(0, 300) });
      } catch (err) {
        console.error('Firestore login history fetch failed:', err);
        return jsonRes(500, {
          success: false,
          error: err?.message || 'Unable to load login history from Cloud Firestore.',
        });
      }
    }

    if (route === 'admin/approve_user') {
      if (String(currentUser.role).toLowerCase() !== 'admin') {
        return jsonRes(403, { success: false, authorized: false, redirect: global.LeyecoData.roleRedirect(currentUser.role) });
      }
      const sdk = await getCloudSdk();
      if (!sdk || !sdk.isSignedIn() || typeof sdk.adminUpdateUser !== 'function') {
        return jsonRes(503, {
          success: false,
          error: 'Firebase session is required to update accounts in Cloud Firestore.',
        });
      }
      const resolvedTarget = await resolveAdminTargetUser(body, sdk);
      const targetUid = String(body.uid || resolvedTarget?.uid || '').trim();
      const targetEmail = String(body.email || resolvedTarget?.email || '').trim().toLowerCase();
      const targetName = String(body.full_name || resolvedTarget?.full_name || targetEmail || 'User').trim();
      if (!targetUid) {
        return jsonRes(404, { success: false, error: 'User account was not found in Cloud Firestore.' });
      }
      const nextStatus = String(body.status || resolvedTarget?.status || 'active').trim();
      const nextRole =
        body.role !== undefined && String(body.role).trim() !== ''
          ? String(body.role).trim()
          : String(resolvedTarget?.role || '').trim();
      const rawSecRole =
        body.secondary_role !== undefined
          ? String(body.secondary_role).trim()
          : String(resolvedTarget?.secondary_role || '').trim();
      const nextSecRole = rawSecRole === nextRole ? '' : rawSecRole;

      try {
        await sdk.adminUpdateUser(targetUid, {
          status: nextStatus,
          role: nextRole || undefined,
          secondary_role: nextSecRole,
          email: targetEmail,
        });
      } catch (err) {
        console.error('Firestore approve_user failed:', err);
        return jsonRes(500, {
          success: false,
          error: `Failed to save account update in Cloud Firestore: ${err?.message || 'Permission or network error.'}`,
        });
      }

      if (nextStatus === 'active' && nextRole) {
        const roleLabel = `${nextRole}${nextSecRole ? ' + ' + nextSecRole : ''}`;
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
      if (typeof sdk.dismissRegistrationNotificationsForEmail === 'function') {
        const lowerNext = nextStatus.toLowerCase();
        if (targetEmail && (lowerNext === 'active' || lowerNext === 'rejected')) {
          sdk.dismissRegistrationNotificationsForEmail(targetEmail).catch(() => {});
        }
      }

      const updatedUser = Object.assign({}, resolvedTarget || {}, {
        uid: targetUid,
        email: targetEmail,
        full_name: targetName,
        status: nextStatus,
        role: nextRole,
        secondary_role: nextSecRole,
      });
      const existingIdx = lastMergedAdminUsers.findIndex((x) => x.uid && String(x.uid) === targetUid);
      if (existingIdx >= 0) {
        lastMergedAdminUsers[existingIdx] = Object.assign({}, lastMergedAdminUsers[existingIdx], updatedUser);
      }

      if (targetEmail) {
        const roleLabel = `${nextRole || 'Staff'}${nextSecRole ? ' + ' + nextSecRole : ''}`;
        const note = String(body.note || '').trim();
        if (nextStatus === 'active') {
          dispatchNotificationEmail({
            to: [targetEmail],
            title: 'Account Approved & Activated',
            message: `Hi ${targetName}, your LEYECO III Requisition System account has been approved and activated by the Administrator with the assigned role: ${roleLabel}. You may now sign in to your portal.`,
            ref: targetEmail,
            stage: 'Account Active',
            actions: [{ label: 'Sign In to Portal', url: '/html/auth/index.html', variant: 'approve' }],
          }).catch(() => {});
        } else if (nextStatus === 'rejected') {
          dispatchNotificationEmail({
            to: [targetEmail],
            title: 'Account Registration Update',
            message: `Hi ${targetName}, your LEYECO III account registration was not approved.${note ? ` Reason: ${note}` : ''} Please contact your Administrator if you need assistance.`,
            ref: targetEmail,
            stage: 'Registration Rejected',
            actions: [{ label: 'Open Login Page', url: '/html/auth/index.html', variant: 'neutral' }],
          }).catch(() => {});
        } else if (nextStatus === 'deactivated' || nextStatus === 'inactive') {
          dispatchNotificationEmail({
            to: [targetEmail],
            title: 'Account Status Changed to Deactivated',
            message: `Hi ${targetName}, your LEYECO III Requisition System account has been deactivated by the Administrator. Please contact your Administrator if this was unexpected.`,
            ref: targetEmail,
            stage: 'Account Deactivated',
            actions: [{ label: 'Open Login Page', url: '/html/auth/index.html', variant: 'neutral' }],
          }).catch(() => {});
        }
      }

      return jsonRes(200, {
        success: true,
        source: 'firestore',
        user: updatedUser,
        message: `Updated ${targetName} to '${nextStatus}'${nextRole ? ` (${nextRole})` : ''}.`,
      });
    }

    if (route === 'admin/update_role') {
      if (String(currentUser.role).toLowerCase() !== 'admin') {
        return jsonRes(403, { success: false, authorized: false, redirect: global.LeyecoData.roleRedirect(currentUser.role) });
      }
      const sdk = await getCloudSdk();
      if (!sdk || !sdk.isSignedIn() || typeof sdk.adminUpdateUser !== 'function') {
        return jsonRes(503, {
          success: false,
          error: 'Firebase session is required to update roles in Cloud Firestore.',
        });
      }
      const resolvedTarget = await resolveAdminTargetUser(body, sdk);
      const targetUid = String(body.uid || resolvedTarget?.uid || '').trim();
      const targetEmail = String(body.email || resolvedTarget?.email || '').trim().toLowerCase();
      const targetName = String(body.full_name || resolvedTarget?.full_name || targetEmail || 'User').trim();
      if (!targetUid) {
        return jsonRes(404, { success: false, error: 'User account was not found in Cloud Firestore.' });
      }
      const nextRole = String(body.role || resolvedTarget?.role || '').trim();
      if (!nextRole) {
        return jsonRes(400, { success: false, error: 'Please select a primary role.' });
      }
      const rawSecRole =
        body.secondary_role !== undefined
          ? String(body.secondary_role).trim()
          : String(resolvedTarget?.secondary_role || '').trim();
      const nextSecRole = rawSecRole === nextRole ? '' : rawSecRole;

      try {
        await sdk.adminUpdateUser(targetUid, {
          role: nextRole,
          secondary_role: nextSecRole,
          email: targetEmail,
        });
      } catch (err) {
        console.error('Firestore update_role failed:', err);
        return jsonRes(500, {
          success: false,
          error: `Failed to save role update in Cloud Firestore: ${err?.message || 'Permission or network error.'}`,
        });
      }

      const roleLabel = `${nextRole}${nextSecRole ? ' + ' + nextSecRole : ''}`;
      sdk.createNotification({
        targetRole: 'User',
        targetUid,
        targetEmail,
        title: 'System Role Updated',
        message: `Administrator updated your LEYECO III system role assignment to ${roleLabel}.`,
        type: 'info',
        ref: targetEmail,
      }).catch(() => {});

      const existingIdx = lastMergedAdminUsers.findIndex((x) => x.uid && String(x.uid) === targetUid);
      if (existingIdx >= 0) {
        lastMergedAdminUsers[existingIdx] = Object.assign({}, lastMergedAdminUsers[existingIdx], {
          role: nextRole,
          secondary_role: nextSecRole,
        });
      }

      if (targetEmail) {
        dispatchNotificationEmail({
          to: [targetEmail],
          title: 'System Role Updated',
          message: `Hi ${targetName}, the Administrator updated your LEYECO III system role assignment to: ${roleLabel}.`,
          ref: targetEmail,
          stage: 'Role Assignment',
          actions: [{ label: 'Sign In to Portal', url: '/html/auth/index.html', variant: 'primary' }],
        }).catch(() => {});
      }

      return jsonRes(200, {
        success: true,
        source: 'firestore',
        message: `Updated ${targetName} role to ${roleLabel}.`,
      });
    }

    if (route === 'admin/delete_user') {
      if (String(currentUser.role).toLowerCase() !== 'admin') {
        return jsonRes(403, { success: false, authorized: false, redirect: global.LeyecoData.roleRedirect(currentUser.role) });
      }
      const sdk = await getCloudSdk();
      if (!sdk || !sdk.isSignedIn() || typeof sdk.adminDeleteUser !== 'function') {
        return jsonRes(503, {
          success: false,
          error: 'Firebase session is required to delete accounts in Cloud Firestore.',
        });
      }
      const resolvedTarget = await resolveAdminTargetUser(body, sdk);
      const targetUid = String(body.uid || resolvedTarget?.uid || '').trim();
      const targetEmail = String(body.email || resolvedTarget?.email || '').trim().toLowerCase();
      const targetName = String(resolvedTarget?.full_name || targetEmail || 'User').trim();
      if (!targetUid) {
        return jsonRes(404, { success: false, error: 'User account was not found in Cloud Firestore.' });
      }
      const authUid = String(sdk.getAuthUser()?.uid || '').trim();
      if (
        (authUid && targetUid === authUid) ||
        (targetEmail && targetEmail === String(currentUser.email || '').trim().toLowerCase())
      ) {
        return jsonRes(400, { success: false, error: 'You cannot delete your own active Admin account.' });
      }

      try {
        const deleted = await sdk.adminDeleteUser(targetUid);
        if (!deleted) {
          return jsonRes(500, { success: false, error: 'Unable to delete account from Cloud Firestore.' });
        }
      } catch (err) {
        console.error('Firestore delete_user failed:', err);
        return jsonRes(500, {
          success: false,
          error: `Failed to delete account from Cloud Firestore: ${err?.message || 'Permission or network error.'}`,
        });
      }

      if (targetEmail && typeof sdk.dismissRegistrationNotificationsForEmail === 'function') {
        sdk.dismissRegistrationNotificationsForEmail(targetEmail).catch(() => {});
      }
      lastMergedAdminUsers = lastMergedAdminUsers.filter(
        (x) =>
          !(
            (targetUid && x.uid && String(x.uid) === targetUid) ||
            (targetEmail && String(x.email || '').toLowerCase() === targetEmail)
          )
      );

      return jsonRes(200, {
        success: true,
        source: 'firestore',
        deletedUser: resolvedTarget || { uid: targetUid, email: targetEmail, full_name: targetName },
        message: `Deleted account ${targetName} from Cloud Firestore.`,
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

      // Strictly Cloud Firestore-authoritative: do NOT merge legacy server JSON DB (/api/db/workflow/state or /api/db/notifications).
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

    if (route === 'api/procurement' && method === 'POST') {
      const action = String(body.action || '').trim();
      if (action === 'dispatch_po_email') {
        try {
          const emailRes = await global.fetch('/api/procurement/dispatch-po-email', {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'LeyecoApp',
            },
            body: JSON.stringify({
              supplierEmail: body.supplierEmail || body.to || '',
              poNo: body.poNo || '',
              reqNo: body.reqNo || '',
              supplier: body.supplier || '',
              deliveryPlace: body.deliveryPlace || '',
              amount: Number(body.amount || 0),
            }),
          });
          const data = await emailRes.json().catch(() => null);
          return jsonRes(emailRes.status, data || { success: false, error: 'Failed to dispatch PO email.' });
        } catch (err) {
          return jsonRes(502, { success: false, error: err?.message || 'Unable to reach PO email server route.' });
        }
      }
      if (action === 'generate_po') {
        const sdk = await getCloudSdk();
        if (!sdk || !sdk.isSignedIn()) {
          return jsonRes(503, { success: false, error: 'Firebase session is required to issue a Purchase Order.' });
        }
        try {
          const Store = global.LeyecoRequisitionStore;
          const updatedPo = Store?.generatePurchaseOrderAsync
            ? await Store.generatePurchaseOrderAsync(body.poAwardId || body.poId, body.customDetails || {})
            : null;
          if (!updatedPo) {
            return jsonRes(404, { success: false, error: 'Purchase Order not found.' });
          }
          return jsonRes(200, { success: true, purchaseOrder: updatedPo, source: 'firestore' });
        } catch (err) {
          return jsonRes(500, { success: false, error: err?.message || 'Failed to issue Purchase Order in Cloud Firestore.' });
        }
      }
      return jsonRes(400, { success: false, error: 'Unsupported procurement action.' });
    }

    if (route === 'api/warehouse' && method === 'POST') {
      const action = String(body.action || '').trim();
      const sdk = await getCloudSdk();
      if (!sdk || !sdk.isSignedIn()) {
        return jsonRes(503, { success: false, error: 'Firebase session is required to update delivery status.' });
      }
      const Store = global.LeyecoRequisitionStore;
      try {
        if (action === 'complete_delivery') {
          const record = Store?.completeDeliveryAndArchiveAsync
            ? await Store.completeDeliveryAndArchiveAsync({
                poId: body.poId,
                receivedItems: body.receivedItems,
                remarks: body.remarks,
                receivedBy: body.receivedBy,
              })
            : null;
          if (!record) return jsonRes(404, { success: false, error: 'Purchase Order not found.' });
          return jsonRes(200, { success: true, record, source: 'firestore' });
        }
        if (action === 'partial_delivery') {
          const po = Store?.logPartialDeliveryAsync
            ? await Store.logPartialDeliveryAsync({
                poId: body.poId,
                receivedItems: body.receivedItems,
                remarks: body.remarks,
                receivedBy: body.receivedBy,
              })
            : null;
          if (!po) return jsonRes(404, { success: false, error: 'Purchase Order not found.' });
          return jsonRes(200, { success: true, purchaseOrder: po, source: 'firestore' });
        }
        return jsonRes(400, { success: false, error: 'Unsupported warehouse action.' });
      } catch (err) {
        return jsonRes(500, { success: false, error: err?.message || 'Failed to update delivery in Cloud Firestore.' });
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
