(function (global) {
  'use strict';

  const THEME_KEYS = ['leyeco_theme', 'theme'];
  const CURRENT_USER_KEY = 'leyeco_current_user';
  const CHANGE_REQUESTS_KEY = 'leyeco_sig_change_requests_v1';
  const USERS_SIG_KEY = 'leyeco_users_signatures';
  const AVATARS_STORAGE_KEY = 'leyeco_avatars_v1';
  const BUTTON_SOUND_KEY = 'leyeco_button_sound_v1';
  const SESSION_SIG_VERIFIED_KEY = 'leyeco_sig_verified_session';
  const SESSION_SIG_GATE_PENDING_KEY = 'leyeco_sig_gate_pending';

  let sharedAudioCtx = null;
  let sigGateActiveThisLoad = false;

  function isButtonSoundEnabled() {
    try {
      return localStorage.getItem(BUTTON_SOUND_KEY) !== 'off';
    } catch (e) {
      return true;
    }
  }

  function setButtonSoundEnabled(enabled) {
    try {
      localStorage.setItem(BUTTON_SOUND_KEY, enabled ? 'on' : 'off');
    } catch (e) {
      // ignore storage errors
    }
  }

  function getSharedAudioContext() {
    const AudioCtx = global.AudioContext || global.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  }

  function playButtonClickSound() {
    if (!isButtonSoundEnabled()) return;
    try {
      const ctx = getSharedAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(640, now);
      osc.frequency.exponentialRampToValueAtTime(320, now + 0.045);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.055);
    } catch (e) {
      // ignore audio errors
    }
  }

  function playNotifBellRingSound(mode = 'tap') {
    if (!isButtonSoundEnabled()) return;
    try {
      const ctx = getSharedAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;

      const strikeBell = (startTime, baseFreq, decaySec, levelScale = 1) => {
        const partials = [
          { ratio: 1, amp: 0.11 * levelScale, decay: decaySec },
          { ratio: 2.0, amp: 0.048 * levelScale, decay: decaySec * 0.72 },
          { ratio: 2.756, amp: 0.026 * levelScale, decay: decaySec * 0.48 },
        ];

        partials.forEach((p) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(baseFreq * p.ratio, startTime);

          gain.gain.setValueAtTime(0.0001, startTime);
          gain.gain.linearRampToValueAtTime(p.amp, startTime + 0.005);
          gain.gain.exponentialRampToValueAtTime(0.0001, startTime + p.decay);

          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(startTime);
          osc.stop(startTime + p.decay + 0.02);
        });
      };

      if (mode === 'alert') {
        // Classic bright double bell ring for newly arriving notifications
        strikeBell(now, 1318.5, 0.42, 1.0);
        strikeBell(now + 0.16, 1567.98, 0.56, 1.05);
      } else {
        // Crisp single metallic bell chime when clicking/tapping the bell icon
        strikeBell(now, 1396.91, 0.44, 0.92);
      }
    } catch (e) {
      // ignore audio errors
    }
  }

  let notifBellRingTimer = null;

  function triggerNotifBellEffect(mode = 'tap') {
    const bellBtn = document.getElementById('notifBellBtn');
    if (bellBtn) {
      bellBtn.classList.remove('ringing', 'ringing-alert');
      void bellBtn.offsetWidth;
      bellBtn.classList.add('ringing');
      if (mode === 'alert') {
        bellBtn.classList.add('ringing-alert');
      }
      if (notifBellRingTimer) clearTimeout(notifBellRingTimer);
      notifBellRingTimer = setTimeout(() => {
        bellBtn.classList.remove('ringing', 'ringing-alert');
        notifBellRingTimer = null;
      }, mode === 'alert' ? 950 : 720);
    }
    playNotifBellRingSound(mode);
  }

  if (!global.__leyecoButtonSoundBound) {
    global.__leyecoButtonSoundBound = true;
    // Unlock shared AudioContext smoothly on first user interaction for incoming alerts
    const unlockAudio = () => {
      try {
        if (isButtonSoundEnabled()) getSharedAudioContext();
      } catch (e) {
        // ignore
      }
    };
    document.addEventListener('pointerdown', unlockAudio, { once: true, passive: true });
    document.addEventListener(
      'click',
      (e) => {
        const btn = e.target.closest(
          'button, [role="button"], .menu-option-card, .icon-btn, .primary-3d-btn, .ghost-3d-btn, .danger-3d-btn, .notif-bell-btn, .popover-action-btn, .settings-icon-btn'
        );
        if (!btn || btn.disabled) return;
        if (btn.id === 'toggleButtonSoundBtn') return;
        if (btn.id === 'notifBellBtn' || btn.classList.contains('notif-bell-btn')) return;
        playButtonClickSound();
      },
      true
    );
  }

  /* --------------------------------------------------------------------------
   * Role-Based Portal Access Matrix & Server/Client Session Guard
   * ----------------------------------------------------------------------- */
  const PORTAL_ROLE_GUARD_RULES = [
    { match: '/admin/dashboard.html', allowed: ['admin', 'super_admin'] },
    { match: '/requestor/dashboard.html', allowed: ['requestor', 'requester'] },
    { match: '/approvals/dept_head.html', allowed: ['department head', 'depthead', 'approver'] },
    { match: '/approvals/warehouse_check.html', allowed: ['warehouse head', 'warehouse section head', 'warehousecheck'] },
    { match: '/approvals/budget_officer.html', allowed: ['budget officer', 'budget'] },
    { match: '/approvals/auditor.html', allowed: ['internal auditor', 'auditor'] },
    { match: '/approvals/general_manager.html', allowed: ['general manager', 'gm'] },
    { match: '/bac/abstract.html', allowed: ['bac member', 'bac member 2', 'bac vice-chairperson', 'bac vice -chairperson', 'bac chairperson', 'bac'] },
    { match: '/bac/canvassing.html', allowed: ['canvasing', 'canvassing', 'canvasser', 'bac secretary', 'purchaser'] },
  ];

  function getPortalRedirectForRole(role) {
    const norm = String(role || '').trim().toLowerCase();
    if (norm === 'admin' || norm === 'super_admin') return '../admin/dashboard.html';
    if (norm === 'department head' || norm === 'depthead' || norm === 'approver') return '../approvals/dept_head.html';
    if (norm === 'warehouse head' || norm === 'warehouse section head' || norm === 'warehousecheck') return '../approvals/warehouse_check.html';
    if (norm === 'budget officer' || norm === 'budget') return '../approvals/budget_officer.html';
    if (norm === 'internal auditor' || norm === 'auditor') return '../approvals/auditor.html';
    if (norm === 'general manager' || norm === 'gm') return '../approvals/general_manager.html';
    if (
      norm === 'bac' ||
      norm === 'bac member' ||
      norm === 'bac member 2' ||
      norm === 'bac vice-chairperson' ||
      norm === 'bac vice -chairperson' ||
      norm === 'bac chairperson'
    ) {
      return '../bac/abstract.html';
    }
    if (
      norm === 'canvasing' ||
      norm === 'canvassing' ||
      norm === 'canvasser' ||
      norm === 'bac secretary' ||
      norm === 'purchaser'
    ) {
      return '../bac/canvassing.html';
    }
    return '../requestor/dashboard.html';
  }

  function findCurrentPortalRule() {
    const path = (window.location.pathname || '').replaceAll('\\', '/').toLowerCase();
    return PORTAL_ROLE_GUARD_RULES.find((r) => path.endsWith(r.match)) || null;
  }

  function isRoleAllowedOnPath(userOrRole, pathStr) {
    const cleanPath = String(pathStr || '').replaceAll('\\', '/').toLowerCase();
    const rule = PORTAL_ROLE_GUARD_RULES.find((r) => cleanPath.endsWith(r.match)) || null;
    if (!rule) return true;
    const rolesToCheck = [];
    if (userOrRole && typeof userOrRole === 'object') {
      if (userOrRole.role) rolesToCheck.push(String(userOrRole.role).trim().toLowerCase());
      if (userOrRole.secondary_role) rolesToCheck.push(String(userOrRole.secondary_role).trim().toLowerCase());
    } else {
      const norm = String(userOrRole || '').trim().toLowerCase();
      if (norm) rolesToCheck.push(norm);
      const cached = readCachedSessionUser();
      if (cached?.secondary_role) rolesToCheck.push(String(cached.secondary_role).trim().toLowerCase());
    }
    if (!rolesToCheck.length) return false;
    return rolesToCheck.some((r) => rule.allowed.includes(r));
  }

  function isRoleAllowedOnCurrentPortal(userOrRole) {
    return isRoleAllowedOnPath(userOrRole, window.location.pathname || '');
  }

  function readCachedSessionUser() {
    try {
      const u = JSON.parse(localStorage.getItem(CURRENT_USER_KEY) || 'null');
      if (!u || typeof u !== 'object') return null;
      if (!u.role || (u.status && u.status !== 'active')) return null;
      return u;
    } catch (e) {
      return null;
    }
  }

  function rejectUnsignedToLogin() {
    try {
      localStorage.removeItem(CURRENT_USER_KEY);
      localStorage.removeItem('leyeco_firebase_session_v1');
      sessionStorage.removeItem(SESSION_SIG_VERIFIED_KEY);
      sessionStorage.removeItem(SESSION_SIG_GATE_PENDING_KEY);
      sessionStorage.removeItem('leyeco_session_login_sig_v1');
      Store?.clearSessionLoginSignature?.();
    } catch (e) {
      // ignore
    }
    window.location.replace('../auth/index.html?auth=sig_required');
  }

  function evaluateLoginSignatureGate(userObj) {
    if (!userObj || typeof userObj !== 'object') return 'verified';
    const roleNorm = String(userObj.role || '').trim().toLowerCase();
    if (roleNorm === 'admin' || roleNorm === 'super_admin') return 'verified';
    if (hasCompletedSignatureSecurity()) return 'verified';
    if (sigGateActiveThisLoad) return 'pending';

    const expectedToken = userObj.loginSessionId
      ? String(userObj.loginSessionId)
      : userObj.email
        ? `email:${String(userObj.email).toLowerCase()}`
        : `role:${roleNorm || 'staff'}`;
    let pendingToken = null;
    try {
      pendingToken = sessionStorage.getItem(SESSION_SIG_GATE_PENDING_KEY);
    } catch (e) {
      pendingToken = null;
    }

    if (pendingToken && pendingToken === expectedToken) {
      sigGateActiveThisLoad = true;
      try {
        sessionStorage.removeItem(SESSION_SIG_GATE_PENDING_KEY);
      } catch (e) {
        // ignore
      }
      return 'pending';
    }
    return 'reject';
  }

  async function enforcePortalSessionGuard() {
    const rule = findCurrentPortalRule();
    if (!rule) return;

    const cachedUser = readCachedSessionUser();

    // Immediate client check before full paint
    if (!cachedUser) {
      document.documentElement.style.visibility = 'hidden';
    } else if (!isRoleAllowedOnCurrentPortal(cachedUser)) {
      window.location.replace(getPortalRedirectForRole(cachedUser.role));
      return;
    } else if (evaluateLoginSignatureGate(cachedUser) === 'reject') {
      document.documentElement.style.visibility = 'hidden';
      rejectUnsignedToLogin();
      return;
    }

    try {
      const res = await window.LeyecoData.fetch('auth/session', {
        method: 'GET',
        cache: 'no-store',
      });
      const contentType = res.headers.get('content-type') || '';

      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();

        if (data.success && data.authenticated && data.user) {
          const srvUser = Object.assign({}, data.user, {
            authSource: 'server',
            loginSessionId: cachedUser?.loginSessionId || data.user?.loginSessionId || undefined,
          });
          localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(srvUser));

          if (srvUser.avatarDataUrl) {
            const map = getSavedAvatarMap();
            if (srvUser.email) map[`email:${srvUser.email.toLowerCase()}`] = srvUser.avatarDataUrl;
            if (srvUser.role) map[`role:${srvUser.role.toLowerCase()}`] = srvUser.avatarDataUrl;
            localStorage.setItem(AVATARS_STORAGE_KEY, JSON.stringify(map));
          }

          if (!isRoleAllowedOnCurrentPortal(srvUser)) {
            window.location.replace(data.redirect || getPortalRedirectForRole(srvUser.role));
            return;
          }

          const srvGate = evaluateLoginSignatureGate(srvUser);
          if (srvGate === 'reject') {
            rejectUnsignedToLogin();
            return;
          }

          document.documentElement.style.visibility = '';
          refreshTopbarIdentity();
          global.dispatchEvent(new CustomEvent('leyeco:user-updated', { detail: srvUser }));
          global.LeyecoRequisitionStore?.syncFromServer?.();
          if (srvGate === 'pending') {
            openSignatureSecurityModal();
          }
          return;
        }

        // Server explicitly confirms no active PHP session
        if (data.success && data.authenticated === false) {
          // Only allow offline demo session if explicitly created when server was offline
          if (cachedUser && cachedUser.authSource === 'local_offline') {
            document.documentElement.style.visibility = '';
            return;
          }
          localStorage.removeItem(CURRENT_USER_KEY);
          localStorage.removeItem('leyeco_firebase_session_v1');
          const nextParam = (window.location.pathname || '').startsWith('/html/')
            ? `&next=${encodeURIComponent(window.location.pathname + (window.location.search || ''))}`
            : '';
          window.location.replace(`../auth/index.html?auth=required${nextParam}`);
          return;
        }
      }
    } catch (err) {
      // PHP/Apache or MySQL offline — fall back to cached local session check
    }

    if (!cachedUser) {
      localStorage.removeItem(CURRENT_USER_KEY);
      localStorage.removeItem('leyeco_firebase_session_v1');
      const nextParam = (window.location.pathname || '').startsWith('/html/')
        ? `&next=${encodeURIComponent(window.location.pathname + (window.location.search || ''))}`
        : '';
      window.location.replace(`../auth/index.html?auth=required${nextParam}`);
      return;
    }

    if (!isRoleAllowedOnCurrentPortal(cachedUser)) {
      window.location.replace(getPortalRedirectForRole(cachedUser.role));
      return;
    }

    document.documentElement.style.visibility = '';
  }

  enforcePortalSessionGuard();

  function isChristmasSeason() {
    return new Date().getMonth() === 11; // December ONLY (0-indexed: 11 = December)
  }

  function normalizeThemeChoice(theme) {
    if (theme === 'christmas') {
      return isChristmasSeason() ? 'christmas' : 'light';
    }
    return theme === 'dark' ? 'dark' : 'light';
  }

  function getSavedTheme() {
    const raw = localStorage.getItem('leyeco_theme') || localStorage.getItem('theme') || 'light';
    return normalizeThemeChoice(raw);
  }

  function getNextTheme(currentTheme) {
    const cur = normalizeThemeChoice(currentTheme);
    if (cur === 'light') return 'dark';
    if (cur === 'dark') return isChristmasSeason() ? 'christmas' : 'light';
    return 'light';
  }

  function syncChristmasDecorations(enabled) {
    const existingSnow = document.getElementById('leyecoChristmasSnow');
    const existingLights = document.getElementById('leyecoChristmasLights');
    if (!enabled) {
      existingSnow?.remove?.();
      existingLights?.remove?.();
      return;
    }

    if (!existingSnow && document.body) {
      const snowLayer = document.createElement('div');
      snowLayer.id = 'leyecoChristmasSnow';
      snowLayer.className = 'christmas-snow-layer no-print';
      snowLayer.setAttribute('aria-hidden', 'true');
      const glyphs = ['❄', '❅', '•', '❄', '•'];
      for (let i = 0; i < 22; i++) {
        const flake = document.createElement('span');
        flake.className = 'xmas-flake';
        flake.textContent = glyphs[i % glyphs.length];
        flake.style.left = `${((i * 4.7 + 1.5) % 97).toFixed(1)}%`;
        flake.style.fontSize = `${(0.58 + (i % 4) * 0.16).toFixed(2)}rem`;
        flake.style.opacity = `${(0.24 + (i % 5) * 0.08).toFixed(2)}`;
        flake.style.animationDuration = `${(10 + (i % 7) * 1.6).toFixed(1)}s`;
        flake.style.animationDelay = `-${((i * 1.35) % 14).toFixed(2)}s`;
        snowLayer.appendChild(flake);
      }
      document.body.appendChild(snowLayer);
    }

    if (existingLights) existingLights.remove();
  }

  function getThemeIconSvg(nextTheme) {
    if (nextTheme === 'christmas') {
      // Christmas Tree icon for switching to Christmas Theme (December only)
      return `
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polygon points="12 2.5 6.5 10 9.5 10 5 16.5 19 16.5 14.5 10 17.5 10 12 2.5" fill="rgba(22, 163, 74, 0.22)"></polygon>
          <line x1="12" y1="16.5" x2="12" y2="21.5"></line>
          <line x1="9" y1="21.5" x2="15" y2="21.5"></line>
          <circle cx="12" cy="2.6" r="1.15" fill="#fbbf24" stroke="#fbbf24"></circle>
          <circle cx="10.2" cy="12.6" r="0.95" fill="#ef4444" stroke="none"></circle>
          <circle cx="14" cy="14.2" r="0.95" fill="#fbbf24" stroke="none"></circle>
        </svg>`;
    }
    if (nextTheme === 'light') {
      // Sun icon for switching to Light Mode
      return `
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4"></circle>
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path>
        </svg>`;
    }
    // Moon icon for switching to Dark Mode
    return `
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
      </svg>`;
  }

  function applyTheme(theme) {
    const normalized = normalizeThemeChoice(theme);
    const isChristmas = normalized === 'christmas';
    const baseMode = isChristmas || normalized === 'dark' ? 'dark' : 'light';

    document.documentElement.setAttribute('data-theme', baseMode);
    document.body.setAttribute('data-theme', baseMode);
    if (isChristmas) {
      document.documentElement.setAttribute('data-seasonal-theme', 'christmas');
      document.body.setAttribute('data-seasonal-theme', 'christmas');
    } else {
      document.documentElement.removeAttribute?.('data-seasonal-theme');
      document.body.removeAttribute?.('data-seasonal-theme');
    }
    THEME_KEYS.forEach((k) => localStorage.setItem(k, normalized));
    syncChristmasDecorations(isChristmas);

    const pillBtn = document.getElementById('popoverThemeToggle');
    if (pillBtn) {
      const nextTheme = getNextTheme(normalized);
      const targetLabel =
        nextTheme === 'christmas'
          ? 'Christmas Theme'
          : nextTheme === 'dark'
            ? 'Dark Mode'
            : 'Light Mode';
      const iconKind =
        nextTheme === 'christmas' ? 'christmas' : nextTheme === 'dark' ? 'moon' : 'sun';
      pillBtn.innerHTML = getThemeIconSvg(nextTheme);
      pillBtn.setAttribute('data-theme-icon', iconKind);
      pillBtn.setAttribute('data-label', targetLabel);
      pillBtn.setAttribute('aria-label', targetLabel);
    }
  }

  function toggleTheme() {
    const seasonal =
      document.body.getAttribute('data-seasonal-theme') ||
      document.documentElement.getAttribute('data-seasonal-theme');
    const current =
      seasonal === 'christmas'
        ? 'christmas'
        : document.body.getAttribute('data-theme') ||
          document.documentElement.getAttribute('data-theme') ||
          'light';
    applyTheme(getNextTheme(current));
  }

  function escapeHtml(val) {
    return String(val ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  }

  function formatDisplayRole(val) {
    return String(val || '').replace(/\bWarehouse Section Head\b/gi, 'Warehouse Head');
  }

  function formatDisplayNotifText(val) {
    return String(val || '')
      .replace(/\bWarehouse Section Head\b/gi, 'Warehouse Head')
      .replace(/\bspecimen\s+signature/gi, 'signature')
      .replace(/\bspecimen\s+e-signature/gi, 'e-signature')
      .replace(/\s*\/\s*Internal Audit\b/gi, '');
  }

  function inferGenderFromIdentity(name, role, email) {
    const lowName = String(name || '').toLowerCase();
    const lowRole = String(role || '').toLowerCase();
    const femaleHints = ['elena', 'haide', 'lorna', 'sofia', 'maria', 'ana ', 'kristine'];
    if (
      femaleHints.some((h) => lowName.includes(h)) ||
      lowRole === 'budget officer' ||
      lowRole === 'purchaser' ||
      lowRole === 'approvals queue'
    ) {
      return 'female';
    }
    return 'male';
  }

  function resolveUserIdentity() {
    const body = document.body;
    const approverRole = body.dataset.approverRole || '';
    const defaultName = body.dataset.userName || approverRole || 'Staff User';
    const defaultRole = approverRole || body.dataset.userRole || 'Staff';
    const defaultDept = body.dataset.userDept || 'LEYECO III';

    let name = defaultName;
    let role = defaultRole;
    let department = defaultDept;
    let email = '';
    let gender = body.dataset.userGender || '';
    let specimenSignature = null;
    let registeredAt = null;
    const cachedUser = readCachedSessionUser();

    if (approverRole && global.LeyecoRequisitionStore?.getProfile) {
      const profile = global.LeyecoRequisitionStore.getProfile(approverRole);
      if (profile) {
        name = profile.fullName || name;
        role = profile.role || role;
        department = profile.department || department;
        email = profile.email || email;
        gender = profile.gender || gender;
      }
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

    let primaryRole = '';
    let secondaryRole = '';

    if (cachedUser) {
      const currentNorm = normalizeRoleAlias(cachedUser.role || '');
      const secNorm = normalizeRoleAlias(cachedUser.secondary_role || cachedUser.secondaryRole || '');
      const expectedNorm = normalizeRoleAlias(defaultRole);
      const rawPrimary = String(cachedUser.role || '').trim();
      const rawSecondary = String(cachedUser.secondary_role || cachedUser.secondaryRole || '').trim();
      if (rawPrimary) {
        primaryRole = rawPrimary;
      }
      if (rawSecondary && secNorm && secNorm !== normalizeRoleAlias(primaryRole || defaultRole)) {
        secondaryRole = rawSecondary;
      }
      if (
        !approverRole ||
        currentNorm === expectedNorm ||
        (secNorm && secNorm === expectedNorm) ||
        currentNorm === 'requestor' ||
        currentNorm === 'admin' ||
        currentNorm === 'super_admin'
      ) {
        name = cachedUser.full_name || cachedUser.name || name;
        department = cachedUser.department || department;
        email = cachedUser.email || email;
        gender = cachedUser.gender || gender;
        if (cachedUser.role && (!approverRole || currentNorm === expectedNorm)) {
          role = cachedUser.role;
        }
      } else if (cachedUser.department) {
        department = cachedUser.department;
      }
    }

    if (global.LeyecoRequisitionStore?.getCurrentUserSignatureState) {
      const sigState = global.LeyecoRequisitionStore.getCurrentUserSignatureState(approverRole || defaultRole);
      specimenSignature = sigState.specimenSignature || null;
      registeredAt = sigState.registeredAt || null;
      if (!email && sigState.email) email = sigState.email;
      if ((!department || department === 'LEYECO III' || department === 'Administration') && sigState.department) {
        department = sigState.department;
      }
      if (sigState.fullName && (!cachedUser || sigState.email === String(cachedUser.email || '').toLowerCase())) {
        name = sigState.fullName;
      }
    } else if (approverRole && global.LeyecoRequisitionStore?.getProfile) {
      const profile = global.LeyecoRequisitionStore.getProfile(approverRole);
      specimenSignature = profile && !profile.simulateFirstLogin ? profile.specimenSignature : null;
      registeredAt = profile?.registeredAt || null;
    }

    if (gender !== 'female' && gender !== 'male') {
      gender = inferGenderFromIdentity(name, role, email);
    }

    const sessionUser = readCachedSessionUser();
    const sessionRoleNorm = String(sessionUser?.role || '').trim().toLowerCase();
    const isSessionAdmin = sessionRoleNorm === 'admin' || sessionRoleNorm === 'super_admin';

    const isAdmin =
      isSessionAdmin ||
      String(role || '').toLowerCase() === 'admin' ||
      String(body.dataset.userRole || '').toLowerCase() === 'admin' ||
      window.location.pathname.replaceAll('\\', '/').toLowerCase().includes('/admin/');

    return {
      name,
      role,
      primaryRole: primaryRole || role,
      secondaryRole,
      department,
      email,
      gender,
      specimenSignature: isAdmin && !approverRole ? null : specimenSignature,
      registeredAt,
      isApprover: Boolean(approverRole),
      isAdmin,
      isSessionAdmin,
      roleKey: approverRole || role,
    };
  }

  function getSavedAvatarMap() {
    try {
      return JSON.parse(localStorage.getItem(AVATARS_STORAGE_KEY) || '{}') || {};
    } catch (e) {
      return {};
    }
  }

  function getUserAvatarKeys(identity) {
    const keys = [];
    if (identity.email) {
      keys.push(`email:${identity.email.toLowerCase()}`);
      return keys;
    }
    if (identity.roleKey) keys.push(`role:${identity.roleKey.toLowerCase()}::${String(identity.name || '').toLowerCase()}`);
    if (identity.roleKey) keys.push(`role:${identity.roleKey.toLowerCase()}`);
    return keys;
  }

  function getAllLegacyAvatarKeys(identity) {
    const keys = [];
    if (identity.email) keys.push(`email:${identity.email.toLowerCase()}`);
    if (identity.roleKey) keys.push(`role:${identity.roleKey.toLowerCase()}::${String(identity.name || '').toLowerCase()}`);
    if (identity.roleKey) keys.push(`role:${identity.roleKey.toLowerCase()}`);
    return keys;
  }

  function getSavedAvatarForIdentity(identity) {
    try {
      const current = JSON.parse(localStorage.getItem(CURRENT_USER_KEY) || 'null');
      if (current && identity.email && String(current.email || '').toLowerCase() === identity.email.toLowerCase()) {
        if (current.avatarDataUrl) return current.avatarDataUrl;
        if (current.avatarDataUrl === null) return null;
      }
    } catch (e) {
      // ignore
    }
    const map = getSavedAvatarMap();
    const keys = getUserAvatarKeys(identity);
    for (let i = 0; i < keys.length; i++) {
      if (map[keys[i]]) return map[keys[i]];
    }
    return null;
  }

  function syncSessionAvatarCache(dataUrl) {
    [CURRENT_USER_KEY, 'leyeco_firebase_session_v1'].forEach((storageKey) => {
      try {
        const current = JSON.parse(localStorage.getItem(storageKey) || 'null');
        if (current) {
          current.avatarDataUrl = dataUrl;
          localStorage.setItem(storageKey, JSON.stringify(current));
        }
      } catch (e) {
        // ignore
      }
    });
  }

  function saveUserAvatar(identity, dataUrl) {
    const map = getSavedAvatarMap();
    getUserAvatarKeys(identity).forEach((k) => {
      map[k] = dataUrl;
    });
    localStorage.setItem(AVATARS_STORAGE_KEY, JSON.stringify(map));
    syncSessionAvatarCache(dataUrl);

    window.LeyecoData.fetch('auth/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'upload_avatar', avatar_data_url: dataUrl }),
    }).catch(() => null);
  }

  function removeUserAvatar(identity) {
    const map = getSavedAvatarMap();
    getAllLegacyAvatarKeys(identity).forEach((k) => {
      delete map[k];
    });
    localStorage.setItem(AVATARS_STORAGE_KEY, JSON.stringify(map));
    syncSessionAvatarCache(null);

    window.LeyecoData.fetch('auth/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'delete_avatar' }),
    }).catch(() => null);
  }

  function renderGenderPersonSvg(gender, size) {
    if (gender === 'female') {
      return `
        <svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M6.5 11.5C6.5 7 8.8 4 12 4s5.5 3 5.5 7.5c0 1.4.4 2.6.9 3.5h-2.1M6.5 11.5c0 1.4-.4 2.6-.9 3.5h2.1" />
          <circle cx="12" cy="9.2" r="3.4" />
          <path d="M6 20.5c0-3.1 2.7-5 6-5s6 1.9 6 5" />
        </svg>`;
    }
    return `
      <svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M8.5 7.5C9.2 5.2 10.6 4.2 12.2 4.2c2.1 0 3.5 1.3 3.7 3.5" />
        <circle cx="12" cy="9.2" r="3.6" />
        <path d="M5 20.5c0-3.4 3.1-5.4 7-5.4s7 2 7 5.4" />
      </svg>`;
  }

  function renderAvatarInner(identity, iconSize) {
    const uploadedUrl = getSavedAvatarForIdentity(identity);
    if (uploadedUrl) {
      return `<img src="${uploadedUrl}" alt="${escapeHtml(identity.name)} profile photo" />`;
    }
    return renderGenderPersonSvg(identity.gender, iconSize);
  }

  function encodeAvatarUnderLimit(img) {
    const MAX_DATA_URL_LEN = 140000;
    const sizes = [256, 192, 128];
    const mimeCandidates = ['image/webp', 'image/jpeg'];
    const qualities = [0.85, 0.72, 0.58, 0.45];

    for (let s = 0; s < sizes.length; s++) {
      const targetSize = sizes[s];
      const canvas = document.createElement('canvas');
      canvas.width = targetSize;
      canvas.height = targetSize;
      const ctx = canvas.getContext('2d');
      const minSide = Math.min(img.width, img.height);
      const sx = (img.width - minSide) / 2;
      const sy = (img.height - minSide) / 2;

      for (let m = 0; m < mimeCandidates.length; m++) {
        const mime = mimeCandidates[m];
        for (let q = 0; q < qualities.length; q++) {
          ctx.clearRect(0, 0, targetSize, targetSize);
          if (mime === 'image/jpeg') {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, targetSize, targetSize);
          }
          ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, targetSize, targetSize);
          const out = canvas.toDataURL(mime, qualities[q]);
          if (out && out.startsWith(`data:${mime}`) && out.length <= MAX_DATA_URL_LEN) {
            return out;
          }
        }
      }
    }
    return null;
  }

  function resizeAvatarFile(file, callback) {
    const reader = new FileReader();
    reader.onload = () => {
      const rawDataUrl = reader.result;
      const img = new Image();
      img.onload = () => {
        try {
          const compressed = encodeAvatarUnderLimit(img);
          if (compressed) {
            callback(compressed);
          } else if (typeof rawDataUrl === 'string' && rawDataUrl.length <= 140000) {
            callback(rawDataUrl);
          }
        } catch (err) {
          if (typeof rawDataUrl === 'string' && rawDataUrl.length <= 140000) {
            callback(rawDataUrl);
          }
        }
      };
      img.onerror = () => {
        if (typeof rawDataUrl === 'string' && rawDataUrl.length <= 140000) {
          callback(rawDataUrl);
        }
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  }

  async function logoutUser() {
    try {
      await global.LeyecoFirebaseSDK?.signOutFirebase?.();
    } catch (e) {
      // ignore firebase signout error
    }
    try {
      await window.LeyecoData.fetch('auth/logout', {
        method: 'POST',
      });
    } catch (e) {
      // ignore offline error
    }
    localStorage.removeItem(CURRENT_USER_KEY);
    localStorage.removeItem('leyeco_firebase_session_v1');
    try {
      sessionStorage.removeItem(SESSION_SIG_VERIFIED_KEY);
      sessionStorage.removeItem('leyeco_session_login_sig_v1');
      Store?.clearSessionLoginSignature?.();
    } catch (e) {
      // ignore
    }
    window.location.replace('../auth/index.html');
  }

  function createFallbackCanvasPad(canvas) {
    if (!canvas) return null;
    if (global.LeyecoRequisitionStore?.createSignaturePad) {
      return global.LeyecoRequisitionStore.createSignaturePad(canvas);
    }

    const ctx = canvas.getContext('2d');
    let drawing = false;
    let hasStrokes = false;
    let last = null;

    function prep() {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width || canvas.width || 440;
      const h = rect.height || canvas.height || 165;
      const dpr = Math.max(window.devicePixelRatio || 1, 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    }

    function pt(e) {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      canvas.setPointerCapture?.(e.pointerId);
      drawing = true;
      last = pt(e);
      ctx.beginPath();
      ctx.arc(last.x, last.y, 1.35, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      hasStrokes = true;
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      e.preventDefault();
      const cur = pt(e);
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(cur.x, cur.y);
      ctx.stroke();
      last = cur;
      hasStrokes = true;
    });

    const stop = () => {
      drawing = false;
      last = null;
    };
    canvas.addEventListener('pointerup', stop);
    canvas.addEventListener('pointercancel', stop);
    canvas.addEventListener('pointerleave', stop);
    prep();

    return {
      clear() {
        hasStrokes = false;
        prep();
      },
      resize() {
        if (!hasStrokes) prep();
      },
      isEmpty() {
        return !hasStrokes;
      },
      toDataURL() {
        return canvas.toDataURL('image/png');
      },
    };
  }

  function submitSignatureChange(identity, { proposedName, reason, proposedSignature }) {
    if (global.LeyecoRequisitionStore?.submitChangeRequest) {
      return global.LeyecoRequisitionStore.submitChangeRequest({
        roleKey: identity.roleKey,
        approverName: identity.name,
        department: identity.department,
        proposedName,
        reason,
        proposedSignature,
      });
    }

    const list = JSON.parse(localStorage.getItem(CHANGE_REQUESTS_KEY) || '[]');
    const req = {
      id: Date.now(),
      roleKey: identity.roleKey,
      approverName: identity.name,
      role: identity.role,
      department: identity.department,
      currentSignature: null,
      proposedName: (proposedName || '').trim(),
      proposedSignature,
      reason: reason.trim(),
      status: 'pending',
      submittedAt: new Date().toLocaleString('en-US', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
      reviewedAt: null,
    };
    list.unshift(req);
    localStorage.setItem(CHANGE_REQUESTS_KEY, JSON.stringify(list));
    return req;
  }

  /* --------------------------------------------------------------------------
   * Global Floating Toast Enhancer (Portaled to <body> — Zero Card Layout Shift)
   * ----------------------------------------------------------------------- */
  const floatingToastTimers = new WeakMap();

  function enhanceFloatingToastElement(el) {
    if (!el || el.dataset.toastEnhanced) return;
    el.dataset.toastEnhanced = '1';

    const forwardToTopHeadsUp = () => {
      if (el.classList.contains('hidden')) return;
      const msg = String(el.textContent || '').trim();
      el.classList.add('hidden');
      if (!msg) return;
      const isError = el.classList.contains('error');
      const isSuccess = el.classList.contains('success');
      showHeadsUpNotification({
        title: isError ? 'Action Required' : 'LEYECO III Notification',
        message: msg,
        type: isError ? 'error' : isSuccess ? 'success' : 'info',
        durationMs: isError ? 5800 : 4500,
        playSound: false,
        notifyDevice: !isError,
      });
    };

    if (typeof MutationObserver === 'function') {
      const obs = new MutationObserver(() => {
        if (!el.classList.contains('hidden')) {
          forwardToTopHeadsUp();
        }
      });
      obs.observe(el, {
        attributes: true,
        attributeFilter: ['class'],
        childList: true,
        characterData: true,
        subtree: true,
      });
    }

    if (!el.classList.contains('hidden')) {
      forwardToTopHeadsUp();
    }
  }

  function enhanceAllFloatingToasts() {
    const toastIds = [
      'reqBanner',
      'submittedFormBanner',
      'approverBanner',
      'approverReqBanner',
      'canvassMessage',
      'poInlineSigBanner',
      'bacMessage',
      'bacInlineSigBanner',
      'adminMessage',
      'firstLoginMessage',
      'liveSignMessage',
      'globalSettingsFeedback',
      'globalSigChangeBanner',
      'globalSigSecurityBanner',
    ];
    toastIds.forEach((id) => enhanceFloatingToastElement(document.getElementById(id)));
    document.querySelectorAll('.alert-banner, .auth-message').forEach(enhanceFloatingToastElement);
  }

  /* --------------------------------------------------------------------------
   * Strict Settings Modal (ONLY: Request Signature Change & Delete Account)
   * + Sub-modals: Signature Change Request Form Modal & Delete Account Confirm
   * ----------------------------------------------------------------------- */
  let sigChangePad = null;

  function ensureSettingsModals() {
    if (document.getElementById('globalSettingsModal')) return;

    const wrapper = document.createElement('div');
    wrapper.innerHTML = `
      <!-- SETTINGS CARD (Compact, anchored below Settings icon, no title) -->
      <div id="globalSettingsModal" class="global-settings-backdrop hidden">
        <div class="global-settings-dialog" role="dialog" aria-modal="true" aria-label="Settings">
          <div id="globalSettingsFeedback" class="alert-banner hidden"></div>

          <div class="global-settings-icon-row">
            <div class="settings-icon-item" id="sigChangeSettingsItem" data-label="Change Signature">
              <button
                type="button"
                id="openSigChangeModalBtn"
                class="primary-3d-btn settings-icon-btn"
                aria-label="Change Signature"
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M12 20h9"></path>
                  <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
                </svg>
              </button>
            </div>

            <div class="settings-icon-item" data-label="Button Sound: On" id="soundSettingsItem">
              <button
                type="button"
                id="toggleButtonSoundBtn"
                class="ghost-3d-btn settings-icon-btn"
                aria-label="Toggle Button Sound"
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
                  <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
                  <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
                </svg>
              </button>
            </div>

            <div class="settings-icon-item" data-label="Delete Account">
              <button
                type="button"
                id="openDeleteAccountModalBtn"
                class="danger-3d-btn settings-icon-btn"
                aria-label="Delete Account"
              >
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <polyline points="3 6 5 6 21 6"></polyline>
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                  <line x1="10" y1="11" x2="10" y2="17"></line>
                  <line x1="14" y1="11" x2="14" y2="17"></line>
                </svg>
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- SIGNATURE CHANGE REQUEST FORM MODAL -->
      <div id="globalSigChangeModal" class="global-settings-backdrop hidden">
        <div class="global-settings-dialog" style="max-width: 580px;" role="dialog" aria-modal="true" aria-labelledby="globalSigChangeTitle">
          <div class="global-settings-head">
            <h3 id="globalSigChangeTitle">Change Signature</h3>
            <button type="button" id="closeSigChangeModalBtn" class="ghost-3d-btn" aria-label="Close" title="Close">&#10005;</button>
          </div>

          <div id="globalSigChangeBanner" class="alert-banner hidden"></div>

          <div id="globalSigHistoryComparison" class="sig-user-compare-card hidden">
            <div class="sig-user-compare-head">
              <span id="globalSigStatusPill" class="sig-user-status-pill">Active Signature</span>
              <small id="globalSigStatusMeta" class="sig-user-status-meta"></small>
            </div>
            <div id="globalSigStatusReason" class="sig-user-compare-reason hidden"></div>
            <div class="sig-user-compare-grid">
              <div class="sig-user-compare-slot">
                <span class="sig-slot-label">Old Signature <small>(Dating Signature)</small></span>
                <div id="globalSigOldFrame" class="sig-frame-box compact"></div>
              </div>
              <div class="sig-user-compare-slot">
                <span class="sig-slot-label">New Signature <small>(Binagong Signature)</small></span>
                <div id="globalSigNewFrame" class="sig-frame-box compact"></div>
              </div>
            </div>
          </div>

          <form id="globalSigChangeForm" style="display:flex; flex-direction:column; gap:0.85rem;">
            <div class="field-group" style="display:flex; flex-direction:column; gap:0.35rem;">
              <label for="globalSigNewName" style="font-size:0.82rem; font-weight:700;">Name</label>
              <input type="text" id="globalSigNewName" class="global-settings-input" placeholder="Leave blank to keep your current name" />
            </div>

            <div class="field-group" style="display:flex; flex-direction:column; gap:0.35rem;">
              <label for="globalSigReason" style="font-size:0.82rem; font-weight:700;">Reason</label>
              <textarea id="globalSigReason" class="global-settings-textarea" rows="2" placeholder="State the reason for updating your signature..." required></textarea>
            </div>

            <div class="req-sig-block">
              <div class="req-sig-head" style="display:flex; justify-content:space-between; align-items:center;">
                <strong>New Signature</strong>
                <button type="button" id="clearGlobalSigChangeBtn" class="ghost-3d-btn" aria-label="Clear Signature" title="Clear Signature"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 20H7L3 16c-.6-.6-.6-1.5 0-2.1l10-10c.6-.6 1.5-.6 2.1 0l6 6c.6.6.6 1.5 0 2.1L13 20"></path><path d="M6 11l7 7"></path></svg></button>
              </div>
              <div class="req-sig-split">
                <div class="req-sig-pad-card">
                  <canvas id="globalSigChangeCanvas" class="global-sig-canvas req-sig-canvas"></canvas>
                </div>

                <div id="globalSigLivePreviewBox" class="req-sig-preview-card">
                  <div class="req-sig-preview-label">Live View</div>
                  <div class="fm-sig-stage">
                    <div class="fm-sig-ink-slot">
                      <img id="globalSigLivePreviewImg" class="fm-sig-overlay hidden" alt="Live signature preview" />
                    </div>
                    <div class="fm-sig-name" id="globalSigLivePreviewName">STAFF REQUESTOR</div>
                    <div class="fm-sig-role">Signature Over Printed Name</div>
                  </div>
                </div>
              </div>
            </div>

            <div class="global-modal-actions">
              <button type="submit" class="primary-3d-btn" aria-label="Submit" title="Submit"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg></button>
            </div>
          </form>
        </div>
      </div>

      <!-- DELETE ACCOUNT CONFIRMATION MODAL -->
      <div id="globalDeleteAccModal" class="global-settings-backdrop hidden">
        <div class="global-settings-dialog delete-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="globalDeleteAccMsg">
          <p id="globalDeleteAccMsg" class="delete-confirm-msg">Permanently remove this account. Are you sure to delete this account?</p>
          <div class="global-modal-actions centered">
            <button type="button" id="confirmGlobalDeleteBtn" class="danger-3d-btn">Accept</button>
            <button type="button" id="cancelGlobalDeleteBtn" class="ghost-3d-btn">Cancel</button>
          </div>
        </div>
      </div>

      <!-- PROFILE PICTURE VIEWER & DELETE MODAL -->
      <div id="globalAvatarViewerModal" class="global-settings-backdrop hidden">
        <div class="global-settings-dialog avatar-viewer-dialog" role="dialog" aria-modal="true" aria-labelledby="globalAvatarViewerName">
          <div class="global-settings-head" style="align-items:center;">
            <h3 id="globalAvatarViewerName">Profile Picture</h3>
            <button
              type="button"
              id="closeAvatarViewerBtn"
              class="avatar-viewer-icon-btn avatar-viewer-close-btn"
              aria-label="Close"
              title="Close"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          </div>

          <div class="avatar-viewer-frame">
            <img id="globalAvatarViewerImg" alt="Profile picture preview" />
          </div>

          <div class="avatar-viewer-actions">
            <button
              type="button"
              id="viewerChangeAvatarBtn"
              class="avatar-viewer-icon-btn primary"
              aria-label="Change Profile Picture"
              title="Change Profile Picture"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
                <circle cx="12" cy="13" r="4"></circle>
              </svg>
            </button>
            <button
              type="button"
              id="deleteAvatarBtn"
              class="avatar-viewer-icon-btn danger"
              aria-label="Delete Profile Picture"
              title="Delete Profile Picture"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="3 6 5 6 21 6"></polyline>
                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                <line x1="10" y1="11" x2="10" y2="17"></line>
                <line x1="14" y1="11" x2="14" y2="17"></line>
              </svg>
            </button>
          </div>
        </div>
      </div>

      <!-- ACCOUNT SECURITY SIGNATURE SETUP & LOGIN VERIFICATION MODAL (MANDATORY) -->
      <div id="globalSigSecurityModal" class="global-settings-backdrop hidden">
        <div class="global-settings-dialog sig-security-dialog" style="max-width: 580px;" role="dialog" aria-modal="true" aria-labelledby="globalSigSecurityTitle">
          <div class="global-settings-head" style="align-items:center;">
            <h3 id="globalSigSecurityTitle">Signature required</h3>
          </div>

          <div id="globalSigSecurityBanner" class="alert-banner hidden"></div>

          <div class="req-sig-block">
            <div class="req-sig-head">
              <strong id="globalSigSecurityPadLabel">Signature</strong>
            </div>

            <div class="req-sig-split">
              <div class="req-sig-pad-card">
                <canvas id="globalSigSecurityCanvas" class="global-sig-canvas req-sig-canvas"></canvas>
              </div>

              <div class="req-sig-preview-card">
                <div class="req-sig-preview-label">Live View</div>
                <div class="fm-sig-stage">
                  <div class="fm-sig-ink-slot">
                    <img id="globalSigSecurityPreviewImg" class="fm-sig-overlay hidden" alt="Live signature preview" />
                  </div>
                  <div class="fm-sig-name" id="globalSigSecurityPreviewName">STAFF USER</div>
                  <div class="fm-sig-role" id="globalSigSecurityPreviewRole">Signature Over Printed Name</div>
                </div>
              </div>
            </div>
          </div>

          <div class="sig-modal-footer">
            <button
              type="button"
              id="clearGlobalSigSecurityBtn"
              class="decision-icon-btn decision-icon-warn"
              aria-label="Clear Signature"
              title="Clear Signature"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M20 20H7L3 16c-.6-.6-.6-1.5 0-2.1l10-10c.6-.6 1.5-.6 2.1 0l6 6c.6.6.6 1.5 0 2.1L13 20"></path>
                <path d="M6 11l7 7"></path>
              </svg>
            </button>
            <button
              type="button"
              id="confirmGlobalSigSecurityBtn"
              class="decision-icon-btn decision-icon-primary"
              aria-label="Verify &amp; Unlock"
              title="Verify &amp; Unlock"
            >
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
                <polyline points="22 4 12 14.01 9 11.01"></polyline>
              </svg>
            </button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(wrapper);
    enhanceAllFloatingToasts();

    const settingsModal = document.getElementById('globalSettingsModal');
    const sigChangeModal = document.getElementById('globalSigChangeModal');
    const deleteModal = document.getElementById('globalDeleteAccModal');
    const avatarViewerModal = document.getElementById('globalAvatarViewerModal');
    const sigCanvas = document.getElementById('globalSigChangeCanvas');
    const sigBanner = document.getElementById('globalSigChangeBanner');
    const settingsFeedback = document.getElementById('globalSettingsFeedback');

    function bindBackdropDismiss(modalEl, onClose) {
      if (!modalEl) return;
      let downOnBackdrop = false;
      modalEl.addEventListener('pointerdown', (e) => {
        downOnBackdrop = e.target === modalEl;
      });
      modalEl.addEventListener('click', (e) => {
        if (downOnBackdrop && e.target === modalEl) onClose();
        downOnBackdrop = false;
      });
    }

    const settingsDialog = settingsModal?.querySelector('.global-settings-dialog');
    let settingsHoverCloseTimer = null;

    function cancelSettingsHoverClose() {
      if (settingsHoverCloseTimer) {
        clearTimeout(settingsHoverCloseTimer);
        settingsHoverCloseTimer = null;
      }
    }

    function scheduleSettingsHoverClose() {
      cancelSettingsHoverClose();
      settingsHoverCloseTimer = setTimeout(() => {
        settingsModal?.classList.add('hidden');
      }, 180);
    }

    const supportsSettingsHover = () =>
      Boolean(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);

    settingsDialog?.addEventListener('mouseenter', () => {
      if (!supportsSettingsHover()) return;
      cancelSettingsHoverClose();
    });
    settingsDialog?.addEventListener('mouseleave', () => {
      if (!supportsSettingsHover()) return;
      scheduleSettingsHoverClose();
    });
    if (settingsModal) {
      settingsModal.__cancelHoverClose = cancelSettingsHoverClose;
      settingsModal.__scheduleHoverClose = scheduleSettingsHoverClose;
    }

    document.getElementById('closeGlobalSettingsBtn')?.addEventListener('click', () => {
      settingsModal?.classList.add('hidden');
    });

    bindBackdropDismiss(settingsModal, () => {
      settingsModal?.classList.add('hidden');
    });

    function updateGlobalSigLivePreview() {
      const nameInput = document.getElementById('globalSigNewName');
      const previewNameEl = document.getElementById('globalSigLivePreviewName');
      const previewImgEl = document.getElementById('globalSigLivePreviewImg');
      if (previewNameEl) {
        const identity = resolveUserIdentity();
        const typed = (nameInput?.value || '').trim();
        previewNameEl.textContent = (typed || identity.name || 'STAFF REQUESTOR').toUpperCase();
      }
      if (previewImgEl && sigChangePad) {
        if (!sigChangePad.isEmpty()) {
          previewImgEl.src = sigChangePad.toDataURL();
          previewImgEl.classList.remove('hidden');
        } else {
          previewImgEl.removeAttribute('src');
          previewImgEl.classList.add('hidden');
        }
      }
    }

    document.getElementById('globalSigNewName')?.addEventListener('input', updateGlobalSigLivePreview);
    if (sigCanvas) {
      let globalSigRaf = 0;
      const scheduleGlobalSigPreview = () => {
        if (globalSigRaf) return;
        globalSigRaf = requestAnimationFrame(() => {
          globalSigRaf = 0;
          updateGlobalSigLivePreview();
        });
      };
      ['pointerdown', 'pointermove', 'mousedown', 'mousemove', 'touchstart', 'touchmove'].forEach((evt) => {
        sigCanvas.addEventListener(evt, scheduleGlobalSigPreview, { passive: true });
      });
      ['pointerup', 'mouseup', 'touchend', 'pointercancel'].forEach((evt) => {
        sigCanvas.addEventListener(evt, () => setTimeout(updateGlobalSigLivePreview, 10));
      });
    }

    function setSigComparisonFrame(frameEl, dataUrl, emptyText) {
      if (!frameEl) return;
      frameEl.innerHTML = '';
      if (dataUrl && typeof dataUrl === 'string') {
        const img = document.createElement('img');
        img.src = dataUrl;
        img.alt = emptyText || 'Signature';
        frameEl.appendChild(img);
      } else {
        const span = document.createElement('span');
        span.className = 'sig-empty-note';
        span.textContent = emptyText || 'No signature';
        frameEl.appendChild(span);
      }
    }

    function renderSigChangeModalState() {
      const card = document.getElementById('globalSigHistoryComparison');
      const pill = document.getElementById('globalSigStatusPill');
      const meta = document.getElementById('globalSigStatusMeta');
      const reasonEl = document.getElementById('globalSigStatusReason');
      const oldFrame = document.getElementById('globalSigOldFrame');
      const newFrame = document.getElementById('globalSigNewFrame');
      if (!card || !oldFrame || !newFrame) return;

      const identity = resolveUserIdentity();
      const Store = global.LeyecoRequisitionStore;
      const cur = readCachedSessionUser() || {};
      const curEmail = String(identity.email || cur.email || '').trim().toLowerCase();
      const curUid = String(cur.uid || '').trim();
      const sigState = Store?.getCurrentUserSignatureState
        ? Store.getCurrentUserSignatureState(identity.roleKey)
        : { specimenSignature: identity.specimenSignature || null, registeredAt: '' };
      const userMap = Store?.getUserSignatures ? Store.getUserSignatures() : {};
      const userRec = curEmail ? userMap[curEmail] : null;
      const allReqs = Store?.getChangeRequests
        ? Store.getChangeRequests()
        : (() => {
            try {
              return JSON.parse(localStorage.getItem(CHANGE_REQUESTS_KEY) || '[]');
            } catch (_e) {
              return [];
            }
          })();
      const historyList = Store?.getSigHistory ? Store.getSigHistory() : [];

      const matchesCurrentUser = (rec) => {
        if (!rec) return false;
        if (curUid && rec.ownerUid && String(rec.ownerUid) === curUid) return true;
        const rEmail = String(rec.ownerEmail || rec.email || '').trim().toLowerCase();
        if (curEmail && rEmail) return rEmail === curEmail;
        if (!rEmail && !rec.ownerUid && identity.roleKey) {
          return String(rec.roleKey || '').toLowerCase() === String(identity.roleKey).toLowerCase();
        }
        return false;
      };

      const userReqs = (Array.isArray(allReqs) ? allReqs : []).filter(matchesCurrentUser);
      const userHist = (Array.isArray(historyList) ? historyList : []).filter(matchesCurrentUser);
      const latestReq = userReqs[0] || null;
      const latestApprovedReq = userReqs.find((r) => r.status === 'approved') || null;
      const archivedHist = userHist.find((h) => h && h.status === 'Archived') || null;

      let statusText = '';
      let statusTone = 'approved';
      let metaText = '';
      let reasonText = '';
      let oldSig = null;
      let newSig = null;
      let newEmptyNote = 'No change submitted yet';

      if (latestReq && latestReq.status === 'pending') {
        statusText = 'Pending Admin Approval';
        statusTone = 'pending';
        metaText = latestReq.submittedAt ? `Submitted ${latestReq.submittedAt}` : '';
        reasonText = latestReq.reason ? `Reason: ${latestReq.reason}` : '';
        oldSig = latestReq.currentSignature || sigState.specimenSignature || userRec?.previousSignature || archivedHist?.signatureDataUrl || null;
        newSig = latestReq.proposedSignature || null;
      } else if (latestReq && latestReq.status === 'approved') {
        statusText = 'Approved • Active';
        statusTone = 'approved';
        metaText = latestReq.reviewedAt ? `Approved ${latestReq.reviewedAt}` : (userRec?.updatedAt ? `Updated ${userRec.updatedAt}` : '');
        reasonText = latestReq.reason
          ? `Reason: ${latestReq.reason}${latestReq.proposedName ? ` • Updated Name: ${latestReq.proposedName}` : ''}`
          : '';
        oldSig = latestReq.currentSignature || userRec?.previousSignature || archivedHist?.signatureDataUrl || null;
        newSig = latestReq.proposedSignature || sigState.specimenSignature || userRec?.specimenSignature || null;
      } else if (latestReq && latestReq.status === 'rejected') {
        statusText = 'Rejected — Previous Active';
        statusTone = 'rejected';
        metaText = latestReq.reviewedAt ? `Reviewed ${latestReq.reviewedAt}` : (latestReq.submittedAt ? `Submitted ${latestReq.submittedAt}` : '');
        reasonText = `${latestReq.reason ? `Reason: ${latestReq.reason}` : ''}${latestReq.adminNote ? `${latestReq.reason ? ' • ' : ''}Note: ${latestReq.adminNote}` : ''}`;
        oldSig = sigState.specimenSignature || latestReq.currentSignature || userRec?.specimenSignature || null;
        newSig = latestReq.proposedSignature || null;
      } else if (userRec?.previousSignature || (sigState.specimenSignature && archivedHist)) {
        statusText = 'Approved • Active';
        statusTone = 'approved';
        metaText = userRec?.updatedAt ? `Updated ${userRec.updatedAt}` : (sigState.registeredAt ? `Registered ${sigState.registeredAt}` : '');
        oldSig = userRec?.previousSignature || latestApprovedReq?.currentSignature || archivedHist?.signatureDataUrl || null;
        newSig = sigState.specimenSignature || userRec?.specimenSignature || null;
      } else if (sigState.specimenSignature) {
        statusText = 'Active Signature';
        statusTone = 'approved';
        metaText = sigState.registeredAt ? `Registered ${sigState.registeredAt}` : '';
        oldSig = sigState.specimenSignature;
        newSig = null;
      } else {
        card.classList.add('hidden');
        return;
      }

      card.classList.remove('hidden');
      if (pill) {
        pill.textContent = statusText;
        pill.className = `sig-user-status-pill is-${statusTone}`;
      }
      if (meta) {
        meta.textContent = metaText;
      }
      if (reasonEl) {
        if (reasonText) {
          reasonEl.textContent = reasonText;
          reasonEl.classList.remove('hidden');
        } else {
          reasonEl.textContent = '';
          reasonEl.classList.add('hidden');
        }
      }
      setSigComparisonFrame(oldFrame, oldSig, 'No prior signature');
      setSigComparisonFrame(newFrame, newSig, newEmptyNote);
    }

    function openSigChangeModal() {
      settingsModal?.classList.add('hidden');
      sigBanner?.classList.add('hidden');
      renderSigChangeModalState();
      sigChangeModal?.classList.remove('hidden');
      requestAnimationFrame(() => {
        if (!sigChangePad) {
          sigChangePad = createFallbackCanvasPad(sigCanvas);
        } else {
          sigChangePad.clear();
          sigChangePad.resize();
        }
        updateGlobalSigLivePreview();
      });
    }

    if (sigChangeModal) {
      sigChangeModal.__renderComparisonState = renderSigChangeModalState;
    }

    document.getElementById('openSigChangeModalBtn')?.addEventListener('click', openSigChangeModal);

    const soundBtn = document.getElementById('toggleButtonSoundBtn');
    const soundItem = document.getElementById('soundSettingsItem');
    const SPEAKER_ON_SVG = `
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
        <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
        <path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
      </svg>`;
    const SPEAKER_OFF_SVG = `
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
        <line x1="23" y1="9" x2="17" y2="15"></line>
        <line x1="17" y1="9" x2="23" y2="15"></line>
      </svg>`;

    function syncSoundToggleUI() {
      const enabled = isButtonSoundEnabled();
      if (soundBtn) {
        soundBtn.innerHTML = enabled ? SPEAKER_ON_SVG : SPEAKER_OFF_SVG;
        soundBtn.classList.toggle('primary-3d-btn', enabled);
        soundBtn.classList.toggle('ghost-3d-btn', !enabled);
        soundBtn.setAttribute('data-sound-state', enabled ? 'on' : 'off');
        soundBtn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
      }
      if (soundItem) {
        soundItem.setAttribute('data-label', enabled ? 'Button Sound: On' : 'Button Sound: Off');
      }
    }

    syncSoundToggleUI();
    soundBtn?.addEventListener('click', () => {
      const next = !isButtonSoundEnabled();
      setButtonSoundEnabled(next);
      syncSoundToggleUI();
      if (next) playButtonClickSound();
    });

    function closeSigChangeModal() {
      sigChangeModal?.classList.add('hidden');
    }

    function closeAvatarViewerModal() {
      avatarViewerModal?.classList.add('hidden');
    }

    document.getElementById('closeAvatarViewerBtn')?.addEventListener('click', closeAvatarViewerModal);
    bindBackdropDismiss(avatarViewerModal, closeAvatarViewerModal);

    document.getElementById('viewerChangeAvatarBtn')?.addEventListener('click', () => {
      document.getElementById('avatarFileInput')?.click();
    });

    document.getElementById('deleteAvatarBtn')?.addEventListener('click', () => {
      removeUserAvatar(resolveUserIdentity());
      refreshTopbarIdentity();
      closeAvatarViewerModal();
    });

    document.getElementById('closeSigChangeModalBtn')?.addEventListener('click', closeSigChangeModal);
    document.getElementById('cancelGlobalSigChangeBtn')?.addEventListener('click', closeSigChangeModal);
    bindBackdropDismiss(sigChangeModal, closeSigChangeModal);

    document.getElementById('clearGlobalSigChangeBtn')?.addEventListener('click', () => {
      sigBanner?.classList.add('hidden');
      sigChangePad?.clear();
      updateGlobalSigLivePreview();
    });

    document.getElementById('globalSigChangeForm')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const reasonEl = document.getElementById('globalSigReason');
      const nameEl = document.getElementById('globalSigNewName');
      const reason = (reasonEl?.value || '').trim();
      const proposedName = (nameEl?.value || '').trim();

      if (!reason) {
        if (sigBanner) {
          sigBanner.textContent = 'Please enter the reason for your Signature Change request.';
          sigBanner.classList.remove('hidden');
          sigBanner.classList.add('error');
        }
        reasonEl?.focus();
        return;
      }

      if (!sigChangePad || sigChangePad.isEmpty()) {
        if (sigBanner) {
          sigBanner.textContent = 'Please sign on the canvas before submitting.';
          sigBanner.classList.remove('hidden');
          sigBanner.classList.add('error');
        }
        return;
      }

      const identity = resolveUserIdentity();
      submitSignatureChange(identity, {
        proposedName,
        reason,
        proposedSignature: sigChangePad.toDataURL(),
      });

      e.target.reset();
      sigChangePad.clear();
      closeSigChangeModal();

      if (settingsFeedback) {
        settingsFeedback.textContent =
          'Signature Change Request submitted to Admin Signature Registry!';
        settingsFeedback.classList.remove('hidden', 'error');
      }
      settingsModal?.classList.remove('hidden');
      global.dispatchEvent(new CustomEvent('leyeco:sig-request-submitted'));
    });

    // Delete Account Confirmation
    document.getElementById('openDeleteAccountModalBtn')?.addEventListener('click', () => {
      settingsModal?.classList.add('hidden');
      deleteModal?.classList.remove('hidden');
    });

    document.getElementById('cancelGlobalDeleteBtn')?.addEventListener('click', () => {
      deleteModal?.classList.add('hidden');
    });

    bindBackdropDismiss(deleteModal, () => {
      deleteModal?.classList.add('hidden');
    });

    global.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const sigSecModal = document.getElementById('globalSigSecurityModal');
      if (sigSecModal && !sigSecModal.classList.contains('hidden')) {
        // Mandatory security gate: cannot dismiss via Escape
        e.preventDefault();
        return;
      } else if (sigChangeModal && !sigChangeModal.classList.contains('hidden')) {
        closeSigChangeModal();
      } else if (deleteModal && !deleteModal.classList.contains('hidden')) {
        deleteModal.classList.add('hidden');
      } else if (settingsModal && !settingsModal.classList.contains('hidden')) {
        settingsModal.classList.add('hidden');
      }
    });

    document.getElementById('confirmGlobalDeleteBtn')?.addEventListener('click', async (ev) => {
      const btn = ev.currentTarget;
      if (btn && btn.disabled) return;
      if (btn) {
        btn.disabled = true;
        btn.textContent = 'Deleting...';
      }
      const identity = resolveUserIdentity();
      let targetEmail = '';
      let targetUid = '';
      try {
        const current = JSON.parse(localStorage.getItem(CURRENT_USER_KEY) || 'null');
        targetEmail = String(current?.email || identity.email || '').trim().toLowerCase();
        targetUid = String(current?.uid || '').trim();
      } catch (err) {
        targetEmail = String(identity.email || '').trim().toLowerCase();
      }

      try {
        await window.LeyecoData.fetch('auth/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'delete_account' }),
        });
      } catch (err) {
        // ignore offline error
      }

      if (identity.isApprover) {
        try {
          const profiles = JSON.parse(localStorage.getItem(USERS_SIG_KEY) || '{}');
          delete profiles[identity.roleKey];
          localStorage.setItem(USERS_SIG_KEY, JSON.stringify(profiles));
        } catch (err) {
          // ignore
        }
      }

      try {
        const avatarMap = getSavedAvatarMap();
        getUserAvatarKeys(identity).forEach((k) => {
          delete avatarMap[k];
        });
        localStorage.setItem(AVATARS_STORAGE_KEY, JSON.stringify(avatarMap));
      } catch (err) {
        // ignore
      }

      try {
        if (targetEmail || targetUid) {
          localStorage.removeItem('leyeco_accounts_v1');

          const userSigs = JSON.parse(localStorage.getItem('leyeco_user_signatures_v1') || '{}');
          Object.keys(userSigs).forEach((k) => {
            const entry = userSigs[k];
            const kLower = String(k || '').trim().toLowerCase();
            const eEmail = String(entry?.email || '').trim().toLowerCase();
            const eUid = String(entry?.uid || '').trim();
            if (
              (targetEmail && (kLower === targetEmail || eEmail === targetEmail)) ||
              (targetUid && (k === targetUid || eUid === targetUid))
            ) {
              delete userSigs[k];
            }
          });
          localStorage.setItem('leyeco_user_signatures_v1', JSON.stringify(userSigs));

          const mirror = JSON.parse(localStorage.getItem('leyeco_firebase_mirror_v1') || 'null');
          if (mirror && typeof mirror === 'object') {
            if (Array.isArray(mirror.users)) {
              mirror.users = mirror.users.filter(
                (u) =>
                  (!targetEmail || String(u?.email || '').trim().toLowerCase() !== targetEmail) &&
                  (!targetUid || String(u?.uid || '').trim() !== targetUid)
              );
            }
            if (Array.isArray(mirror.login_history) && targetEmail) {
              mirror.login_history = mirror.login_history.filter(
                (h) => String(h?.email || '').trim().toLowerCase() !== targetEmail
              );
            }
            if (mirror.user_signatures && typeof mirror.user_signatures === 'object') {
              Object.keys(mirror.user_signatures).forEach((k) => {
                const entry = mirror.user_signatures[k];
                if (
                  (targetEmail && (k.toLowerCase() === targetEmail || String(entry?.email || '').toLowerCase() === targetEmail)) ||
                  (targetUid && (k === targetUid || String(entry?.uid || '') === targetUid))
                ) {
                  delete mirror.user_signatures[k];
                }
              });
            }
            localStorage.setItem('leyeco_firebase_mirror_v1', JSON.stringify(mirror));
          }
        }
      } catch (err) {
        // ignore
      }

      localStorage.removeItem(CURRENT_USER_KEY);
      localStorage.removeItem('leyeco_firebase_session_v1');
      try {
        sessionStorage.removeItem(SESSION_SIG_VERIFIED_KEY);
      } catch (e) {
        // ignore
      }
      deleteModal?.classList.add('hidden');
      window.location.replace('../auth/index.html');
    });
  }

  let sigSecurityPad = null;
  let sigSecurityPendingCallback = null;

  function getSessionSecurityToken(identity) {
    const cached = readCachedSessionUser();
    if (cached?.loginSessionId) return String(cached.loginSessionId);
    if (cached?.email) return `email:${String(cached.email).toLowerCase()}`;
    if (identity?.email) return `email:${String(identity.email).toLowerCase()}`;
    return `role:${String(identity?.roleKey || 'staff').toLowerCase()}`;
  }

  function hasCompletedSignatureSecurity(roleOverride = '') {
    const Store = global.LeyecoRequisitionStore;
    const identity = resolveUserIdentity();
    if (identity.isSessionAdmin || identity.isAdmin) return true;
    const cached = readCachedSessionUser();
    if (!cached) return true;
    if (!Store?.getCurrentUserSignatureState) return true;

    const sigState = Store.getCurrentUserSignatureState(roleOverride || identity.roleKey);
    if (!sigState.hasSignature) return false;

    const expectedToken = getSessionSecurityToken(identity);
    try {
      return sessionStorage.getItem(SESSION_SIG_VERIFIED_KEY) === expectedToken;
    } catch (e) {
      return false;
    }
  }

  function openSignatureSecurityModal({ warningMsg = '', onVerified = null, forceSetup = false } = {}) {
    ensureSettingsModals();
    const Store = global.LeyecoRequisitionStore;
    const identity = resolveUserIdentity();
    const sigState = Store?.getCurrentUserSignatureState
      ? Store.getCurrentUserSignatureState(identity.roleKey)
      : { hasSignature: Boolean(identity.specimenSignature), fullName: identity.name, role: identity.role, department: identity.department, email: identity.email, roleKey: identity.roleKey };

    const isSetupMode = forceSetup || !sigState.hasSignature;
    const modal = document.getElementById('globalSigSecurityModal');
    const titleEl = document.getElementById('globalSigSecurityTitle');
    const padLabelEl = document.getElementById('globalSigSecurityPadLabel');
    const bannerEl = document.getElementById('globalSigSecurityBanner');
    const canvasEl = document.getElementById('globalSigSecurityCanvas');
    const previewImgEl = document.getElementById('globalSigSecurityPreviewImg');
    const previewNameEl = document.getElementById('globalSigSecurityPreviewName');
    const previewRoleEl = document.getElementById('globalSigSecurityPreviewRole');
    const confirmBtn = document.getElementById('confirmGlobalSigSecurityBtn');
    const clearBtn = document.getElementById('clearGlobalSigSecurityBtn');
    if (!modal || !canvasEl) return;

    sigSecurityPendingCallback = typeof onVerified === 'function' ? onVerified : null;
    modal.dataset.securityMode = isSetupMode ? 'setup' : 'verify';

    if (titleEl) {
      titleEl.textContent = 'Signature required';
    }
    if (padLabelEl) {
      padLabelEl.textContent = 'Signature';
    }
    if (previewNameEl) {
      previewNameEl.textContent = String(sigState.fullName || identity.name || 'STAFF USER').toUpperCase();
    }
    if (previewRoleEl) {
      previewRoleEl.textContent = 'Signature Over Printed Name';
    }
    if (confirmBtn) {
      const actionTitle = isSetupMode ? 'Register & Unlock' : 'Verify & Unlock';
      confirmBtn.setAttribute('aria-label', actionTitle);
      confirmBtn.setAttribute('title', actionTitle);
    }

    if (bannerEl) {
      if (warningMsg) {
        bannerEl.textContent = warningMsg;
        bannerEl.classList.remove('hidden', 'success');
        bannerEl.classList.add('error');
      } else {
        bannerEl.textContent = '';
        bannerEl.classList.add('hidden');
        bannerEl.classList.remove('error', 'success');
      }
    }

    function updateSecurityLivePreview() {
      if (!previewImgEl || !sigSecurityPad) return;
      if (!sigSecurityPad.isEmpty()) {
        previewImgEl.src = sigSecurityPad.toDataURL();
        previewImgEl.classList.remove('hidden');
      } else {
        previewImgEl.removeAttribute('src');
        previewImgEl.classList.add('hidden');
      }
    }

    if (!modal.dataset.bound) {
      modal.dataset.bound = '1';

      let secRaf = 0;
      const scheduleSecPreview = () => {
        if (secRaf) return;
        secRaf = requestAnimationFrame(() => {
          secRaf = 0;
          updateSecurityLivePreview();
        });
      };
      ['pointerdown', 'pointermove', 'mousedown', 'mousemove', 'touchstart', 'touchmove'].forEach((evt) => {
        canvasEl.addEventListener(evt, scheduleSecPreview, { passive: true });
      });
      ['pointerup', 'mouseup', 'touchend', 'pointercancel'].forEach((evt) => {
        canvasEl.addEventListener(evt, () => setTimeout(updateSecurityLivePreview, 12));
      });

      clearBtn?.addEventListener('click', () => {
        bannerEl?.classList.add('hidden');
        sigSecurityPad?.clear();
        updateSecurityLivePreview();
      });

      confirmBtn?.addEventListener('click', () => {
        if (bannerEl) {
          bannerEl.classList.add('hidden');
          bannerEl.classList.remove('error', 'success');
        }
        if (!sigSecurityPad || sigSecurityPad.isEmpty()) {
          if (bannerEl) {
            bannerEl.textContent = 'Please draw your signature on the pad first.';
            bannerEl.classList.remove('hidden', 'success');
            bannerEl.classList.add('error');
          }
          return;
        }

        const dataUrl = sigSecurityPad.toDataURL();
        const curIdentity = resolveUserIdentity();
        const curState = Store?.getCurrentUserSignatureState
          ? Store.getCurrentUserSignatureState(curIdentity.roleKey)
          : curIdentity;
        const mode = modal.dataset.securityMode || 'verify';

        const proceedUnlock = () => {
          if (mode === 'setup' && Store?.registerUserInitialSignature) {
            Store.registerUserInitialSignature({
              email: curState.email || curIdentity.email,
              fullName: curState.fullName || curIdentity.name,
              role: curState.role || curIdentity.role,
              department: curState.department || curIdentity.department,
              roleKey: curIdentity.roleKey,
              signatureDataUrl: dataUrl,
            });
          }

          Store?.setSessionLoginSignature?.(dataUrl);

          try {
            sessionStorage.setItem(SESSION_SIG_VERIFIED_KEY, getSessionSecurityToken(curIdentity));
            sessionStorage.removeItem(SESSION_SIG_GATE_PENDING_KEY);
          } catch (e) {
            // ignore
          }

          sigGateActiveThisLoad = false;
          modal.classList.add('hidden');
          document.body?.classList?.remove('sig-security-locked');
          sigSecurityPad.clear();
          refreshTopbarIdentity();
          try {
            global.dispatchEvent(new CustomEvent('leyeco:signature-verified', { detail: { mode } }));
          } catch (e) {
            // ignore
          }

          showHeadsUpNotification({
            title: 'Signature Now Active',
            message:
              mode === 'setup'
                ? 'Official signature registered and now active. Document signing is unlocked.'
                : 'Signature verified and now active for this session. Document signing is unlocked.',
            type: 'signature',
            playSound: false,
            notifyDevice: false,
          });

          try {
            const sigActorName = curState.fullName || curIdentity.name || 'User';
            const sigActorEmail = curState.email || curIdentity.email || '';
            const sigActorRole = curState.role || curIdentity.role || 'Staff';
            const sigActorUid = global.LeyecoFirebaseSDK?.getAuthUser?.()?.uid || curIdentity.uid || '';
            if (Store?.addNotification) {
              Store.addNotification(
                {
                  targetRole: 'User',
                  targetUid: sigActorUid,
                  targetEmail: sigActorEmail,
                  title: 'Signature Now Active',
                  message: `Hi ${sigActorName}, your signature is now active for your ${sigActorRole} session.`,
                  type: 'signature',
                  ref: sigActorEmail || sigActorRole,
                },
                {
                  extraEmails: sigActorEmail ? [sigActorEmail] : [],
                  stage: `${sigActorRole} Session`,
                  actions: [{ label: 'Open Portal', url: window.location.pathname || '/html/auth/index.html', variant: 'primary' }],
                }
              );
              if (String(sigActorRole).toLowerCase() !== 'admin') {
                Store.addNotification(
                  {
                    targetRole: 'Admin',
                    title: 'Signature Now Active',
                    message: `${sigActorName} (${sigActorRole}${sigActorEmail ? ` • ${sigActorEmail}` : ''}) completed signature security check and is now active.`,
                    type: 'signature',
                    ref: sigActorEmail || sigActorRole,
                  },
                  {
                    stage: 'Signature Security Active',
                    actions: [{ label: 'View Login History', url: '/html/admin/dashboard.html?view=login-history', variant: 'primary' }],
                  }
                );
              }
            }
          } catch (e) {
            // ignore notification dispatch errors
          }

          global.LeyecoData?.fetch?.('auth/record_login_event', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              full_name: curState.fullName || curIdentity.name || '',
              email: curState.email || curIdentity.email || '',
              role: curState.role || curIdentity.role || '',
              department: curState.department || curIdentity.department || '',
              method: mode === 'setup' ? 'Initial Signature Setup' : 'Signature Verified',
              status: 'Verified',
            }),
          }).catch(() => {});

          const cb = sigSecurityPendingCallback;
          sigSecurityPendingCallback = null;
          if (typeof cb === 'function') {
            cb();
          }
        };

        if (mode !== 'setup' && Store?.runWithSignatureMatchCheck) {
          Store.runWithSignatureMatchCheck({
            drawnDataUrl: dataUrl,
            phase: 'login',
            roleKey: curIdentity.roleKey,
            buttonEl: confirmBtn,
            onMismatch: (res) => {
              if (bannerEl) {
                bannerEl.textContent =
                  res?.message || 'Signature does not match your official registered signature. Access denied.';
                bannerEl.classList.remove('hidden', 'success');
                bannerEl.classList.add('error');
              }
            },
            onVerified: proceedUnlock,
          });
          return;
        }

        proceedUnlock();
      });
    }

    modal.classList.remove('hidden');
    document.body?.classList?.add('sig-security-locked');
    requestAnimationFrame(() => {
      if (!sigSecurityPad) {
        sigSecurityPad = createFallbackCanvasPad(canvasEl);
      } else {
        sigSecurityPad.clear();
        sigSecurityPad.resize();
      }
      updateSecurityLivePreview();
    });
  }

  function requireSignatureSecurity({ actionLabel = 'sign documents', onVerified = null } = {}) {
    if (hasCompletedSignatureSecurity()) return true;
    const Store = global.LeyecoRequisitionStore;
    const identity = resolveUserIdentity();
    const sigState = Store?.getCurrentUserSignatureState
      ? Store.getCurrentUserSignatureState(identity.roleKey)
      : { hasSignature: false };
    const warningMsg = !sigState.hasSignature
      ? `Signing is locked: register your official account signature first before you can ${actionLabel}.`
      : `Security check required: draw and verify your signature for this login session before you can ${actionLabel}.`;
    openSignatureSecurityModal({ warningMsg, onVerified });
    return false;
  }

  function syncSettingsRoleVisibility() {
    const isAdmin = resolveUserIdentity().isAdmin;
    const sigItem = document.getElementById('sigChangeSettingsItem');
    const iconRow = document.querySelector('#globalSettingsModal .global-settings-icon-row');
    if (sigItem) {
      sigItem.classList.toggle('hidden', isAdmin);
    }
    if (iconRow) {
      iconRow.classList.toggle('two-items', isAdmin);
    }
  }

  function openSettingsModal(anchorEl = null) {
    ensureSettingsModals();
    syncSettingsRoleVisibility();
    document.getElementById('globalSettingsFeedback')?.classList.add('hidden');
    const modal = document.getElementById('globalSettingsModal');
    const dialog = modal?.querySelector('.global-settings-dialog');
    if (!modal) return;

    modal.classList.remove('hidden');

    if (dialog) {
      const targetEl = anchorEl || document.getElementById('popoverSettingsBtn') || document.getElementById('userPillBtn');
      const userCard = document.getElementById('userPopoverCard');
      const targetRect = targetEl ? targetEl.getBoundingClientRect() : null;
      const cardRect =
        userCard && getComputedStyle(userCard).visibility !== 'hidden'
          ? userCard.getBoundingClientRect()
          : null;
      const isMobile = window.innerWidth <= 768;

      const dialogWidth = dialog.offsetWidth || 210;
      const dialogHeight = dialog.offsetHeight || 96;

      if (isMobile) {
        const baseTop =
          cardRect && cardRect.height > 0 && targetRect && targetRect.height > 0
            ? Math.max(cardRect.bottom + 26, targetRect.bottom + 42)
            : cardRect && cardRect.height > 0
              ? cardRect.bottom + 26
              : targetRect && targetRect.height > 0
                ? targetRect.bottom + 42
                : 96;
        const maxTop = Math.max(12, window.innerHeight - dialogHeight - 12);
        const top = Math.min(Math.max(12, Math.round(baseTop)), maxTop);
        dialog.style.top = `${top}px`;
        dialog.style.left = '';
        dialog.style.right = '';
      } else if (targetRect && targetRect.width > 0 && targetRect.height > 0) {
        const baseTop =
          cardRect && cardRect.height > 0
            ? Math.max(cardRect.bottom + 26, targetRect.bottom + 42)
            : targetRect.bottom + 42;
        const maxTop = Math.max(12, window.innerHeight - dialogHeight - 12);
        const top = Math.min(Math.max(12, Math.round(baseTop)), maxTop);
        const centerX = targetRect.left + targetRect.width / 2;
        const maxLeft = Math.max(12, window.innerWidth - dialogWidth - 12);
        const left = Math.min(Math.max(12, Math.round(centerX - dialogWidth / 2)), maxLeft);
        dialog.style.top = `${top}px`;
        dialog.style.left = `${left}px`;
        dialog.style.right = 'auto';
      } else {
        dialog.style.top = '72px';
        dialog.style.left = '';
        dialog.style.right = '16px';
      }
    }
  }

  function openSignatureChangeModal() {
    if (resolveUserIdentity().isAdmin) return;
    ensureSettingsModals();
    syncSettingsRoleVisibility();
    document.getElementById('openSigChangeModalBtn')?.click();
  }

  function formatDisplayDeptLabel(dept) {
    const clean = String(dept || '').replace(/\s*\/\s*Internal Audit\b/gi, '').trim();
    return clean;
  }

  function refreshTopbarIdentity() {
    const identity = resolveUserIdentity();
    const pillBtn = document.getElementById('userPillBtn');
    const topbarAvatar = document.getElementById('topbarAvatarCircle');
    const popoverAvatar = document.getElementById('popoverAvatarCircle');
    const popName = document.getElementById('popoverUserName');
    const popRole = document.getElementById('popoverUserRole');
    const popSecondaryRole = document.getElementById('popoverUserSecondaryRole');
    const popDept = document.getElementById('popoverUserDept');

    const displayPrimaryRole = formatDisplayRole(identity.primaryRole || identity.role);
    const displaySecondaryRole = identity.secondaryRole ? formatDisplayRole(identity.secondaryRole) : '';
    const displayDept = formatDisplayDeptLabel(identity.department);
    const combinedRolesLabel = displaySecondaryRole
      ? `${displayPrimaryRole} / ${displaySecondaryRole}`
      : displayPrimaryRole;

    if (pillBtn) {
      pillBtn.setAttribute('aria-label', `${identity.name} (${combinedRolesLabel}${displayDept ? ` • ${displayDept}` : ''})`);
      pillBtn.removeAttribute('title');
    }
    if (topbarAvatar) topbarAvatar.innerHTML = renderAvatarInner(identity, 22);
    if (popoverAvatar) popoverAvatar.innerHTML = renderAvatarInner(identity, 42);
    if (popName) popName.textContent = identity.name;
    if (popRole) popRole.textContent = displayPrimaryRole;
    if (popSecondaryRole) {
      popSecondaryRole.textContent = displaySecondaryRole;
      popSecondaryRole.classList.toggle('hidden', !displaySecondaryRole);
    }
    if (popDept) {
      popDept.textContent = displayDept;
      popDept.classList.toggle('hidden', !displayDept);
    }
  }

  const PENDING_NAV_KEY = 'leyeco_pending_nav';

  function getPortalNotifications(roleKey) {
    if (global.LeyecoRequisitionStore?.getNotifications) {
      return global.LeyecoRequisitionStore.getNotifications(roleKey);
    }
    try {
      const list = JSON.parse(localStorage.getItem('leyeco_notifications_v1') || '[]');
      const cur = readCachedSessionUser() || {};
      const curUid = String(cur.uid || '').trim();
      const curEmail = String(cur.email || '').trim().toLowerCase();
      const norm = String(roleKey || '').toLowerCase();
      return list.filter((n) => {
        if (!n) return false;
        const nUid = String(n.targetUid || '').trim();
        const nEmail = String(n.targetEmail || '').trim().toLowerCase();
        const nRef = String(n.ref || '').trim().toLowerCase();
        const t = String(n.targetRole || 'All').toLowerCase();
        const title = String(n.title || '').toLowerCase();
        if (nUid) {
          if (!(curUid && nUid === curUid) && !(curEmail && (nEmail === curEmail || nRef === curEmail))) return false;
          return true;
        }
        if (nEmail) {
          return Boolean(curEmail && nEmail === curEmail);
        }
        if (t === 'user' || title.includes('account activated') || title.includes('account approved')) {
          return Boolean(curEmail && nRef && nRef === curEmail);
        }
        if (!roleKey) return true;
        if (t === 'all' || t === norm) return true;
        if (norm.includes('bac') && t.includes('bac')) return true;
        if (norm === 'warehouse section head' && t === 'warehouse section head') return true;
        if (norm === 'warehouse head' && t === 'warehouse head') return true;
        return false;
      });
    } catch (e) {
      return [];
    }
  }

  function markNotifReadById(id) {
    if (global.LeyecoRequisitionStore?.markNotificationRead) {
      global.LeyecoRequisitionStore.markNotificationRead(id);
    } else {
      try {
        const list = JSON.parse(localStorage.getItem('leyeco_notifications_v1') || '[]');
        const hit = list.find((item) => Number(item.id) === Number(id));
        if (hit) {
          hit.read = true;
          hit.readAt = new Date().toLocaleString();
        }
        localStorage.setItem('leyeco_notifications_v1', JSON.stringify(list));
      } catch (e) {
        // ignore
      }
    }
  }

  function resolveNotificationRoute(n) {
    if (!n) return null;
    const title = String(n.title || '').toLowerCase();
    const target = String(n.targetRole || '').toLowerCase();
    const type = String(n.type || '').toLowerCase();
    const ref = String(n.ref || '').trim();

    if (
      title.includes('incoming delivery') ||
      (type === 'delivery' &&
        (title.includes('issued') || ref.toUpperCase().startsWith('PO-')) &&
        !title.includes('completed') &&
        !title.includes('closed'))
    ) {
      if (target === 'requestor') {
        return { pagePath: 'requestor/dashboard.html', view: 'history', ref };
      }
      return { pagePath: 'warehouse/receiving.html', view: 'inspect', ref };
    }

    if (type === 'delivery' || title.includes('completed') || title.includes('closed')) {
      if (target === 'purchaser') {
        return { pagePath: 'procurement/po_hub.html', view: 'history', ref };
      }
      if (target === 'requestor') {
        return { pagePath: 'requestor/dashboard.html', view: 'history', ref };
      }
      return { pagePath: 'warehouse/receiving.html', view: 'archive', ref };
    }

    if (target === 'canvasing' || target === 'canvassing' || target === 'canvasser' || target === 'bac secretary' || target === 'purchaser') {
      return { pagePath: 'bac/canvassing.html', view: 'form', ref };
    }

    if (
      target === 'bac' ||
      target === 'bac member' ||
      target === 'bac member 2' ||
      target === 'bac vice-chairperson' ||
      target === 'bac vice -chairperson' ||
      target === 'bac chairperson'
    ) {
      return { pagePath: 'bac/abstract.html', view: 'form', ref };
    }

    if (type === 'aoc' || title.includes('aoc') || title.includes('abstract')) {
      return { pagePath: 'bac/abstract.html', view: 'form', ref };
    }

    if (title.includes('canvass')) {
      return { pagePath: 'bac/canvassing.html', view: 'form', ref };
    }

    if (title.includes('account activated') || (target === 'user' && title.includes('account'))) {
      const cached = readCachedSessionUser();
      const home = cached?.role ? global.LeyecoData?.roleRedirect?.(cached.role) : '';
      if (home) {
        return { pagePath: String(home).replace(/^\.\.\//, ''), view: '', ref };
      }
      return { pagePath: 'requestor/dashboard.html', view: '', ref };
    }

    if (
      target !== 'admin' &&
      !title.includes('security signature registered') &&
      (title.includes('signature request') || (type === 'signature' && title.includes('signature') && !ref.toUpperCase().startsWith('RF-')))
    ) {
      return { modal: 'sig-change', ref };
    }

    if (target === 'admin' || title.includes('signature change') || title.includes('registration')) {
      if (title.includes('registration') || title.includes('account')) {
        return { pagePath: 'admin/dashboard.html', view: 'approvals', ref };
      }
      if (
        type === 'requisition' ||
        ref.toUpperCase().startsWith('RF-') ||
        title.includes('requisition') ||
        (type === 'warning' && ref.toUpperCase().startsWith('RF-'))
      ) {
        return { pagePath: 'admin/dashboard.html', view: 'requisitions', ref };
      }
      return { pagePath: 'admin/dashboard.html', view: 'sig-requests', ref };
    }

    if (target === 'department head') {
      return { pagePath: 'approvals/dept_head.html', view: 'awaiting', ref };
    }
    if (target === 'warehouse section head') {
      return { pagePath: 'approvals/warehouse_check.html', view: 'awaiting', ref };
    }
    if (target === 'budget officer') {
      return { pagePath: 'approvals/budget_officer.html', view: 'awaiting', ref };
    }
    if (target === 'auditor') {
      return { pagePath: 'approvals/auditor.html', view: 'awaiting', ref };
    }
    if (target === 'general manager') {
      return { pagePath: 'approvals/general_manager.html', view: 'awaiting', ref };
    }

    if (target === 'requestor' || target === 'user') {
      if (title.includes('disapproved') || title.includes('returned')) {
        return { pagePath: 'requestor/dashboard.html', view: 'returned', ref };
      }
      if (title.includes('ready for bac') || title.includes('approved')) {
        return { pagePath: 'requestor/dashboard.html', view: 'approved', ref };
      }
      return { pagePath: 'requestor/dashboard.html', view: 'pending', ref };
    }

    if (ref.toUpperCase().startsWith('PO-')) {
      return { pagePath: 'bac/canvassing.html', view: 'form', ref };
    }
    return null;
  }

  function closeUserPopoverImmediately(forceKeepClosed = true) {
    const wrap = document.getElementById('userMenuWrap');
    const pillBtn = document.getElementById('userPillBtn');
    const settingsModal = document.getElementById('globalSettingsModal');

    settingsModal?.__cancelHoverClose?.();
    settingsModal?.classList.add('hidden');

    if (wrap) {
      wrap.classList.remove('open', 'hover-open');
      if (forceKeepClosed) {
        wrap.classList.add('force-closed');
      } else {
        wrap.classList.remove('force-closed');
      }
    }
    pillBtn?.setAttribute('aria-expanded', 'false');
    pillBtn?.blur();
  }

  function closeNotifPopoverImmediately(forceKeepClosed = true) {
    const notifWrap = document.getElementById('notifMenuWrap');
    const notifBtn = document.getElementById('notifBellBtn');
    const settingsWrap = document.getElementById('notifSettingsWrap');
    const settingsDropdown = document.getElementById('notifSettingsDropdown');
    const settingsBtn = document.getElementById('notifSettingsBtn');

    settingsWrap?.classList.remove('open');
    settingsDropdown?.classList.add('hidden');
    settingsBtn?.setAttribute('aria-expanded', 'false');

    if (notifWrap) {
      notifWrap.classList.remove('open', 'hover-open');
      if (forceKeepClosed) {
        notifWrap.classList.add('force-closed');
      } else {
        notifWrap.classList.remove('force-closed');
      }
    }
    notifBtn?.setAttribute('aria-expanded', 'false');
    notifBtn?.blur();
  }

  function navigateFromNotification(n) {
    if (!n) return;
    markNotifReadById(n.id);
    closeNotifPopoverImmediately();
    closeNotificationHistoryView(true);
    renderTopbarNotifications();

    const route = resolveNotificationRoute(n);
    if (!route) return;

    if (route.modal === 'sig-change') {
      openSignatureChangeModal();
      return;
    }

    const cachedUser = readCachedSessionUser();
    if (cachedUser && !isRoleAllowedOnPath(cachedUser, '/' + route.pagePath)) {
      return;
    }

    const currentPath = window.location.pathname.replaceAll('\\', '/').toLowerCase();
    if (currentPath.endsWith('/' + route.pagePath.toLowerCase())) {
      global.__leyecoPendingNav = route;
      window.dispatchEvent(new CustomEvent('leyeco:navigate', { detail: route }));
      return;
    }

    try {
      sessionStorage.setItem(PENDING_NAV_KEY, JSON.stringify(route));
    } catch (e) {
      // ignore storage errors
    }
    window.location.href = '../' + route.pagePath;
  }

  let savedHeaderSnapshot = null;

  function ensureNotificationHistorySection() {
    const main = document.querySelector('main.main-content') || document.querySelector('main');
    if (!main) return null;

    let section = document.getElementById('notifHistoryView');
    if (section) return section;

    section = document.createElement('section');
    section.id = 'notifHistoryView';
    section.className = 'panel-card notif-history-panel-3d hidden no-print';
    section.innerHTML = `
      <div class="panel-head">
        <div>
          <h2>Notification History</h2>
        </div>
        <div class="notif-history-controls">
          <input type="text" id="notifHistorySearch" class="mini-search" placeholder="Search title, RF/PO ref, or message..." />
          <select id="notifHistoryFilter" class="filter-select" aria-label="Filter notification type">
            <option value="">All Types</option>
            <option value="delivery">Deliveries</option>
            <option value="signature">Signatures</option>
            <option value="aoc">AOC &amp; Bids</option>
            <option value="requisition">Requisitions</option>
            <option value="warning">Returned / Warnings</option>
            <option value="info">General Info</option>
          </select>
          <button type="button" id="notifClearHistoryBtn" class="notif-history-icon-btn notif-history-clear-btn" aria-label="Clear History" title="Clear History">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="3" y1="6" x2="18" y2="6"></line><line x1="3" y1="12" x2="13" y2="12"></line><line x1="3" y1="18" x2="11" y2="18"></line><line x1="16" y1="13" x2="22" y2="19"></line><line x1="22" y1="13" x2="16" y2="19"></line></svg>
          </button>
          <button type="button" id="notifHistoryBackBtn" class="notif-history-icon-btn notif-history-back-btn" aria-label="Close" title="Close">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>
      </div>
      <div id="notifHistoryList" class="notif-history-list"></div>
    `;

    const banner = main.querySelector('.alert-banner');
    if (banner && banner.nextSibling) {
      main.insertBefore(section, banner.nextSibling);
    } else {
      main.appendChild(section);
    }

    document.getElementById('notifHistorySearch')?.addEventListener('input', renderNotificationHistoryView);
    document.getElementById('notifHistoryFilter')?.addEventListener('change', renderNotificationHistoryView);
    document.getElementById('notifHistoryBackBtn')?.addEventListener('click', () => {
      closeNotificationHistoryView(false);
    });
    document.getElementById('notifClearHistoryBtn')?.addEventListener('click', () => {
      const roleKey = resolveUserIdentity().roleKey;
      if (global.LeyecoRequisitionStore?.clearReadNotifications) {
        global.LeyecoRequisitionStore.clearReadNotifications(roleKey);
      } else {
        try {
          const list = JSON.parse(localStorage.getItem('leyeco_notifications_v1') || '[]');
          const remaining = list.filter((n) => !n.read);
          localStorage.setItem('leyeco_notifications_v1', JSON.stringify(remaining));
        } catch (err) {
          // ignore
        }
      }
      renderNotificationHistoryView();
      renderTopbarNotifications();
    });

    return section;
  }

  function renderNotificationHistoryView() {
    const listEl = document.getElementById('notifHistoryList');
    if (!listEl) return;

    const identity = resolveUserIdentity();
    const q = (document.getElementById('notifHistorySearch')?.value || '').trim().toLowerCase();
    const typeFilter = (document.getElementById('notifHistoryFilter')?.value || '').trim().toLowerCase();

    const readItems = getPortalNotifications(identity.roleKey).filter((n) => {
      if (!n.read) return false;
      const matchesType = !typeFilter || String(n.type || 'info').toLowerCase() === typeFilter;
      const matchesSearch =
        !q ||
        (n.title || '').toLowerCase().includes(q) ||
        (n.message || '').toLowerCase().includes(q) ||
        (n.ref || '').toLowerCase().includes(q);
      return matchesType && matchesSearch;
    });

    if (!readItems.length) {
      listEl.innerHTML = `<div class="notif-empty">No viewed notifications in history match your current filter.</div>`;
      return;
    }

    listEl.innerHTML = readItems
      .map(
        (n) => `
          <div class="notif-history-card">
            <div class="notif-history-main">
              <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">
                <strong>${escapeHtml(formatDisplayNotifText(n.title))}</strong>
              </div>
              <p>${escapeHtml(formatDisplayNotifText(n.message))}</p>
              <div class="notif-history-meta">
                <span><strong>Received:</strong> ${escapeHtml(n.timestamp || '—')}</span>
                <span><strong>Viewed:</strong> ${escapeHtml(n.readAt || n.timestamp || 'Read')}</span>
                ${n.ref ? `<span><strong>Ref:</strong> ${escapeHtml(n.ref)}</span>` : ''}
              </div>
            </div>
            <button type="button" class="notif-history-icon-btn notif-history-delete-btn js-history-delete-btn" data-notif-id="${n.id}" aria-label="Delete Notification" title="Delete Notification">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path></svg>
            </button>
          </div>`
      )
      .join('');

    listEl.querySelectorAll('.js-history-delete-btn[data-notif-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number(btn.dataset.notifId);
        if (!Number.isFinite(id)) return;
        if (global.LeyecoRequisitionStore?.deleteNotificationById) {
          global.LeyecoRequisitionStore.deleteNotificationById(id);
        } else {
          try {
            const list = JSON.parse(localStorage.getItem('leyeco_notifications_v1') || '[]');
            const remaining = list.filter((x) => Number(x.id) !== id);
            localStorage.setItem('leyeco_notifications_v1', JSON.stringify(remaining));
          } catch (err) {
            // ignore
          }
        }
        renderNotificationHistoryView();
        renderTopbarNotifications();
      });
    });
  }

  function openNotificationHistoryView() {
    closeNotifPopoverImmediately();
    const main = document.querySelector('main.main-content') || document.querySelector('main');
    const historySection = ensureNotificationHistorySection();
    if (!main || !historySection) return;

    Array.from(main.children).forEach((child) => {
      if (
        child === historySection ||
        child.classList.contains('page-header') ||
        child.classList.contains('workspace-toolbar') ||
        child.classList.contains('alert-banner')
      ) {
        return;
      }
      child.classList.add('notif-suppressed-view');
    });

    const headerEl = main.querySelector('.page-header');
    if (headerEl && !savedHeaderSnapshot) {
      const h1 = headerEl.querySelector('h1');
      const p = headerEl.querySelector('p');
      const eyebrow = headerEl.querySelector('.eyebrow');
      savedHeaderSnapshot = {
        h1El: h1,
        pEl: p,
        eyebrowEl: eyebrow,
        h1Text: h1 ? h1.textContent : '',
        pText: p ? p.textContent : '',
        eyebrowText: eyebrow ? eyebrow.textContent : '',
      };
      if (eyebrow) eyebrow.textContent = 'Notifications & Alerts';
      if (h1) h1.textContent = 'Notification History';
      if (p) p.textContent = 'Inspect previously viewed notifications and jump directly to their related workspace views.';
    }

    historySection.classList.remove('hidden');
    renderNotificationHistoryView();
  }

  function closeNotificationHistoryView(skipRestoreHeader = false) {
    const main = document.querySelector('main.main-content') || document.querySelector('main');
    const historySection = document.getElementById('notifHistoryView');
    if (historySection) historySection.classList.add('hidden');

    if (main) {
      main.querySelectorAll('.notif-suppressed-view').forEach((el) => {
        el.classList.remove('notif-suppressed-view');
      });
    }

    if (!skipRestoreHeader && savedHeaderSnapshot) {
      if (savedHeaderSnapshot.eyebrowEl) savedHeaderSnapshot.eyebrowEl.textContent = savedHeaderSnapshot.eyebrowText;
      if (savedHeaderSnapshot.h1El) savedHeaderSnapshot.h1El.textContent = savedHeaderSnapshot.h1Text;
      if (savedHeaderSnapshot.pEl) savedHeaderSnapshot.pEl.textContent = savedHeaderSnapshot.pText;
    }
    savedHeaderSnapshot = null;
  }

  /* --------------------------------------------------------------------------
   * Messenger-Style Floating Top Heads-Up Banner + OS Device Alerts + Email
   * ----------------------------------------------------------------------- */
  const recentHeadsUpKeys = new Map();
  let swRegistrationPromise = null;

  function ensureServiceWorkerRegistered() {
    if (swRegistrationPromise) return swRegistrationPromise;
    if (!('serviceWorker' in navigator)) return Promise.resolve(null);
    swRegistrationPromise = navigator.serviceWorker
      .register('/sw.js', { scope: '/' })
      .catch(() => null);
    return swRegistrationPromise;
  }

  ensureServiceWorkerRegistered();

  function normalizeRoleForEmailMatch(role) {
    const r = String(role || '').trim().toLowerCase();
    if (!r) return '';
    if (r === 'warehouse head' || r === 'warehouse section head') return 'warehouse_head';
    if (r === 'auditor' || r === 'internal auditor') return 'auditor';
    if (r === 'bac_abstract' || r === 'bac abstract' || r === 'bac' || r.startsWith('bac member') || r.includes('chairperson')) {
      return 'bac_abstract';
    }
    if (r.includes('bac') || r.includes('canvass') || r.includes('canvas') || r === 'purchaser') return 'bac';
    return r;
  }

  function resolveEmailsForRoles(targetRoles, extraEmails = []) {
    const emailSet = new Set();
    const emailRe = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    const addIfValid = (val) => {
      const cleaned = String(val || '').trim().toLowerCase();
      if (cleaned && emailRe.test(cleaned)) emailSet.add(cleaned);
    };

    (Array.isArray(extraEmails) ? extraEmails : extraEmails ? [extraEmails] : []).forEach(addIfValid);

    const roleList = (Array.isArray(targetRoles) ? targetRoles : targetRoles ? [targetRoles] : [])
      .map(normalizeRoleForEmailMatch)
      .filter(Boolean);

    if (roleList.length) {
      const scanUserList = (list) => {
        if (!Array.isArray(list)) return;
        list.forEach((u) => {
          if (!u || !u.email) return;
          if (u.status && String(u.status).toLowerCase() !== 'active') return;
          const uRole = normalizeRoleForEmailMatch(u.role);
          const uSec = normalizeRoleForEmailMatch(u.secondary_role || u.secondaryRole);
          if (roleList.includes('all') || roleList.includes(uRole) || (uSec && roleList.includes(uSec))) {
            addIfValid(u.email);
          }
        });
      };

      ['leyeco_firebase_mirror_v1', 'leyeco_firebase_db_v1'].forEach((key) => {
        try {
          const dbRaw = JSON.parse(localStorage.getItem(key) || 'null');
          scanUserList(dbRaw?.users);
        } catch (e) {
          // ignore
        }
      });

      ['leyeco_current_user', 'leyeco_current_user_v1'].forEach((key) => {
        try {
          const cur = JSON.parse(localStorage.getItem(key) || 'null');
          if (cur?.email) {
            const cRole = normalizeRoleForEmailMatch(cur.role);
            const cSec = normalizeRoleForEmailMatch(cur.secondary_role || cur.secondaryRole);
            if (roleList.includes('all') || roleList.includes(cRole) || (cSec && roleList.includes(cSec))) {
              addIfValid(cur.email);
            }
          }
        } catch (e) {
          // ignore
        }
      });
    }

    return Array.from(emailSet);
  }

  function buildEmailActionsForNotification({ targetRoles, title = '', ref = '', actions = null }) {
    if (Array.isArray(actions) && actions.length) return actions;
    const roleList = (Array.isArray(targetRoles) ? targetRoles : targetRoles ? [targetRoles] : [])
      .map(normalizeRoleForEmailMatch)
      .filter(Boolean);
    const primaryRole = roleList[0] || '';
    const refStr = String(ref || '').trim();
    const refQ = refStr ? `&ref=${encodeURIComponent(refStr)}` : '';
    const lowerTitle = String(title || '').toLowerCase();

    const approverPageMap = {
      'department head': 'approvals/dept_head.html',
      warehouse_head: 'approvals/warehouse_check.html',
      'budget officer': 'approvals/budget_officer.html',
      auditor: 'approvals/auditor.html',
      'general manager': 'approvals/general_manager.html',
    };

    if (approverPageMap[primaryRole]) {
      const page = approverPageMap[primaryRole];
      if (lowerTitle.includes('new requisition') || (lowerTitle.includes('signed') && !lowerTitle.includes('forwarded'))) {
        return [
          {
            label: '✓ Review & Sign (Approve)',
            url: `/html/${page}?view=awaiting${refQ}&emailAction=approve`,
            variant: 'approve',
          },
          {
            label: '✕ Disapprove / Return',
            url: `/html/${page}?view=awaiting${refQ}&emailAction=disapprove`,
            variant: 'reject',
          },
        ];
      }
      return [
        {
          label: 'Open Approver Portal',
          url: `/html/${page}?view=awaiting${refQ}`,
          variant: 'primary',
        },
      ];
    }

    if (primaryRole === 'bac_abstract') {
      return [
        {
          label: 'Open BAC Abstract of Bids',
          url: `/html/bac/abstract.html?view=form${refQ}`,
          variant: 'primary',
        },
      ];
    }

    if (primaryRole === 'bac') {
      return [
        {
          label: 'Open Canvasing Purchase Order',
          url: `/html/bac/canvassing.html?view=form${refQ}`,
          variant: 'primary',
        },
      ];
    }

    const isReqForUser =
      primaryRole === 'requestor' ||
      (primaryRole === 'user' && (refStr.toUpperCase().startsWith('RF-') || lowerTitle.includes('rf-') || lowerTitle.includes('requisition') || lowerTitle.includes('bac') || lowerTitle.includes('signed') || lowerTitle.includes('submitted') || lowerTitle.includes('returned')));

    if (isReqForUser) {
      const viewName =
        lowerTitle.includes('disapproved') || lowerTitle.includes('returned')
          ? 'returned'
          : lowerTitle.includes('approved') || lowerTitle.includes('ready for bac')
            ? 'approved'
            : 'pending';
      return [
        {
          label: 'View Requisition & Tracker',
          url: `/html/requestor/dashboard.html?view=${viewName}${refQ}`,
          variant: 'primary',
        },
      ];
    }

    if (primaryRole === 'admin') {
      if (lowerTitle.includes('registration') || lowerTitle.includes('account')) {
        return [
          {
            label: '✓ Review & Accept',
            url: `/html/admin/dashboard.html?view=approvals${refQ}&emailAction=accept`,
            variant: 'approve',
          },
          {
            label: '✕ Review & Reject',
            url: `/html/admin/dashboard.html?view=approvals${refQ}&emailAction=reject`,
            variant: 'reject',
          },
        ];
      }
      if (lowerTitle.includes('signature')) {
        return [
          {
            label: 'Review Signature Request',
            url: `/html/admin/dashboard.html?view=sig-requests${refQ}`,
            variant: 'primary',
          },
        ];
      }
      return [
        {
          label: 'Open Admin Portal',
          url: `/html/admin/dashboard.html?view=approvals${refQ}`,
          variant: 'primary',
        },
      ];
    }

    return [];
  }

  async function sendEmailNotification({ to, targetRoles, title, message, ref = '', stage = '', actions = null }) {
    const recipients = resolveEmailsForRoles(targetRoles, to);
    if (!recipients.length || !message) return false;
    const resolvedActions = buildEmailActionsForNotification({ targetRoles, title, ref, actions });
    try {
      const res = await fetch('/api/notifications/email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'LeyecoApp',
        },
        body: JSON.stringify({
          to: recipients,
          title: formatDisplayNotifText(title || 'LEYECO III Notification'),
          message: formatDisplayNotifText(message),
          ref: String(ref || ''),
          stage: formatDisplayNotifText(stage || ''),
          actions: resolvedActions,
        }),
      });
      if (!res.ok) return false;
      const data = await res.json().catch(() => null);
      return Boolean(data && data.success);
    } catch (e) {
      return false;
    }
  }

  async function dispatchDeviceNotification({ title, message, tag = '' }) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return false;
    const cleanTitle = formatDisplayNotifText(title || 'LEYECO III');
    const cleanBody = formatDisplayNotifText(message || '');
    const notifOptions = {
      body: cleanBody,
      icon: '/assets/leyeco-logo.webp',
      badge: '/assets/leyeco-logo.webp',
      tag: tag || `leyeco-${Date.now()}`,
      renotify: true,
      data: { url: window.location.href },
    };
    try {
      const reg = await ensureServiceWorkerRegistered();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(cleanTitle, notifOptions);
        return true;
      }
    } catch (e) {
      // fall through to window.Notification
    }
    try {
      const n = new Notification(cleanTitle, notifOptions);
      n.onclick = () => {
        window.focus();
        n.close();
      };
      return true;
    } catch (e) {
      return false;
    }
  }

  function syncDevicePushButtonUI() {
    const btn = document.getElementById('notifDevicePushBtn');
    if (!btn) return;
    if (!('Notification' in window)) {
      btn.classList.add('hidden');
      return;
    }
    const granted = Notification.permission === 'granted';
    btn.classList.toggle('push-active', granted);
    btn.title = granted ? 'Phone/Laptop Alerts Active' : 'Enable Phone/Laptop Top Alerts';
    btn.setAttribute('aria-label', btn.title);
  }

  async function requestDeviceNotificationPermission(showFeedback = false) {
    if (!('Notification' in window)) return 'unsupported';
    if (Notification.permission === 'granted') {
      syncDevicePushButtonUI();
      if (showFeedback) {
        showHeadsUpNotification({
          title: 'Device Alerts Active',
          message: 'Notifications will appear at the top of your phone or laptop.',
          type: 'success',
          notifyDevice: false,
        });
      }
      return 'granted';
    }
    if (Notification.permission === 'denied') {
      syncDevicePushButtonUI();
      if (showFeedback) {
        showHeadsUpNotification({
          title: 'Browser Notifications Blocked',
          message: 'Allow notifications for this site in your browser settings to receive OS alerts.',
          type: 'warning',
          notifyDevice: false,
        });
      }
      return 'denied';
    }
    try {
      const perm = await Notification.requestPermission();
      syncDevicePushButtonUI();
      if (perm === 'granted' && showFeedback) {
        showHeadsUpNotification({
          title: 'Phone & Laptop Alerts Enabled',
          message: 'You will now receive top-of-screen alerts just like Messenger.',
          type: 'success',
          notifyDevice: true,
        });
      }
      return perm;
    } catch (e) {
      return 'default';
    }
  }

  function ensureHeadsUpStack() {
    let stack = document.getElementById('leyecoHeadsUpStack');
    if (!stack) {
      stack = document.createElement('div');
      stack.id = 'leyecoHeadsUpStack';
      stack.className = 'leyeco-headsup-stack no-print';
      stack.setAttribute('aria-live', 'polite');
      stack.setAttribute('aria-atomic', 'false');
      document.body.appendChild(stack);
    }
    return stack;
  }

  function getHeadsUpIconSvg(type) {
    if (type === 'error') {
      return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg>`;
    }
    if (type === 'warning') {
      return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>`;
    }
    if (type === 'success' || type === 'signature') {
      return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>`;
    }
    return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path><path d="M13.73 21a2 2 0 0 1-3.46 0"></path></svg>`;
  }

  function showHeadsUpNotification({
    title = 'LEYECO III Notification',
    message = '',
    type = 'info',
    ref = '',
    notif = null,
    dedupeKey = '',
    durationMs = 6500,
    playSound = false,
    notifyDevice = true,
  } = {}) {
    const cleanMsg = formatDisplayNotifText(message);
    if (!cleanMsg) return;
    const cleanTitle = formatDisplayNotifText(title || 'LEYECO III');

    const now = Date.now();
    const contentKey = `${cleanTitle}|${cleanMsg}`;
    const key = String(dedupeKey || contentKey);
    const lastShownByKey = recentHeadsUpKeys.get(key) || 0;
    const lastShownByContent = recentHeadsUpKeys.get(contentKey) || 0;
    if (now - Math.max(lastShownByKey, lastShownByContent) < 3000) return;
    recentHeadsUpKeys.set(key, now);
    recentHeadsUpKeys.set(contentKey, now);
    if (recentHeadsUpKeys.size > 40) {
      for (const [k, ts] of recentHeadsUpKeys.entries()) {
        if (now - ts > 10000) recentHeadsUpKeys.delete(k);
      }
    }

    const stack = ensureHeadsUpStack();
    while (stack.children.length >= 3) {
      stack.lastElementChild?.remove();
    }

    const normalizedType = ['success', 'signature', 'warning', 'error', 'info', 'requisition', 'aoc', 'delivery'].includes(
      String(type || '')
    )
      ? String(type)
      : 'info';

    const card = document.createElement('div');
    card.className = `leyeco-headsup-toast type-${normalizedType}`;
    card.setAttribute('role', normalizedType === 'error' ? 'alert' : 'status');
    card.innerHTML = `
      <div class="leyeco-headsup-icon">${getHeadsUpIconSvg(normalizedType)}</div>
      <div class="leyeco-headsup-body">
        <div class="leyeco-headsup-meta">
          <span>LEYECO III${ref ? ` · ${escapeHtml(ref)}` : ''}</span>
          <span>now</span>
        </div>
        <div class="leyeco-headsup-title">${escapeHtml(cleanTitle)}</div>
        <div class="leyeco-headsup-msg">${escapeHtml(cleanMsg)}</div>
      </div>
      <button type="button" class="leyeco-headsup-close" aria-label="Dismiss notification" title="Close">&#10005;</button>
    `;

    let dismissTimer = null;
    const dismiss = () => {
      if (dismissTimer) {
        clearTimeout(dismissTimer);
        dismissTimer = null;
      }
      if (card.classList.contains('leaving')) return;
      card.classList.add('leaving');
      setTimeout(() => card.remove(), 220);
    };

    const closeBtn = card.querySelector('.leyeco-headsup-close');
    closeBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      dismiss();
    });

    card.addEventListener('click', () => {
      dismiss();
      if (notif) {
        navigateFromNotification(notif);
      }
    });

    // Mobile swipe-up to dismiss like Messenger/Android heads-up
    let touchStartY = 0;
    card.addEventListener(
      'touchstart',
      (e) => {
        touchStartY = e.touches?.[0]?.clientY || 0;
      },
      { passive: true }
    );
    card.addEventListener(
      'touchend',
      (e) => {
        const endY = e.changedTouches?.[0]?.clientY || 0;
        if (touchStartY && touchStartY - endY > 28) {
          dismiss();
        }
      },
      { passive: true }
    );

    card.addEventListener('mouseenter', () => {
      if (dismissTimer) {
        clearTimeout(dismissTimer);
        dismissTimer = null;
      }
    });
    card.addEventListener('mouseleave', () => {
      dismissTimer = setTimeout(dismiss, 3200);
    });

    stack.prepend(card);
    dismissTimer = setTimeout(dismiss, durationMs);

    if (playSound) {
      triggerNotifBellEffect(normalizedType === 'error' || normalizedType === 'warning' ? 'alert' : 'click');
    }
    if (notifyDevice && normalizedType !== 'error') {
      dispatchDeviceNotification({
        title: cleanTitle,
        message: cleanMsg,
        tag: key.slice(0, 80),
      });
    }
  }

  let hasInitializedNotifTracking = false;
  let knownUnreadNotifIds = new Set();

  function renderTopbarNotifications() {
    const identity = resolveUserIdentity();
    const listEl = document.getElementById('notifPopoverList');
    const badgeEl = document.getElementById('notifCountBadge');
    if (!listEl || !badgeEl) return;

    const allForRole = getPortalNotifications(identity.roleKey);
    const unreadItems = allForRole.filter((n) => !n.read);

    const currentUnreadIds = new Set(
      unreadItems.map((n) => String(n.id ?? `${n.title || ''}|${n.timestamp || ''}`))
    );
    const brandNewUnreadItems = [];
    if (hasInitializedNotifTracking) {
      unreadItems.forEach((n) => {
        const idKey = String(n.id ?? `${n.title || ''}|${n.timestamp || ''}`);
        if (!knownUnreadNotifIds.has(idKey)) {
          brandNewUnreadItems.push(n);
        }
      });
    } else {
      hasInitializedNotifTracking = true;
    }
    knownUnreadNotifIds = currentUnreadIds;

    badgeEl.textContent = String(unreadItems.length);
    badgeEl.classList.toggle('hidden', unreadItems.length === 0);

    if (brandNewUnreadItems.length > 0) {
      triggerNotifBellEffect('alert');
      brandNewUnreadItems.slice(0, 2).forEach((n) => {
        showHeadsUpNotification({
          title: n.title || 'New Notification',
          message: n.message || '',
          type: n.type || 'info',
          ref: n.ref || '',
          notif: n,
          dedupeKey: `notif_${n.id || ''}`,
          notifyDevice: true,
        });
      });
    }

    if (!unreadItems.length) {
      listEl.innerHTML = `<div class="notif-empty">No unread notifications right now.<br/>Use <strong>⚙ &rarr; View Notification History</strong> for past alerts.</div>`;
      return;
    }

    listEl.innerHTML = unreadItems
      .slice(0, 12)
      .map(
        (n) => `
          <button type="button" class="notif-item unread" data-notif-id="${n.id}">
            <div class="notif-item-top">
              <strong>${escapeHtml(formatDisplayNotifText(n.title))}</strong>
              <span style="width:7px;height:7px;border-radius:50%;background:var(--primary);display:inline-block;flex-shrink:0;margin-top:0.32rem;"></span>
            </div>
            <p>${escapeHtml(formatDisplayNotifText(n.message))}</p>
            <small>${escapeHtml(n.timestamp || '')}</small>
          </button>`
      )
      .join('');

    listEl.querySelectorAll('.notif-item[data-notif-id]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = Number(btn.dataset.notifId);
        const notif = unreadItems.find((x) => Number(x.id) === id);
        if (notif) {
          navigateFromNotification(notif);
        }
      });
    });

    if (!document.getElementById('notifHistoryView')?.classList.contains('hidden')) {
      renderNotificationHistoryView();
    }
  }

  function initBurgerHoverMenu() {
    const HOVER_LEAVE_GRACE_MS = 180;

    document.querySelectorAll('.burger-menu-wrap').forEach((menuWrap) => {
      const btn = menuWrap.querySelector('.burger-menu-btn');
      const card = menuWrap.querySelector('.menu-dropdown-card');
      if (!btn || !card) return;

      const totalCards = card.querySelectorAll('.menu-option-card').length;
      const sectionBlocks = card.querySelectorAll('.menu-section-block').length;
      if (totalCards >= 5 || sectionBlocks > 1) {
        card.classList.add('menu-wide');
      } else if (totalCards === 3) {
        card.classList.add('menu-medium');
      }

      card.querySelectorAll('.menu-hub-grid').forEach((grid) => {
        const directCount = grid.querySelectorAll(':scope > .menu-option-card').length;
        if (directCount === 2) {
          grid.classList.add('menu-grid-2');
        } else if (directCount === 3 || directCount >= 5) {
          grid.classList.add('menu-grid-3');
        }
      });

      let hoverCloseTimer = null;

      function clearHoverCloseTimer() {
        if (hoverCloseTimer) {
          clearTimeout(hoverCloseTimer);
          hoverCloseTimer = null;
        }
      }

      function keepMenuHoverOpen(forceUnblock = false) {
        clearHoverCloseTimer();
        closeNotifPopoverImmediately(false);
        closeUserPopoverImmediately(false);
        if (forceUnblock) {
          menuWrap.classList.remove('force-closed');
        }
        if (!menuWrap.classList.contains('force-closed')) {
          menuWrap.classList.add('hover-open');
          btn.setAttribute('aria-expanded', 'true');
        }
      }

      function scheduleMenuHoverClose() {
        clearHoverCloseTimer();
        hoverCloseTimer = setTimeout(() => {
          hoverCloseTimer = null;
          menuWrap.classList.remove('hover-open', 'force-closed');
          btn.setAttribute('aria-expanded', menuWrap.classList.contains('open') ? 'true' : 'false');
        }, HOVER_LEAVE_GRACE_MS);
      }

      menuWrap.addEventListener('mouseenter', () => keepMenuHoverOpen(true));
      btn.addEventListener('mouseenter', () => keepMenuHoverOpen(true));
      card.addEventListener('mouseenter', () => keepMenuHoverOpen(false));

      menuWrap.addEventListener('mouseleave', scheduleMenuHoverClose);

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        clearHoverCloseTimer();
        closeNotifPopoverImmediately(false);
        closeUserPopoverImmediately(false);

        if (menuWrap.classList.contains('open')) {
          menuWrap.classList.remove('open', 'hover-open');
          menuWrap.classList.add('force-closed');
          btn.setAttribute('aria-expanded', 'false');
        } else {
          menuWrap.classList.remove('force-closed');
          menuWrap.classList.add('open');
          btn.setAttribute('aria-expanded', 'true');
        }
      });

      card.addEventListener('click', (e) => {
        const option = e.target.closest('.menu-option-card');
        if (option) {
          clearHoverCloseTimer();
          closeNotificationHistoryView(true);
          menuWrap.classList.remove('open', 'hover-open');
          menuWrap.classList.add('force-closed');
          btn.setAttribute('aria-expanded', 'false');
        }
      });

      document.addEventListener('click', (e) => {
        if (!menuWrap.contains(e.target)) {
          clearHoverCloseTimer();
          menuWrap.classList.remove('open', 'hover-open');
          btn.setAttribute('aria-expanded', 'false');
        }
      });

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && (menuWrap.classList.contains('open') || menuWrap.classList.contains('hover-open'))) {
          clearHoverCloseTimer();
          menuWrap.classList.remove('open', 'hover-open');
          menuWrap.classList.add('force-closed');
          btn.setAttribute('aria-expanded', 'false');
        }
      });
    });
  }

  function initTopbarTabScrollBars() {
    const topbar = document.querySelector('header.topbar');

    document.querySelectorAll('.workspace-toolbar.req-top-nav-bar').forEach((bar) => {
      if (bar.parentElement?.classList.contains('tab-bar-shell')) return;
      const shell = document.createElement('div');
      shell.className = 'tab-bar-shell no-print';

      if (topbar && topbar.parentNode) {
        topbar.parentNode.insertBefore(shell, topbar.nextSibling);
      } else if (bar.parentNode) {
        bar.parentNode.insertBefore(shell, bar);
      }
      shell.appendChild(bar);

      // Desktop mouse wheel scrolls the tab bar smoothly left & right
      bar.addEventListener(
        'wheel',
        (e) => {
          if (bar.scrollWidth <= bar.clientWidth + 2) return;
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            e.preventDefault();
            bar.scrollLeft += e.deltaY;
          }
        },
        { passive: false }
      );

      // Desktop click-and-drag horizontal scrolling
      let isMouseDown = false;
      let hasDragged = false;
      let startX = 0;
      let startScrollLeft = 0;

      bar.addEventListener('mousedown', (e) => {
        if (e.button !== 0 || bar.scrollWidth <= bar.clientWidth + 2) return;
        isMouseDown = true;
        hasDragged = false;
        startX = e.pageX;
        startScrollLeft = bar.scrollLeft;
        bar.classList.add('is-dragging');
      });

      window.addEventListener('mousemove', (e) => {
        if (!isMouseDown) return;
        const delta = e.pageX - startX;
        if (Math.abs(delta) > 5) {
          hasDragged = true;
        }
        if (hasDragged) {
          bar.scrollLeft = startScrollLeft - delta;
        }
      });

      window.addEventListener('mouseup', () => {
        if (!isMouseDown) return;
        isMouseDown = false;
        bar.classList.remove('is-dragging');
        if (hasDragged) {
          setTimeout(() => {
            hasDragged = false;
          }, 0);
        }
      });

      bar.addEventListener(
        'click',
        (e) => {
          if (hasDragged) {
            e.preventDefault();
            e.stopPropagation();
            hasDragged = false;
            return;
          }
          const tab = e.target.closest('.req-top-tab');
          if (tab) {
            tab.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
          }
        },
        true
      );
    });
  }

  function initTopbarUserPopover() {
    initBurgerHoverMenu();
    initTopbarTabScrollBars();
    const container = document.querySelector('.topbar-actions');
    if (!container) return;

    const identity = resolveUserIdentity();

    container.innerHTML = `
      <div class="notif-menu-wrap" id="notifMenuWrap">
        <button
          type="button"
          class="notif-bell-btn"
          id="notifBellBtn"
          aria-label="Notifications"
          aria-haspopup="true"
          aria-expanded="false"
        >
          <span class="notif-bell-icon" aria-hidden="true">🔔</span>
          <span class="notif-count-badge hidden" id="notifCountBadge">0</span>
        </button>

        <div class="notif-popover-card" id="notifPopoverCard" role="region" aria-label="Notifications">
          <div class="notif-head">
            <strong>Notifications</strong>
            <div class="notif-settings-wrap" id="notifSettingsWrap">
              <button
                type="button"
                id="notifSettingsBtn"
                class="notif-settings-btn"
                title="Notification Options"
                aria-label="Notification Options"
                aria-haspopup="true"
                aria-expanded="false"
              >&#9881;&#xFE0E;</button>

              <div class="notif-settings-dropdown hidden" id="notifSettingsDropdown" role="menu">
                <button type="button" id="notifDevicePushBtn" class="notif-menu-action-btn" role="menuitem" title="Enable Phone/Laptop Top Alerts" aria-label="Enable Phone/Laptop Top Alerts">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                    <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
                  </svg>
                </button>
                <button type="button" id="notifMarkAllBtn" class="notif-menu-action-btn" role="menuitem" title="Mark all read" aria-label="Mark all read">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M18 6L7 17l-5-5"></path>
                    <path d="M22 10l-7.5 7.5L13 16"></path>
                  </svg>
                </button>
                <button type="button" id="notifHistoryBtn" class="notif-menu-action-btn" role="menuitem" title="View Notification History" aria-label="View Notification History">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="10"></circle>
                    <polyline points="12 6 12 12 16 14"></polyline>
                  </svg>
                </button>
              </div>
            </div>
          </div>
          <div id="notifPopoverList" class="notif-list"></div>
        </div>
      </div>

      <div class="user-menu-wrap" id="userMenuWrap">
        <button
          type="button"
          class="user-pill-btn"
          id="userPillBtn"
          aria-label="${escapeHtml(identity.name)}"
          aria-haspopup="true"
          aria-expanded="false"
        >
          <span class="topbar-avatar-circle" id="topbarAvatarCircle">${renderAvatarInner(identity, 22)}</span>
          <span class="avatar-online-dot" aria-hidden="true"></span>
        </button>

        <div class="user-popover-card" id="userPopoverCard" role="menu">
          <div class="popover-profile-head">
            <div class="popover-avatar-wrap">
              <div class="popover-avatar-circle" id="popoverAvatarCircle" role="button" tabindex="0" aria-label="View Profile Picture" title="View Profile Picture">${renderAvatarInner(identity, 42)}</div>
              <button
                type="button"
                class="avatar-camera-btn"
                id="avatarUploadBtn"
                aria-label="Upload Profile Picture"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
                  <circle cx="12" cy="13" r="4"></circle>
                </svg>
              </button>
              <input type="file" id="avatarFileInput" accept="image/*" style="display:none;" />
            </div>

            <strong id="popoverUserName">${escapeHtml(identity.name)}</strong>
            <div class="popover-roles-stack">
              <span class="popover-role-badge" id="popoverUserRole">${escapeHtml(formatDisplayRole(identity.primaryRole || identity.role))}</span>
              <span class="popover-role-badge popover-role-badge-secondary${identity.secondaryRole ? '' : ' hidden'}" id="popoverUserSecondaryRole">${escapeHtml(identity.secondaryRole ? formatDisplayRole(identity.secondaryRole) : '')}</span>
            </div>
            <span class="popover-dept-text${formatDisplayDeptLabel(identity.department) ? '' : ' hidden'}" id="popoverUserDept">${escapeHtml(formatDisplayDeptLabel(identity.department))}</span>
          </div>

          <div class="popover-actions">
            <button
              type="button"
              id="popoverThemeToggle"
              class="popover-action-btn"
              data-label="Dark Mode"
              aria-label="Dark Mode"
            ></button>
            <button
              type="button"
              id="popoverSettingsBtn"
              class="popover-action-btn"
              data-label="Settings"
              aria-label="Settings"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="3"></circle>
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
              </svg>
            </button>
            <button
              type="button"
              id="popoverLogoutBtn"
              class="popover-action-btn danger"
              data-label="Log Out"
              aria-label="Log Out"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
                <polyline points="16 17 21 12 16 7"></polyline>
                <line x1="21" y1="12" x2="9" y2="12"></line>
              </svg>
            </button>
          </div>
        </div>
      </div>
    `;

    const wrap = document.getElementById('userMenuWrap');
    const pillBtn = document.getElementById('userPillBtn');
    const notifWrap = document.getElementById('notifMenuWrap');
    const notifBtn = document.getElementById('notifBellBtn');
    const settingsWrap = document.getElementById('notifSettingsWrap');
    const settingsBtn = document.getElementById('notifSettingsBtn');
    const settingsDropdown = document.getElementById('notifSettingsDropdown');

    const supportsHover = () =>
      Boolean(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);

    let notifHoverOpenedAt = 0;
    let userHoverOpenedAt = 0;

    notifWrap?.addEventListener('mouseenter', () => {
      if (!supportsHover()) return;
      closeUserPopoverImmediately(true);
      notifWrap.classList.remove('force-closed');
      notifWrap.classList.add('hover-open');
      notifHoverOpenedAt = Date.now();
      notifBtn?.setAttribute('aria-expanded', 'true');
      renderTopbarNotifications();
    });

    notifWrap?.addEventListener('mouseleave', () => {
      if (!supportsHover()) return;
      notifWrap.classList.remove('hover-open', 'force-closed');
      notifHoverOpenedAt = 0;
      notifBtn?.setAttribute('aria-expanded', notifWrap.classList.contains('open') ? 'true' : 'false');
    });

    notifBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      triggerNotifBellEffect('tap');
      closeUserPopoverImmediately(true);
      document.querySelectorAll('.burger-menu-wrap.open').forEach((m) => m.classList.remove('open'));
      settingsWrap?.classList.remove('open');
      settingsDropdown?.classList.add('hidden');
      settingsBtn?.setAttribute('aria-expanded', 'false');

      const isPinnedOpen = notifWrap.classList.contains('open');
      const isForceClosed = notifWrap.classList.contains('force-closed');
      const hoveredOpenLongEnough =
        supportsHover() &&
        !isForceClosed &&
        notifWrap.classList.contains('hover-open') &&
        notifHoverOpenedAt > 0 &&
        Date.now() - notifHoverOpenedAt > 360;

      if (isPinnedOpen || hoveredOpenLongEnough) {
        closeNotifPopoverImmediately(true);
        notifHoverOpenedAt = 0;
        return;
      }

      notifWrap.classList.remove('force-closed');
      notifWrap.classList.add('open');
      notifBtn.setAttribute('aria-expanded', 'true');
      renderTopbarNotifications();
    });

    let notifOptionsHoverTimer = null;
    function openNotifOptionsMenu() {
      if (notifOptionsHoverTimer) {
        clearTimeout(notifOptionsHoverTimer);
        notifOptionsHoverTimer = null;
      }
      settingsDropdown?.classList.remove('hidden');
      settingsWrap?.classList.add('open');
      settingsBtn?.setAttribute('aria-expanded', 'true');
    }
    function scheduleNotifOptionsClose() {
      if (notifOptionsHoverTimer) clearTimeout(notifOptionsHoverTimer);
      notifOptionsHoverTimer = setTimeout(() => {
        settingsDropdown?.classList.add('hidden');
        settingsWrap?.classList.remove('open');
        settingsBtn?.setAttribute('aria-expanded', 'false');
      }, 160);
    }

    settingsWrap?.addEventListener('mouseenter', () => {
      if (!supportsHover()) return;
      openNotifOptionsMenu();
    });
    settingsWrap?.addEventListener('mouseleave', () => {
      if (!supportsHover()) return;
      scheduleNotifOptionsClose();
    });

    settingsBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = settingsDropdown?.classList.contains('hidden');
      settingsDropdown?.classList.toggle('hidden', !willOpen);
      settingsWrap?.classList.toggle('open', Boolean(willOpen));
      settingsBtn.setAttribute('aria-expanded', String(Boolean(willOpen)));
    });

    document.getElementById('notifMarkAllBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (global.LeyecoRequisitionStore?.markAllNotificationsRead) {
        global.LeyecoRequisitionStore.markAllNotificationsRead(resolveUserIdentity().roleKey);
      } else {
        try {
          const nowStr = new Date().toLocaleString();
          const list = JSON.parse(localStorage.getItem('leyeco_notifications_v1') || '[]');
          list.forEach((n) => {
            if (!n.read) {
              n.read = true;
              n.readAt = nowStr;
            }
          });
          localStorage.setItem('leyeco_notifications_v1', JSON.stringify(list));
        } catch (err) {
          // ignore
        }
      }
      settingsDropdown?.classList.add('hidden');
      settingsWrap?.classList.remove('open');
      settingsBtn?.setAttribute('aria-expanded', 'false');
      renderTopbarNotifications();
    });

    document.getElementById('notifDevicePushBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      settingsDropdown?.classList.add('hidden');
      settingsWrap?.classList.remove('open');
      settingsBtn?.setAttribute('aria-expanded', 'false');
      requestDeviceNotificationPermission(true);
    });

    document.getElementById('notifHistoryBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      openNotificationHistoryView();
    });

    syncDevicePushButtonUI();

    wrap?.addEventListener('mouseenter', () => {
      if (!supportsHover()) return;
      closeNotifPopoverImmediately(true);
      wrap.classList.remove('force-closed');
      wrap.classList.add('hover-open');
      userHoverOpenedAt = Date.now();
      pillBtn?.setAttribute('aria-expanded', 'true');
    });

    wrap?.addEventListener('mouseleave', () => {
      if (!supportsHover()) return;
      wrap.classList.remove('hover-open', 'force-closed');
      userHoverOpenedAt = 0;
      pillBtn?.setAttribute('aria-expanded', wrap.classList.contains('open') ? 'true' : 'false');
    });

    pillBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      closeNotifPopoverImmediately(true);
      document.querySelectorAll('.burger-menu-wrap.open').forEach((m) => m.classList.remove('open'));

      const isPinnedOpen = wrap.classList.contains('open');
      const isForceClosed = wrap.classList.contains('force-closed');
      const hoveredOpenLongEnough =
        !isForceClosed &&
        wrap.classList.contains('hover-open') &&
        userHoverOpenedAt > 0 &&
        Date.now() - userHoverOpenedAt > 360;

      if (isPinnedOpen || hoveredOpenLongEnough) {
        closeUserPopoverImmediately(true);
        userHoverOpenedAt = 0;
        return;
      }

      wrap.classList.remove('force-closed');
      wrap.classList.add('open');
      pillBtn.setAttribute('aria-expanded', 'true');
    });

    document.addEventListener('click', (e) => {
      const settingsModalEl = document.getElementById('globalSettingsModal');
      const settingsDialogEl = settingsModalEl?.querySelector('.global-settings-dialog');
      const clickedInsideSettings = Boolean(settingsDialogEl && settingsDialogEl.contains(e.target));

      if (wrap && !wrap.contains(e.target) && !clickedInsideSettings) {
        closeUserPopoverImmediately(false);
        userHoverOpenedAt = 0;
      }
      if (settingsWrap && !settingsWrap.contains(e.target)) {
        settingsWrap.classList.remove('open');
        settingsDropdown?.classList.add('hidden');
        settingsBtn?.setAttribute('aria-expanded', 'false');
      }
      if (notifWrap && !notifWrap.contains(e.target)) {
        closeNotifPopoverImmediately(false);
        notifHoverOpenedAt = 0;
      }
    });

    document.addEventListener(
      'click',
      (e) => {
        const histEl = document.getElementById('notifHistoryView');
        if (
          histEl &&
          !histEl.classList.contains('hidden') &&
          e.target.closest('#openMenuBtn, #approverBurgerBtn, #adminBurgerBtn, .menu-option-card')
        ) {
          closeNotificationHistoryView(true);
        }
      },
      true
    );

    // Portal & enhance all page/modal banners into floating pop-up toasts
    enhanceAllFloatingToasts();

    function closeTopmostOpenModal() {
      const sigSecModal = document.getElementById('globalSigSecurityModal');
      if (sigSecModal && !sigSecModal.classList.contains('hidden')) {
        // Mandatory Signature Required lock — block Escape dismissal
        return true;
      }

      const globalModals = [
        { id: 'globalAvatarViewerModal', closeSel: null },
        { id: 'globalDeleteAccModal', closeSel: '#cancelDeleteAccBtn' },
        { id: 'globalSigChangeModal', closeSel: '#closeSigChangeModalBtn' },
        { id: 'globalSettingsModal', closeSel: null },
      ];
      for (const cfg of globalModals) {
        const el = document.getElementById(cfg.id);
        if (el && !el.classList.contains('hidden')) {
          const btn = cfg.closeSel ? el.querySelector(cfg.closeSel) : null;
          if (btn) btn.click();
          else el.classList.add('hidden');
          return true;
        }
      }

      const openBackdrops = Array.from(
        document.querySelectorAll(
          '.fm-modal-backdrop:not(.hidden), .sig-modal-backdrop:not(.hidden), .modal-backdrop:not(.hidden)'
        )
      );
      for (let i = openBackdrops.length - 1; i >= 0; i--) {
        const modalEl = openBackdrops[i];
        if (modalEl.id === 'firstLoginModal') {
          return true;
        }
        const closeBtn = modalEl.querySelector(
          'button[id*="close" i], button[id*="cancel" i], button[aria-label="Close"]'
        );
        if (closeBtn) closeBtn.click();
        else modalEl.classList.add('hidden');
        return true;
      }
      return false;
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (closeTopmostOpenModal()) {
          return;
        }
        if (wrap?.classList.contains('open') || wrap?.classList.contains('hover-open')) {
          closeUserPopoverImmediately(true);
          userHoverOpenedAt = 0;
        }
        if (settingsWrap?.classList.contains('open')) {
          settingsWrap.classList.remove('open');
          settingsDropdown?.classList.add('hidden');
          settingsBtn?.setAttribute('aria-expanded', 'false');
        } else if (notifWrap?.classList.contains('open') || notifWrap?.classList.contains('hover-open')) {
          closeNotifPopoverImmediately(true);
          notifHoverOpenedAt = 0;
        }
      }
    });

    document.getElementById('popoverThemeToggle')?.addEventListener('click', toggleTheme);
    document.getElementById('popoverLogoutBtn')?.addEventListener('click', logoutUser);

    const avatarCircleBtn = document.getElementById('popoverAvatarCircle');
    const avatarUploadBtn = document.getElementById('avatarUploadBtn');
    const avatarFileInput = document.getElementById('avatarFileInput');

    function openAvatarViewerOrUpload() {
      const identity = resolveUserIdentity();
      const uploadedUrl = getSavedAvatarForIdentity(identity);
      if (!uploadedUrl) {
        avatarFileInput?.click();
        return;
      }
      ensureSettingsModals();
      const modal = document.getElementById('globalAvatarViewerModal');
      const imgEl = document.getElementById('globalAvatarViewerImg');
      const nameEl = document.getElementById('globalAvatarViewerName');
      if (imgEl) imgEl.src = uploadedUrl;
      if (nameEl) nameEl.textContent = identity.name || 'Profile Picture';
      closeUserPopoverImmediately(true);
      modal?.classList.remove('hidden');
    }

    avatarCircleBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      openAvatarViewerOrUpload();
    });
    avatarCircleBtn?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openAvatarViewerOrUpload();
      }
    });

    avatarUploadBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      avatarFileInput?.click();
    });

    avatarFileInput?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file || !file.type.startsWith('image/')) return;
      resizeAvatarFile(file, (dataUrl) => {
        saveUserAvatar(resolveUserIdentity(), dataUrl);
        refreshTopbarIdentity();
        const viewerModal = document.getElementById('globalAvatarViewerModal');
        const viewerImg = document.getElementById('globalAvatarViewerImg');
        if (viewerModal && !viewerModal.classList.contains('hidden') && viewerImg) {
          viewerImg.src = dataUrl;
        }
      });
      e.target.value = '';
    });

    const popoverSettingsBtn = document.getElementById('popoverSettingsBtn');
    popoverSettingsBtn?.addEventListener('mouseenter', (e) => {
      if (!supportsHover()) return;
      const modal = document.getElementById('globalSettingsModal');
      modal?.__cancelHoverClose?.();
      openSettingsModal(e.currentTarget);
    });
    popoverSettingsBtn?.addEventListener('mouseleave', () => {
      if (!supportsHover()) return;
      const modal = document.getElementById('globalSettingsModal');
      modal?.__scheduleHoverClose?.();
    });
    popoverSettingsBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      const modal = document.getElementById('globalSettingsModal');
      modal?.__cancelHoverClose?.();
      if (!supportsHover() && modal && !modal.classList.contains('hidden')) {
        modal.classList.add('hidden');
        return;
      }
      openSettingsModal(e.currentTarget);
    });

    document.addEventListener('click', (e) => {
      const modal = document.getElementById('globalSettingsModal');
      if (modal && !modal.classList.contains('hidden')) {
        const dialog = modal.querySelector('.global-settings-dialog');
        if (dialog && !dialog.contains(e.target) && !popoverSettingsBtn?.contains(e.target)) {
          modal.classList.add('hidden');
        }
      }
    });

    renderTopbarNotifications();
    applyTheme(getSavedTheme());

    // Enforce mandatory signature gate immediately; unsigned bypasses return to Login page
    const activeCachedUser = readCachedSessionUser();
    if (activeCachedUser && isRoleAllowedOnCurrentPortal(activeCachedUser)) {
      const gateState = evaluateLoginSignatureGate(activeCachedUser);
      if (gateState === 'reject') {
        rejectUnsignedToLogin();
        return;
      }
      if (gateState === 'pending') {
        openSignatureSecurityModal();
      }
    }
  }

  window.addEventListener('pageshow', (e) => {
    if (!e?.persisted) return;
    const activeCachedUser = readCachedSessionUser();
    if (activeCachedUser && evaluateLoginSignatureGate(activeCachedUser) === 'reject') {
      rejectUnsignedToLogin();
    }
  });

  window.addEventListener('storage', (e) => {
    if (!e.key || THEME_KEYS.includes(e.key)) {
      applyTheme(getSavedTheme());
    }
    refreshTopbarIdentity();
    renderTopbarNotifications();
  });

  function syncOpenSigChangeModal() {
    const modal = document.getElementById('globalSigChangeModal');
    if (modal && !modal.classList.contains('hidden')) {
      modal.__renderComparisonState?.();
    }
  }

  const refreshPopoverState = () => {
    refreshTopbarIdentity();
    renderTopbarNotifications();
    syncOpenSigChangeModal();
  };

  window.addEventListener('leyeco:store-synced', refreshPopoverState);
  window.addEventListener('leyeco:user-updated', refreshPopoverState);
  window.addEventListener('leyeco:signature-updated', refreshPopoverState);
  window.addEventListener('leyeco:firebase-auth-changed', refreshPopoverState);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initTopbarUserPopover);
  } else {
    initTopbarUserPopover();
  }

  function consumePendingNavigation() {
    if (global.__leyecoPendingNav) {
      const route = global.__leyecoPendingNav;
      global.__leyecoPendingNav = null;
      return route;
    }
    try {
      const raw = sessionStorage.getItem(PENDING_NAV_KEY);
      if (!raw) return null;
      sessionStorage.removeItem(PENDING_NAV_KEY);
      return JSON.parse(raw);
    } catch (e) {
      return null;
    }
  }

  global.LeyecoUserPopover = {
    refresh: refreshTopbarIdentity,
    refreshNotifications: renderTopbarNotifications,
    ringNotificationBell: triggerNotifBellEffect,
    showHeadsUpNotification,
    notifyBanner: (msg, isError = false, opts = {}) =>
      showHeadsUpNotification({
        title: opts.title || (isError ? 'Action Required' : 'LEYECO III Update'),
        message: msg,
        type: opts.type || (isError ? 'error' : 'success'),
        ref: opts.ref || '',
        notif: opts.notif || null,
        dedupeKey: opts.dedupeKey || '',
        playSound: !isError && opts.playSound !== false,
        notifyDevice: !isError && opts.notifyDevice !== false,
      }),
    sendEmailNotification,
    requestDeviceNotificationPermission,
    openNotificationHistoryView,
    closeNotificationHistoryView,
    consumePendingNavigation,
    isChristmasSeason,
    applyTheme,
    toggleTheme,
    openSettingsModal,
    openSignatureChangeModal,
    hasCompletedSignatureSecurity,
    openSignatureSecurityModal,
    requireSignatureSecurity,
  };
})(window);
