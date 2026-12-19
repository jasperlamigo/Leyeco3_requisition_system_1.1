(function (global) {
  'use strict';

  const STORAGE_KEYS = {
    REQUISITIONS: 'leyeco_requisitions',
    USERS_SIGNATURES: 'leyeco_users_signatures',
    CHANGE_REQUESTS: 'leyeco_sig_change_requests_v1',
    SIG_HISTORY: 'leyeco_sig_history_v1',
    CURRENT_USER: 'leyeco_current_user',
    USER_SIGNATURES: 'leyeco_user_signatures_v1',
    AOCS: 'leyeco_aocs_v1',
    PURCHASE_ORDERS: 'leyeco_pos_v1',
    ARCHIVE: 'leyeco_archive_v1',
    NOTIFICATIONS: 'leyeco_notifications_v1',
  };

  (function ensureCleanRealStorage() {
    try {
      if (global.LeyecoAuthCrypto?.purgeLegacySeedLocalStorageOnce) {
        global.LeyecoAuthCrypto.purgeLegacySeedLocalStorageOnce();
        return;
      }
      if (!global.localStorage) return;
      global.localStorage.removeItem('leyeco_accounts_v1');
      global.localStorage.removeItem('leyeco_login_history_v1');
      global.localStorage.removeItem('leyeco_offline_reset_v1');
      if (global.localStorage.getItem('leyeco_real_mode_v2') !== '1') {
        [
          'leyeco_accounts_v1',
          'leyeco_firebase_mirror_v1',
          'leyeco_firebase_db_v1',
          'leyeco_requisitions',
          'leyeco_requisitions_v1',
          'leyeco_users_signatures',
          'leyeco_user_signatures_v1',
          'leyeco_sig_change_requests_v1',
          'leyeco_sig_history_v1',
          'leyeco_aocs_v1',
          'leyeco_pos_v1',
          'leyeco_archive_v1',
          'leyeco_notifications_v1',
          'leyeco_login_history_v1',
          'leyeco_offline_reset_v1',
          'leyeco_avatars_v1',
          'leyeco_current_user',
          'leyeco_current_user_v1',
          'leyeco_firebase_session_v1',
        ].forEach((k) => {
          try {
            global.localStorage.removeItem(k);
          } catch (e) {
            // ignore
          }
        });
        global.localStorage.setItem('leyeco_real_mode_v2', '1');
      }
    } catch (e) {
      // ignore storage access errors
    }
  })();

  /**
   * Official FM-PUR-05 6-slot signatory workflow order.
   */
  const SIGNATORY_SLOTS = [
    {
      slotKey: 'requested_by',
      stageName: 'Requestor',
      boxTitle: 'Requested by:',
      roleLabel: 'Name & Signature',
    },
    {
      slotKey: 'recommending_approval',
      stageName: 'Department Head',
      boxTitle: 'Recommending Approval:',
      roleLabel: 'Section Head/ Div. Head/Department Head',
    },
    {
      slotKey: 'inventory_checked',
      stageName: 'Warehouse Section Head',
      boxTitle: 'Inventory Checked:',
      roleLabel: 'Warehouse Head',
    },
    {
      slotKey: 'budget_approved',
      stageName: 'Budget Officer',
      boxTitle: 'Budget Approved:',
      roleLabel: 'Acctg. Div. Supervisor/Budget Officer',
    },
    {
      slotKey: 'checked_by',
      stageName: 'Auditor',
      boxTitle: 'Checked by:',
      roleLabel: 'Internal Auditor',
    },
    {
      slotKey: 'approved_by',
      stageName: 'General Manager',
      boxTitle: 'Approved By:',
      roleLabel: 'General Manager',
    },
  ];

  const STAGE_FLOW = [
    'Department Head',
    'Warehouse Section Head',
    'Budget Officer',
    'Auditor',
    'General Manager',
    'BAC Canvassing',
  ];

  const ROLE_TO_SLOT = {
    Requestor: 'requested_by',
    'Department Head': 'recommending_approval',
    'Warehouse Section Head': 'inventory_checked',
    'Budget Officer': 'budget_approved',
    Auditor: 'checked_by',
    'General Manager': 'approved_by',
  };

  const BAC_COMMITTEE_SLOTS = [
    { key: 'BAC Secretary', label: 'BAC Secretary / TWG', defaultName: '' },
    { key: 'BAC Member', label: 'BAC Committee Member 1', defaultName: '' },
    { key: 'BAC Member 2', label: 'BAC Committee Member 2', defaultName: '' },
    { key: 'BAC Chairperson', label: 'BAC Chairperson', defaultName: '' },
  ];

  function formatNow() {
    return new Date().toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function formatDateOnly(dateObj = new Date()) {
    return dateObj.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
    });
  }

  function createEmptySignatories(overrides = {}) {
    const base = {
      requested_by: {
        name: '',
        role_label: 'Name & Signature',
        signature_data_url: null,
        signed_at: null,
        status: 'pending',
      },
      recommending_approval: {
        name: '',
        role_label: 'Section Head/ Div. Head/Department Head',
        signature_data_url: null,
        signed_at: null,
        status: 'pending',
      },
      inventory_checked: {
        name: '',
        role_label: 'Warehouse Head',
        signature_data_url: null,
        signed_at: null,
        status: 'pending',
      },
      budget_approved: {
        name: '',
        role_label: 'Acctg. Div. Supervisor/Budget Officer',
        signature_data_url: null,
        signed_at: null,
        status: 'pending',
      },
      checked_by: {
        name: '',
        role_label: 'Internal Auditor',
        signature_data_url: null,
        signed_at: null,
        status: 'pending',
      },
      approved_by: {
        name: '',
        role_label: 'General Manager',
        signature_data_url: null,
        signed_at: null,
        status: 'pending',
      },
    };

    Object.keys(overrides).forEach((slotKey) => {
      if (base[slotKey]) {
        base[slotKey] = Object.assign({}, base[slotKey], overrides[slotKey]);
      }
    });

    return base;
  }

  function defaultUsersSignatures() {
    return {};
  }

  function defaultRequisitions() {
    return [];
  }

  function defaultChangeRequests() {
    return [];
  }

  function defaultSigHistory() {
    return [];
  }

  function readJson(key, fallbackFactory) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) {
        return fallbackFactory();
      }
      return JSON.parse(raw);
    } catch (e) {
      return fallbackFactory();
    }
  }

  function writeJson(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  /* --------------------------------------------------------------------------
   * MySQL + PHP Backend Sync Engine (`php/api/*.php`) with In-Tab Subscribers
   * ----------------------------------------------------------------------- */
  const inTabSubscribers = new Set();
  const quoteCellTimers = {};
  let serverHydrated = false;
  let syncPromise = null;
  let lastFocusSyncAt = 0;

  function notifyStoreListeners(changedKey = null) {
    inTabSubscribers.forEach((cb) => {
      try {
        cb(changedKey);
      } catch (err) {
        // ignore listener error
      }
    });
    global.LeyecoUserPopover?.refreshNotifications?.();
    global.dispatchEvent(new CustomEvent('leyeco:store-synced', { detail: { key: changedKey } }));
  }

  function applyServerPayload(data) {
    if (!data || typeof data !== 'object') return;
    let touched = false;
    let sigDataTouched = false;
    const prevSigState = getCurrentUserSignatureState();
    const prevSig = prevSigState?.specimenSignature || '';

    if (data.profiles && typeof data.profiles === 'object') {
      writeJson(STORAGE_KEYS.USERS_SIGNATURES, data.profiles);
      touched = true;
      sigDataTouched = true;
    }
    if (data.userSignatures && typeof data.userSignatures === 'object') {
      const mergedUserSigs = Object.assign({}, getUserSignatures(), data.userSignatures);
      writeJson(STORAGE_KEYS.USER_SIGNATURES, mergedUserSigs);
      touched = true;
      sigDataTouched = true;
    }
    if (Array.isArray(data.requisitions)) {
      writeJson(STORAGE_KEYS.REQUISITIONS, sortRequisitionsNewestFirst(data.requisitions));
      touched = true;
    }
    if (Array.isArray(data.changeRequests)) {
      writeJson(STORAGE_KEYS.CHANGE_REQUESTS, data.changeRequests);
      touched = true;
      sigDataTouched = true;
    }
    if (Array.isArray(data.sigHistory)) {
      writeJson(STORAGE_KEYS.SIG_HISTORY, data.sigHistory);
      touched = true;
      sigDataTouched = true;
    }
    if (Array.isArray(data.aocs)) {
      writeJson(STORAGE_KEYS.AOCS, data.aocs);
      touched = true;
    }
    if (Array.isArray(data.purchaseOrders)) {
      writeJson(STORAGE_KEYS.PURCHASE_ORDERS, data.purchaseOrders);
      touched = true;
    }
    if (Array.isArray(data.archive)) {
      writeJson(STORAGE_KEYS.ARCHIVE, data.archive);
      touched = true;
    }
    if (Array.isArray(data.notifications)) {
      const curOwner = readSessionNotifIdentity();
      if (curOwner.ownerKey) {
        try {
          global.localStorage?.setItem?.('leyeco_notifications_owner_v1', curOwner.ownerKey);
        } catch (_e) {
          // ignore
        }
      }
      const deduped = new Map();
      data.notifications.forEach((n) => {
        if (!n || !isNotificationOwnedBySession(n, curOwner)) return;
        const titleLower = String(n.title || '').trim().toLowerCase();
        const refKey = String(n.targetEmail || n.ref || curOwner.email || '').trim().toLowerCase();
        const key = titleLower.includes('account activated')
          ? `acct_activated:${refKey}`
          : String(n.id || `${titleLower}|${refKey}|${n.timestamp || ''}`);
        if (!deduped.has(key)) deduped.set(key, n);
      });
      writeJson(STORAGE_KEYS.NOTIFICATIONS, Array.from(deduped.values()));
      touched = true;
    }

    if (sigDataTouched) {
      const nextSigState = getCurrentUserSignatureState();
      const nextSig = nextSigState?.specimenSignature || '';
      const curSession = resolveSessionUserObj();
      const curEmail = String(curSession?.email || '').trim().toLowerCase();
      const userRec = curEmail ? getUserSignatures()[curEmail] : null;

      if (nextSig && !isSamplePlaceholderSignature(nextSig)) {
        const curSessionSig = getSessionLoginSignature();
        const changedLive = Boolean(prevSig && nextSig !== prevSig);
        const curSessionSigArchived =
          Boolean(curSessionSig) &&
          curSessionSig !== nextSig &&
          getSigHistory().some(
            (h) =>
              h &&
              h.status === 'Archived' &&
              h.signatureDataUrl === curSessionSig &&
              (!curEmail || String(h.ownerEmail || h.email || '').trim().toLowerCase() === curEmail || !h.email)
          );
        if (changedLive || curSessionSigArchived) {
          setSessionLoginSignature(nextSig);
        }
      }

      if (curSession && userRec?.fullName && userRec.fullName !== curSession.full_name) {
        try {
          const updatedSession = Object.assign({}, curSession, { full_name: userRec.fullName });
          localStorage.setItem(STORAGE_KEYS.CURRENT_USER, JSON.stringify(updatedSession));
          const fbSessRaw = localStorage.getItem('leyeco_firebase_session_v1');
          if (fbSessRaw) {
            const fbSess = JSON.parse(fbSessRaw);
            if (fbSess && typeof fbSess === 'object') {
              localStorage.setItem('leyeco_firebase_session_v1', JSON.stringify(Object.assign({}, fbSess, { full_name: userRec.fullName })));
            }
          }
          global.dispatchEvent(new CustomEvent('leyeco:user-updated', { detail: { user: updatedSession } }));
        } catch (_e) {
          // ignore
        }
      }

      try {
        global.dispatchEvent(new CustomEvent('leyeco:signature-updated'));
      } catch (_e) {
        // ignore
      }
    }

    if (touched) {
      serverHydrated = true;
      notifyStoreListeners(null);
    }
  }

  function handleUnauthorizedResponse(status, data) {
    if (status === 401) {
      try {
        const cur = JSON.parse(localStorage.getItem(STORAGE_KEYS.CURRENT_USER) || 'null');
        if (cur && cur.authSource === 'local_offline') return;
      } catch (e) {
        // ignore
      }
      localStorage.removeItem(STORAGE_KEYS.CURRENT_USER);
      window.location.replace((data && data.redirect) || '../auth/index.html?auth=expired');
    } else if (status === 403 && data && data.authorized === false && data.redirect) {
      window.location.replace(data.redirect);
    }
  }

  async function apiPost(endpoint, payload) {
    try {
      const route = `api/${String(endpoint || '').replace(/\.php$/i, '')}`;
      const res = await global.LeyecoData.fetch(route, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('application/json')) return null;
      const data = await res.json();
      if (res.status === 401 || res.status === 403) {
        handleUnauthorizedResponse(res.status, data);
        return null;
      }
      if (res.ok && data && data.success) {
        applyServerPayload(data);
        return data;
      }
    } catch (err) {
      // Offline localStorage mode continues cleanly
    }
    return null;
  }

  async function syncFromServer() {
    if (syncPromise) return syncPromise;
    syncPromise = (async () => {
      try {
        const res = await global.LeyecoData.fetch('api/state', {
          method: 'GET',
          cache: 'no-store',
        });
        const ct = res.headers.get('content-type') || '';
        if (!ct.includes('application/json')) return false;
        const data = await res.json();
        if (res.status === 401 || res.status === 403) {
          handleUnauthorizedResponse(res.status, data);
          return false;
        }
        if (res.ok && data && data.success) {
          applyServerPayload(data);
          return true;
        }
      } catch (err) {
        // Server offline
      } finally {
        syncPromise = null;
      }
      return false;
    })();
    return syncPromise;
  }

  function pushServerWorkflow(payload) {
    if (!payload || typeof payload !== 'object' || typeof global.fetch !== 'function') return;
    let url = '/api/db/workflow/sync';
    try {
      if (global.LeyecoData?.rootUrl) {
        url = new URL('api/db/workflow/sync', global.LeyecoData.rootUrl).href;
      }
    } catch (_e) {
      url = '/api/db/workflow/sync';
    }
    try {
      global.fetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        keepalive: true,
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'LeyecoApp',
        },
        body: JSON.stringify(payload),
      }).catch(() => {});
    } catch (_err) {
      // ignore network fallback error
    }
  }

  function pushCloud(taskFn) {
    const sdk = global.LeyecoFirebaseSDK;
    if (!sdk || typeof taskFn !== 'function') return;
    Promise.resolve(sdk.ready)
      .then(() => {
        if (!sdk.isSignedIn()) return;
        return taskFn(sdk);
      })
      .catch((err) => {
        console.error('Cloud sync error:', err);
      });
  }

  let activeCloudSyncUid = '';
  function startCloudLiveSyncIfSignedIn() {
    const sdk = global.LeyecoFirebaseSDK;
    if (!sdk || !sdk.isSignedIn()) {
      activeCloudSyncUid = '';
      return;
    }
    const authUid = String(sdk.getAuthUser?.()?.uid || '').trim();
    if (authUid && activeCloudSyncUid === authUid) return;
    activeCloudSyncUid = authUid || 'signed_in';
    let activeUser = null;
    try {
      activeUser = JSON.parse(localStorage.getItem(STORAGE_KEYS.CURRENT_USER) || 'null');
    } catch (e) {
      activeUser = null;
    }
    sdk.startLiveSync(activeUser, (partial) => {
      if (!partial) return;
      const merged = {};
      if (partial.profiles && Object.keys(partial.profiles).length) {
        merged.profiles = Object.assign({}, getProfiles(), partial.profiles);
      }
      if (partial.userSignatures && Object.keys(partial.userSignatures).length) {
        merged.userSignatures = Object.assign({}, getUserSignatures(), partial.userSignatures);
      }
      if (Array.isArray(partial.requisitions)) {
        merged.requisitions = partial.requisitions;
      }
      if (Array.isArray(partial.aocs) && partial.aocs.length) {
        merged.aocs = mergeAocsWithCloud(
          readJson(STORAGE_KEYS.AOCS, defaultAocs),
          partial.aocs
        );
      }
      if (Array.isArray(partial.purchaseOrders) && partial.purchaseOrders.length) {
        merged.purchaseOrders = mergePurchaseOrdersWithCloud(
          readJson(STORAGE_KEYS.PURCHASE_ORDERS, defaultPurchaseOrders),
          partial.purchaseOrders
        );
      }
      if (Array.isArray(partial.changeRequests)) {
        merged.changeRequests = partial.changeRequests;
      }
      if (Array.isArray(partial.sigHistory)) {
        const shMap = new Map();
        getSigHistory().forEach((item) => {
          if (item && item.id !== undefined) shMap.set(String(item.id), item);
        });
        partial.sigHistory.forEach((item) => {
          if (!item || item.id === undefined) return;
          const prev = shMap.get(String(item.id)) || {};
          const mergedItem = Object.assign({}, prev, item);
          if (prev.status === 'Archived' || item.status === 'Archived') {
            mergedItem.status = 'Archived';
          }
          shMap.set(String(item.id), mergedItem);
        });
        merged.sigHistory = Array.from(shMap.values()).sort((a, b) => Number(b?.id || 0) - Number(a?.id || 0));
      }
      if (Array.isArray(partial.notifications)) {
        const curOwner = readSessionNotifIdentity();
        const existingLocal = readJson(STORAGE_KEYS.NOTIFICATIONS, defaultNotifications).filter((n) =>
          isNotificationOwnedBySession(n, curOwner)
        );
        const mergedNotifMap = new Map();
        const pushNotif = (item) => {
          if (!item || !isNotificationOwnedBySession(item, curOwner)) return;
          const titleLower = String(item.title || '').trim().toLowerCase();
          const refKey = String(item.targetEmail || item.ref || curOwner.email || '').trim().toLowerCase();
          const key = titleLower.includes('account activated')
            ? `acct_activated:${refKey}`
            : String(item.id || `${titleLower}|${refKey}|${item.timestamp || ''}`);
          if (!mergedNotifMap.has(key)) mergedNotifMap.set(key, item);
        };
        partial.notifications.forEach(pushNotif);
        existingLocal.forEach((n) => {
          if (String(n.title || '').toLowerCase().includes('account activated')) {
            pushNotif(n);
          }
        });
        merged.notifications = Array.from(mergedNotifMap.values())
          .sort((a, b) => Number(b.id || 0) - Number(a.id || 0))
          .slice(0, 50);
      }
      if (Object.keys(merged).length) {
        applyServerPayload(merged);
      }
    });
  }

  function computeRequisitionTotal(req) {
    return (req?.items || []).reduce((sum, item) => {
      const qty = Number(item.qty ?? 0);
      const cost = Number(item.est_unit_cost ?? item.cost ?? 0);
      return sum + qty * cost;
    }, 0);
  }

  /* --------------------------------------------------------------------------
   * Users & Signatures Registry (`leyeco_users_signatures`)
   * ----------------------------------------------------------------------- */
  function getProfiles() {
    const stored = readJson(STORAGE_KEYS.USERS_SIGNATURES, defaultUsersSignatures);
    return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  }

  function buildDefaultUserSignatures() {
    return {};
  }

  function getUserSignatures() {
    const map = readJson(STORAGE_KEYS.USER_SIGNATURES, buildDefaultUserSignatures);
    if (!map || typeof map !== 'object' || Array.isArray(map)) {
      return {};
    }
    return map;
  }

  function saveUserSignatures(map) {
    writeJson(STORAGE_KEYS.USER_SIGNATURES, map || {});
    return map || {};
  }

  function resolveSessionUserObj() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.CURRENT_USER) || 'null');
      return raw && typeof raw === 'object' ? raw : null;
    } catch (e) {
      return null;
    }
  }

  function getCurrentUserSignatureState(roleKeyOverride = '') {
    const cur = resolveSessionUserObj();
    const email = String(cur?.email || '').trim().toLowerCase();
    const role = cur?.role || roleKeyOverride || '';
    const roleKey = roleKeyOverride || role || '';
    const profiles = getProfiles();
    const roleProfile = roleKey && profiles[roleKey] ? profiles[roleKey] : null;
    const userSigs = getUserSignatures();
    const userRec = email ? userSigs[email] : null;

    let specimenSignature = null;
    let registeredAt = null;

    if (email) {
      if (userRec && Object.prototype.hasOwnProperty.call(userRec, 'specimenSignature')) {
        specimenSignature = userRec.specimenSignature || null;
        registeredAt = userRec.registeredAt || null;
      } else if (
        roleProfile &&
        roleProfile.email &&
        String(roleProfile.email).trim().toLowerCase() === email &&
        !Object.prototype.hasOwnProperty.call(userSigs, email)
      ) {
        specimenSignature = roleProfile.specimenSignature || null;
        registeredAt = roleProfile.registeredAt || null;
      }
      if (
        roleProfile?.simulateFirstLogin &&
        (!roleProfile.email || String(roleProfile.email).trim().toLowerCase() === email)
      ) {
        specimenSignature = null;
      }
    } else if (roleProfile) {
      specimenSignature = !roleProfile.simulateFirstLogin ? roleProfile.specimenSignature || null : null;
      registeredAt = roleProfile.registeredAt || null;
    }

    return {
      email,
      fullName: cur?.full_name || userRec?.fullName || roleProfile?.fullName || role || 'Staff User',
      role: cur?.role || userRec?.role || role || roleProfile?.role || 'Staff',
      department: cur?.department || userRec?.department || roleProfile?.department || 'LEYECO III',
      roleKey,
      specimenSignature,
      hasSignature: Boolean(specimenSignature),
      registeredAt,
    };
  }

  function registerUserInitialSignature({
    email = '',
    fullName = '',
    role = '',
    department = '',
    roleKey = '',
    signatureDataUrl = '',
  } = {}) {
    if (!signatureDataUrl) return null;
    const normEmail = String(email || '').trim().toLowerCase();
    const resolvedRoleKey = roleKey || role || '';
    const resolvedName = fullName || resolvedRoleKey || 'Staff User';
    const resolvedRole = role || resolvedRoleKey || 'Staff';
    const resolvedDept = department || 'LEYECO III';
    const nowLabel = formatNow();

    const curSession = resolveSessionUserObj();
    const userSigRecord = {
      uid: curSession?.uid || '',
      email: normEmail || String(curSession?.email || '').trim().toLowerCase(),
      fullName: resolvedName,
      role: resolvedRole,
      roleKey: resolvedRoleKey || resolvedRole,
      department: resolvedDept,
      specimenSignature: signatureDataUrl,
      registeredAt: nowLabel,
      updatedAt: nowLabel,
    };
    if (normEmail) {
      const map = getUserSignatures();
      userSigRecord.registeredAt = map[normEmail]?.registeredAt || nowLabel;
      map[normEmail] = userSigRecord;
      saveUserSignatures(map);
    }

    const profiles = getProfiles();
    let updatedProfile = null;
    if (resolvedRoleKey && profiles[resolvedRoleKey]) {
      const rp = profiles[resolvedRoleKey];
      const rpEmail = String(rp.email || '').trim().toLowerCase();
      if (!rpEmail || !normEmail || rpEmail === normEmail || rp.simulateFirstLogin) {
        updatedProfile = saveProfile(
          resolvedRoleKey,
          {
            fullName: resolvedName,
            email: normEmail || rp.email || '',
            department: resolvedDept || rp.department,
            specimenSignature: signatureDataUrl,
            registeredAt: nowLabel,
            simulateFirstLogin: false,
          },
          { skipRemote: true }
        );
      }
    }

    const history = getSigHistory();
    history.forEach((item) => {
      const matchEmail = normEmail && item.email && String(item.email).toLowerCase() === normEmail;
      const matchRole = !normEmail && item.roleKey === resolvedRoleKey;
      if ((matchEmail || matchRole) && item.status === 'Active') {
        item.status = 'Archived';
      }
    });

    const newEntry = {
      id: Date.now(),
      ownerUid: curSession?.uid || undefined,
      roleKey: resolvedRoleKey || resolvedRole,
      email: normEmail,
      ownerEmail: normEmail || undefined,
      approverName: resolvedName,
      role: resolvedRole,
      department: resolvedDept,
      signatureDataUrl,
      status: 'Active',
      reason: 'Initial Account Security Signature Registration',
      timestamp: nowLabel,
    };
    history.unshift(newEntry);
    writeJson(STORAGE_KEYS.SIG_HISTORY, history);

    const regNotif = addNotification(
      {
        targetRole: 'Admin',
        title: 'Security Signature Registered',
        message: `${resolvedName} (${resolvedRole}) registered their official account signature.`,
        type: 'signature',
        ref: normEmail || resolvedRoleKey,
      },
      { skipRemote: true }
    );

    if (resolvedRoleKey) {
      apiPost('signatures.php', { action: 'register_initial', roleKey: resolvedRoleKey, signatureDataUrl });
    }
    pushServerWorkflow({
      action: 'signature_registered',
      ref: normEmail || resolvedRoleKey,
      profileKey: updatedProfile ? resolvedRoleKey : '',
      profile: updatedProfile || null,
      userSignature: userSigRecord,
      sigHistoryEntry: newEntry,
      notifications: [regNotif],
    });
    pushCloud((sdk) => {
      const tasks = [
        sdk.saveUserSignature(userSigRecord),
        sdk.createSignatureHistory(newEntry),
        sdk.createNotification(regNotif),
      ];
      if (updatedProfile) {
        tasks.push(sdk.upsertApproverProfile(resolvedRoleKey, updatedProfile));
      }
      return Promise.all(tasks);
    });

    try {
      global.dispatchEvent(new CustomEvent('leyeco:signature-updated'));
    } catch (e) {
      // ignore
    }

    return getCurrentUserSignatureState(resolvedRoleKey);
  }

  function getAllRegisteredUserSignatures() {
    const baseProfiles = Object.values(getProfiles());
    const userMap = getUserSignatures();
    const userList = Object.values(userMap).filter((u) => u && u.email);
    const seenEmails = new Set();

    const normRoleStr = (v) => String(v || '').trim().toLowerCase();
    const normNameStr = (v) => String(v || '').trim().toLowerCase();

    const merged = baseProfiles.map((p) => {
      const em = String(p?.email || '').trim().toLowerCase();
      let uRec = em ? userMap[em] : null;
      if (!uRec) {
        const pRole = normRoleStr(p?.key || p?.roleKey || p?.role);
        const pName = normNameStr(p?.fullName);
        uRec =
          userList.find((u) => {
            const uEmail = String(u.email || '').trim().toLowerCase();
            if (seenEmails.has(uEmail)) return false;
            const uRole = normRoleStr(u.roleKey || u.role);
            const uName = normNameStr(u.fullName);
            return (pRole && uRole === pRole && (!pName || !uName || pName === uName));
          }) || null;
      }
      const matchedEmail = String(uRec?.email || em || '').trim().toLowerCase();
      if (matchedEmail) seenEmails.add(matchedEmail);
      if (uRec && uRec.specimenSignature && !p.simulateFirstLogin) {
        return Object.assign({}, p, {
          uid: uRec.uid || p.uid || '',
          email: matchedEmail || p.email || '',
          fullName: uRec.fullName || p.fullName,
          department: uRec.department || p.department,
          specimenSignature: uRec.specimenSignature,
          registeredAt: uRec.updatedAt || uRec.registeredAt || p.registeredAt,
        });
      }
      return p;
    });

    userList.forEach((uRec) => {
      const em = String(uRec?.email || '').trim().toLowerCase();
      if (!em || seenEmails.has(em)) return;
      seenEmails.add(em);
      merged.push({
        key: em,
        uid: uRec.uid || '',
        fullName: uRec.fullName || em,
        role: uRec.role || 'Staff',
        roleLabel: uRec.role || 'Staff',
        roleKey: uRec.roleKey || uRec.role || 'Staff',
        department: uRec.department || 'LEYECO III',
        email: em,
        specimenSignature: uRec.specimenSignature || null,
        registeredAt: uRec.updatedAt || uRec.registeredAt || 'Registered',
        simulateFirstLogin: false,
      });
    });

    return merged;
  }

  function getProfile(roleKey) {
    const profiles = getProfiles();
    if (!profiles[roleKey]) {
      profiles[roleKey] = {
        key: roleKey,
        fullName: roleKey,
        role: roleKey,
        roleLabel: roleKey,
        department: 'Administration',
        email: '',
        specimenSignature: null,
        registeredAt: null,
        simulateFirstLogin: false,
      };
      writeJson(STORAGE_KEYS.USERS_SIGNATURES, profiles);
    }

    const normalizeRoleAlias = (val) => {
      const r = String(val || '').trim().toLowerCase();
      if (r === 'warehouse head' || r === 'warehouse section head') return 'warehouse head';
      if (r === 'canvasing' || r === 'canvassing' || r === 'canvasser' || r === 'bac secretary' || r === 'purchaser') {
        return 'canvasing';
      }
      if (r === 'requester' || r === 'requestor') return 'requestor';
      return r;
    };

    const baseProfile = Object.assign({}, profiles[roleKey]);
    try {
      const current =
        JSON.parse(localStorage.getItem(STORAGE_KEYS.CURRENT_USER) || 'null') ||
        JSON.parse(localStorage.getItem('leyeco_firebase_session_v1') || 'null');
      const targetNorm = normalizeRoleAlias(roleKey);
      const matchesRole =
        current &&
        (normalizeRoleAlias(current.role) === targetNorm ||
          (current.secondary_role && normalizeRoleAlias(current.secondary_role) === targetNorm));
      if (matchesRole) {
        if (current.full_name && !baseProfile.nameOverridden) {
          baseProfile.fullName = current.full_name;
        }
        if (current.department) {
          baseProfile.department = current.department;
        }
        if (current.gender === 'female' || current.gender === 'male') {
          baseProfile.gender = current.gender;
        }
        if (current.email) {
          baseProfile.email = current.email;
        }
      }
    } catch (e) {
      // ignore
    }

    return baseProfile;
  }

  function saveProfile(roleKey, updates, options = {}) {
    const profiles = getProfiles();
    profiles[roleKey] = Object.assign({}, getProfile(roleKey), updates);
    writeJson(STORAGE_KEYS.USERS_SIGNATURES, profiles);
    if (!options.skipRemote) {
      apiPost('signatures.php', { action: 'save_profile', roleKey, updates });
      pushCloud((sdk) => sdk.upsertApproverProfile(roleKey, profiles[roleKey]));
    }
    return profiles[roleKey];
  }

  function registerInitialSignature(roleKey, signatureDataUrl) {
    const curSession = resolveSessionUserObj();
    const normEmail = String(curSession?.email || '').trim().toLowerCase();
    const nowLabel = formatNow();
    const profile = saveProfile(
      roleKey,
      {
        fullName: curSession?.full_name || undefined,
        department: curSession?.department || undefined,
        email: normEmail || undefined,
        specimenSignature: signatureDataUrl,
        registeredAt: nowLabel,
        simulateFirstLogin: false,
      },
      { skipRemote: true }
    );

    const resolvedName = curSession?.full_name || profile.fullName || roleKey;
    const resolvedRole = curSession?.role || profile.role || roleKey;
    const resolvedDept = curSession?.department || profile.department || 'LEYECO III';

    let userSigRecord = null;
    if (normEmail || curSession?.uid) {
      const userMap = getUserSignatures();
      userSigRecord = {
        uid: curSession?.uid || '',
        email: normEmail,
        fullName: resolvedName,
        role: resolvedRole,
        roleKey: roleKey || resolvedRole,
        department: resolvedDept,
        specimenSignature: signatureDataUrl,
        registeredAt: (normEmail && userMap[normEmail]?.registeredAt) || nowLabel,
        updatedAt: nowLabel,
      };
      if (normEmail) {
        userMap[normEmail] = userSigRecord;
        saveUserSignatures(userMap);
      }
    }

    const history = getSigHistory();
    history.forEach((item) => {
      if (!item || item.status !== 'Active') return;
      const itemEmail = String(item.ownerEmail || item.email || '').trim().toLowerCase();
      const sameOwner =
        (curSession?.uid && item.ownerUid && String(item.ownerUid) === String(curSession.uid)) ||
        (normEmail && itemEmail && itemEmail === normEmail) ||
        (!itemEmail && item.roleKey === roleKey);
      if (sameOwner) {
        item.status = 'Archived';
      }
    });
    const newEntry = {
      id: Date.now(),
      ownerUid: curSession?.uid || undefined,
      email: normEmail || undefined,
      ownerEmail: normEmail || undefined,
      roleKey,
      approverName: resolvedName,
      role: resolvedRole,
      department: resolvedDept,
      signatureDataUrl,
      status: 'Active',
      reason: 'Initial First-Login Signature Registration',
      timestamp: nowLabel,
    };
    history.unshift(newEntry);
    writeJson(STORAGE_KEYS.SIG_HISTORY, history);

    const regNotif = addNotification(
      {
        targetRole: 'Admin',
        title: 'Security Signature Registered',
        message: `${resolvedName} (${resolvedRole}) registered their official account signature.`,
        type: 'signature',
        ref: normEmail || roleKey,
      },
      { skipRemote: true }
    );

    apiPost('signatures.php', { action: 'register_initial', roleKey, signatureDataUrl });
    pushServerWorkflow({
      action: 'signature_registered',
      ref: normEmail || roleKey,
      profileKey: roleKey,
      profile,
      userSignature: userSigRecord,
      sigHistoryEntry: newEntry,
      notifications: [regNotif],
    });
    pushCloud((sdk) => {
      const tasks = [
        sdk.upsertApproverProfile(roleKey, profile),
        sdk.createSignatureHistory(newEntry),
        sdk.createNotification(regNotif),
      ];
      if (userSigRecord) {
        tasks.push(sdk.saveUserSignature(userSigRecord));
      }
      return Promise.all(tasks);
    });
    try {
      global.dispatchEvent(new CustomEvent('leyeco:signature-updated'));
    } catch (_e) {
      // ignore
    }
    return profile;
  }

  /* --------------------------------------------------------------------------
   * Requisitions CRUD (`leyeco_requisitions`)
   * ----------------------------------------------------------------------- */
  function parseRfSortKey(req) {
    const raw = String(req?.rf_control_no || '').trim();
    const match = raw.match(/(\d{4})-(\d+)/);
    return {
      year: match ? Number(match[1]) || 0 : 0,
      seq: match ? Number(match[2]) || 0 : 0,
      id: Number(req?.id) || 0,
      raw,
    };
  }

  function sortRequisitionsNewestFirst(list) {
    if (!Array.isArray(list)) return [];
    return [...list].sort((a, b) => {
      const ka = parseRfSortKey(a);
      const kb = parseRfSortKey(b);
      if (kb.year !== ka.year) return kb.year - ka.year;
      if (kb.seq !== ka.seq) return kb.seq - ka.seq;
      if (kb.id !== ka.id) return kb.id - ka.id;
      return kb.raw.localeCompare(ka.raw);
    });
  }

  function getRequisitions() {
    const list = readJson(STORAGE_KEYS.REQUISITIONS, defaultRequisitions);
    const sorted = sortRequisitionsNewestFirst(list);
    if (
      sorted.length > 0 &&
      (sorted.length !== list.length ||
      sorted.some((item, idx) => item !== list[idx]))
    ) {
      writeJson(STORAGE_KEYS.REQUISITIONS, sorted);
    }
    return sorted;
  }

  function saveRequisitions(list) {
    writeJson(STORAGE_KEYS.REQUISITIONS, sortRequisitionsNewestFirst(list));
  }

  function getRequisitionById(id) {
    return getRequisitions().find((r) => Number(r.id) === Number(id)) || null;
  }

  function createRequisition({
    requestorName,
    requestorRole = '',
    department,
    purpose,
    items,
    signatureDataUrl,
    submittedByRole = null,
  }) {
    const list = getRequisitions();
    const year = new Date().getFullYear();
    const maxSeqForYear = list.reduce((maxSeq, r) => {
      const key = parseRfSortKey(r);
      return key.year === year ? Math.max(maxSeq, key.seq) : maxSeq;
    }, 0);
    const nextSeq = Math.max(list.length, maxSeqForYear) + 1;
    const rfControlNo = `RF-${year}-${String(nextSeq).padStart(3, '0')}`;
    const nowText = formatNow();

    const profiles = getProfiles();
    const cleanItems = (items || []).map((item) => ({
      qty: Number(item.qty || 1),
      unit: (item.unit || '').trim(),
      description: (item.description || item.desc || '').trim(),
      est_unit_cost: Number(item.est_unit_cost ?? item.cost ?? 0),
      warehouse_inventory: (item.warehouse_inventory || '').trim(),
      balance_for_purchase: (item.balance_for_purchase || '').trim(),
      remarks: (item.remarks || '').trim(),
    }));

    let currentUser = null;
    try {
      currentUser =
        JSON.parse(localStorage.getItem('leyeco_current_user_v1') || 'null') ||
        JSON.parse(localStorage.getItem('leyeco_current_user') || 'null');
    } catch (e) {
      currentUser = null;
    }

    const fbAuthUser = global.LeyecoFirebaseSDK?.getAuthUser?.() || null;

    const newReq = {
      id: Date.now(),
      rf_control_no: rfControlNo,
      date: formatDateOnly(),
      department,
      requestor: requestorName,
      requestor_email: currentUser?.email || fbAuthUser?.email || '',
      created_by_id: currentUser?.id || null,
      ownerUid: currentUser?.uid || fbAuthUser?.uid || '',
      submitted_by_role: submittedByRole || null,
      requestor_role: String(requestorRole || submittedByRole || currentUser?.role || '').trim(),
      purpose,
      current_stage: 'Department Head',
      status: 'Pending Approval',
      items: cleanItems,
      signatories: createEmptySignatories({
        requested_by: {
          name: requestorName,
          signature_data_url: signatureDataUrl,
          signed_at: nowText,
          status: 'signed',
        },
        recommending_approval: {
          name: profiles['Department Head']?.fullName || '',
        },
        inventory_checked: {
          name: profiles['Warehouse Section Head']?.fullName || '',
        },
        budget_approved: {
          name: profiles['Budget Officer']?.fullName || '',
        },
        checked_by: {
          name: profiles['Auditor']?.fullName || '',
        },
        approved_by: {
          name: profiles['General Manager']?.fullName || '',
        },
      }),
      approval_history: [
        {
          approverName: requestorName,
          role: 'Requestor',
          slotKey: 'requested_by',
          action: 'Submitted & Signed',
          remarks: 'Requisition submitted via FM-PUR-05.',
          timestamp: nowText,
          signatureDataUrl,
        },
      ],
    };

    list.unshift(newReq);
    saveRequisitions(list);
    saveCanvassPoDraft(rfControlNo, {
      poNo: suggestNextPoNo(),
      poAutoAssigned: true,
      date: newReq.date,
    });
    saveBacAbstractDraft(rfControlNo, {
      abstractNo: suggestNextAbstractNo(),
      canvassProposalNo: suggestNextCanvassProposalNo(),
      rfDate: newReq.date,
    });
    const createdNotif = addNotification(
      {
        targetRole: 'Department Head',
        title: `New Requisition ${rfControlNo}`,
        message: `${requestorName} (${department}) submitted FM-PUR-05 awaiting Department Head signature.`,
        type: 'requisition',
        ref: rfControlNo,
      },
      { skipRemote: true, stage: 'Department Head' }
    );
    const adminNotif = addNotification(
      {
        targetRole: 'Admin',
        title: `New Requisition ${rfControlNo}`,
        message: `${requestorName} (${department}) submitted ${rfControlNo} awaiting Department Head signature.`,
        type: 'requisition',
        ref: rfControlNo,
      },
      { skipRemote: true, skipEmail: true, stage: 'Department Head' }
    );
    const submitActorNotif = addNotification(
      {
        targetRole: newReq.ownerUid ? 'User' : (submittedByRole || 'Requestor'),
        targetUid: newReq.ownerUid || '',
        targetEmail: newReq.requestor_email || '',
        title: `${rfControlNo} Submitted`,
        message: `${rfControlNo} submitted on FM-PUR-05 and forwarded to Department Head for approval.`,
        type: 'signature',
        ref: rfControlNo,
      },
      {
        skipRemote: true,
        extraEmails: newReq.requestor_email ? [newReq.requestor_email] : [],
        stage: 'Department Head',
      }
    );
    const bacCanvassNotif = addNotification(
      {
        targetRole: 'BAC Canvassing',
        title: `New Requisition ${rfControlNo} (BAC Canvassing)`,
        message: `${requestorName} (${department}) submitted ${rfControlNo}. Ready for BAC Canvassing & signature anytime.`,
        type: 'requisition',
        ref: rfControlNo,
      },
      { skipRemote: true, stage: 'BAC Canvassing' }
    );
    const bacAbstractNotif = addNotification(
      {
        targetRole: 'BAC Abstract',
        title: `New Requisition ${rfControlNo} (BAC Abstract)`,
        message: `${requestorName} (${department}) submitted ${rfControlNo}. Ready for BAC Abstract review & signature anytime.`,
        type: 'requisition',
        ref: rfControlNo,
      },
      { skipRemote: true, stage: 'BAC Abstract' }
    );
    apiPost('requisitions.php', {
      action: 'create',
      requestorName,
      department,
      purpose,
      items: cleanItems,
      signatureDataUrl,
      submittedByRole,
    });
    pushServerWorkflow({
      action: 'requisition_created',
      ref: rfControlNo,
      requisition: newReq,
      notifications: [createdNotif, adminNotif, submitActorNotif, bacCanvassNotif, bacAbstractNotif],
    });
    pushCloud((sdk) =>
      Promise.all([
        sdk.saveRequisition(newReq, 'create'),
        sdk.createNotification(createdNotif),
        sdk.createNotification(adminNotif),
        sdk.createNotification(submitActorNotif),
        sdk.createNotification(bacCanvassNotif),
        sdk.createNotification(bacAbstractNotif),
      ])
    );
    return newReq;
  }

  function notifyRequestorBacSigned({ rfControlNo, signerName, signerRole, formLabel = 'BAC Form' }) {
    if (!rfControlNo) return null;
    const list = getRequisitions();
    const req = list.find((r) => String(r.rf_control_no) === String(rfControlNo));
    const displayRole = signerRole || 'BAC';
    const displayName = signerName || displayRole;
    const viewName = req && (req.status === 'Approved' || req.status === 'Completed') ? 'approved' : 'pending';
    const lowerForm = String(formLabel || '').toLowerCase();

    const dismissRoles = lowerForm.includes('abstract') || lowerForm.includes('bid')
      ? ['BAC Abstract']
      : ['BAC Canvassing', 'Canvasing', 'Canvassing', 'Canvasser'];
    const dismissTerms = lowerForm.includes('abstract') || lowerForm.includes('bid')
      ? ['new requisition', 'resubmitted']
      : ['approved by gm', 'new requisition', 'resubmitted'];
    dismissNotificationsLocallyByRef(rfControlNo, dismissTerms, dismissRoles);

    const reqNotif = addNotification(
      {
        targetRole: req?.ownerUid ? 'User' : 'Requestor',
        targetUid: req?.ownerUid || '',
        targetEmail: req?.requestor_email || '',
        title: `${rfControlNo} Signed by ${displayRole}`,
        message: `${displayName} (${displayRole}) signed ${formLabel} for ${rfControlNo}.`,
        type: 'signature',
        ref: rfControlNo,
      },
      {
        skipRemote: true,
        extraEmails: req?.requestor_email ? [req.requestor_email] : [],
        stage: formLabel,
        actions: [
          {
            label: 'View Requisition & Tracker',
            url: `/html/requestor/dashboard.html?view=${viewName}&ref=${encodeURIComponent(rfControlNo)}`,
            variant: 'primary',
          },
        ],
      }
    );

    const adminNotif = addNotification(
      {
        targetRole: 'Admin',
        title: `${rfControlNo} Signed (${displayRole})`,
        message: `${displayName} (${displayRole}) signed ${formLabel} for ${rfControlNo}.`,
        type: 'signature',
        ref: rfControlNo,
      },
      { skipRemote: true, skipEmail: true, stage: formLabel }
    );

    pushCloud((sdk) =>
      Promise.all([
        sdk.dismissNotificationsByRef?.(rfControlNo, {
          targetRoles: dismissRoles,
          titleIncludes: dismissTerms,
        }),
        sdk.createNotification(reqNotif),
        sdk.createNotification(adminNotif),
      ])
    );
    return reqNotif;
  }

  function normalizeApproverRoleKey(role) {
    const clean = String(role || '').trim();
    if (/^warehouse(?:\s+section)?\s+head$/i.test(clean)) return 'Warehouse Section Head';
    if (/^(?:internal\s+)?auditor$/i.test(clean)) return 'Auditor';
    return clean;
  }

  function getApproverRoleAliases(roleKey) {
    const canonical = normalizeApproverRoleKey(roleKey);
    if (canonical === 'Warehouse Section Head') return ['Warehouse Section Head', 'Warehouse Head'];
    if (canonical === 'Auditor') return ['Auditor', 'Internal Auditor'];
    return canonical ? [canonical] : [];
  }

  function resolveApproverActorName(roleKey, profile) {
    const canonical = normalizeApproverRoleKey(roleKey);
    const sigState = getCurrentUserSignatureState(canonical);
    const sessionUser = resolveSessionUserObj();
    return (
      String(sigState?.fullName || sessionUser?.full_name || sessionUser?.name || profile?.fullName || canonical).trim() ||
      canonical
    );
  }

  function approveAndSignRequisition({ reqId, roleKey, signatureDataUrl, remarks, updatedItems }) {
    const list = getRequisitions();
    const req = list.find((r) => Number(r.id) === Number(reqId));
    if (!req) return null;

    const canonicalRole = normalizeApproverRoleKey(roleKey);
    if (req.status !== 'Pending Approval') return null;
    if (normalizeApproverRoleKey(req.current_stage) !== canonicalRole) return null;

    const profile = getProfile(canonicalRole);
    const actorName = resolveApproverActorName(canonicalRole, profile);
    const roleAliases = getApproverRoleAliases(canonicalRole);
    const slotKey = ROLE_TO_SLOT[canonicalRole];
    const nowText = formatNow();
    const isFinal = canonicalRole === 'General Manager';
    const nextStageIdx = STAGE_FLOW.indexOf(canonicalRole) + 1;
    const nextStage = STAGE_FLOW[nextStageIdx] || 'BAC Canvassing';

    if (Array.isArray(updatedItems) && updatedItems.length === req.items.length) {
      req.items = req.items.map((item, idx) =>
        Object.assign({}, item, {
          warehouse_inventory: updatedItems[idx].warehouse_inventory ?? item.warehouse_inventory,
          balance_for_purchase: updatedItems[idx].balance_for_purchase ?? item.balance_for_purchase,
          remarks: updatedItems[idx].remarks ?? item.remarks,
        })
      );
    }

    if (!req.signatories) req.signatories = createEmptySignatories();
    if (slotKey && req.signatories[slotKey]) {
      req.signatories[slotKey] = Object.assign({}, req.signatories[slotKey], {
        name: actorName,
        signature_data_url: signatureDataUrl,
        signed_at: nowText,
        status: 'signed',
      });
    }

    req.approval_history = req.approval_history || [];
    req.approval_history.push({
      approverName: actorName,
      role: canonicalRole,
      slotKey,
      action: isFinal ? 'Final Approved' : 'Approved',
      remarks:
        (remarks || '').trim() ||
        (isFinal ? 'Final internal approval granted.' : `Signed and forwarded to ${nextStage}.`),
      timestamp: nowText,
      signatureDataUrl,
    });

    req.current_stage = nextStage;
    if (isFinal) {
      req.status = 'Approved';
    }

    saveRequisitions(list);
    const handledTitleTerms = ['new requisition', 'resubmitted requisition', 'signed ('];
    dismissNotificationsLocallyByRef(req.rf_control_no, handledTitleTerms, roleAliases);

    const displayNextStage = nextStage === 'Warehouse Section Head' ? 'Warehouse Head' : nextStage;
    const displayActorRole = canonicalRole === 'Warehouse Section Head' ? 'Warehouse Head' : canonicalRole;
    const actorUid = global.LeyecoFirebaseSDK?.getAuthUser?.()?.uid || '';
    const notifStage = addNotification(
      {
        targetRole: nextStage,
        title: isFinal ? `${req.rf_control_no} Approved by GM` : `${req.rf_control_no} Signed (${displayActorRole})`,
        message: isFinal
          ? `${actorName} signed Final Approval for ${req.rf_control_no}. Ready for BAC Canvassing.`
          : `${actorName} (${displayActorRole}) signed ${req.rf_control_no}. Forwarded to ${displayNextStage}.`,
        type: 'signature',
        ref: req.rf_control_no,
      },
      { skipRemote: true, stage: displayNextStage }
    );
    const actorEmail = String(resolveSessionUserObj()?.email || '').trim().toLowerCase();
    const notifReq = addNotification(
      {
        targetRole: req.ownerUid ? 'User' : 'Requestor',
        targetUid: req.ownerUid || '',
        targetEmail: req.requestor_email || '',
        title: isFinal ? `${req.rf_control_no} Ready for BAC` : `${req.rf_control_no} Signed by ${displayActorRole}`,
        message: isFinal
          ? `Your requisition ${req.rf_control_no} received General Manager final signature.`
          : `Your requisition ${req.rf_control_no} was approved by ${actorName} (${displayActorRole}) and forwarded to ${displayNextStage}.`,
        type: 'signature',
        ref: req.rf_control_no,
      },
      {
        skipRemote: true,
        extraEmails: req.requestor_email ? [req.requestor_email] : [],
        stage: displayNextStage,
      }
    );
    const notifActor = addNotification(
      {
        targetRole: actorUid ? 'User' : canonicalRole,
        targetUid: actorUid,
        targetEmail: actorEmail,
        title: isFinal ? `${req.rf_control_no} Final Approved` : `${req.rf_control_no} Signed & Forwarded`,
        message: `${req.rf_control_no} signed on FM-PUR-05 and forwarded to ${displayNextStage}! Your signature now appears above your name on the form.`,
        type: 'signature',
        ref: req.rf_control_no,
      },
      { skipRemote: true, stage: displayNextStage }
    );
    const notifAdmin = addNotification(
      {
        targetRole: 'Admin',
        title: isFinal ? `${req.rf_control_no} Approved by GM` : `${req.rf_control_no} Signed (${displayActorRole})`,
        message: isFinal
          ? `${actorName} signed Final Approval for ${req.rf_control_no}. Ready for BAC Canvassing.`
          : `${actorName} (${displayActorRole}) signed ${req.rf_control_no}. Forwarded to ${displayNextStage}.`,
        type: 'requisition',
        ref: req.rf_control_no,
      },
      { skipRemote: true, skipEmail: true, stage: displayNextStage }
    );
    apiPost('requisitions.php', {
      action: 'approve',
      reqId: req.id,
      controlNo: req.rf_control_no,
      roleKey: canonicalRole,
      signatureDataUrl,
      remarks,
      updatedItems,
    });
    pushServerWorkflow({
      action: 'requisition_approved',
      ref: req.rf_control_no,
      requisition: req,
      notifications: [notifStage, notifReq, notifActor, notifAdmin],
    });
    pushCloud((sdk) =>
      Promise.all([
        sdk.saveRequisition(req, 'approve'),
        sdk.dismissNotificationsByRef?.(req.rf_control_no, {
          targetRoles: roleAliases,
          titleIncludes: handledTitleTerms,
        }),
        sdk.createNotification(notifStage),
        sdk.createNotification(notifReq),
        sdk.createNotification(notifActor),
        sdk.createNotification(notifAdmin),
      ])
    );
    return req;
  }

  function disapproveRequisition({ reqId, roleKey, remarks }) {
    const list = getRequisitions();
    const req = list.find((r) => Number(r.id) === Number(reqId));
    if (!req) return null;

    const canonicalRole = normalizeApproverRoleKey(roleKey);
    if (req.status !== 'Pending Approval') return null;
    if (normalizeApproverRoleKey(req.current_stage) !== canonicalRole) return null;

    const profile = getProfile(canonicalRole);
    const actorName = resolveApproverActorName(canonicalRole, profile);
    const roleAliases = getApproverRoleAliases(canonicalRole);
    const slotKey = ROLE_TO_SLOT[canonicalRole];
    const nowText = formatNow();

    if (!req.signatories) req.signatories = createEmptySignatories();
    if (slotKey && req.signatories[slotKey]) {
      req.signatories[slotKey] = Object.assign({}, req.signatories[slotKey], {
        name: actorName,
        signature_data_url: null,
        signed_at: nowText,
        status: 'disapproved',
      });
    }

    req.approval_history = req.approval_history || [];
    req.approval_history.push({
      approverName: actorName,
      role: canonicalRole,
      slotKey,
      action: 'Disapproved & Returned',
      remarks: (remarks || '').trim(),
      timestamp: nowText,
      signatureDataUrl: null,
    });

    req.status = 'Returned';
    req.current_stage = 'Returned to Requestor';

    saveRequisitions(list);
    const handledTitleTerms = ['new requisition', 'resubmitted requisition', 'signed ('];
    dismissNotificationsLocallyByRef(req.rf_control_no, handledTitleTerms, roleAliases);

    const displayActorRole = canonicalRole === 'Warehouse Section Head' ? 'Warehouse Head' : canonicalRole;
    const actorUid = global.LeyecoFirebaseSDK?.getAuthUser?.()?.uid || '';
    const actorEmail = String(resolveSessionUserObj()?.email || '').trim().toLowerCase();
    const retNotif = addNotification(
      {
        targetRole: req.ownerUid ? 'User' : 'Requestor',
        targetUid: req.ownerUid || '',
        targetEmail: req.requestor_email || '',
        title: `${req.rf_control_no} Disapproved / Returned`,
        message: `${actorName} (${displayActorRole}) returned ${req.rf_control_no}${remarks ? `: ${remarks}` : '.'}`,
        type: 'warning',
        ref: req.rf_control_no,
      },
      {
        skipRemote: true,
        extraEmails: req.requestor_email ? [req.requestor_email] : [],
        stage: 'Returned to Requestor',
      }
    );
    const retActorNotif = addNotification(
      {
        targetRole: actorUid ? 'User' : canonicalRole,
        targetUid: actorUid,
        targetEmail: actorEmail,
        title: `${req.rf_control_no} Returned to Requestor`,
        message: `${req.rf_control_no} disapproved and returned to Requestor${remarks ? `: ${remarks}` : '.'}`,
        type: 'warning',
        ref: req.rf_control_no,
      },
      { skipRemote: true, stage: 'Returned to Requestor' }
    );
    const retAdminNotif = addNotification(
      {
        targetRole: 'Admin',
        title: `${req.rf_control_no} Returned (${displayActorRole})`,
        message: `${actorName} (${displayActorRole}) returned ${req.rf_control_no} to Requestor${remarks ? `: ${remarks}` : '.'}`,
        type: 'warning',
        ref: req.rf_control_no,
      },
      { skipRemote: true, skipEmail: true, stage: 'Returned to Requestor' }
    );
    apiPost('requisitions.php', {
      action: 'disapprove',
      reqId: req.id,
      controlNo: req.rf_control_no,
      roleKey: canonicalRole,
      remarks,
    });
    pushServerWorkflow({
      action: 'requisition_returned',
      ref: req.rf_control_no,
      requisition: req,
      notifications: [retNotif, retActorNotif, retAdminNotif],
    });
    pushCloud((sdk) =>
      Promise.all([
        sdk.saveRequisition(req, 'disapprove'),
        sdk.dismissNotificationsByRef?.(req.rf_control_no, {
          targetRoles: roleAliases,
          titleIncludes: handledTitleTerms,
        }),
        sdk.createNotification(retNotif),
        sdk.createNotification(retActorNotif),
        sdk.createNotification(retAdminNotif),
      ])
    );
    return req;
  }

  function resubmitRequisition({ reqId, requestorName, requestorRole = '', department, purpose, items, signatureDataUrl }) {
    const list = getRequisitions();
    const req = list.find((r) => Number(r.id) === Number(reqId));
    if (!req) return null;
    if (!['Returned', 'Disapproved'].includes(req.status)) return null;

    const nowText = formatNow();
    const profiles = getProfiles();
    const cleanItems = (items || []).map((item) => ({
      qty: Number(item.qty || 1),
      unit: (item.unit || '').trim(),
      description: (item.description || item.desc || '').trim(),
      est_unit_cost: Number(item.est_unit_cost ?? item.cost ?? 0),
      warehouse_inventory: '',
      balance_for_purchase: '',
      remarks: (item.remarks || '').trim(),
    }));

    req.date = formatDateOnly();
    req.requestor = requestorName || req.requestor;
    if (requestorRole) req.requestor_role = requestorRole;
    req.department = department || req.department;
    req.purpose = purpose;
    req.items = cleanItems;
    req.current_stage = 'Department Head';
    req.status = 'Pending Approval';
    req.signatories = createEmptySignatories({
      requested_by: {
        name: req.requestor,
        signature_data_url: signatureDataUrl,
        signed_at: nowText,
        status: 'signed',
      },
      recommending_approval: {
        name: profiles['Department Head']?.fullName || '',
      },
      inventory_checked: {
        name: profiles['Warehouse Section Head']?.fullName || '',
      },
      budget_approved: {
        name: profiles['Budget Officer']?.fullName || '',
      },
      checked_by: {
        name: profiles['Auditor']?.fullName || '',
      },
      approved_by: {
        name: profiles['General Manager']?.fullName || '',
      },
    });

    req.approval_history = req.approval_history || [];
    req.approval_history.push({
      approverName: req.requestor,
      role: 'Requestor',
      slotKey: 'requested_by',
      action: 'Revised & Resubmitted',
      remarks: 'Updated items/purpose and re-signed FM-PUR-05 for Department Head review.',
      timestamp: nowText,
      signatureDataUrl,
    });

    saveRequisitions(list);
    dismissNotificationsLocallyByRef(req.rf_control_no, ['returned', 'disapproved']);
    const resubNotif = addNotification(
      {
        targetRole: 'Department Head',
        title: `Resubmitted Requisition ${req.rf_control_no}`,
        message: `${req.requestor} (${req.department}) revised and resubmitted ${req.rf_control_no} for Department Head approval.`,
        type: 'requisition',
        ref: req.rf_control_no,
      },
      { skipRemote: true }
    );
    const resubAdminNotif = addNotification(
      {
        targetRole: 'Admin',
        title: `Resubmitted Requisition ${req.rf_control_no}`,
        message: `${req.requestor} (${req.department}) revised and resubmitted ${req.rf_control_no}.`,
        type: 'requisition',
        ref: req.rf_control_no,
      },
      { skipRemote: true, skipEmail: true, stage: 'Department Head' }
    );
    apiPost('requisitions.php', {
      action: 'resubmit',
      reqId: req.id,
      controlNo: req.rf_control_no,
      requestorName: req.requestor,
      department: req.department,
      purpose,
      items: cleanItems,
      signatureDataUrl,
    });
    pushServerWorkflow({
      action: 'requisition_resubmitted',
      ref: req.rf_control_no,
      requisition: req,
      notifications: [resubNotif, resubAdminNotif],
    });
    pushCloud((sdk) =>
      Promise.all([
        sdk.saveRequisition(req, 'resubmit'),
        sdk.createNotification(resubNotif),
        sdk.createNotification(resubAdminNotif),
        typeof sdk.dismissNotificationsByRef === 'function'
          ? sdk.dismissNotificationsByRef(req.rf_control_no, {
              ownTargetOnly: true,
              targetRole: 'Requestor',
              titleIncludes: ['returned', 'disapproved'],
            })
          : Promise.resolve(),
      ])
    );
    return req;
  }

  function cancelRequisition({ reqId, remarks = 'Withdrawn / cancelled by requestor.' }) {
    const list = getRequisitions();
    const req = list.find((r) => Number(r.id) === Number(reqId));
    if (!req) return null;
    if (['Cancelled', 'Completed', 'Approved'].includes(req.status)) return null;

    const nowText = formatNow();
    req.status = 'Cancelled';
    req.current_stage = 'Cancelled';
    req.approval_history = req.approval_history || [];
    req.approval_history.push({
      approverName: req.requestor,
      role: 'Requestor',
      slotKey: null,
      action: 'Cancelled / Withdrawn',
      remarks: (remarks || '').trim() || 'Withdrawn / cancelled by requestor.',
      timestamp: nowText,
      signatureDataUrl: null,
    });

    saveRequisitions(list);
    dismissNotificationsLocallyByRef(req.rf_control_no, [
      'new requisition',
      'resubmitted requisition',
      'submitted',
      'returned',
      'disapproved',
    ]);
    const cancelAdminNotif = addNotification(
      {
        targetRole: 'Admin',
        title: `Requisition ${req.rf_control_no} Cancelled`,
        message: `${req.requestor} cancelled requisition ${req.rf_control_no}.`,
        type: 'warning',
        ref: req.rf_control_no,
      },
      { skipRemote: true, skipEmail: true, stage: 'Cancelled' }
    );
    apiPost('requisitions.php', {
      action: 'cancel',
      reqId: req.id,
      controlNo: req.rf_control_no,
      remarks: (remarks || '').trim(),
    });
    pushServerWorkflow({
      action: 'requisition_cancelled',
      ref: req.rf_control_no,
      requisition: req,
      notifications: [cancelAdminNotif],
    });
    pushCloud((sdk) =>
      Promise.all([
        sdk.saveRequisition(req, 'cancel'),
        sdk.createNotification(cancelAdminNotif),
        typeof sdk.dismissNotificationsByRef === 'function'
          ? sdk.dismissNotificationsByRef(req.rf_control_no, {
              ownCreatedOnly: true,
              ownTargetOnly: true,
              titleIncludes: ['new requisition', 'resubmitted requisition', 'submitted', 'returned', 'disapproved'],
            })
          : Promise.resolve(),
      ])
    );
    return req;
  }

  /* --------------------------------------------------------------------------
   * Change Requests & Signature Audit History
   * ----------------------------------------------------------------------- */
  function getChangeRequests() {
    return readJson(STORAGE_KEYS.CHANGE_REQUESTS, defaultChangeRequests);
  }

  function submitChangeRequest({ roleKey, approverName, department, proposedName, reason, proposedSignature }) {
    const profile = getProfile(roleKey);
    const userState = getCurrentUserSignatureState(roleKey);
    const cur = resolveSessionUserObj();
    const ownerEmail = String(cur?.email || userState.email || profile.email || '').trim().toLowerCase();
    const isSharedRequestorSlot = ['requestor', 'requester'].includes(String(roleKey || '').trim().toLowerCase());
    const currentSignature =
      userState.specimenSignature ||
      (!isSharedRequestorSlot ? profile.specimenSignature : null) ||
      null;
    const list = getChangeRequests();
    const request = {
      id: Date.now(),
      ownerUid: cur?.uid || undefined,
      roleKey,
      email: ownerEmail,
      ownerEmail,
      approverName: approverName || userState.fullName || profile.fullName,
      role: userState.role || profile.role || roleKey,
      department: department || userState.department || profile.department,
      currentSignature,
      proposedName: (proposedName || '').trim(),
      proposedSignature,
      reason: reason.trim(),
      status: 'pending',
      submittedAt: formatNow(),
      reviewedAt: null,
    };
    list.unshift(request);
    writeJson(STORAGE_KEYS.CHANGE_REQUESTS, list);
    const sigNotif = addNotification(
      {
        targetRole: 'Admin',
        title: 'Signature Change Request',
        message: `${request.approverName} (${String(request.role || '').replace(/\bWarehouse Section Head\b/gi, 'Warehouse Head')}) requested a signature/name update.`,
        type: 'signature',
        ref: String(request.id),
      },
      { skipRemote: true, skipEmail: true }
    );
    apiPost('signatures.php', {
      action: 'submit_change',
      roleKey,
      approverName: request.approverName,
      department: request.department,
      proposedName: request.proposedName,
      reason: request.reason,
      proposedSignature,
    });
    pushServerWorkflow({
      action: 'signature_change_requested',
      ref: String(request.id),
      changeRequest: request,
      notifications: [sigNotif],
    });
    pushCloud((sdk) =>
      Promise.all([
        sdk.createSignatureChangeRequest(request),
        sdk.createNotification(sigNotif),
      ])
    );
    try {
      global.dispatchEvent(new CustomEvent('leyeco:signature-updated'));
    } catch (_e) {
      // ignore
    }
    return request;
  }

  function reviewChangeRequest(requestId, decision) {
    const list = getChangeRequests();
    const idx = list.findIndex((r) => String(r.id) === String(requestId));
    if (idx === -1) return null;

    const req = list[idx];
    const profile = getProfile(req.roleKey);
    const userMap = getUserSignatures();
    const matchedByUid = req.ownerUid
      ? Object.values(userMap).find((u) => u && u.uid && String(u.uid) === String(req.ownerUid))
      : null;
    const reqEmail = String(req.ownerEmail || req.email || matchedByUid?.email || '').trim().toLowerCase();

    req.status = decision === 'approve' ? 'approved' : 'rejected';
    req.reviewedAt = formatNow();
    req.reviewedVia = 'dashboard';
    req.needsCloudSync = false;
    if (reqEmail) {
      req.email = reqEmail;
      req.ownerEmail = reqEmail;
    }
    const prevSig =
      req.currentSignature ||
      (reqEmail && userMap[reqEmail]?.specimenSignature) ||
      matchedByUid?.specimenSignature ||
      profile?.specimenSignature ||
      null;
    if (!req.currentSignature && prevSig) {
      req.currentSignature = prevSig;
    }
    writeJson(STORAGE_KEYS.CHANGE_REQUESTS, list);

    let updatedProfile = null;
    let updatedUserSigRecord = null;
    let newHistEntry = null;
    if (decision === 'approve') {
      const history = getSigHistory();

      history.forEach((h) => {
        if (!h || h.status !== 'Active') return;
        const hEmail = String(h.ownerEmail || h.email || '').trim().toLowerCase();
        const sameUid = Boolean(req.ownerUid && h.ownerUid && String(h.ownerUid) === String(req.ownerUid));
        const sameEmail = Boolean(reqEmail && hEmail && hEmail === reqEmail);
        const sameRole = Boolean(!sameUid && !hEmail && h.roleKey === req.roleKey);
        if (sameUid || sameEmail || sameRole) {
          h.status = 'Archived';
        }
      });

      const nextName = req.proposedName ? req.proposedName : (req.approverName || profile.fullName);
      if (reqEmail || req.ownerUid) {
        updatedUserSigRecord = {
          uid: req.ownerUid || (reqEmail && userMap[reqEmail]?.uid) || matchedByUid?.uid || '',
          email: reqEmail || matchedByUid?.email || '',
          fullName: nextName,
          role: req.role || profile.role,
          roleKey: req.roleKey || req.role || profile.role,
          department: req.department || profile.department,
          previousSignature: prevSig || null,
          specimenSignature: req.proposedSignature,
          registeredAt: (reqEmail && userMap[reqEmail]?.registeredAt) || matchedByUid?.registeredAt || formatNow(),
          updatedAt: formatNow(),
        };
        if (reqEmail) {
          userMap[reqEmail] = updatedUserSigRecord;
          saveUserSignatures(userMap);
        }
      }

      const roleKeyLower = String(req.roleKey || '').trim().toLowerCase();
      const isSharedRequestorSlot = roleKeyLower === 'requestor' || roleKeyLower === 'requester';
      const profEmail = String(profile.email || '').trim().toLowerCase();
      if (!isSharedRequestorSlot && (!profEmail || !reqEmail || profEmail === reqEmail || profile.simulateFirstLogin)) {
        updatedProfile = saveProfile(
          req.roleKey,
          {
            fullName: nextName,
            email: reqEmail || profile.email || '',
            nameOverridden: Boolean(req.proposedName),
            specimenSignature: req.proposedSignature,
            registeredAt: formatNow(),
            simulateFirstLogin: false,
          },
          { skipRemote: true }
        );
      }

      newHistEntry = {
        id: Date.now() + 1,
        ownerUid: req.ownerUid || undefined,
        email: reqEmail || undefined,
        ownerEmail: reqEmail || undefined,
        roleKey: req.roleKey,
        approverName: nextName,
        role: req.role || profile.role,
        department: req.department || profile.department,
        previousSignature: prevSig || null,
        signatureDataUrl: req.proposedSignature,
        status: 'Active',
        reason: `Admin Approved Change Request: ${req.reason}`,
        timestamp: formatNow(),
      };
      history.unshift(newHistEntry);
      writeJson(STORAGE_KEYS.SIG_HISTORY, history);
    }

    dismissNotificationsLocallyByRef(String(req.id), ['signature change']);

    const revNotif = addNotification(
      {
        targetRole: req.ownerUid ? 'User' : req.roleKey,
        targetUid: req.ownerUid || '',
        targetEmail: reqEmail || '',
        title: `Signature Request ${decision === 'approve' ? 'Approved' : 'Rejected'}`,
        message:
          decision === 'approve'
            ? `Administrator approved your signature change request. Your new signature is now active.`
            : `Administrator rejected your signature change request. Your previous signature remains active.`,
        type: decision === 'approve' ? 'signature' : 'warning',
        ref: String(req.id),
      },
      { skipRemote: true, skipEmail: true }
    );

    apiPost('signatures.php', {
      action: 'review_change',
      requestId,
      decision,
    });

    pushServerWorkflow({
      action: 'signature_change_reviewed',
      ref: String(req.id),
      changeRequest: req,
      profileKey: updatedProfile ? req.roleKey : '',
      profile: updatedProfile || null,
      userSignature: updatedUserSigRecord || null,
      sigHistoryEntry: newHistEntry || null,
      notifications: [revNotif],
    });

    pushCloud((sdk) => {
      const tasks = [
        sdk.reviewSignatureChangeRequest(req.id, req.status, req.reviewedAt),
        sdk.createNotification(revNotif),
      ];
      if (typeof sdk.dismissNotificationsByRef === 'function') {
        tasks.push(
          sdk.dismissNotificationsByRef(String(req.id), {
            targetRole: 'Admin',
            titleIncludes: 'signature change',
          })
        );
      }
      if (updatedProfile) {
        tasks.push(sdk.upsertApproverProfile(req.roleKey, Object.assign({ __actorRole: 'Admin' }, updatedProfile)));
      }
      if (updatedUserSigRecord && (req.ownerUid || updatedUserSigRecord.uid)) {
        tasks.push(
          sdk.saveUserSignature(updatedUserSigRecord, {
            targetUid: req.ownerUid || updatedUserSigRecord.uid,
          })
        );
      }
      if (newHistEntry) {
        if (typeof sdk.archiveUserSignatureHistory === 'function') {
          tasks.push(
            sdk.archiveUserSignatureHistory({
              ownerUid: req.ownerUid || updatedUserSigRecord?.uid || '',
              roleKey: req.roleKey,
              keepNumericId: newHistEntry.id,
            })
          );
        }
        tasks.push(sdk.createSignatureHistory(newHistEntry));
      }
      return Promise.all(tasks);
    });

    try {
      global.dispatchEvent(new CustomEvent('leyeco:signature-updated'));
    } catch (_e) {
      // ignore
    }

    return req;
  }

  function getSigHistory() {
    return readJson(STORAGE_KEYS.SIG_HISTORY, defaultSigHistory);
  }

  /* --------------------------------------------------------------------------
   * Notifications (`leyeco_notifications_v1`)
   * ----------------------------------------------------------------------- */
  function defaultNotifications() {
    return [];
  }

  function readSessionNotifIdentity() {
    try {
      const raw = global.localStorage?.getItem?.(STORAGE_KEYS.CURRENT_USER);
      const u = raw ? JSON.parse(raw) : null;
      const uid = String(u?.uid || global.LeyecoFirebaseSDK?.getAuthUser?.()?.uid || '').trim();
      const email = String(u?.email || global.LeyecoFirebaseSDK?.getAuthUser?.()?.email || '').trim().toLowerCase();
      const role = String(u?.role || '').trim().toLowerCase();
      const secondaryRole = String(u?.secondary_role || '').trim().toLowerCase();
      const ownerKey = email || uid || '';
      return { uid, email, role, secondaryRole, ownerKey };
    } catch (_e) {
      return { uid: '', email: '', role: '', secondaryRole: '', ownerKey: '' };
    }
  }

  function isNotificationOwnedBySession(notification, owner = readSessionNotifIdentity()) {
    if (!notification) return false;
    const nUid = String(notification.targetUid || '').trim();
    const nEmail = String(notification.targetEmail || '').trim().toLowerCase();
    const nRef = String(notification.ref || '').trim().toLowerCase();
    const nRole = String(notification.targetRole || 'All').trim().toLowerCase();
    const nTitle = String(notification.title || '').trim().toLowerCase();

    if (nUid) {
      if (owner.uid && nUid === owner.uid) return true;
      if (owner.email && (nEmail === owner.email || nRef === owner.email)) return true;
      return false;
    }
    if (nEmail) {
      return Boolean(owner.email && nEmail === owner.email);
    }
    if (nRole === 'user' || nTitle.includes('account activated') || nTitle.includes('account approved')) {
      return Boolean(owner.email && nRef && nRef === owner.email);
    }
    if (nRole === 'admin') {
      return owner.role === 'admin' || owner.role === 'super_admin' || owner.secondaryRole === 'admin';
    }
    return true;
  }

  let notifSeqCounter = 0;
  function nextMonotonicNotifId() {
    const now = Date.now();
    notifSeqCounter = now > notifSeqCounter ? now : notifSeqCounter + 1;
    return notifSeqCounter;
  }

  function ensureScopedNotificationCache() {
    const owner = readSessionNotifIdentity();
    if (!owner.ownerKey || !global.localStorage) return owner;
    try {
      const prevOwner = global.localStorage.getItem('leyeco_notifications_owner_v1') || '';
      if (prevOwner && prevOwner !== owner.ownerKey) {
        global.localStorage.removeItem(STORAGE_KEYS.NOTIFICATIONS);
      }
      if (prevOwner !== owner.ownerKey) {
        global.localStorage.setItem('leyeco_notifications_owner_v1', owner.ownerKey);
      }
    } catch (_e) {
      // ignore storage errors
    }
    return owner;
  }

  function addNotification(
    { targetRole = 'All', targetUid = '', targetEmail = '', title, message, type = 'info', ref = '' },
    options = {}
  ) {
    ensureScopedNotificationCache();
    const list = readJson(STORAGE_KEYS.NOTIFICATIONS, defaultNotifications);
    const entry = {
      id: nextMonotonicNotifId(),
      targetRole,
      targetUid: String(targetUid || ''),
      targetEmail: String(targetEmail || '').trim().toLowerCase(),
      title,
      message,
      type,
      ref,
      timestamp: formatNow(),
      read: false,
    };
    list.unshift(entry);
    writeJson(STORAGE_KEYS.NOTIFICATIONS, list.slice(0, 50));
    global.LeyecoUserPopover?.refreshNotifications?.();
    if (!options.skipEmail && global.LeyecoUserPopover?.sendEmailNotification) {
      global.LeyecoUserPopover.sendEmailNotification({
        targetRoles: [targetRole],
        to: options.extraEmails || [],
        title,
        message,
        ref,
        stage: options.stage || targetRole,
        actions: options.actions || null,
      });
    }
    if (!options.skipRemote) {
      apiPost('notifications.php', { action: 'add', targetRole, title, message, type, ref });
      pushServerWorkflow({
        action: 'notification_added',
        ref: ref || '',
        notifications: [entry],
      });
      pushCloud((sdk) => sdk.createNotification(entry));
    }
    return entry;
  }

  function matchesRoleFilter(notification, roleFilter) {
    const owner = readSessionNotifIdentity();
    if (!isNotificationOwnedBySession(notification, owner)) return false;

    const t = String(notification.targetRole || 'All').toLowerCase();
    const nUid = String(notification.targetUid || '').trim();
    const nEmail = String(notification.targetEmail || '').trim().toLowerCase();
    const nRef = String(notification.ref || '').trim().toLowerCase();

    // Direct owner notifications always pass once ownership verified above
    if (
      (owner.uid && nUid && nUid === owner.uid) ||
      (owner.email && (nEmail === owner.email || (t === 'user' && nRef === owner.email)))
    ) {
      return true;
    }

    if (!roleFilter) return true;
    const norm = String(roleFilter).toLowerCase();
    const matchesSingleRole = (rNorm) => {
      if (!rNorm) return false;
      if (t === 'all') return true;
      if (t === rNorm) return true;
      const isBacRoleStr = (s) => s.includes('bac') || s.includes('canvas');
      if (isBacRoleStr(rNorm) && isBacRoleStr(t)) return true;
      if (
        (rNorm === 'warehouse section head' || rNorm === 'warehouse head') &&
        (t === 'warehouse section head' || t === 'warehouse head')
      ) {
        return true;
      }
      if (
        (rNorm === 'auditor' || rNorm === 'internal auditor') &&
        (t === 'auditor' || t === 'internal auditor')
      ) {
        return true;
      }
      return false;
    };
    return matchesSingleRole(norm) || matchesSingleRole(owner.secondaryRole);
  }

  function getNotifications(roleFilter = null) {
    ensureScopedNotificationCache();
    const list = readJson(STORAGE_KEYS.NOTIFICATIONS, defaultNotifications);
    return list.filter((n) => matchesRoleFilter(n, roleFilter));
  }

  function markNotificationRead(id) {
    const list = readJson(STORAGE_KEYS.NOTIFICATIONS, defaultNotifications);
    const hit = list.find((n) => Number(n.id) === Number(id));
    if (hit) {
      hit.read = true;
      if (!hit.readAt) hit.readAt = formatNow();
      writeJson(STORAGE_KEYS.NOTIFICATIONS, list);
      apiPost('notifications.php', { action: 'mark_read', id: Number(id) });
      pushCloud((sdk) => sdk.markNotificationRead(Number(id), hit.readAt));
    }
    return list;
  }

  function markAllNotificationsRead(roleFilter = null) {
    const list = readJson(STORAGE_KEYS.NOTIFICATIONS, defaultNotifications);
    const nowText = formatNow();
    const updatedIds = [];
    list.forEach((n) => {
      if (matchesRoleFilter(n, roleFilter) && !n.read) {
        n.read = true;
        n.readAt = nowText;
        updatedIds.push(Number(n.id));
      }
    });
    writeJson(STORAGE_KEYS.NOTIFICATIONS, list);
    apiPost('notifications.php', { action: 'mark_all_read', roleFilter });
    if (updatedIds.length) {
      pushCloud((sdk) => Promise.all(updatedIds.map((nid) => sdk.markNotificationRead(nid, nowText))));
    }
    return list;
  }

  function clearReadNotifications(roleFilter = null) {
    const list = readJson(STORAGE_KEYS.NOTIFICATIONS, defaultNotifications);
    const removedIds = [];
    const filtered = list.filter((n) => {
      if (!n.read) return true;
      const shouldRemove = matchesRoleFilter(n, roleFilter);
      if (shouldRemove) removedIds.push(Number(n.id));
      return !shouldRemove;
    });
    writeJson(STORAGE_KEYS.NOTIFICATIONS, filtered);
    apiPost('notifications.php', { action: 'clear_read', roleFilter });
    if (removedIds.length) {
      pushCloud((sdk) => Promise.all(removedIds.map((nid) => sdk.deleteNotification(nid))));
    }
    return filtered;
  }

  function deleteNotificationById(notifId) {
    const idNum = Number(notifId);
    if (!Number.isFinite(idNum)) return [];
    const list = readJson(STORAGE_KEYS.NOTIFICATIONS, defaultNotifications);
    const filtered = list.filter((n) => Number(n.id) !== idNum);
    writeJson(STORAGE_KEYS.NOTIFICATIONS, filtered);
    pushCloud((sdk) => sdk.deleteNotification(idNum));
    return filtered;
  }

  function dismissNotificationsLocallyByRef(ref, titleTerms = [], targetRoles = []) {
    const cleanRef = String(ref || '').trim().toLowerCase();
    if (!cleanRef) return;
    const terms = (Array.isArray(titleTerms) ? titleTerms : [titleTerms])
      .map((s) => String(s || '').trim().toLowerCase())
      .filter(Boolean);
    const roles = (Array.isArray(targetRoles) ? targetRoles : [targetRoles])
      .map((r) => String(r || '').trim().toLowerCase())
      .filter(Boolean);
    const list = readJson(STORAGE_KEYS.NOTIFICATIONS, defaultNotifications);
    const filtered = list.filter((n) => {
      if (!n) return false;
      const nRef = String(n.ref || '').trim().toLowerCase();
      if (nRef !== cleanRef) return true;
      if (roles.length) {
        const nRole = String(n.targetRole || '').trim().toLowerCase();
        if (!roles.includes(nRole)) return true;
      }
      if (!terms.length) return false;
      const titleLower = String(n.title || '').toLowerCase();
      return !terms.some((term) => titleLower.includes(term));
    });
    if (filtered.length !== list.length) {
      writeJson(STORAGE_KEYS.NOTIFICATIONS, filtered);
      global.LeyecoUserPopover?.refreshNotifications?.();
    }
  }

  /* --------------------------------------------------------------------------
   * BAC Canvassing & Abstract of Canvass (AOC) (`leyeco_aocs_v1`)
   * ----------------------------------------------------------------------- */
  function defaultAocs() {
    return [];
  }

  function normalizeAocRecord(aoc) {
    if (!aoc) return aoc;
    if (!Array.isArray(aoc.suppliers)) aoc.suppliers = [];
    const knownNames = new Set(aoc.suppliers.map((s) => (s.name || '').toLowerCase()));
    (aoc.quotations || []).forEach((q, idx) => {
      const sName = (q.supplier || '').trim();
      if (sName && !knownNames.has(sName.toLowerCase())) {
        knownNames.add(sName.toLowerCase());
        aoc.suppliers.push({
          id: 4100 + idx,
          name: sName,
          contact: q.contact || 'Verified LEYECO Vendor',
          terms: q.terms || 'Net 30',
        });
      }
    });
    if (aoc.status === 'AOC Finalized (Ready for PO)') {
      aoc.status = 'Finalized / Ready for Procurement (PO)';
    }
    aoc.signatures = (aoc.signatures || []).map((sig, i) => {
      const slotDef = BAC_COMMITTEE_SLOTS[i] || {};
      return Object.assign(
        {
          roleKey: sig.roleKey || slotDef.key || sig.role || 'BAC Member',
          slotRole: sig.slotRole || slotDef.label || sig.role || 'BAC Member',
          signerName: sig.signerName || slotDef.defaultName || 'BAC Member',
          signatureDataUrl: sig.signatureDataUrl || null,
        },
        sig
      );
    });
    if (!Array.isArray(aoc.history)) aoc.history = [];
    return aoc;
  }

  function getAocs() {
    const raw = readJson(STORAGE_KEYS.AOCS, defaultAocs);
    return raw.map(normalizeAocRecord);
  }

  function saveAocs(list) {
    writeJson(STORAGE_KEYS.AOCS, list);
  }

  function ensureAocForReq(reqNo) {
    const aocs = getAocs();
    let existing = aocs.find((a) => a.reqNo === reqNo);
    if (existing) return existing;

    const req = getRequisitions().find((r) => r.rf_control_no === reqNo);
    existing = {
      reqNo,
      reqId: req ? req.id : Date.now(),
      department: req ? req.department : 'Engineering',
      requestor: req ? req.requestor : 'Staff',
      purpose: req ? req.purpose : 'Approved requisition items',
      status: 'Drafting AOC',
      requiredSignatures: 4,
      signatures: [],
      quotations: [],
      updatedAt: formatNow(),
    };
    aocs.unshift(existing);
    saveAocs(aocs);
    apiPost('bac.php', { action: 'ensure_aoc', reqNo });
    return existing;
  }

  function addAocQuotation({ reqNo, itemIndex, itemDesc, qty, unit, supplier, brand, unitPrice, terms }) {
    const aocs = getAocs();
    let aoc = aocs.find((a) => a.reqNo === reqNo);
    if (!aoc) {
      aoc = ensureAocForReq(reqNo);
      return addAocQuotation({ reqNo, itemIndex, itemDesc, qty, unit, supplier, brand, unitPrice, terms });
    }
    const hasWinner = aoc.quotations.some((q) => Number(q.itemIndex) === Number(itemIndex) && q.isWinner);
    aoc.quotations.push({
      id: Date.now() + Math.floor(Math.random() * 500),
      itemIndex: Number(itemIndex),
      itemDesc,
      qty: Number(qty || 1),
      unit: unit || 'unit',
      supplier: supplier.trim(),
      brand: brand.trim(),
      unitPrice: Number(unitPrice || 0),
      terms: terms.trim(),
      isWinner: !hasWinner,
    });
    aoc.updatedAt = formatNow();
    saveAocs(aocs);
    apiPost('bac.php', { action: 'save_aoc', reqNo, aoc });
    return aoc;
  }

  function addAocSupplier({ reqNo, name, contact, terms }) {
    const aocs = getAocs();
    let aoc = aocs.find((a) => a.reqNo === reqNo);
    if (!aoc) {
      aoc = ensureAocForReq(reqNo);
      return addAocSupplier({ reqNo, name, contact, terms });
    }
    const cleanName = (name || '').trim();
    if (!cleanName) return aoc;

    aoc.suppliers = aoc.suppliers || [];
    if (!aoc.suppliers.some((s) => s.name.toLowerCase() === cleanName.toLowerCase())) {
      aoc.suppliers.push({
        id: Date.now() + Math.floor(Math.random() * 400),
        name: cleanName,
        contact: (contact || '').trim() || 'On file',
        terms: (terms || '').trim() || '30 days validity • Net 30',
      });
    }
    aoc.updatedAt = formatNow();
    saveAocs(aocs);
    apiPost('bac.php', { action: 'add_supplier', reqNo, name: cleanName, contact, terms });
    return aoc;
  }

  function removeAocSupplier({ reqNo, supplierName }) {
    const aocs = getAocs();
    const aoc = aocs.find((a) => a.reqNo === reqNo);
    if (!aoc) return null;
    const norm = (supplierName || '').trim().toLowerCase();
    aoc.suppliers = (aoc.suppliers || []).filter((s) => s.name.toLowerCase() !== norm);
    aoc.quotations = (aoc.quotations || []).filter((q) => (q.supplier || '').trim().toLowerCase() !== norm);
    aoc.updatedAt = formatNow();
    saveAocs(aocs);
    apiPost('bac.php', { action: 'remove_supplier', reqNo, supplierName });
    return aoc;
  }

  function upsertAocQuoteCell({ reqNo, itemIndex, itemDesc, qty, unit, supplier, brand, unitPrice, terms }) {
    const aocs = getAocs();
    let aoc = aocs.find((a) => a.reqNo === reqNo);
    if (!aoc) {
      aoc = ensureAocForReq(reqNo);
      return upsertAocQuoteCell({ reqNo, itemIndex, itemDesc, qty, unit, supplier, brand, unitPrice, terms });
    }
    const supName = (supplier || '').trim();
    if (!supName) return aoc;

    const existing = (aoc.quotations || []).find(
      (q) => Number(q.itemIndex) === Number(itemIndex) && (q.supplier || '').trim().toLowerCase() === supName.toLowerCase()
    );

    if (existing) {
      existing.brand = (brand !== undefined ? brand : existing.brand).trim();
      existing.unitPrice = Number(unitPrice !== undefined ? unitPrice : existing.unitPrice);
      existing.terms = (terms !== undefined ? terms : existing.terms).trim();
    } else {
      const hasWinner = (aoc.quotations || []).some((q) => Number(q.itemIndex) === Number(itemIndex) && q.isWinner);
      aoc.quotations.push({
        id: Date.now() + Math.floor(Math.random() * 500),
        itemIndex: Number(itemIndex),
        itemDesc,
        qty: Number(qty || 1),
        unit: unit || 'unit',
        supplier: supName,
        brand: (brand || '').trim() || 'Standard Spec',
        unitPrice: Number(unitPrice || 0),
        terms: (terms || '').trim() || 'Net 30',
        isWinner: !hasWinner && Number(unitPrice || 0) > 0,
      });
    }
    aoc.updatedAt = formatNow();
    saveAocs(aocs);

    const timerKey = `${reqNo}::${itemIndex}::${supName.toLowerCase()}`;
    if (quoteCellTimers[timerKey]) clearTimeout(quoteCellTimers[timerKey]);
    const snapshot = JSON.parse(JSON.stringify(aoc));
    quoteCellTimers[timerKey] = setTimeout(() => {
      delete quoteCellTimers[timerKey];
      apiPost('bac.php', { action: 'save_aoc', reqNo, aoc: snapshot });
    }, 260);

    return aoc;
  }

  function selectAocWinner({ reqNo, quoteId, itemIndex }) {
    const aocs = getAocs();
    const aoc = aocs.find((a) => a.reqNo === reqNo);
    if (!aoc) return null;
    let winningSupplier = '';
    aoc.quotations = aoc.quotations.map((q) => {
      if (Number(q.itemIndex) === Number(itemIndex)) {
        const win = Number(q.id) === Number(quoteId);
        if (win) winningSupplier = q.supplier || '';
        return Object.assign({}, q, { isWinner: win });
      }
      return q;
    });
    aoc.updatedAt = formatNow();
    saveAocs(aocs);
    apiPost('bac.php', { action: 'select_winner', reqNo, quoteId, itemIndex, supplier: winningSupplier });
    return aoc;
  }

  function submitAocForApproval(reqNo) {
    const aocs = getAocs();
    const aoc = aocs.find((a) => a.reqNo === reqNo);
    if (!aoc) return null;
    aoc.status = 'For Committee Approval';
    aoc.returnRemarks = '';
    aoc.updatedAt = formatNow();
    aoc.history = aoc.history || [];
    aoc.history.unshift({
      action: 'Submitted for Committee Approval',
      actor: 'BAC Secretariat',
      remarks: 'Comparison matrix and winning suppliers submitted.',
      timestamp: formatNow(),
    });
    saveAocs(aocs);
    addNotification(
      {
        targetRole: 'BAC Member',
        title: `AOC Submitted: ${reqNo}`,
        message: `Abstract of Canvass for ${reqNo} (${aoc.department}) submitted to BAC Committee for review & signing.`,
        type: 'aoc',
        ref: reqNo,
      },
      { skipRemote: true }
    );
    apiPost('bac.php', { action: 'submit_for_approval', reqNo });
    return aoc;
  }

  function returnAocForRecanvass({ reqNo, signerName, roleKey, remarks }) {
    const aocs = getAocs();
    const aoc = aocs.find((a) => a.reqNo === reqNo);
    if (!aoc) return null;
    const cleanRemarks = (remarks || '').trim() || 'Recanvass requested by BAC Committee.';
    aoc.status = 'Returned for Recanvass';
    aoc.returnRemarks = cleanRemarks;
    aoc.signatures = [];
    aoc.updatedAt = formatNow();
    aoc.history = aoc.history || [];
    aoc.history.unshift({
      action: 'Returned for Recanvass',
      actor: `${signerName || 'BAC Committee'} (${roleKey || 'BAC Member'})`,
      remarks: cleanRemarks,
      timestamp: formatNow(),
    });
    saveAocs(aocs);
    addNotification(
      {
        targetRole: 'BAC Secretary',
        title: `AOC Returned for Recanvass: ${reqNo}`,
        message: `${signerName || 'BAC Committee'} returned ${reqNo} AOC: ${cleanRemarks}`,
        type: 'warning',
        ref: reqNo,
      },
      { skipRemote: true }
    );
    apiPost('bac.php', { action: 'return_recanvass', reqNo, signerName, roleKey, remarks: cleanRemarks });
    return aoc;
  }

  function syncAocWinnersToPoQueue(aoc) {
    if (!aoc || !Array.isArray(aoc.quotations)) return [];
    const winners = aoc.quotations.filter((q) => q.isWinner);
    if (!winners.length) return [];

    const pos = getPurchaseOrders();
    const bySupplier = {};
    winners.forEach((w) => {
      const supKey = (w.supplier || 'Awarded Supplier').trim();
      if (!bySupplier[supKey]) {
        bySupplier[supKey] = {
          terms: w.terms || 'Net 30 days',
          items: [],
        };
      }
      bySupplier[supKey].items.push({
        desc: `${w.itemDesc}${w.brand ? ` (${w.brand})` : ''}`,
        unit: w.unit,
        qty: Number(w.qty || 1),
        unitPrice: Number(w.unitPrice || 0),
      });
    });

    Object.keys(bySupplier).forEach((supplier, idx) => {
      const exists = pos.some(
        (p) => p.reqNo === aoc.reqNo && p.supplier.toLowerCase() === supplier.toLowerCase()
      );
      if (!exists) {
        pos.unshift({
          id: Date.now() + idx + Math.floor(Math.random() * 200),
          reqNo: aoc.reqNo,
          poNo: '',
          supplier,
          terms: bySupplier[supplier].terms,
          department: aoc.department,
          purpose: aoc.purpose,
          status: 'Ready for PO',
          items: bySupplier[supplier].items,
          createdAt: formatNow(),
        });
      }
    });

    savePurchaseOrders(pos);
    return pos;
  }

  /* --------------------------------------------------------------------------
   * Official BAC Abstract of Bids / Quotations Helpers (`leyeco_aocs_v1`)
   * ----------------------------------------------------------------------- */
  const BAC_ABSTRACT_SIGNATORIES = [
    {
      key: 'prepared_by',
      caption: 'Prepared by:',
      defaultName: '',
      defaultRole: 'BAC Secretary',
    },
    {
      key: 'bac_member_1',
      caption: 'Certified Correct:',
      defaultName: '',
      defaultRole: 'BAC Member',
    },
    {
      key: 'bac_member_2',
      caption: '',
      defaultName: '',
      defaultRole: 'BAC Member',
    },
    {
      key: 'bac_member_3',
      caption: '',
      defaultName: '',
      defaultRole: 'BAC Member',
    },
    {
      key: 'bac_vice_chair',
      caption: '',
      defaultName: '',
      defaultRole: 'BAC Vice-Chairperson',
    },
    {
      key: 'bac_chair',
      caption: '',
      defaultName: '',
      defaultRole: 'BAC Chairperson',
    },
  ];

  function suggestNextAbstractNo(aocsList = null) {
    const list = Array.isArray(aocsList) ? aocsList : getAocs();
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    let maxSeq = 0;
    list.forEach((a) => {
      const m = String(a?.abstractNo || '').match(/(\d+)\s*$/);
      if (m) {
        const n = Number.parseInt(m[1], 10);
        if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
      }
    });
    const nextSeq = Math.max(list.length, maxSeq) + 1;
    return `${year}-${month}-${String(nextSeq).padStart(3, '0')}`;
  }

  function suggestNextCanvassProposalNo(aocsList = null) {
    const list = Array.isArray(aocsList) ? aocsList : getAocs();
    const year = new Date().getFullYear();
    let maxSeq = 0;
    list.forEach((a) => {
      const m = String(a?.canvassProposalNo || '').match(/^\d{4}-(\d+)/);
      if (m) {
        const n = Number.parseInt(m[1], 10);
        if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
      }
    });
    const nextSeq = Math.max(list.length, maxSeq) + 1;
    return `${year}-${String(nextSeq).padStart(3, '0')}`;
  }

  function defaultSupplierSlots(aoc = null) {
    const existing = Array.isArray(aoc?.abstractSuppliers) && aoc.abstractSuppliers.length
      ? aoc.abstractSuppliers
      : (Array.isArray(aoc?.suppliers) ? aoc.suppliers : []).map((s) => ({
          name: s.name || '',
          address: s.address || s.contact || '',
        }));
    const slots = existing.slice(0, 6);
    while (slots.length < 3) {
      slots.push({ name: '', address: '' });
    }
    return slots;
  }

  function ensureAllBacAbstractNumbers() {
    const reqs = getRequisitions()
      .slice()
      .sort((a, b) => Number(a.id || 0) - Number(b.id || 0));
    if (!reqs.length) return;
    const rawList = readJson(STORAGE_KEYS.AOCS, defaultAocs);
    const list = Array.isArray(rawList) ? rawList.slice() : [];
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    let maxAbs = 0;
    let maxProp = 0;
    let changed = false;

    list.forEach((a) => {
      const ma = String(a?.abstractNo || '').match(/(\d+)\s*$/);
      if (ma) maxAbs = Math.max(maxAbs, Number.parseInt(ma[1], 10) || 0);
      const mp = String(a?.canvassProposalNo || '').match(/^\d{4}-(\d+)/);
      if (mp) maxProp = Math.max(maxProp, Number.parseInt(mp[1], 10) || 0);
    });

    let nextAbs = Math.max(list.filter((a) => a?.abstractNo).length, maxAbs) + 1;
    let nextProp = Math.max(list.filter((a) => a?.canvassProposalNo).length, maxProp) + 1;

    reqs.forEach((req) => {
      let existing = list.find((a) => String(a.reqNo) === String(req.rf_control_no));
      if (!existing) {
        existing = {
          reqNo: req.rf_control_no,
          reqId: req.id,
          department: req.department || 'Engineering',
          requestor: req.requestor || 'Staff',
          purpose: req.purpose || '',
          status: 'Drafting AOC',
          requiredSignatures: 4,
          signatures: [],
          quotations: [],
          suppliers: [],
          updatedAt: formatNow(),
        };
        list.unshift(existing);
        changed = true;
      }
      if (!existing.abstractNo) {
        existing.abstractNo = `${year}-${month}-${String(nextAbs).padStart(3, '0')}`;
        nextAbs += 1;
        changed = true;
      }
      if (!existing.canvassProposalNo) {
        existing.canvassProposalNo = `${year}-${String(nextProp).padStart(3, '0')}`;
        nextProp += 1;
        changed = true;
      }
      if (!existing.venue) {
        existing.venue = 'LEYECO III MAIN OFFICE';
        changed = true;
      }
      if (!existing.dateOpening) {
        existing.dateOpening = req.date || formatDateOnly();
        changed = true;
      }
      if (!existing.fundSource) {
        existing.fundSource = 'General Fund';
        changed = true;
      }
    });

    if (changed) {
      saveAocs(list);
    }
  }

  function syncAbstractMatrixToAocQuotations(entry, req) {
    const suppliers = defaultSupplierSlots(entry);
    const items = Array.isArray(req?.items) ? req.items : [];
    const matrix = entry.quoteMatrix && typeof entry.quoteMatrix === 'object' ? entry.quoteMatrix : {};
    const quotations = [];
    let qSeq = Date.now();

    entry.suppliers = suppliers
      .filter((s) => (s.name || '').trim())
      .map((s, idx) => ({
        id: 4100 + idx,
        name: s.name.trim(),
        contact: (s.address || '').trim() || 'Verified LEYECO Vendor',
        address: (s.address || '').trim(),
        terms: '30 days validity • Net 30',
      }));

    items.forEach((it, itemIdx) => {
      const rowMap = matrix[itemIdx] || matrix[String(itemIdx)] || {};
      suppliers.forEach((sup, supIdx) => {
        const cell = rowMap[supIdx] || rowMap[String(supIdx)] || {};
        const supName = (sup.name || '').trim();
        const price = cell.unitPrice !== '' && cell.unitPrice !== undefined ? Number(cell.unitPrice) : 0;
        const brand = (cell.brand || '').trim();
        if (!supName && !price && !brand) return;
        quotations.push({
          id: qSeq++,
          itemIndex: itemIdx,
          itemDesc: it.description || it.desc || '',
          qty: Number(it.qty || 1),
          unit: it.unit || 'pc',
          supplier: supName || `Supplier ${supIdx + 1}`,
          brand,
          unitPrice: Number.isFinite(price) ? price : 0,
          terms: 'Net 30',
          isWinner: Boolean(cell.isWinner),
        });
      });
    });

    if (quotations.length || Object.keys(matrix).length) {
      entry.quotations = quotations;
    }
  }

  function saveBacAbstractDraft(reqNo, patch = {}) {
    if (!reqNo) return null;
    const rawList = readJson(STORAGE_KEYS.AOCS, defaultAocs);
    const list = Array.isArray(rawList) ? rawList.slice() : [];
    const req = getRequisitions().find((r) => String(r.rf_control_no) === String(reqNo));
    let idx = list.findIndex((a) => String(a.reqNo) === String(reqNo));

    let entry =
      idx >= 0
        ? Object.assign({}, list[idx])
        : {
            reqNo,
            reqId: req?.id || Date.now(),
            department: req?.department || '',
            requestor: req?.requestor || '',
            purpose: req?.purpose || '',
            abstractNo: suggestNextAbstractNo(list),
            canvassProposalNo: suggestNextCanvassProposalNo(list),
            rfDate: req?.date || formatDateOnly(),
            venue: 'LEYECO III MAIN OFFICE',
            dateOpening: req?.date || formatDateOnly(),
            fundSource: 'General Fund',
            remarks: '',
            status: 'Drafting AOC',
            requiredSignatures: 4,
            signatures: [],
            abstractSignatories: {},
            abstractSuppliers: defaultSupplierSlots(null),
            quoteMatrix: {},
            suppliers: [],
            quotations: [],
            updatedAt: formatNow(),
          };

    const scalarKeys = [
      'abstractNo',
      'canvassProposalNo',
      'rfDate',
      'venue',
      'dateOpening',
      'fundSource',
      'remarks',
      'extraItems',
      'status',
    ];
    scalarKeys.forEach((k) => {
      if (Object.prototype.hasOwnProperty.call(patch, k)) {
        entry[k] = patch[k];
      }
    });

    if (Array.isArray(patch.abstractSuppliers)) {
      entry.abstractSuppliers = patch.abstractSuppliers.slice(0, 6).map((s) => ({
        name: String(s?.name || ''),
        address: String(s?.address || ''),
      }));
    } else if (!Array.isArray(entry.abstractSuppliers) || !entry.abstractSuppliers.length) {
      entry.abstractSuppliers = defaultSupplierSlots(entry);
    }

    if (patch.quoteMatrix && typeof patch.quoteMatrix === 'object') {
      const nextMatrix = Object.assign({}, entry.quoteMatrix || {});
      Object.keys(patch.quoteMatrix).forEach((itemIdx) => {
        const prevRow = Object.assign({}, nextMatrix[itemIdx] || {});
        const patchRow = patch.quoteMatrix[itemIdx] || {};
        Object.keys(patchRow).forEach((supIdx) => {
          prevRow[supIdx] = Object.assign({}, prevRow[supIdx] || {}, patchRow[supIdx] || {});
        });
        nextMatrix[itemIdx] = prevRow;
      });
      entry.quoteMatrix = nextMatrix;
    }

    if (patch.abstractSignatories && typeof patch.abstractSignatories === 'object') {
      entry.abstractSignatories = Object.assign({}, entry.abstractSignatories || {}, patch.abstractSignatories);
    }

    if (req) {
      entry.reqId = req.id;
      if (req.ownerUid && !entry.reqOwnerUid) {
        entry.reqOwnerUid = req.ownerUid;
      }
      entry.department = req.department || entry.department;
      entry.requestor = req.requestor || entry.requestor;
      entry.purpose = req.purpose || entry.purpose;
      if (!entry.rfDate) entry.rfDate = req.date || '';
    }

    syncAbstractMatrixToAocQuotations(entry, req);
    entry.updatedAt = formatNow();
    if (idx >= 0) {
      list[idx] = entry;
    } else {
      list.unshift(entry);
    }
    saveAocs(list);
    const isImmediateAocCloudSync = Boolean(
      patch.abstractSignatories ||
      Array.isArray(patch.abstractSuppliers) ||
      patch.status
    );
    scheduleBacAbstractCloudSync(entry, isImmediateAocCloudSync);
    apiPost('bac.php', { action: 'save_aoc', reqNo, aoc: entry });
    return buildMergedBacAbstract(req || reqNo);
  }

  const aocCloudSyncTimers = new Map();

  function mergeAocsWithCloud(localList, cloudList) {
    const byReqNo = new Map();
    (Array.isArray(localList) ? localList : []).forEach((a) => {
      if (a && a.reqNo) byReqNo.set(String(a.reqNo), a);
    });
    (Array.isArray(cloudList) ? cloudList : []).forEach((ca) => {
      if (!ca || !ca.reqNo) return;
      const key = String(ca.reqNo);
      const prev = byReqNo.get(key) || {};
      byReqNo.set(key, Object.assign({}, prev, ca));
    });
    return Array.from(byReqNo.values());
  }

  function scheduleBacAbstractCloudSync(entry, immediate = false) {
    if (!entry || !entry.reqNo) return;
    const key = String(entry.reqNo);
    const snapshot = Object.assign({}, entry);
    const prevTimer = aocCloudSyncTimers.get(key);
    if (prevTimer) {
      clearTimeout(prevTimer);
      aocCloudSyncTimers.delete(key);
    }
    const runSave = () => {
      aocCloudSyncTimers.delete(key);
      pushServerWorkflow({
        action: 'aoc_updated',
        ref: snapshot.reqNo,
        aoc: snapshot,
      });
      const sdk = global.LeyecoFirebaseSDK;
      if (sdk && typeof sdk.saveBacAbstract === 'function' && sdk.isSignedIn()) {
        sdk.saveBacAbstract(snapshot).catch(() => {});
      }
    };
    if (immediate) {
      runSave();
    } else {
      aocCloudSyncTimers.set(key, setTimeout(runSave, 450));
    }
  }

  function addBacAbstractSupplier(reqNo) {
    if (!reqNo) return null;
    const merged = buildMergedBacAbstract(reqNo);
    if (!merged) return null;
    const nextSuppliers = merged.suppliers.slice();
    if (nextSuppliers.length >= 6) return merged;
    nextSuppliers.push({ name: '', address: '' });
    return saveBacAbstractDraft(reqNo, { abstractSuppliers: nextSuppliers });
  }

  function removeBacAbstractSupplier(reqNo, supIdx = null) {
    if (!reqNo) return null;
    const merged = buildMergedBacAbstract(reqNo);
    if (!merged || merged.suppliers.length <= 3) return merged;
    const idx =
      supIdx !== null && Number.isInteger(Number(supIdx))
        ? Number(supIdx)
        : merged.suppliers.length - 1;
    if (idx < 0 || idx >= merged.suppliers.length) return merged;

    const nextSuppliers = merged.suppliers.slice();
    nextSuppliers.splice(idx, 1);

    const nextMatrix = {};
    const rawList = readJson(STORAGE_KEYS.AOCS, defaultAocs);
    const aoc = (Array.isArray(rawList) ? rawList : []).find((a) => String(a.reqNo) === String(reqNo));
    const oldMatrix = aoc?.quoteMatrix || {};
    Object.keys(oldMatrix).forEach((itemIdx) => {
      const row = oldMatrix[itemIdx] || {};
      const rebuiltRow = {};
      Object.keys(row).forEach((sKey) => {
        const sNum = Number(sKey);
        if (!Number.isFinite(sNum) || sNum === idx) return;
        const targetIdx = sNum > idx ? sNum - 1 : sNum;
        rebuiltRow[targetIdx] = Object.assign({}, row[sKey]);
      });
      nextMatrix[itemIdx] = rebuiltRow;
    });

    const rawCopy = Array.isArray(rawList) ? rawList.slice() : [];
    const hitIdx = rawCopy.findIndex((a) => String(a.reqNo) === String(reqNo));
    if (hitIdx >= 0) {
      rawCopy[hitIdx] = Object.assign({}, rawCopy[hitIdx], {
        abstractSuppliers: nextSuppliers,
        quoteMatrix: nextMatrix,
      });
      saveAocs(rawCopy);
    }
    return saveBacAbstractDraft(reqNo, { abstractSuppliers: nextSuppliers });
  }

  function toggleBacAbstractWinner(reqNo, itemIdx, supIdx) {
    if (!reqNo) return null;
    const merged = buildMergedBacAbstract(reqNo);
    if (!merged) return null;
    const item = merged.items[Number(itemIdx)];
    if (!item) return merged;
    const currentlyWon = Boolean(item.quotes?.[Number(supIdx)]?.isWinner);
    const rowPatch = {};
    merged.suppliers.forEach((_, sIdx) => {
      rowPatch[sIdx] = { isWinner: sIdx === Number(supIdx) ? !currentlyWon : false };
    });
    return saveBacAbstractDraft(reqNo, {
      quoteMatrix: {
        [Number(itemIdx)]: rowPatch,
      },
    });
  }

  function autoSelectLowestBidsForAbstract(reqNo) {
    if (!reqNo) return null;
    const merged = buildMergedBacAbstract(reqNo);
    if (!merged) return null;
    const matrixPatch = {};
    const awardsBySupplier = new Map();

    merged.items.forEach((it, itemIdx) => {
      let bestSupIdx = -1;
      let bestPrice = Infinity;
      (it.quotes || []).forEach((q, sIdx) => {
        const p = Number(q?.unitPrice || 0);
        if (p > 0 && p < bestPrice) {
          bestPrice = p;
          bestSupIdx = sIdx;
        }
      });
      const rowPatch = {};
      merged.suppliers.forEach((sup, sIdx) => {
        const isWin = sIdx === bestSupIdx;
        rowPatch[sIdx] = {
          unitPrice: it.quotes?.[sIdx]?.unitPrice ?? '',
          brand: it.quotes?.[sIdx]?.brand ?? '',
          isWinner: isWin,
        };
        if (isWin) {
          const supLabel = (sup.name || `SUPPLIER ${sIdx + 1}`).trim().toUpperCase();
          if (!awardsBySupplier.has(supLabel)) awardsBySupplier.set(supLabel, []);
          awardsBySupplier.get(supLabel).push(it.itemNo);
        }
      });
      matrixPatch[itemIdx] = rowPatch;
    });

    let remarks = merged.remarks || '';
    if (awardsBySupplier.size === 1) {
      const [winnerName] = Array.from(awardsBySupplier.keys());
      remarks = `REMARKS:\nBASED ON THE EVALUATION OF THE SUBMITTED QUOTATIONS, ${winnerName} OFFERED THE LOWEST CALCULATED AND RESPONSIVE BID; THUS, THE AWARD IS RECOMMENDED TO THE SAID SUPPLIER.`;
    } else if (awardsBySupplier.size > 1) {
      const parts = Array.from(awardsBySupplier.entries()).map(
        ([supName, itemNos]) => `${supName} – ITEM NOS. ${itemNos.join(', ')}`
      );
      remarks = `REMARKS:\nUPON EVALUATION OF THE SUBMITTED QUOTATIONS, THE FOLLOWING SUPPLIERS ARE RECOMMENDED FOR AWARD BASED ON THE LOWEST OFFERED PRICES PER ITEM: ${parts.join('; ')}.`;
    }

    return saveBacAbstractDraft(reqNo, {
      quoteMatrix: matrixPatch,
      remarks,
    });
  }

  function buildMergedBacAbstract(reqOrControlNo) {
    const req =
      reqOrControlNo && typeof reqOrControlNo === 'object'
        ? reqOrControlNo
        : getRequisitions().find(
            (r) =>
              String(r.rf_control_no) === String(reqOrControlNo) ||
              Number(r.id) === Number(reqOrControlNo)
          );
    if (!req) return null;

    const aoc = getAocs().find((a) => String(a.reqNo) === String(req.rf_control_no)) || null;
    const poRec = getPurchaseOrders().find((p) => String(p.reqNo) === String(req.rf_control_no)) || null;
    const suppliers = defaultSupplierSlots(aoc);
    const matrix = aoc?.quoteMatrix && typeof aoc.quoteMatrix === 'object' ? aoc.quoteMatrix : {};
    const legacyQuotes = Array.isArray(aoc?.quotations) ? aoc.quotations : [];

    const items = (Array.isArray(req.items) ? req.items : []).map((it, itemIdx) => {
      const qty = Number(it.qty || 0);
      const rowMatrix = matrix[itemIdx] || matrix[String(itemIdx)] || {};
      const quotes = suppliers.map((sup, supIdx) => {
        const mCell = rowMatrix[supIdx] || rowMatrix[String(supIdx)];
        if (mCell) {
          const rawP = mCell.unitPrice !== '' && mCell.unitPrice !== undefined ? Number(mCell.unitPrice) : '';
          const pNum = Number.isFinite(rawP) ? rawP : 0;
          return {
            unitPrice: rawP,
            brand: String(mCell.brand || ''),
            amount: rawP !== '' && pNum > 0 ? qty * pNum : 0,
            isWinner: Boolean(mCell.isWinner),
          };
        }
        const legMatch = legacyQuotes.find(
          (q) =>
            Number(q.itemIndex) === Number(itemIdx) &&
            (q.supplier || '').trim().toLowerCase() === (sup.name || '').trim().toLowerCase() &&
            (sup.name || '').trim() !== ''
        );
        if (legMatch) {
          const pNum = Number(legMatch.unitPrice || 0);
          return {
            unitPrice: pNum > 0 ? pNum : '',
            brand: String(legMatch.brand || ''),
            amount: pNum > 0 ? qty * pNum : 0,
            isWinner: Boolean(legMatch.isWinner),
          };
        }
        return { unitPrice: '', brand: '', amount: 0, isWinner: false };
      });

      return {
        itemNo: itemIdx + 1,
        reqItemIdx: itemIdx,
        qty,
        unit: it.unit || '',
        description: it.description || it.desc || '',
        quotes,
      };
    });

    const grandTotals = suppliers.map((_, supIdx) =>
      items.reduce((sum, it) => sum + Number(it.quotes?.[supIdx]?.amount || 0), 0)
    );

    const storedSigs = aoc?.abstractSignatories && typeof aoc.abstractSignatories === 'object'
      ? aoc.abstractSignatories
      : {};
    const aocBacSec = (aoc?.signatures || []).find((s) => s.roleKey === 'BAC Secretary');

    const signatories = {};
    BAC_ABSTRACT_SIGNATORIES.forEach((def) => {
      const saved = storedSigs[def.key] || {};
      const fallbackSig =
        def.key === 'prepared_by'
          ? poRec?.preparedBySignature || aocBacSec?.signatureDataUrl || null
          : null;
      const sigUrl = saved.signature_data_url || fallbackSig;
      signatories[def.key] = {
        key: def.key,
        caption: def.caption,
        name:
          saved.name ||
          (def.key === 'prepared_by' && poRec?.preparedByName
            ? String(poRec.preparedByName).toUpperCase()
            : def.defaultName),
        roleLabel: saved.roleLabel || def.defaultRole,
        signature_data_url: sigUrl,
        signed_at:
          saved.signed_at ||
          (def.key === 'prepared_by' ? poRec?.preparedBySignedAt || aocBacSec?.signedAt || null : null),
      };
    });

    return {
      reqId: req.id,
      reqNo: req.rf_control_no,
      rfDate: aoc?.rfDate || req.date || '',
      abstractNo: aoc?.abstractNo || '',
      canvassProposalNo: aoc?.canvassProposalNo || '',
      venue: aoc?.venue || 'LEYECO III MAIN OFFICE',
      dateOpening: aoc?.dateOpening || req.date || formatDateOnly(),
      fundSource: aoc?.fundSource || poRec?.sourceOfFund || 'General Fund',
      department: req.department || '',
      requestor: req.requestor || '',
      purpose: req.purpose || '',
      reqStatus: req.status || 'Pending Approval',
      reqStage: req.current_stage || 'Department Head',
      suppliers,
      items,
      grandTotals,
      remarks: aoc?.remarks || '',
      signatories,
    };
  }

  function signAocCommittee({ reqNo, slotIndex = null, signerName, signerRole, signatureDataUrl = null }) {
    const aocs = getAocs();
    const aoc = aocs.find((a) => a.reqNo === reqNo);
    if (!aoc) return null;

    aoc.signatures = aoc.signatures || [];
    const totalReq = Number(aoc.requiredSignatures || BAC_COMMITTEE_SLOTS.length);

    let targetIdx =
      slotIndex !== null && slotIndex !== undefined
        ? Number(slotIndex)
        : BAC_COMMITTEE_SLOTS.findIndex((slot) => !aoc.signatures.some((s) => s.roleKey === slot.key));
    if (targetIdx < 0 || targetIdx >= totalReq) {
      targetIdx = Math.min(aoc.signatures.length, totalReq - 1);
    }

    const slotDef = BAC_COMMITTEE_SLOTS[targetIdx] || {
      key: signerRole || 'BAC Member',
      label: signerRole || 'BAC Committee Member',
      defaultName: signerName || 'BAC Committee Member',
    };

    const existingRoleKey = slotDef.key;
    const alreadySignedSlot = aoc.signatures.some((s) => s.roleKey === existingRoleKey);
    if (!alreadySignedSlot && aoc.signatures.length < totalReq) {
      const profile = getProfile(existingRoleKey);
      const sigImg = signatureDataUrl || profile?.specimenSignature || null;
      const finalName = signerName || profile?.fullName || slotDef.defaultName || slotDef.label;

      aoc.signatures.push({
        roleKey: existingRoleKey,
        slotRole: slotDef.label,
        signerName: finalName,
        signatureDataUrl: sigImg,
        signedAt: formatNow(),
      });

      aoc.history = aoc.history || [];
      aoc.history.unshift({
        action: `Signed by ${slotDef.label}`,
        actor: finalName,
        remarks: 'Committee member affixed e-signature on AOC.',
        timestamp: formatNow(),
      });
    }

    const hasChair = aoc.signatures.some((s) => s.roleKey === 'BAC Chairperson');
    const done = aoc.signatures.length >= totalReq && hasChair;
    aoc.status = done ? 'Finalized / Ready for Procurement (PO)' : 'Partial Committee Approval';
    aoc.updatedAt = formatNow();
    saveAocs(aocs);

    if (done) {
      syncAocWinnersToPoQueue(aoc);
      const reqs = getRequisitions();
      const hitReq = reqs.find((r) => r.rf_control_no === reqNo);
      if (hitReq) {
        hitReq.current_stage = 'Procurement PO';
        saveRequisitions(reqs);
      }
      addNotification(
        {
          targetRole: 'Purchaser',
          title: `AOC Finalized: ${reqNo}`,
          message: `All ${totalReq}/${totalReq} BAC Committee signatures complete for ${reqNo}. Generate Purchase Order(s) now.`,
          type: 'aoc',
          ref: reqNo,
        },
        { skipRemote: true }
      );
      addNotification(
        {
          targetRole: hitReq?.ownerUid ? 'User' : 'Requestor',
          targetUid: hitReq?.ownerUid || '',
          targetEmail: hitReq?.requestor_email || '',
          title: `AOC Approved for ${reqNo}`,
          message: `Winning suppliers finalized for ${reqNo}; forwarded to Procurement for PO issuance.`,
          type: 'signature',
          ref: reqNo,
        },
        { skipRemote: true }
      );
    }

    apiPost('bac.php', {
      action: 'sign_committee',
      reqNo,
      slotIndex,
      signerName,
      signerRole,
      signatureDataUrl,
    });

    return aoc;
  }

  /* --------------------------------------------------------------------------
   * Purchase Orders (`leyeco_pos_v1`) & Warehouse Receiving / Archive (`leyeco_archive_v1`)
   * ----------------------------------------------------------------------- */
  function defaultPurchaseOrders() {
    return [];
  }

  function normalizePoRecord(po) {
    if (!po) return po;
    const purchaserProf = getProfile('Purchaser');
    const gmProf = getProfile('General Manager');
    if (!po.deliveryPlace) po.deliveryPlace = 'LEYECO III Office, Real St., Balire, Tunga, Leyte';
    if (!po.supplierContact) {
      const aocs = readJson(STORAGE_KEYS.AOCS, defaultAocs);
      const hitAoc = aocs.find((a) => a.reqNo === po.reqNo);
      const hitSup = hitAoc?.suppliers?.find(
        (s) => (s.name || '').trim().toLowerCase() === (po.supplier || '').trim().toLowerCase()
      );
      po.supplierContact = hitSup?.contact || '';
    }
    if (po.poNo && !po.isCanvassDraft) {
      if (!po.preparedByName) po.preparedByName = purchaserProf?.fullName || '';
      if (!po.preparedBySignature) po.preparedBySignature = purchaserProf?.specimenSignature || null;
      if (!po.approvedByName) po.approvedByName = gmProf?.fullName || '';
      if (!po.approvedBySignature) po.approvedBySignature = gmProf?.specimenSignature || null;
    }
    return po;
  }

  function suggestNextPoNo() {
    const pos = getPurchaseOrders();
    const year = new Date().getFullYear();
    const prefix = `PO-${year}-`;
    let maxSeq = 0;
    pos.forEach((p) => {
      const m = String(p?.poNo || '').match(/^PO-\d{4}-(\d+)/i);
      if (m) {
        const n = Number.parseInt(m[1], 10);
        if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
      }
    });
    const next = Math.max(pos.filter((p) => p?.poNo).length, maxSeq) + 1;
    return `${prefix}${String(next).padStart(3, '0')}`;
  }

  const poCloudSyncTimers = new Map();

  function mergePurchaseOrdersWithCloud(localList, cloudList) {
    const byReqNo = new Map();
    (Array.isArray(localList) ? localList : []).forEach((p) => {
      if (p && p.reqNo) byReqNo.set(String(p.reqNo), p);
    });
    (Array.isArray(cloudList) ? cloudList : []).forEach((cp) => {
      if (!cp || !cp.reqNo) return;
      const key = String(cp.reqNo);
      const prev = byReqNo.get(key) || {};
      byReqNo.set(key, Object.assign({}, prev, cp, { isCanvassDraft: cp.isCanvassDraft !== false }));
    });
    return Array.from(byReqNo.values());
  }

  function schedulePurchaseOrderCloudSync(entry, immediate = false) {
    if (!entry || !entry.reqNo) return;
    const key = String(entry.reqNo);
    const snapshot = Object.assign({}, entry);
    const prevTimer = poCloudSyncTimers.get(key);
    if (prevTimer) {
      clearTimeout(prevTimer);
      poCloudSyncTimers.delete(key);
    }
    const runSave = () => {
      poCloudSyncTimers.delete(key);
      pushServerWorkflow({
        action: 'po_updated',
        ref: snapshot.reqNo,
        purchaseOrder: snapshot,
      });
      const sdk = global.LeyecoFirebaseSDK;
      if (sdk && typeof sdk.savePurchaseOrder === 'function' && sdk.isSignedIn()) {
        sdk.savePurchaseOrder(snapshot).catch(() => {});
      }
    };
    if (immediate) {
      runSave();
    } else {
      poCloudSyncTimers.set(key, setTimeout(runSave, 450));
    }
  }

  function saveCanvassPoDraft(reqNo, patch = {}) {
    if (!reqNo) return null;
    const rawList = readJson(STORAGE_KEYS.PURCHASE_ORDERS, defaultPurchaseOrders);
    const list = Array.isArray(rawList) ? rawList.slice() : [];
    const req = getRequisitions().find((r) => String(r.rf_control_no) === String(reqNo));
    let idx = list.findIndex((p) => String(p.reqNo) === String(reqNo));

    let entry =
      idx >= 0
        ? Object.assign({}, list[idx], { isCanvassDraft: true })
        : {
            id: Date.now() + Math.floor(Math.random() * 400),
            reqNo,
            reqId: req?.id || Date.now(),
            reqOwnerUid: req?.ownerUid || '',
            poNo: '',
            supplier: '',
            date: req?.date || formatDateOnly(),
            sourceOfFund: '',
            conforme: '',
            deliveryPlace: 'LEYECO III Office, Real St., Balire, Tunga, Leyte',
            department: req?.department || '',
            purpose: req?.purpose || '',
            status: 'Canvassing Draft',
            isCanvassDraft: true,
            itemOverrides: {},
            extraItems: [],
            items: [],
            preparedByName: '',
            preparedBySignature: null,
            preparedBySignedAt: null,
            createdAt: formatNow(),
          };

    const allowedKeys = [
      'poNo',
      'poAutoAssigned',
      'supplier',
      'supplierContact',
      'terms',
      'deliveryPlace',
      'date',
      'sourceOfFund',
      'conforme',
      'extraItems',
      'status',
      'preparedByName',
      'preparedBySignature',
      'preparedBySignedAt',
    ];
    allowedKeys.forEach((k) => {
      if (Object.prototype.hasOwnProperty.call(patch, k)) {
        entry[k] = k === 'conforme' ? String(patch[k] || '').toUpperCase() : patch[k];
      }
    });

    if (patch.itemOverrides && typeof patch.itemOverrides === 'object') {
      const mergedOverrides = Object.assign({}, entry.itemOverrides || {});
      Object.keys(patch.itemOverrides).forEach((itemIdx) => {
        mergedOverrides[itemIdx] = Object.assign(
          {},
          mergedOverrides[itemIdx] || {},
          patch.itemOverrides[itemIdx] || {}
        );
      });
      entry.itemOverrides = mergedOverrides;
    }

    if (req) {
      entry.reqId = req.id;
      if (req.ownerUid && !entry.reqOwnerUid) {
        entry.reqOwnerUid = req.ownerUid;
      }
      entry.department = req.department || entry.department;
      entry.purpose = req.purpose || entry.purpose;
      entry.items = (req.items || []).map((it, i) => {
        const ov = (entry.itemOverrides && entry.itemOverrides[i]) || {};
        const qty = Number(it.qty || 0);
        const unitPrice =
          ov.unitPrice !== undefined && ov.unitPrice !== ''
            ? Number(ov.unitPrice)
            : Number(it.est_unit_cost || 0);
        return {
          desc: it.description || it.desc || '',
          unit: it.unit || '',
          qty,
          unitPrice: Number.isFinite(unitPrice) ? unitPrice : 0,
          sourceOfFund: ov.sourceOfFund !== undefined ? ov.sourceOfFund : entry.sourceOfFund || '',
          brand: ov.brand !== undefined ? ov.brand : '',
        };
      });
    }

    entry.updatedAt = formatNow();
    if (idx >= 0) {
      list[idx] = entry;
    } else {
      list.unshift(entry);
    }

    savePurchaseOrders(list);
    if (patch.preparedBySignature) {
      saveBacAbstractDraft(reqNo, {
        abstractSignatories: {
          prepared_by: {
            name: String(entry.preparedByName || '').toUpperCase(),
            roleLabel: 'BAC Secretary',
            signature_data_url: entry.preparedBySignature,
            signed_at: entry.preparedBySignedAt || formatNow(),
          },
        },
      });
    }
    const isImmediateCloudSync = Boolean(
      patch.preparedBySignature ||
      patch.poAutoAssigned ||
      Object.prototype.hasOwnProperty.call(patch, 'extraItems')
    );
    schedulePurchaseOrderCloudSync(entry, isImmediateCloudSync);
    apiPost('bac.php', { action: 'save_canvass_po', reqNo, po: entry });
    return buildMergedCanvassPo(req || reqNo);
  }

  function ensureAllCanvassPoNumbers() {
    const reqs = getRequisitions()
      .slice()
      .sort((a, b) => Number(a.id || 0) - Number(b.id || 0));
    if (!reqs.length) return;
    const rawList = readJson(STORAGE_KEYS.PURCHASE_ORDERS, defaultPurchaseOrders);
    const list = Array.isArray(rawList) ? rawList.slice() : [];
    const year = new Date().getFullYear();
    const prefix = `PO-${year}-`;
    let maxSeq = 0;
    let changed = false;

    list.forEach((p) => {
      const m = String(p?.poNo || '').match(/^PO-\d{4}-(\d+)/i);
      if (m) {
        const n = Number.parseInt(m[1], 10);
        if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
      }
    });

    let nextSeq = Math.max(list.filter((p) => p?.poNo).length, maxSeq) + 1;
    reqs.forEach((req) => {
      const existing = list.find((p) => String(p.reqNo) === String(req.rf_control_no));
      if (existing && (existing.poNo || existing.poAutoAssigned)) return;
      const autoNo = `${prefix}${String(nextSeq).padStart(3, '0')}`;
      nextSeq += 1;
      changed = true;
      if (existing) {
        existing.poNo = autoNo;
        existing.poAutoAssigned = true;
        existing.isCanvassDraft = true;
      } else {
        list.unshift({
          id: Date.now() + nextSeq,
          reqNo: req.rf_control_no,
          reqId: req.id,
          poNo: autoNo,
          poAutoAssigned: true,
          supplier: '',
          date: req.date || formatDateOnly(),
          sourceOfFund: '',
          conforme: '',
          deliveryPlace: 'LEYECO III Office, Real St., Balire, Tunga, Leyte',
          department: req.department || '',
          purpose: req.purpose || '',
          status: 'Canvassing Draft',
          isCanvassDraft: true,
          itemOverrides: {},
          items: [],
          preparedByName: '',
          preparedBySignature: null,
          preparedBySignedAt: null,
          createdAt: formatNow(),
        });
      }
    });

    if (changed) {
      savePurchaseOrders(list);
    }
  }

  function addCanvassPoExtraItem(reqNo) {
    if (!reqNo) return null;
    const rawList = readJson(STORAGE_KEYS.PURCHASE_ORDERS, defaultPurchaseOrders);
    const list = Array.isArray(rawList) ? rawList : [];
    const poRec = list.find((p) => String(p.reqNo) === String(reqNo));
    const currentExtras = Array.isArray(poRec?.extraItems) ? poRec.extraItems.slice() : [];
    currentExtras.push({
      qty: '',
      unit: '',
      description: '',
      sourceOfFund: poRec?.sourceOfFund || '',
      unitPrice: '',
      brand: '',
    });
    return saveCanvassPoDraft(reqNo, { extraItems: currentExtras });
  }

  function updateCanvassPoExtraItem(reqNo, extraIdx, itemPatch = {}) {
    if (!reqNo) return null;
    const rawList = readJson(STORAGE_KEYS.PURCHASE_ORDERS, defaultPurchaseOrders);
    const list = Array.isArray(rawList) ? rawList : [];
    const poRec = list.find((p) => String(p.reqNo) === String(reqNo));
    const currentExtras = Array.isArray(poRec?.extraItems) ? poRec.extraItems.slice() : [];
    const idx = Number(extraIdx);
    if (!Number.isInteger(idx) || idx < 0 || idx >= currentExtras.length) return null;
    currentExtras[idx] = Object.assign({}, currentExtras[idx], itemPatch);
    return saveCanvassPoDraft(reqNo, { extraItems: currentExtras });
  }

  function removeCanvassPoExtraItem(reqNo, extraIdx) {
    if (!reqNo) return null;
    const rawList = readJson(STORAGE_KEYS.PURCHASE_ORDERS, defaultPurchaseOrders);
    const list = Array.isArray(rawList) ? rawList : [];
    const poRec = list.find((p) => String(p.reqNo) === String(reqNo));
    const currentExtras = Array.isArray(poRec?.extraItems) ? poRec.extraItems.slice() : [];
    const idx = Number(extraIdx);
    if (!Number.isInteger(idx) || idx < 0 || idx >= currentExtras.length) return null;
    currentExtras.splice(idx, 1);
    return saveCanvassPoDraft(reqNo, { extraItems: currentExtras });
  }

  function buildMergedCanvassPo(reqOrControlNo) {
    const req =
      reqOrControlNo && typeof reqOrControlNo === 'object'
        ? reqOrControlNo
        : getRequisitions().find(
            (r) =>
              String(r.rf_control_no) === String(reqOrControlNo) ||
              Number(r.id) === Number(reqOrControlNo)
          );
    if (!req) return null;

    const poList = getPurchaseOrders();
    const poRec = poList.find((p) => String(p.reqNo) === String(req.rf_control_no)) || null;
    const aoc = getAocs().find((a) => String(a.reqNo) === String(req.rf_control_no)) || null;
    const aocSuppliers = Array.isArray(aoc?.abstractSuppliers) ? aoc.abstractSuppliers : [];
    const aocMatrix = Array.isArray(aoc?.quoteMatrix) ? aoc.quoteMatrix : [];
    const winnerQuote = (aoc?.quotations || []).find((q) => q && q.isWinner) || null;
    let matrixWinnerSupplier = '';
    for (let rIdx = 0; rIdx < aocMatrix.length; rIdx += 1) {
      const row = Array.isArray(aocMatrix[rIdx]) ? aocMatrix[rIdx] : [];
      const winSupIdx = row.findIndex((cell) => cell && cell.isWinner);
      if (winSupIdx >= 0) {
        const supName = String(aocSuppliers[winSupIdx]?.name || '').trim();
        if (supName) {
          matrixWinnerSupplier = supName;
          break;
        }
      }
    }
    const overrides = poRec?.itemOverrides || {};
    const globalFund = poRec?.sourceOfFund || '';

    const baseItems = (Array.isArray(req.items) ? req.items : []).map((it, i) => {
      const ov = overrides[i] || overrides[String(i)] || {};
      const matrixRow = Array.isArray(aocMatrix[i]) ? aocMatrix[i] : [];
      const matrixWinnerCell = matrixRow.find((cell) => cell && cell.isWinner) || null;
      const itemAocWinner = (aoc?.quotations || []).find(
        (q) => Number(q.itemIndex) === Number(i) && q.isWinner
      );
      const qty = Number(it.qty || 0);
      const matrixUnitPrice = Number(matrixWinnerCell?.unitPrice || 0);
      const rawPrice =
        ov.unitPrice !== undefined && ov.unitPrice !== ''
          ? Number(ov.unitPrice)
          : Number.isFinite(matrixUnitPrice) && matrixUnitPrice > 0
            ? matrixUnitPrice
            : itemAocWinner && Number(itemAocWinner.unitPrice) > 0
              ? Number(itemAocWinner.unitPrice)
              : it.est_unit_cost !== undefined && it.est_unit_cost !== ''
                ? Number(it.est_unit_cost)
                : 0;
      const unitPrice = Number.isFinite(rawPrice) ? rawPrice : 0;
      const sourceOfFund =
        ov.sourceOfFund !== undefined && ov.sourceOfFund !== ''
          ? String(ov.sourceOfFund)
          : String(it.source_of_fund || globalFund || '');
      const brand =
        ov.brand !== undefined && ov.brand !== ''
          ? String(ov.brand)
          : String(it.brand || matrixWinnerCell?.brand || itemAocWinner?.brand || '');
      return {
        itemNo: i + 1,
        reqItemIdx: i,
        isExtra: false,
        qty,
        unit: it.unit || '',
        description: it.description || it.desc || '',
        sourceOfFund,
        unitPrice,
        brand,
        total: qty * unitPrice,
      };
    });

    const extraItems = (Array.isArray(poRec?.extraItems) ? poRec.extraItems : []).map((ex, j) => {
      const qtyRaw = ex.qty !== undefined && ex.qty !== '' ? Number(ex.qty) : '';
      const qtyNum = Number.isFinite(Number(qtyRaw)) ? Number(qtyRaw) : 0;
      const priceNum =
        ex.unitPrice !== undefined && ex.unitPrice !== '' && Number.isFinite(Number(ex.unitPrice))
          ? Number(ex.unitPrice)
          : 0;
      return {
        itemNo: baseItems.length + j + 1,
        extraIdx: j,
        isExtra: true,
        qty: qtyRaw,
        unit: ex.unit || '',
        description: ex.description || '',
        sourceOfFund: ex.sourceOfFund !== undefined ? String(ex.sourceOfFund) : '',
        unitPrice: priceNum,
        brand: ex.brand || '',
        total: qtyNum * priceNum,
      };
    });

    const mergedItems = baseItems.concat(extraItems);
    const grandTotal = mergedItems.reduce((sum, it) => sum + Number(it.total || 0), 0);
    const sigs = req.signatories || {};

    const profiles = getProfiles();
    const aocPrepSig = aoc?.abstractSignatories?.prepared_by || null;
    const aocBacSec = (aoc?.signatures || []).find((s) => s.roleKey === 'BAC Secretary');
    const preparedSig =
      poRec?.preparedBySignature ||
      aocPrepSig?.signature_data_url ||
      aocBacSec?.signatureDataUrl ||
      null;
    const preparedName =
      poRec?.preparedByName ||
      aocPrepSig?.name ||
      aocBacSec?.signerName ||
      profiles['BAC Secretary']?.fullName ||
      '';
    const preparedSignedAt =
      poRec?.preparedBySignedAt ||
      aocPrepSig?.signed_at ||
      aocBacSec?.signedAt ||
      null;

    const budgetSlot = sigs.budget_approved || {};
    const budgetSigned = Boolean(budgetSlot.signature_data_url);
    const fundsName = budgetSlot.name || profiles['Budget Officer']?.fullName || '';

    const auditorSlot = sigs.checked_by || {};
    const auditorSigned = Boolean(auditorSlot.signature_data_url);
    const preAuditedName = auditorSlot.name || profiles['Auditor']?.fullName || '';

    const gmSlot = sigs.approved_by || {};
    const gmSigned = Boolean(gmSlot.signature_data_url);
    const approvedName = gmSlot.name || profiles['General Manager']?.fullName || '';

    return {
      reqId: req.id,
      reqNo: req.rf_control_no,
      department: req.department || '',
      requestor: req.requestor || '',
      purpose: req.purpose || '',
      reqStatus: req.status || 'Pending Approval',
      reqStage: req.current_stage || 'Department Head',
      poNo: poRec?.poNo || '',
      supplier: poRec?.supplier || matrixWinnerSupplier || winnerQuote?.supplier || '',
      date: poRec?.date || req.date || '',
      sourceOfFund: globalFund,
      conforme: String(poRec?.conforme || '').toUpperCase(),
      deliveryPlace: poRec?.deliveryPlace || 'LEYECO III Office, Real St., Balire, Tunga, Leyte',
      items: mergedItems,
      grandTotal,
      reqSignatories: sigs,
      poSignatories: {
        prepared_by: {
          title: 'Prepared by:',
          name: preparedName,
          roleLabel: 'BAC Secretary',
          signature_data_url: preparedSig,
          signed_at: preparedSignedAt,
          status: preparedSig ? 'signed' : 'pending',
        },
        funds_availability: {
          title: 'Funds Availability:',
          name: fundsName,
          roleLabel: 'Accounting Div. Supervisor/Budget Officer',
          signature_data_url: budgetSlot.signature_data_url || null,
          signed_at: budgetSlot.signed_at || null,
          status: budgetSigned ? 'signed' : (budgetSlot.status || 'pending'),
        },
        pre_audited_by: {
          title: 'Pre-Audited by:',
          name: preAuditedName,
          roleLabel: 'Internal Audit Dept. Manager',
          signature_data_url: auditorSlot.signature_data_url || null,
          signed_at: auditorSlot.signed_at || null,
          status: auditorSigned ? 'signed' : (auditorSlot.status || 'pending'),
        },
        approved_by: {
          title: 'Approved by:',
          name: approvedName,
          roleLabel: 'General Manager',
          signature_data_url: gmSlot.signature_data_url || null,
          signed_at: gmSlot.signed_at || null,
          status: gmSigned ? 'signed' : (gmSlot.status || 'pending'),
        },
      },
    };
  }

  function getPurchaseOrders() {
    return readJson(STORAGE_KEYS.PURCHASE_ORDERS, defaultPurchaseOrders).map(normalizePoRecord);
  }

  function savePurchaseOrders(list) {
    writeJson(STORAGE_KEYS.PURCHASE_ORDERS, list);
  }

  function generatePurchaseOrder(poAwardId, customDetails = {}) {
    const pos = getPurchaseOrders();
    const item = pos.find((p) => Number(p.id) === Number(poAwardId));
    if (!item) return null;

    if (customDetails.supplierContact) item.supplierContact = customDetails.supplierContact.trim();
    if (customDetails.terms) item.terms = customDetails.terms.trim();
    if (customDetails.deliveryPlace) item.deliveryPlace = customDetails.deliveryPlace.trim();

    if (!item.poNo) {
      const issuedCount = pos.filter((p) => p.poNo).length + 1;
      item.poNo = `PO-${new Date().getFullYear()}-${String(issuedCount).padStart(3, '0')}`;
    }

    const purchaserProf = getProfile('Purchaser');
    const gmProf = getProfile('General Manager');

    item.preparedByName = customDetails.preparedByName || purchaserProf?.fullName || '';
    item.preparedBySignature =
      customDetails.preparedBySignature || purchaserProf?.specimenSignature || null;
    item.approvedByName = gmProf?.fullName || '';
    item.approvedBySignature = gmProf?.specimenSignature || null;

    item.status = 'PO Issued';
    item.issuedAt = formatNow();
    savePurchaseOrders(pos);

    const reqs = getRequisitions();
    const hitReq = reqs.find((r) => r.rf_control_no === item.reqNo);
    if (hitReq) {
      hitReq.current_stage = 'Warehouse Receiving';
      saveRequisitions(reqs);
    }

    addNotification(
      {
        targetRole: 'Warehouse Head',
        title: `Purchase Order Issued: ${item.poNo}`,
        message: `${item.poNo} (${item.reqNo}) issued to ${item.supplier}. Prepare for delivery logging.`,
        type: 'delivery',
        ref: item.poNo,
      },
      { skipRemote: true }
    );
    addNotification(
      {
        targetRole: hitReq?.ownerUid ? 'User' : 'Requestor',
        targetUid: hitReq?.ownerUid || '',
        targetEmail: hitReq?.requestor_email || '',
        title: `PO Issued: ${item.poNo}`,
        message: `Procurement issued ${item.poNo} for ${item.reqNo} (${item.supplier}).`,
        type: 'info',
        ref: item.poNo,
      },
      { skipRemote: true }
    );
    apiPost('procurement.php', {
      action: 'generate_po',
      poAwardId: item.id,
      reqNo: item.reqNo,
      supplier: item.supplier,
      customDetails,
    });
    return normalizePoRecord(item);
  }

  async function dispatchPurchaseOrderEmail(poId) {
    const pos = getPurchaseOrders();
    const item = pos.find((p) => Number(p.id) === Number(poId));
    return apiPost('procurement.php', {
      action: 'dispatch_po_email',
      poId: item ? item.id : Number(poId),
      poNo: item ? item.poNo : '',
    });
  }

  function defaultArchiveRecords() {
    return [];
  }

  function normalizeArchiveRecord(rec) {
    if (!rec) return rec;
    const whProf = getProfile('Warehouse Head');
    if (!rec.warehouseByName) rec.warehouseByName = whProf?.fullName || '';
    if (!rec.warehouseBySignature) rec.warehouseBySignature = whProf?.specimenSignature || null;
    if (!Array.isArray(rec.receivedItems)) {
      rec.receivedItems = [];
    }
    return rec;
  }

  function getArchiveRecords() {
    return readJson(STORAGE_KEYS.ARCHIVE, defaultArchiveRecords).map(normalizeArchiveRecord);
  }

  function saveArchiveRecords(list) {
    writeJson(STORAGE_KEYS.ARCHIVE, list);
  }

  function completeDeliveryAndArchive({ poId, receivedItems, remarks, receivedBy }) {
    const pos = getPurchaseOrders();
    const item = pos.find((p) => Number(p.id) === Number(poId));
    if (!item) return null;

    const whProf = getProfile('Warehouse Head');
    const receiverName = receivedBy || whProf?.fullName || '';
    const receiverSig = whProf?.specimenSignature || null;

    item.status = 'Completed & Archived';
    item.completedDate = formatDateOnly();
    item.receivingRemarks = (remarks || '').trim() || 'Verified complete against Purchase Order.';
    item.receivedItems = receivedItems || item.items;
    savePurchaseOrders(pos);

    const amount = (item.items || []).reduce(
      (sum, it) => sum + Number(it.qty || it.orderedQty || 0) * Number(it.unitPrice || 0),
      0
    );

    const archive = getArchiveRecords();
    const record = normalizeArchiveRecord({
      id: Date.now(),
      reqNo: item.reqNo,
      poNo: item.poNo || item.reqNo,
      department: item.department,
      requestor: item.requestor || 'Staff Requestor',
      purpose: item.purpose || '',
      supplier: item.supplier,
      supplierContact: item.supplierContact || '',
      terms: item.terms || 'Net 30',
      completedDate: formatDateOnly(),
      amount,
      remarks: item.receivingRemarks,
      warehouseByName: receiverName,
      warehouseBySignature: receiverSig,
      receivedItems: item.receivedItems,
      status: 'Completed & Archived',
    });
    archive.unshift(record);
    saveArchiveRecords(archive);

    const reqs = getRequisitions();
    const hitReq = reqs.find((r) => r.rf_control_no === item.reqNo);
    if (hitReq) {
      hitReq.status = 'Completed';
      hitReq.current_stage = 'Completed & Archived';
      if (record.requestor === 'Staff Requestor' && hitReq.requestor) {
        record.requestor = hitReq.requestor;
        saveArchiveRecords(archive);
      }
      saveRequisitions(reqs);
    }

    addNotification(
      {
        targetRole: hitReq?.ownerUid ? 'User' : 'Requestor',
        targetUid: hitReq?.ownerUid || '',
        targetEmail: hitReq?.requestor_email || '',
        title: `Delivery Completed: ${item.poNo}`,
        message: `${item.poNo} (${item.reqNo}) received cleanly at Warehouse and moved to Archive.`,
        type: 'delivery',
        ref: item.reqNo,
      },
      { skipRemote: true }
    );
    addNotification(
      {
        targetRole: 'Purchaser',
        title: `PO Delivered & Closed: ${item.poNo}`,
        message: `${item.supplier} delivery for ${item.poNo} has been logged & archived by Warehouse.`,
        type: 'delivery',
        ref: item.poNo,
      },
      { skipRemote: true }
    );
    apiPost('warehouse.php', {
      action: 'complete_delivery',
      poId: item.id,
      poNo: item.poNo,
      receivedItems: item.receivedItems,
      remarks: item.receivingRemarks,
      receivedBy: receiverName,
    });
    return record;
  }

  function logPartialDelivery({ poId, receivedItems, remarks, receivedBy }) {
    const pos = getPurchaseOrders();
    const item = pos.find((p) => Number(p.id) === Number(poId));
    if (!item) return null;

    const whProf = getProfile('Warehouse Head');
    const receiverName = receivedBy || whProf?.fullName || '';
    const cleanRemarks = (remarks || '').trim() || 'Partial delivery logged; remaining items on backorder.';
    const nowText = formatNow();

    item.status = 'Partially Delivered';
    item.receivedItems = receivedItems || item.items;
    item.receivingRemarks = item.receivingRemarks
      ? `${item.receivingRemarks} | [${nowText} • ${receiverName}] ${cleanRemarks}`
      : `[${nowText} • ${receiverName}] ${cleanRemarks}`;
    savePurchaseOrders(pos);

    const reqs = getRequisitions();
    const hitReq = reqs.find((r) => r.rf_control_no === item.reqNo);
    if (hitReq && hitReq.status !== 'Completed') {
      hitReq.current_stage = 'Warehouse Partial Delivery (Backorder)';
      saveRequisitions(reqs);
    }

    const backorderCount = (item.receivedItems || []).filter(
      (ri) => Number(ri.receivedQty ?? 0) < Number(ri.orderedQty ?? ri.qty ?? 0)
    ).length;

    addNotification(
      {
        targetRole: 'Purchaser',
        title: `Partial Delivery Logged: ${item.poNo}`,
        message: `${item.poNo} (${item.supplier}): partial receipt recorded by ${receiverName} (${backorderCount} item(s) still on backorder).`,
        type: 'warning',
        ref: item.poNo,
      },
      { skipRemote: true }
    );
    addNotification(
      {
        targetRole: hitReq?.ownerUid ? 'User' : 'Requestor',
        targetUid: hitReq?.ownerUid || '',
        targetEmail: hitReq?.requestor_email || '',
        title: `Partial Delivery: ${item.poNo}`,
        message: `Warehouse logged a partial delivery for ${item.poNo} (${item.reqNo}). Remaining balance stays open for supplier backorder.`,
        type: 'delivery',
        ref: item.reqNo,
      },
      { skipRemote: true }
    );

    apiPost('warehouse.php', {
      action: 'partial_delivery',
      poId: item.id,
      poNo: item.poNo,
      receivedItems: item.receivedItems,
      remarks: cleanRemarks,
      receivedBy: receiverName,
    });

    return normalizePoRecord(item);
  }

  /* --------------------------------------------------------------------------
   * Cross-Tab & Server Sync Subscription (`window` `storage` + MySQL sync)
   * ----------------------------------------------------------------------- */
  function subscribeToStorage(callback) {
    inTabSubscribers.add(callback);
    const watched = new Set(Object.values(STORAGE_KEYS));
    const handler = (event) => {
      if (!event.key || watched.has(event.key)) {
        callback(event.key);
      }
    };
    window.addEventListener('storage', handler);
    return () => {
      inTabSubscribers.delete(callback);
      window.removeEventListener('storage', handler);
    };
  }

  // Initial background pull from Firestore/server state + live SSE + focus refresh
  let liveWorkflowSse = null;
  let liveSseConnected = false;
  let liveSseRetryTimer = null;
  let liveSseSyncDebounce = null;

  function scheduleSseSyncFromServer() {
    clearTimeout(liveSseSyncDebounce);
    liveSseSyncDebounce = setTimeout(() => {
      syncFromServer();
    }, 100);
  }

  function connectLiveWorkflowEvents() {
    if (typeof window.EventSource !== 'function') return;
    const pathLower = String(window.location?.pathname || '').toLowerCase();
    if (pathLower.includes('/auth/')) return;
    const sess = resolveSessionUserObj();
    if (!sess || !sess.email) return;
    if (liveWorkflowSse && liveWorkflowSse.readyState !== window.EventSource.CLOSED) return;

    clearTimeout(liveSseRetryTimer);
    let sseUrl = '/api/db/events';
    try {
      if (global.LeyecoData?.rootUrl) {
        sseUrl = new URL('api/db/events', global.LeyecoData.rootUrl).href;
      }
    } catch (_e) {
      sseUrl = '/api/db/events';
    }

    try {
      const es = new window.EventSource(sseUrl, { withCredentials: true });
      liveWorkflowSse = es;
      es.addEventListener('connected', () => {
        liveSseConnected = true;
        try {
          window.dispatchEvent(new CustomEvent('leyeco:sse-connected', { detail: { connected: true } }));
        } catch (_e) {
          // ignore
        }
      });
      es.addEventListener('workflow_changed', (ev) => {
        scheduleSseSyncFromServer();
        try {
          const detail = JSON.parse(ev.data || '{}');
          window.dispatchEvent(new CustomEvent('leyeco:sse-workflow-changed', { detail }));
        } catch (_e) {
          // ignore
        }
      });
      es.addEventListener('users_changed', (ev) => {
        let detail = {};
        try {
          detail = JSON.parse(ev.data || '{}');
        } catch (_e) {
          detail = {};
        }
        try {
          window.dispatchEvent(new CustomEvent('leyeco:sse-users-changed', { detail }));
        } catch (_e) {
          // ignore
        }
        scheduleSseSyncFromServer();
      });
      es.onerror = () => {
        liveSseConnected = false;
        if (es.readyState === window.EventSource.CLOSED) {
          liveWorkflowSse = null;
          clearTimeout(liveSseRetryTimer);
          liveSseRetryTimer = setTimeout(connectLiveWorkflowEvents, 4000);
        }
      };
    } catch (_err) {
      liveSseConnected = false;
    }
  }

  syncFromServer();
  connectLiveWorkflowEvents();

  if (global.LeyecoFirebaseSDK?.ready) {
    Promise.resolve(global.LeyecoFirebaseSDK.ready)
      .then(() => {
        if (global.LeyecoFirebaseSDK?.isSignedIn?.()) {
          syncFromServer();
          startCloudLiveSyncIfSignedIn();
        }
        connectLiveWorkflowEvents();
      })
      .catch(() => {});
  }

  window.addEventListener('leyeco:firebase-auth-changed', (ev) => {
    if (ev?.detail?.user) {
      syncFromServer();
      startCloudLiveSyncIfSignedIn();
      connectLiveWorkflowEvents();
    } else {
      activeCloudSyncUid = '';
    }
  });
  window.addEventListener('focus', () => {
    const now = Date.now();
    if (now - lastFocusSyncAt > 2500) {
      lastFocusSyncAt = now;
      syncFromServer();
      connectLiveWorkflowEvents();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      syncFromServer();
      connectLiveWorkflowEvents();
    }
  });
  setInterval(() => {
    if (!document.hidden && !liveSseConnected) {
      syncFromServer();
    }
  }, 6000);

  /* --------------------------------------------------------------------------
   * HTML5 <canvas> Signature Pad (Mouse, Touch & Stylus — Transparent PNG Export)
   * ----------------------------------------------------------------------- */
  function createSignaturePad(canvas, onChange) {
    if (!canvas) return null;
    if (typeof canvas.setAttribute === 'function') {
      if (!canvas.hasAttribute('role')) canvas.setAttribute('role', 'img');
      if (!canvas.hasAttribute('aria-label')) canvas.setAttribute('aria-label', 'Signature drawing pad');
    }
    const ctx = canvas.getContext('2d');
    let isDrawing = false;
    let hasStrokes = false;
    let lastPoint = null;

    function prepareSurface() {
      const rect = canvas.getBoundingClientRect();
      const width = rect.width || canvas.width || 460;
      const height = rect.height || canvas.height || 165;
      const dpr = Math.max(window.devicePixelRatio || 1, 1);

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    }

    function getPoint(e) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      };
    }

    function handlePointerDown(e) {
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();
      canvas.setPointerCapture?.(e.pointerId);
      isDrawing = true;
      lastPoint = getPoint(e);

      ctx.beginPath();
      ctx.arc(lastPoint.x, lastPoint.y, 1.35, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();

      hasStrokes = true;
      onChange?.(true);
    }

    function handlePointerMove(e) {
      if (!isDrawing) return;
      e.preventDefault();
      const current = getPoint(e);
      ctx.beginPath();
      ctx.moveTo(lastPoint.x, lastPoint.y);
      ctx.lineTo(current.x, current.y);
      ctx.stroke();
      lastPoint = current;
      hasStrokes = true;
    }

    function handlePointerUp(e) {
      if (!isDrawing) return;
      e.preventDefault();
      isDrawing = false;
      lastPoint = null;
    }

    canvas.addEventListener('pointerdown', handlePointerDown);
    canvas.addEventListener('pointermove', handlePointerMove);
    canvas.addEventListener('pointerup', handlePointerUp);
    canvas.addEventListener('pointercancel', handlePointerUp);
    canvas.addEventListener('pointerleave', handlePointerUp);

    prepareSurface();

    return {
      clear() {
        hasStrokes = false;
        prepareSurface();
        onChange?.(false);
      },
      resize() {
        if (!hasStrokes) {
          prepareSurface();
        }
      },
      isEmpty() {
        return !hasStrokes;
      },
      toDataURL() {
        return canvas.toDataURL('image/png');
      },
    };
  }

  /**
   * Shared auto-append & dynamic `required` handler for Requisition Item tables.
   */
  function attachAutoAddItemRows(tbodyEl, createRowFn, onRecalc) {
    if (!tbodyEl || typeof createRowFn !== 'function') return null;

    function syncRowRequiredAttrs() {
      const rows = Array.from(tbodyEl.querySelectorAll('.item-row'));
      rows.forEach((row, idx) => {
        const descEl = row.querySelector('.item-desc');
        const unitEl = row.querySelector('.item-unit');
        const qtyEl = row.querySelector('.item-qty');
        const costEl = row.querySelector('.item-cost');
        const hasAny = Boolean((descEl?.value || '').trim() || (unitEl?.value || '').trim());
        const isReq = idx === 0 || hasAny;
        [descEl, unitEl, qtyEl, costEl].forEach((el) => {
          if (!el) return;
          if (isReq) el.setAttribute('required', '');
          else el.removeAttribute('required');
        });
      });
    }

    function maybeAppendRow(triggerTarget) {
      const rows = Array.from(tbodyEl.querySelectorAll('.item-row'));
      if (!rows.length) return;
      const lastRow = rows[rows.length - 1];
      if (triggerTarget && !lastRow.contains(triggerTarget)) {
        syncRowRequiredAttrs();
        return;
      }
      const descVal = (lastRow.querySelector('.item-desc')?.value || '').trim();
      const unitVal = (lastRow.querySelector('.item-unit')?.value || '').trim();
      if (descVal && unitVal) {
        const nextRow = createRowFn();
        tbodyEl.appendChild(nextRow);
        syncRowRequiredAttrs();
        onRecalc?.();
      } else {
        syncRowRequiredAttrs();
      }
    }

    tbodyEl.addEventListener('input', (e) => {
      syncRowRequiredAttrs();
      const lastRow = tbodyEl.querySelector('.item-row:last-child');
      if (!lastRow || !lastRow.contains(e.target)) return;
      if (e.target.classList.contains('item-cost') || e.target.classList.contains('item-remarks')) {
        const costVal = Number(lastRow.querySelector('.item-cost')?.value || 0);
        if (e.target.classList.contains('item-remarks') || costVal > 0) {
          maybeAppendRow(e.target);
        }
      }
    });

    tbodyEl.addEventListener('change', (e) => {
      maybeAppendRow(e.target);
    });

    syncRowRequiredAttrs();
    return { syncRowRequiredAttrs, maybeAppendRow };
  }

  const StoreAPI = {
    STORAGE_KEYS,
    SIGNATORY_SLOTS,
    BAC_COMMITTEE_SLOTS,
    BAC_ABSTRACT_SIGNATORIES,
    STAGE_FLOW,
    ROLE_TO_SLOT,
    formatNow,
    formatDateOnly,
    computeRequisitionTotal,
    getProfiles,
    getProfile,
    saveProfile,
    registerInitialSignature,
    getUserSignatures,
    getCurrentUserSignatureState,
    registerUserInitialSignature,
    getAllRegisteredUserSignatures,
    getRequisitions,
    saveRequisitions,
    getRequisitionById,
    createRequisition,
    notifyRequestorBacSigned,
    approveAndSignRequisition,
    disapproveRequisition,
    resubmitRequisition,
    cancelRequisition,
    getChangeRequests,
    submitChangeRequest,
    reviewChangeRequest,
    getSigHistory,
    getSignatureHistory: getSigHistory,
    getNotifications,
    addNotification,
    markNotificationRead,
    markAllNotificationsRead,
    clearReadNotifications,
    deleteNotificationById,
    getAocs,
    saveAocs,
    ensureAocForReq,
    addAocSupplier,
    removeAocSupplier,
    upsertAocQuoteCell,
    addAocQuotation,
    selectAocWinner,
    submitAocForApproval,
    returnAocForRecanvass,
    signAocCommittee,
    suggestNextAbstractNo,
    suggestNextCanvassProposalNo,
    ensureAllBacAbstractNumbers,
    saveBacAbstractDraft,
    addBacAbstractSupplier,
    removeBacAbstractSupplier,
    toggleBacAbstractWinner,
    autoSelectLowestBidsForAbstract,
    buildMergedBacAbstract,
    getPurchaseOrders,
    savePurchaseOrders,
    generatePurchaseOrder,
    dispatchPurchaseOrderEmail,
    suggestNextPoNo,
    ensureAllCanvassPoNumbers,
    addCanvassPoExtraItem,
    updateCanvassPoExtraItem,
    removeCanvassPoExtraItem,
    saveCanvassPoDraft,
    buildMergedCanvassPo,
    attachAutoAddItemRows,
    getArchiveRecords,
    getArchive: getArchiveRecords,
    saveArchiveRecords,
    completeDeliveryAndArchive,
    logPartialDelivery,
    subscribeToStorage,
    syncFromServer,
    createSignaturePad,
    hasLiveSseSupport: true,
    isLiveSseConnected: () => liveSseConnected,
  };

  // --- Automatic Live Signature Shape Matching ---
  const SESSION_LOGIN_SIG_KEY = 'leyeco_session_login_sig_v1';
  const SIG_GRID_W = 64;
  const SIG_GRID_H = 32;
  const SIGNATURE_MATCH_THRESHOLD = 0.68;
  let _testSignatureRasterizer = null;
  const _activeVerifyLocks = new Set();

  function isSamplePlaceholderSignature(dataUrl) {
    if (!dataUrl || typeof dataUrl !== 'string') return true;
    const trimmed = dataUrl.trim().toLowerCase();
    return !trimmed || trimmed.startsWith('data:image/svg+xml');
  }

  function getSessionLoginSignature() {
    try {
      const val = global.sessionStorage ? global.sessionStorage.getItem(SESSION_LOGIN_SIG_KEY) : '';
      return val && !isSamplePlaceholderSignature(val) ? val : '';
    } catch (e) {
      return '';
    }
  }

  function setSessionLoginSignature(signatureDataUrl) {
    try {
      if (!global.sessionStorage) return;
      if (signatureDataUrl && !isSamplePlaceholderSignature(signatureDataUrl)) {
        global.sessionStorage.setItem(SESSION_LOGIN_SIG_KEY, String(signatureDataUrl));
      } else {
        global.sessionStorage.removeItem(SESSION_LOGIN_SIG_KEY);
      }
    } catch (e) {
      // ignore storage errors
    }
  }

  function clearSessionLoginSignature() {
    try {
      if (global.sessionStorage) {
        global.sessionStorage.removeItem(SESSION_LOGIN_SIG_KEY);
      }
    } catch (e) {
      // ignore
    }
  }

  function setSignatureRasterizerForTest(fn) {
    _testSignatureRasterizer = typeof fn === 'function' ? fn : null;
  }

  function rasterizeSignatureDataUrl(dataUrl) {
    if (_testSignatureRasterizer) {
      return Promise.resolve(_testSignatureRasterizer(dataUrl));
    }
    return new Promise((resolve, reject) => {
      if (typeof Image !== 'function' || typeof document === 'undefined' || typeof document.createElement !== 'function') {
        reject(new Error('Canvas rasterizer unavailable'));
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const w = Math.max(1, Math.min(480, img.naturalWidth || img.width || 420));
          const h = Math.max(1, Math.min(200, img.naturalHeight || img.height || 130));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) {
            reject(new Error('2D context unavailable'));
            return;
          }
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const imgData = ctx.getImageData(0, 0, w, h);
          resolve({ data: imgData.data, width: w, height: h });
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => reject(new Error('Failed to decode signature image'));
      img.src = dataUrl;
    });
  }

  function extractSignatureFeatures(buf, w, h) {
    if (!buf || w < 4 || h < 4) return null;
    const totalPixels = w * h;
    const isRgba = buf.length >= totalPixels * 4;
    let hasWhiteBg = false;
    if (isRgba) {
      const corners = [
        0,
        (w - 1) * 4,
        (h - 1) * w * 4,
        ((h - 1) * w + (w - 1)) * 4,
      ];
      let whiteCorners = 0;
      for (let c = 0; c < corners.length; c++) {
        const idx = corners[c];
        if (buf[idx + 3] > 200 && buf[idx] > 240 && buf[idx + 1] > 240 && buf[idx + 2] > 240) {
          whiteCorners++;
        }
      }
      hasWhiteBg = whiteCorners >= 3;
    }

    const isInkAt = (x, y) => {
      const pos = y * w + x;
      if (!isRgba) return buf[pos] > 0;
      const idx = pos * 4;
      const a = buf[idx + 3];
      if (a <= 24) return false;
      if (!hasWhiteBg) return true;
      return (buf[idx] + buf[idx + 1] + buf[idx + 2]) / 3 < 235;
    };

    let minX = w;
    let maxX = -1;
    let minY = h;
    let maxY = -1;
    let inkCount = 0;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (isInkAt(x, y)) {
          inkCount++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (inkCount < 8 || (maxX - minX < 3 && maxY - minY < 3)) {
      return null;
    }

    const bw = Math.max(1, maxX - minX + 1);
    const bh = Math.max(1, maxY - minY + 1);
    const aspect = Math.max(4, bw) / Math.max(4, bh);

    const grid = new Uint8Array(SIG_GRID_W * SIG_GRID_H);
    const splatX = bw < SIG_GRID_W ? Math.min(2, Math.floor(SIG_GRID_W / bw)) : 0;
    const splatY = bh < SIG_GRID_H ? Math.min(2, Math.floor(SIG_GRID_H / bh)) : 0;

    for (let y = minY; y <= maxY; y++) {
      const gyBase = Math.min(SIG_GRID_H - 1, Math.floor(((y - minY) / bh) * SIG_GRID_H));
      for (let x = minX; x <= maxX; x++) {
        if (!isInkAt(x, y)) continue;
        const gxBase = Math.min(SIG_GRID_W - 1, Math.floor(((x - minX) / bw) * SIG_GRID_W));
        for (let dy = 0; dy <= splatY; dy++) {
          const gy = Math.min(SIG_GRID_H - 1, gyBase + dy);
          for (let dx = 0; dx <= splatX; dx++) {
            const gx = Math.min(SIG_GRID_W - 1, gxBase + dx);
            grid[gy * SIG_GRID_W + gx] = 1;
          }
        }
      }
    }

    const dilated = new Uint8Array(SIG_GRID_W * SIG_GRID_H);
    const zones = new Float64Array(16); // 8 cols x 2 rows
    const projX = new Float64Array(SIG_GRID_W);
    const projY = new Float64Array(SIG_GRID_H);
    let activeCells = 0;

    for (let gy = 0; gy < SIG_GRID_H; gy++) {
      for (let gx = 0; gx < SIG_GRID_W; gx++) {
        if (!grid[gy * SIG_GRID_W + gx]) continue;
        activeCells++;
        projX[gx]++;
        projY[gy]++;
        const zx = Math.min(7, Math.floor((gx * 8) / SIG_GRID_W));
        const zy = Math.min(1, Math.floor((gy * 2) / SIG_GRID_H));
        zones[zy * 8 + zx]++;

        for (let dy = -1; dy <= 1; dy++) {
          const ny = gy + dy;
          if (ny < 0 || ny >= SIG_GRID_H) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = gx + dx;
            if (nx < 0 || nx >= SIG_GRID_W) continue;
            dilated[ny * SIG_GRID_W + nx] = 1;
          }
        }
      }
    }

    return {
      grid,
      dilated,
      zones,
      projX,
      projY,
      aspect,
      fillRatio: activeCells / (SIG_GRID_W * SIG_GRID_H),
      activeCells,
      inkCount,
    };
  }

  function cosineSim(vecA, vecB) {
    let dot = 0;
    let magA = 0;
    let magB = 0;
    for (let i = 0; i < vecA.length; i++) {
      dot += vecA[i] * vecB[i];
      magA += vecA[i] * vecA[i];
      magB += vecB[i] * vecB[i];
    }
    if (magA === 0 || magB === 0) return 0;
    return dot / (Math.sqrt(magA) * Math.sqrt(magB));
  }

  function compareSignatureBitmaps(bufA, wA, hA, bufB, wB, hB) {
    const featA = extractSignatureFeatures(bufA, wA, hA);
    const featB = extractSignatureFeatures(bufB, wB, hB);
    if (!featA || !featB) {
      return { matched: false, score: 0, reason: 'incomplete' };
    }

    let hitAinB = 0;
    let hitBinA = 0;
    let exactHits = 0;
    const total = SIG_GRID_W * SIG_GRID_H;
    for (let i = 0; i < total; i++) {
      const a = featA.grid[i];
      const b = featB.grid[i];
      if (a && b) exactHits++;
      if (a && featB.dilated[i]) hitAinB++;
      if (b && featA.dilated[i]) hitBinA++;
    }

    const recallA = featA.activeCells ? hitAinB / featA.activeCells : 0;
    const recallB = featB.activeCells ? hitBinA / featB.activeCells : 0;
    const f1Soft = recallA + recallB > 0 ? (2 * recallA * recallB) / (recallA + recallB) : 0;
    const exactOverlap = (2 * exactHits) / Math.max(1, featA.activeCells + featB.activeCells);
    const shapeScore = 0.78 * f1Soft + 0.22 * exactOverlap;

    const zoneScore = cosineSim(featA.zones, featB.zones);
    const projScore = 0.5 * (cosineSim(featA.projX, featB.projX) + cosineSim(featA.projY, featB.projY));
    const aspectRatio = Math.min(featA.aspect, featB.aspect) / Math.max(featA.aspect, featB.aspect);
    const aspectScore = Math.pow(aspectRatio, 0.55);
    const maxFill = Math.max(0.08, featA.fillRatio, featB.fillRatio);
    const fillScore = 1 - Math.min(1, Math.abs(featA.fillRatio - featB.fillRatio) / maxFill);

    const score =
      0.38 * shapeScore +
      0.25 * zoneScore +
      0.17 * projScore +
      0.12 * aspectScore +
      0.08 * fillScore;

    const rounded = Math.round(score * 1000) / 1000;
    return {
      matched: score >= SIGNATURE_MATCH_THRESHOLD,
      score: rounded,
      reason: score >= SIGNATURE_MATCH_THRESHOLD ? 'matched' : 'mismatch',
      details: {
        shapeScore: Math.round(shapeScore * 1000) / 1000,
        zoneScore: Math.round(zoneScore * 1000) / 1000,
        projScore: Math.round(projScore * 1000) / 1000,
        aspectScore: Math.round(aspectScore * 1000) / 1000,
        fillScore: Math.round(fillScore * 1000) / 1000,
      },
    };
  }

  function resolveReferenceSignatureForCurrentUser({ phase = 'action', roleKey = '' } = {}) {
    const state = getCurrentUserSignatureState(roleKey);
    const officialSig =
      state && state.specimenSignature && !isSamplePlaceholderSignature(state.specimenSignature)
        ? state.specimenSignature
        : '';

    if (phase === 'login') {
      return officialSig;
    }

    const sessionSig = getSessionLoginSignature();
    return sessionSig || officialSig || '';
  }

  function canRunSignatureMatchNow({ phase = 'action', roleKey = '' } = {}) {
    const refSig = resolveReferenceSignatureForCurrentUser({ phase, roleKey });
    if (!refSig) return false;
    if (_testSignatureRasterizer) return true;
    return (
      typeof Image === 'function' &&
      typeof document !== 'undefined' &&
      typeof document.createElement === 'function'
    );
  }

  async function verifySignatureMatch(drawnDataUrl, referenceDataUrl) {
    if (!drawnDataUrl || typeof drawnDataUrl !== 'string') {
      return { matched: false, score: 0, reason: 'empty', message: 'Please draw your signature first.' };
    }
    if (!referenceDataUrl || isSamplePlaceholderSignature(referenceDataUrl)) {
      return { matched: true, score: 1, reason: 'no_reference', message: '' };
    }
    if (drawnDataUrl === referenceDataUrl) {
      return { matched: true, score: 1, reason: 'identical', message: '' };
    }

    const [bmpDrawn, bmpRef] = await Promise.all([
      rasterizeSignatureDataUrl(drawnDataUrl),
      rasterizeSignatureDataUrl(referenceDataUrl),
    ]);

    const res = compareSignatureBitmaps(
      bmpDrawn.data,
      bmpDrawn.width,
      bmpDrawn.height,
      bmpRef.data,
      bmpRef.width,
      bmpRef.height
    );

    if (res.reason === 'incomplete') {
      return {
        ...res,
        message: 'Drawn signature is too faint or incomplete to verify. Please sign clearly and try again.',
      };
    }

    return {
      ...res,
      message: res.matched
        ? ''
        : 'Signature does not match your official/login signature. Please affix your matching signature.',
    };
  }

  async function verifyCurrentUserSignatureMatch(drawnDataUrl, { phase = 'action', roleKey = '' } = {}) {
    const refSig = resolveReferenceSignatureForCurrentUser({ phase, roleKey });
    if (!refSig) {
      return { matched: true, score: 1, reason: 'no_reference', message: '' };
    }
    const result = await verifySignatureMatch(drawnDataUrl, refSig);
    if (!result.matched && result.reason === 'mismatch') {
      return {
        ...result,
        message:
          phase === 'login'
            ? 'Signature does not match your official registered signature. Access denied — please draw your matching signature.'
            : 'Signature does not match your login/official signature. Submission blocked — please affix your matching signature.',
      };
    }
    return result;
  }

  async function verifyCurrentUserSignatureMatchGuarded(
    lockKey,
    drawnDataUrl,
    { phase = 'action', roleKey = '', buttonEl = null } = {}
  ) {
    const key = `${phase}:${roleKey || 'default'}:${lockKey || 'action'}`;
    if (_activeVerifyLocks.has(key)) {
      return { matched: false, busy: true, score: 0, reason: 'busy', message: '' };
    }
    _activeVerifyLocks.add(key);
    const prevDisabled = buttonEl ? Boolean(buttonEl.disabled) : false;
    if (buttonEl) buttonEl.disabled = true;
    try {
      return await verifyCurrentUserSignatureMatch(drawnDataUrl, { phase, roleKey });
    } catch (e) {
      return {
        matched: false,
        score: 0,
        reason: 'decode_error',
        message: 'Unable to verify signature image. Please clear and draw your signature again.',
      };
    } finally {
      _activeVerifyLocks.delete(key);
      if (buttonEl) buttonEl.disabled = prevDisabled;
    }
  }

  function runWithSignatureMatchCheck({
    drawnDataUrl,
    phase = 'action',
    roleKey = '',
    buttonEl = null,
    onMismatch,
    onVerified,
  }) {
    if (!canRunSignatureMatchNow({ phase, roleKey })) {
      if (typeof onVerified === 'function') {
        onVerified(drawnDataUrl, { matched: true, score: 1, reason: 'skipped' });
      }
      return;
    }

    const lockKey = (buttonEl && buttonEl.id) || 'action';
    verifyCurrentUserSignatureMatchGuarded(lockKey, drawnDataUrl, {
      phase,
      roleKey,
      buttonEl,
    }).then((result) => {
      if (!result || result.busy) return;
      if (!result.matched) {
        if (typeof onMismatch === 'function') onMismatch(result);
        return;
      }
      if (typeof onVerified === 'function') onVerified(drawnDataUrl, result);
    });
  }

  async function verifyPadSignatureMatch(
    pad,
    { lockKey = 'action', phase = 'action', roleKey = '', buttonEl = null, onMismatch = null } = {}
  ) {
    if (!pad || typeof pad.toDataURL !== 'function') return true;
    const res = await verifyCurrentUserSignatureMatchGuarded(lockKey, pad.toDataURL(), {
      phase,
      roleKey,
      buttonEl,
    });
    if (!res || !res.matched) {
      if (res && !res.busy && typeof onMismatch === 'function') {
        onMismatch(
          res.message ||
            'Signature does not match your login/official signature. Submission blocked — please affix your matching signature.'
        );
      }
      return false;
    }
    return true;
  }

  Object.assign(StoreAPI, {
    SIGNATURE_MATCH_THRESHOLD,
    isSamplePlaceholderSignature,
    getSessionLoginSignature,
    setSessionLoginSignature,
    clearSessionLoginSignature,
    setSignatureRasterizerForTest,
    compareSignatureBitmaps,
    resolveReferenceSignatureForCurrentUser,
    canRunSignatureMatchNow,
    verifySignatureMatch,
    verifyCurrentUserSignatureMatch,
    verifyCurrentUserSignatureMatchGuarded,
    verifyPadSignatureMatch,
    runWithSignatureMatchCheck,
  });

  global.LeyecoRequisitionStore = StoreAPI;
  // Backward-compatible alias for Admin Dashboard & existing modules
  global.LeyecoSignatureStore = StoreAPI;
})(window);
