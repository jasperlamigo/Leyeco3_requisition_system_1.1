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
    try {
      scan(JSON.parse(localStorage.getItem('leyeco_accounts_v1') || '[]'));
    } catch (e) {
      // ignore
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
    if (typeof global.fetch !== 'function' || !global.LeyecoData?.rootUrl) {
      return { ok: false, network: true };
    }
    try {
      const targetUrl = new URL(`api/db/${subPath}`, global.LeyecoData.rootUrl).href;
      const res = await global.fetch(
        targetUrl,
        Object.assign({ credentials: 'same-origin' }, init || {})
      );
      const ct = res.headers?.get?.('content-type') || '';
      if (!ct.includes('application/json')) {
        return { ok: false, status: res.status };
      }
      const data = await res.json();
      return { ok: true, res, status: res.status, data };
    } catch (err) {
      return { ok: false, network: true };
    }
  }

  function isSeededOfflineDemoAccount(u) {
    if (!u || typeof u !== 'object') return false;
    if (u.dbBootstrappedAdmin || u.dbBacked) return false;
    const em = String(u.email || '').trim().toLowerCase();
    return Number(u.id) === 1 && em === 'admin@leyeco.com';
  }

  function hasNonSeedFallbackAdmin(db) {
    return (db?.users || []).some(
      (u) =>
        u &&
        !isSeededOfflineDemoAccount(u) &&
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

    // Hydrate and reconcile with LeyecoAuthCrypto accounts so password hashes & updates stay in sync
    if (!Array.isArray(db.users)) db.users = [];
    const localAccounts = global.LeyecoAuthCrypto?.getLocalAccounts
      ? global.LeyecoAuthCrypto.getLocalAccounts()
      : [];
    if (localAccounts.length) {
      const byEmail = new Map();
      const legacyIdx = db.users.findIndex(
        (u) =>
          u &&
          (Number(u.id) === 15 ||
            (String(u.email || '').toLowerCase() === 'canvasing@leyeco.com' &&
              String(u.full_name || '').toLowerCase().includes('bureres')))
      );
      if (legacyIdx >= 0 && String(db.users[legacyIdx].email || '').toLowerCase() !== 'bacsec@leyeco.com') {
        const hasBacSec = db.users.some((u) => String(u?.email || '').toLowerCase() === 'bacsec@leyeco.com');
        if (!hasBacSec) {
          const bacSecSeed = localAccounts.find((a) => String(a?.email || '').toLowerCase() === 'bacsec@leyeco.com');
          db.users[legacyIdx].email = 'bacsec@leyeco.com';
          db.users[legacyIdx].role = 'BAC Secretary';
          db.users[legacyIdx].department = 'BAC';
          db.users[legacyIdx].status = db.users[legacyIdx].status || 'active';
          if (bacSecSeed?.password_hash) {
            db.users[legacyIdx].password_hash = bacSecSeed.password_hash;
          }
        } else {
          db.users.splice(legacyIdx, 1);
        }
      }

      for (let i = db.users.length - 1; i >= 0; i--) {
        const u = db.users[i];
        const em = String(u?.email || '').trim().toLowerCase();
        const nm = String(u?.full_name || '').trim().toLowerCase();
        if (
          em === 'bac@leyeco.com' ||
          nm === 'clarissa lim' ||
          em === 'bacmember@leyeco.com' ||
          em === 'warehousecheck@leyeco.com' ||
          em === 'canvasing@leyeco.com' ||
          em === 'canvassing@leyeco.com'
        ) {
          db.users.splice(i, 1);
          continue;
        }
        if (em === 'bacchair@leyeco.com' && nm.includes('sofia gomez')) {
          u.full_name = 'ENGR. DENNIS J. GASPANG';
          u.gender = 'male';
          u.role = 'BAC Chairperson';
        }
        if (u && String(u.role || '').trim().toLowerCase() === 'bac') {
          u.role = 'BAC Member';
        }
        if (u && String(u.secondary_role || '').trim().toLowerCase() === 'bac') {
          u.secondary_role = 'BAC Member';
        }
      }

      db.users.forEach((u) => {
        if (u && u.email) byEmail.set(String(u.email).toLowerCase(), u);
      });
      localAccounts.forEach((a) => {
        if (!a || !a.email) return;
        const key = String(a.email).toLowerCase();
        const existing = byEmail.get(key);
        if (!existing) {
          byEmail.set(key, {
            id: Number(a.id),
            uid: a.uid || null,
            full_name: a.full_name,
            email: a.email,
            password_hash: a.password_hash || '',
            department: a.department,
            gender: a.gender || 'male',
            role: a.role || '',
            secondary_role: a.secondary_role || '',
            status: a.status || 'pending',
            avatar_url: a.avatarDataUrl || a.avatar_url || null,
            created_at: a.created_at || nowIso(),
            last_login_at: a.last_login_at || null,
          });
        } else {
          if (!existing.password_hash && a.password_hash) {
            existing.password_hash = a.password_hash;
          }
          if (!existing.gender && a.gender) {
            existing.gender = a.gender;
          }
        }
      });
      db.users = Array.from(byEmail.values());
    }

    const Store = global.LeyecoRequisitionStore;
    if (Store) {
      if (!db.specimen_signatures || !Object.keys(db.specimen_signatures).length) {
        db.specimen_signatures = Store.getProfiles ? Store.getProfiles() : {};
      }
      if (!Array.isArray(db.requisitions) || !db.requisitions.length) {
        db.requisitions = Store.getRequisitions ? Store.getRequisitions() : [];
      } else if (Store.getRequisitions && !db.requisitions.some((r) => Number(r.id) === 120 || r.rf_control_no === 'RF-2026-020')) {
        const sample20 = Store.getRequisitions().find((r) => Number(r.id) === 120 || r.rf_control_no === 'RF-2026-020');
        if (sample20) db.requisitions.unshift(sample20);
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
      } else if (Store.getPurchaseOrders && !db.purchase_orders.some((p) => Number(p.id) === 7020 || String(p.reqNo) === 'RF-2026-020')) {
        const samplePo20 = Store.getPurchaseOrders().find((p) => Number(p.id) === 7020 || String(p.reqNo) === 'RF-2026-020');
        if (samplePo20) db.purchase_orders.push(samplePo20);
      }
      if (!Array.isArray(db.warehouse_deliveries) || !db.warehouse_deliveries.length) {
        db.warehouse_deliveries = Store.getArchiveRecords ? Store.getArchiveRecords() : [];
      }
      if (!Array.isArray(db.notifications) || !db.notifications.length) {
        db.notifications = Store.getNotifications ? Store.getNotifications() : [];
      }
    }

    saveDb(db);
    return db;
  }

  function saveDb(db) {
    try {
      localStorage.setItem(DRIVER_DB_KEY, JSON.stringify(db));
      if (Array.isArray(db.users) && global.LeyecoAuthCrypto?.saveLocalAccounts) {
        global.LeyecoAuthCrypto.saveLocalAccounts(db.users);
      }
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

  function addNotificationRecord(db, targetRole, title, message, type = 'info', ref = '') {
    const item = {
      id: Date.now() + Math.floor(Math.random() * 1000),
      targetRole: targetRole || 'All',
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
      const sdk = await getCloudSdk();
      if (sdk && sdk.isSignedIn()) {
        const fbEmail = String(sdk.getAuthUser()?.email || '').toLowerCase();
        const localEmail = String(existingLocalSess?.email || '').toLowerCase();
        // Only sync Firebase Auth profile if no different email/password account is actively signed in
        if (!existingLocalSess || !localEmail || localEmail === fbEmail) {
          try {
            const cloudUser = await sdk.fetchCurrentUserProfile();
            if (cloudUser && cloudUser.status === 'active' && String(cloudUser.role || '').trim()) {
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
            // Fall back to cached session below
          }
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
        const sessionUser = Object.assign({}, srvLogin.data.user, { dbBacked: true });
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
      };
      setSessionUser(sessionUser);

      return jsonRes(200, {
        success: true,
        message: 'Login successful.',
        user: sessionUser,
        redirect: global.LeyecoData.roleRedirect(sessionUser.role),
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
        }
        return jsonRes(srvReg.status, srvReg.data);
      }

      const fullName = String(body.full_name || body.name || '').trim();
      const department = String(body.department || '').trim();
      const gender = String(body.gender || '').toLowerCase() === 'female' ? 'female' : 'male';
      const rawRole = String(body.role || '').trim();
      const rawSecRole = String(body.secondary_role || '').trim();
      const wantsAdmin =
        rawRole.toLowerCase() === 'admin' ||
        rawRole.toLowerCase() === 'super_admin' ||
        rawSecRole.toLowerCase() === 'admin' ||
        rawSecRole.toLowerCase() === 'super_admin';
      const adminAlreadyExists = hasNonSeedFallbackAdmin(db);
      if (wantsAdmin && adminAlreadyExists) {
        return jsonRes(403, {
          success: false,
          hasDatabaseAdmin: true,
          error: 'An Administrator account already exists in the database. Admin registration is disabled.',
        });
      }
      const isBootstrapAdmin = wantsAdmin && !adminAlreadyExists;
      const safeRole = isBootstrapAdmin
        ? 'Admin'
        : rawRole && rawRole.toLowerCase() !== 'admin' && rawRole.toLowerCase() !== 'super_admin'
          ? rawRole
          : 'Requestor';
      const safeSecRole =
        !isBootstrapAdmin && rawSecRole && rawSecRole.toLowerCase() !== 'admin' && rawSecRole.toLowerCase() !== 'super_admin' && rawSecRole !== safeRole
          ? rawSecRole
          : '';
      const email = String(body.email || '').trim();
      const password = String(body.password || '');

      if (!fullName || !department || !email || password.length < 6) {
        return jsonRes(400, { success: false, error: 'All fields including Gender, Role, and 6+ char password are required.' });
      }
      if (db.users.some((x) => String(x.email).toLowerCase() === email.toLowerCase())) {
        return jsonRes(409, { success: false, error: 'An account with this email already exists.' });
      }

      const newUser = {
        id: Date.now(),
        full_name: fullName,
        email,
        password_hash: global.LeyecoAuthCrypto ? global.LeyecoAuthCrypto.hashPassword(email, password) : '',
        department,
        gender,
        role: safeRole,
        secondary_role: safeSecRole,
        status: isBootstrapAdmin ? 'active' : 'pending',
        dbBootstrappedAdmin: isBootstrapAdmin,
        avatar_url: null,
        created_at: nowIso(),
        last_login_at: null,
      };
      db.users.push(newUser);
      addNotificationRecord(
        db,
        'Admin',
        isBootstrapAdmin ? 'Administrator Account Activated' : 'New Account Registration',
        isBootstrapAdmin
          ? `${fullName} created the initial Administrator account.`
          : `${fullName} (${department}) registered with status Pending Approval.`,
        'info',
        email
      );
      saveDb(db);
      syncDocToFirestore('users', newUser.id, newUser);
      if (isBootstrapAdmin) {
        return jsonRes(201, {
          success: true,
          adminCreated: true,
          hasDatabaseAdmin: true,
          user_id: newUser.id,
          message: `Administrator account created for ${fullName}. Admin role is now hidden for future registrations.`,
        });
      }

      const adminEmails = getAdminEmails(db);
      const emailParam = encodeURIComponent(email);
      if (adminEmails.length) {
        dispatchNotificationEmail({
          to: adminEmails,
          title: 'New Account Registration Pending Approval',
          message: `${fullName} (${department}) registered with email ${email} requesting the ${safeRole}${safeSecRole ? ' + ' + safeSecRole : ''} role. Please review and activate the account in the Admin Portal.`,
          ref: email,
          stage: 'Pending Admin Approval',
          actions: [
            {
              label: '✓ Review & Accept',
              url: `/html/admin/dashboard.html?view=approvals&ref=${emailParam}&emailAction=accept`,
              variant: 'approve',
            },
            {
              label: '✕ Review & Reject',
              url: `/html/admin/dashboard.html?view=approvals&ref=${emailParam}&emailAction=reject`,
              variant: 'reject',
            },
          ],
        }).catch(() => {});
      }
      dispatchNotificationEmail({
        to: [email],
        title: 'Registration Received — Pending Admin Approval',
        message: `Hi ${fullName}, your LEYECO III Requisition System registration (${department} — ${safeRole}) has been submitted and is currently pending Administrator approval. You will receive another email once your account is activated.`,
        ref: email,
        stage: 'Pending Admin Approval',
        actions: [
          {
            label: 'Open Login Portal',
            url: '/html/auth/index.html',
            variant: 'primary',
          },
        ],
      }).catch(() => {});

      return jsonRes(201, {
        success: true,
        user_id: newUser.id,
        message: `Registration submitted for ${fullName} (${department}). Status: Pending Approval until an Administrator activates your account and assigns your role.`,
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
      const srvEvt = await callServerDb('auth/login-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const histItem = {
        id: Date.now() + Math.floor(Math.random() * 1000),
        full_name: String(body.full_name || '').trim() || String(body.email || ''),
        email: String(body.email || '').trim().toLowerCase(),
        role: String(body.role || '').trim(),
        department: String(body.department || '').trim(),
        method: String(body.method || 'Signature Verified'),
        status: String(body.status || 'Verified'),
        timestamp: displayNow(),
      };
      if (histItem.email) {
        db.login_history.unshift(histItem);
        db.login_history = db.login_history.slice(0, 300);
        saveDb(db);
      }
      if (srvEvt.ok) {
        return jsonRes(srvEvt.status, srvEvt.data);
      }
      return jsonRes(200, { success: true });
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
      if (currentUser.dbBacked) {
        const srvProf = await callServerDb('auth/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (srvProf.ok) {
          if (srvProf.res.ok && srvProf.data?.success) {
            if (action === 'delete_account') {
              setSessionUser(null);
            } else if (srvProf.data.user) {
              setSessionUser(Object.assign({}, currentUser, srvProf.data.user));
            }
          }
          return jsonRes(srvProf.status, srvProf.data);
        }
      }
      const sdk = await getCloudSdk();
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
      if (action === 'delete_account') {
        if (u) {
          db.users = db.users.filter((x) => Number(x.id) !== Number(u.id));
          saveDb(db);
        }
        if (sdk && sdk.isSignedIn()) {
          await sdk.deleteOwnUser().catch(() => {});
          await sdk.signOutFirebase().catch(() => {});
        }
        setSessionUser(null);
        return jsonRes(200, { success: true, redirect: '../auth/index.html', message: 'Account permanently removed.' });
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
          if (u?.email) byEmail.set(String(u.email).toLowerCase(), u);
        });
        (cloudUsers || []).forEach((cu) => {
          if (!cu?.email) return;
          const key = String(cu.email).toLowerCase();
          byEmail.set(key, Object.assign({}, byEmail.get(key) || {}, cu));
        });
        const mergedList = Array.from(byEmail.values());
        return jsonRes(200, { success: true, users: mergedList });
      }

      return jsonRes(200, { success: true, users: db.users });
    }

    if (route === 'admin/login_history') {
      if (String(currentUser.role).toLowerCase() !== 'admin') {
        return jsonRes(403, { success: false, authorized: false, redirect: global.LeyecoData.roleRedirect(currentUser.role) });
      }
      const srvHist = await callServerDb('admin/login-history', { method: 'GET', cache: 'no-store' });
      if (srvHist.ok && srvHist.res.ok && Array.isArray(srvHist.data?.history)) {
        const merged = [...srvHist.data.history];
        const seen = new Set(merged.map((h) => `${h.email}|${h.timestamp}|${h.method}`));
        (db.login_history || []).forEach((lh) => {
          const k = `${lh.email}|${lh.timestamp}|${lh.method}`;
          if (!seen.has(k)) {
            seen.add(k);
            merged.push(lh);
          }
        });
        return jsonRes(200, { success: true, history: merged.slice(0, 300) });
      }
      return jsonRes(200, { success: true, history: Array.isArray(db.login_history) ? db.login_history : [] });
    }

    if (route === 'admin/approve_user') {
      if (String(currentUser.role).toLowerCase() !== 'admin') {
        return jsonRes(403, { success: false, authorized: false, redirect: global.LeyecoData.roleRedirect(currentUser.role) });
      }
      const srvApp = await callServerDb('admin/approve-user', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (srvApp.ok && srvApp.status !== 404 && (!srvApp.res.ok || srvApp.data?.success)) {
        if (srvApp.res.ok && srvApp.data?.success) {
          return jsonRes(srvApp.status, srvApp.data);
        }
        if (currentUser.dbBacked || srvApp.status !== 401) {
          return jsonRes(srvApp.status, srvApp.data);
        }
      }
      const u = db.users.find((x) => Number(x.id) === Number(body.user_id));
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
          nextRole,
          'Account Activated',
          `Administrator activated ${u.full_name} (${nextRole}).`,
          'info',
          u.email
        );
        const sdk = await getCloudSdk();
        if (sdk && sdk.isSignedIn()) {
          sdk.createNotification(Object.assign({}, notif, { targetUid: u.uid || '' })).catch(() => {});
        }
      }
      saveDb(db);
      const sdk = await getCloudSdk();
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
        } else if (nextStatus === 'deactivated') {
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
      const srvRole = await callServerDb('admin/update-role', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (srvRole.ok && srvRole.status !== 404) {
        if (srvRole.res.ok && srvRole.data?.success) {
          return jsonRes(srvRole.status, srvRole.data);
        }
        if (currentUser.dbBacked || srvRole.status !== 401) {
          return jsonRes(srvRole.status, srvRole.data);
        }
      }
      const u = db.users.find((x) => Number(x.id) === Number(body.user_id));
      if (!u) return jsonRes(404, { success: false, error: 'User account not found.' });
      u.role = String(body.role || u.role);
      if (body.secondary_role !== undefined) {
        const s = String(body.secondary_role).trim();
        u.secondary_role = s === u.role ? '' : s;
      }
      saveDb(db);

      if (u.email) {
        const roleLabel = `${u.role}${u.secondary_role ? ' + ' + u.secondary_role : ''}`;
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
      const sdk = await getCloudSdk();
      if (sdk && sdk.isSignedIn() && u.uid) {
        await sdk
          .adminUpdateUser(u.uid, {
            role: u.role,
            secondary_role: u.secondary_role,
            email: u.email,
          })
          .catch(() => {});
      }
      return jsonRes(200, { success: true, message: `Updated ${u.full_name} role to ${u.role}.` });
    }

    // ---- WORKFLOW STATE & API ROUTES ----------------------------------------
    if (route === 'api/state' && method === 'GET') {
      const sdk = await getCloudSdk();
      if (sdk && sdk.isSignedIn()) {
        try {
          const cloudState = await sdk.fetchCloudState(currentUser);
          if (cloudState) {
            if (cloudState.profiles) db.specimen_signatures = Object.assign({}, db.specimen_signatures, cloudState.profiles);
            if (cloudState.userSignatures && typeof cloudState.userSignatures === 'object') {
              db.user_signatures = Object.assign({}, db.user_signatures || {}, cloudState.userSignatures);
            }
            if (Array.isArray(cloudState.requisitions) && cloudState.requisitions.length) {
              db.requisitions = cloudState.requisitions;
            }
            if (Array.isArray(cloudState.aocs) && cloudState.aocs.length) {
              const aocByReqNo = new Map();
              (Array.isArray(db.aocs) ? db.aocs : []).forEach((a) => {
                if (a && a.reqNo) aocByReqNo.set(String(a.reqNo), a);
              });
              cloudState.aocs.forEach((ca) => {
                if (!ca || !ca.reqNo) return;
                const key = String(ca.reqNo);
                const prev = aocByReqNo.get(key) || {};
                aocByReqNo.set(key, Object.assign({}, prev, ca));
              });
              db.aocs = Array.from(aocByReqNo.values());
            }
            if (Array.isArray(cloudState.purchaseOrders) && cloudState.purchaseOrders.length) {
              const poByReqNo = new Map();
              (Array.isArray(db.purchase_orders) ? db.purchase_orders : []).forEach((p) => {
                if (p && p.reqNo) poByReqNo.set(String(p.reqNo), p);
              });
              cloudState.purchaseOrders.forEach((cp) => {
                if (!cp || !cp.reqNo) return;
                const key = String(cp.reqNo);
                const prev = poByReqNo.get(key) || {};
                poByReqNo.set(key, Object.assign({}, prev, cp, { isCanvassDraft: cp.isCanvassDraft !== false }));
              });
              db.purchase_orders = Array.from(poByReqNo.values());
            }
            if (Array.isArray(cloudState.changeRequests) && cloudState.changeRequests.length) {
              db.signature_change_requests = cloudState.changeRequests;
            }
            if (Array.isArray(cloudState.sigHistory) && cloudState.sigHistory.length) {
              db.audit_logs = cloudState.sigHistory;
            }
            if (Array.isArray(cloudState.notifications) && cloudState.notifications.length) {
              db.notifications = cloudState.notifications;
            }
            saveDb(db);
          }
        } catch (err) {
          console.error('Firestore state pull failed:', err);
        }
      }
      return jsonRes(200, buildFullState(db, currentUser));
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
        db.notifications = Store.getNotifications ? Store.getNotifications() : [];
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
