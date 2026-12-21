(function () {
  'use strict';

  const Store = window.LeyecoRequisitionStore;
  const renderForm = window.renderFmPur05Form;

  if (!Store) {
    console.error('LeyecoRequisitionStore is not loaded.');
    return;
  }

  const ROLE = document.body.dataset.approverRole || 'Department Head';
  const normalizeRoleAlias = (val) => {
    const clean = String(val || '').trim();
    if (/^warehouse(?:\s+section)?\s+head$/i.test(clean)) return 'Warehouse Section Head';
    if (/^(?:internal\s+)?auditor$/i.test(clean)) return 'Auditor';
    return clean;
  };
  const matchesRoleAlias = (val, targetRole = ROLE) =>
    normalizeRoleAlias(val).toLowerCase() === normalizeRoleAlias(targetRole).toLowerCase();
  const formatDisplayRole = (val) =>
    String(val || '').replace(/\bWarehouse Section Head\b/gi, 'Warehouse Head');
  const formatDisplayDept = (val) =>
    String(val || '').replace(/\s*\/\s*Internal Audit\b/gi, '');
  const DISPLAY_ROLE = formatDisplayRole(ROLE);
  const IS_FINAL_STAGE = ROLE === 'General Manager';
  const IS_WAREHOUSE_CHECK = normalizeRoleAlias(ROLE) === 'Warehouse Section Head';

  // DOM References
  const themeToggle = document.getElementById('themeToggle');
  const settingsThemeToggle = document.getElementById('settingsThemeToggle');
  // Developer-only toggle: visible only when the page is opened with ?dev=1
  const DEV_MODE = new URLSearchParams(window.location.search).get('dev') === '1';
  const simulateFirstLoginBtn = DEV_MODE ? document.getElementById('simulateFirstLoginBtn') : null;
  if (!DEV_MODE) document.getElementById('simulateFirstLoginBtn')?.remove();
  const approverChipName = document.getElementById('approverChipName');
  const approverBanner = document.getElementById('approverBanner');
  const pendingQueueCount = document.getElementById('pendingQueueCount');

  // Persistent Header & Navigation Views
  const portalHeaderEyebrow = document.getElementById('portalHeaderEyebrow');
  const portalHeaderTitle = document.getElementById('portalHeaderTitle');
  const portalHeaderSubtitle = document.getElementById('portalHeaderSubtitle');
  const defaultHeaderMeta = {
    eyebrow: portalHeaderEyebrow?.textContent || '',
    title: portalHeaderTitle?.textContent || `${DISPLAY_ROLE} Approvals`,
    subtitle: portalHeaderSubtitle?.textContent || '',
  };

  const approverBurgerBtn = document.getElementById('approverBurgerBtn');
  const viewSections = {
    awaiting: document.getElementById('viewAwaiting'),
    review: document.getElementById('reviewCard'),
    'approver-history': document.getElementById('viewApproverHistory'),
    'po-receiving': document.getElementById('viewPoReceiving'),
    create: document.getElementById('viewCreateRequisition'),
    'my-pending': document.getElementById('viewMyTracker'),
    'my-returned': document.getElementById('viewMyTracker'),
    'my-approved': document.getElementById('viewMyTracker'),
    'req-history': document.getElementById('viewMyTracker'),
    'live-tracker': document.getElementById('viewLiveTracker'),
  };

  // Menu Status Pill Counters
  const menuAwaitingCount = document.getElementById('menuAwaitingCount');
  const menuApproverHistoryCount = document.getElementById('menuApproverHistoryCount');
  const menuMyPendingCount = document.getElementById('menuMyPendingCount');
  const menuMyReturnedCount = document.getElementById('menuMyReturnedCount');
  const menuMyApprovedCount = document.getElementById('menuMyApprovedCount');
  const menuReqHistoryCount = document.getElementById('menuReqHistoryCount');

  // Approver Queue, Approver History & Single-View FM-PUR-05 Inspect Card
  const queueSearch = document.getElementById('queueSearch');
  const approvalsTableBody = document.getElementById('approvalsTableBody');
  const approverHistorySearch = document.getElementById('approverHistorySearch');
  const approverHistoryFilter = document.getElementById('approverHistoryFilter');
  const approverHistoryTableBody = document.getElementById('approverHistoryTableBody');
  const reviewCard = document.getElementById('reviewCard');
  const reviewStageLabel = document.getElementById('reviewStageLabel');
  const reviewTitle = document.getElementById('reviewTitle');
  const fmReviewContainer = document.getElementById('fmReviewContainer');
  const whInventoryBox = document.getElementById('whInventoryBox');
  const whInventoryBody = document.getElementById('whInventoryBody');
  const reviewHistoryGrid = document.getElementById('reviewHistoryGrid');
  const decisionComment = document.getElementById('decisionComment');
  const decisionControls = document.getElementById('decisionControls');
  const approveBtn = document.getElementById('approveBtn');
  const disapproveBtn = document.getElementById('disapproveBtn');
  const closeReviewBtn = document.getElementById('closeReviewBtn');
  const printReviewFmBtn = document.getElementById('printReviewFmBtn');

  // Create Requisition (Approver Submitting Own FM-PUR-05)
  const approverReqForm = document.getElementById('approverReqForm');
  const approverReqBanner = document.getElementById('approverReqBanner');
  const approverReqName = document.getElementById('approverReqName');
  const approverReqRole = document.getElementById('approverReqRole');
  const approverReqDept = document.getElementById('approverReqDept');
  const approverReqPurpose = document.getElementById('approverReqPurpose');
  const approverItemsBody = document.getElementById('approverItemsBody');
  const approverAddItemBtn = document.getElementById('approverAddItemBtn');
  const approverReqGrandTotal = document.getElementById('approverReqGrandTotal');
  const approverReqSigCanvas = document.getElementById('approverReqSigCanvas');
  const approverClearReqSigBtn = document.getElementById('approverClearReqSigBtn');
  const approverLiveReqSigPreviewImg = document.getElementById('approverLiveReqSigPreviewImg');
  const approverLiveReqSigPreviewName = document.getElementById('approverLiveReqSigPreviewName');
  const approverResetFormBtn = document.getElementById('approverResetFormBtn');

  // Own Submitted Requisition Tracker Views (Requestor Equivalent)
  const myTrackerTitle = document.getElementById('myTrackerTitle');
  const myTrackerHint = document.getElementById('myTrackerHint');
  const reqHistorySearch = document.getElementById('reqHistorySearch');
  const reqHistoryFilter = document.getElementById('reqHistoryFilter');
  const reqHistoryTableBody = document.getElementById('reqHistoryTableBody');

  // Live FM-PUR-05 Preview Modal
  const fmPreviewModal = document.getElementById('fmPreviewModal');
  const fmPreviewTitle = document.getElementById('fmPreviewTitle');
  const fmPreviewSubtitle = document.getElementById('fmPreviewSubtitle');
  const fmPreviewContainer = document.getElementById('fmPreviewContainer');
  const fmPreviewRemarksBox = document.getElementById('fmPreviewRemarksBox');
  const printFmPreviewBtn = document.getElementById('printFmPreviewBtn');
  const closeFmPreviewBtn = document.getElementById('closeFmPreviewBtn');

  // Optional Legacy Stats (removed from main workspace; safe no-ops if absent)
  const statAwaiting = document.getElementById('statAwaiting');
  const statApproved = document.getElementById('statApproved');
  const statDisapproved = document.getElementById('statDisapproved');

  // First-Login Specimen Modal
  const firstLoginModal = document.getElementById('firstLoginModal');
  const firstLoginMessage = document.getElementById('firstLoginMessage');
  const firstLoginCanvas = document.getElementById('firstLoginCanvas');
  const firstLoginPreviewImg = document.getElementById('firstLoginPreviewImg');
  const firstLoginPreviewName = document.getElementById('firstLoginPreviewName');
  const cancelFirstLoginBtn = document.getElementById('cancelFirstLoginBtn');
  const clearFirstSigBtn = document.getElementById('clearFirstSigBtn');
  const registerFirstSigBtn = document.getElementById('registerFirstSigBtn');

  // Live Approval Signature Modal
  const liveSignModal = document.getElementById('liveSignModal');
  const liveSignInfo = document.getElementById('liveSignInfo');
  const liveSignMessage = document.getElementById('liveSignMessage');
  const liveSignCanvas = document.getElementById('liveSignCanvas');
  const liveSignPreviewImg = document.getElementById('liveSignPreviewImg');
  const liveSignPreviewName = document.getElementById('liveSignPreviewName');
  const clearLiveSigBtn = document.getElementById('clearLiveSigBtn');
  const cancelLiveSigBtn = document.getElementById('cancelLiveSigBtn');
  const confirmLiveSigBtn = document.getElementById('confirmLiveSigBtn');

  // Optional Legacy Profile / Settings DOM refs (centralized in topbar user popover)
  const profileFullName = document.getElementById('profileFullName');
  const profileRole = document.getElementById('profileRole');
  const profileDept = document.getElementById('profileDept');
  const profileSigStatus = document.getElementById('profileSigStatus');
  const profileSigRegisteredAt = document.getElementById('profileSigRegisteredAt');
  const profileSpecimenPreview = document.getElementById('profileSpecimenPreview');
  const logoutBtn = document.getElementById('logoutBtn');

  const openInlineSigChangeBtn = document.getElementById('openInlineSigChangeBtn');
  const myChangeRequestsBody = document.getElementById('myChangeRequestsBody');


  let selectedReqId = null;
  let activePreviewReqId = null;
  let pendingCancelReqId = null;
  let isSubmittingDecision = false;
  let draftWarehouseItems = null;
  let firstLoginPad = null;
  let liveSignPad = null;
  let approverReqSigPad = null;
  let currentView = 'awaiting';
  let lastNonMenuView = 'awaiting';

  /* --------------------------------------------------------------------------
   * Theme Sync
   * ----------------------------------------------------------------------- */
  function getSavedTheme() {
    return localStorage.getItem('leyeco_theme') || localStorage.getItem('theme') || 'light';
  }

  function applyTheme(theme) {
    const normalized = theme === 'dark' ? 'dark' : theme === 'christmas' ? 'christmas' : 'light';
    document.documentElement.setAttribute('data-theme', normalized);
    document.body.setAttribute('data-theme', normalized);
    localStorage.setItem('leyeco_theme', normalized);
    localStorage.setItem('theme', normalized);

    const label =
      normalized === 'dark' ? '🌙 Dark Mode' : normalized === 'christmas' ? '🎄 Christmas Mode' : '🌞 Light Mode';
    if (themeToggle) themeToggle.textContent = label;
    if (settingsThemeToggle) {
      settingsThemeToggle.textContent =
        normalized === 'dark' ? 'Switch to 🌞 Light Mode' : 'Switch to 🌙 Dark Mode';
    }
  }

  function toggleTheme() {
    const current = document.body.getAttribute('data-theme') || 'light';
    applyTheme(current === 'dark' ? 'light' : 'dark');
  }

  applyTheme(getSavedTheme());
  themeToggle?.addEventListener('click', toggleTheme);
  settingsThemeToggle?.addEventListener('click', toggleTheme);

  /* --------------------------------------------------------------------------
   * Helpers
   * ----------------------------------------------------------------------- */
  function escapeHtml(value) {
    return String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  }

  function formatPeso(amount) {
    return `₱${Number(amount || 0).toLocaleString('en-PH', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }

  function showBanner(el, msg, isError = false, opts = {}) {
    if (el) el.classList.add('hidden');
    if (window.LeyecoUserPopover?.notifyBanner) {
      window.LeyecoUserPopover.notifyBanner(msg, isError, opts);
    } else if (el) {
      el.textContent = msg;
      el.classList.remove('hidden', 'error');
      if (isError) el.classList.add('error');
    }
  }

  function hideBanner(el) {
    el?.classList.add('hidden');
  }

  /* --------------------------------------------------------------------------
   * Profile, First-Login Simulation & Specimen Signature
   * ----------------------------------------------------------------------- */
  function refreshProfileUI() {
    const profile = Store.getProfile(ROLE);
    const sigState = Store.getCurrentUserSignatureState
      ? Store.getCurrentUserSignatureState(ROLE)
      : profile;
    const effectiveName = sigState.fullName || profile.fullName;
    const effectiveRole = sigState.role || profile.role;
    const effectiveDept = sigState.department || profile.department;
    const hasSpecimen = Boolean(sigState.specimenSignature) && !profile.simulateFirstLogin;

    if (approverChipName) {
      approverChipName.textContent = `${effectiveName} (${formatDisplayRole(effectiveRole)})`;
    }

    window.LeyecoUserPopover?.refresh();

    if (simulateFirstLoginBtn) {
      simulateFirstLoginBtn.classList.toggle(
        'active',
        Boolean(profile.simulateFirstLogin || !hasSpecimen)
      );
      simulateFirstLoginBtn.textContent = hasSpecimen
        ? '🧪 Simulate First Login'
        : '🧪 First Login Active';
    }

    if (profileFullName) profileFullName.textContent = effectiveName;
    if (profileRole) profileRole.textContent = formatDisplayRole(effectiveRole);
    if (profileDept) profileDept.textContent = formatDisplayDept(effectiveDept);
    if (profileSigRegisteredAt) {
      profileSigRegisteredAt.textContent = sigState.registeredAt || profile.registeredAt || 'Not registered yet';
    }

    if (profileSigStatus) {
      profileSigStatus.textContent = hasSpecimen ? 'Signature Registered' : 'Pending Initial Setup';
      profileSigStatus.className = `role-pill-badge ${hasSpecimen ? 'success' : 'warn'}`;
    }

    if (profileSpecimenPreview) {
      profileSpecimenPreview.textContent = '';
      const rawSig = String(sigState.specimenSignature || '').trim();
      const isSafeSigDataUrl = /^data:image\/(?:png|jpeg|jpg|webp);base64,[a-z0-9+/=\s]+$/i.test(rawSig);
      if (hasSpecimen && isSafeSigDataUrl) {
        const img = document.createElement('img');
        img.src = rawSig;
        img.alt = 'Registered Signature';
        profileSpecimenPreview.appendChild(img);
      } else {
        const emptySpan = document.createElement('span');
        emptySpan.className = 'sig-thumb-empty';
        emptySpan.textContent = 'No registered signature yet.';
        profileSpecimenPreview.appendChild(emptySpan);
      }
    }
  }

  function bindSafeBackdropClose(modalEl, onClose) {
    if (!modalEl) return;
    let pointerDownOnBackdrop = false;
    modalEl.addEventListener('pointerdown', (e) => {
      pointerDownOnBackdrop = e.target === modalEl;
    });
    modalEl.addEventListener('click', (e) => {
      if (pointerDownOnBackdrop && e.target === modalEl) {
        onClose();
      }
      pointerDownOnBackdrop = false;
    });
  }

  async function closeFirstLoginModal() {
    firstLoginModal?.classList.add('hidden');
    const profile = Store.getProfile(ROLE);
    if (profile.simulateFirstLogin) {
      try {
        const saveFn = Store.saveProfileAsync || Store.saveProfile;
        await saveFn(ROLE, { simulateFirstLogin: false });
      } catch (err) {
        showBanner(approverBanner, err?.message || 'Could not update profile in Cloud Firestore.', true);
      }
      refreshProfileUI();
    }
  }

  function openFirstLoginModalIfNeeded(forceSetup = false) {
    if (window.LeyecoUserPopover?.requireSignatureSecurity) {
      if (forceSetup) {
        window.LeyecoUserPopover.openSignatureSecurityModal?.({ forceSetup: true });
        return true;
      }
      return !window.LeyecoUserPopover.requireSignatureSecurity({
        actionLabel: 'approve & sign forms',
      });
    }
    const profile = Store.getProfile(ROLE);
    if (!profile.specimenSignature || profile.simulateFirstLogin) {
      hideBanner(firstLoginMessage);
      firstLoginModal?.classList.remove('hidden');
      updateFirstLoginModalPreview();
      requestAnimationFrame(() => {
        if (!firstLoginPad) {
          firstLoginPad = Store.createSignaturePad(firstLoginCanvas);
        } else {
          firstLoginPad.clear();
          firstLoginPad.resize();
        }
        updateFirstLoginModalPreview();
      });
      return true;
    }
    return false;
  }

  // First-login signature registration is strictly mandatory (no X close or backdrop dismiss)

  simulateFirstLoginBtn?.addEventListener('click', async () => {
    const profile = Store.getProfile(ROLE);
    const nextSim = !(profile.simulateFirstLogin || !profile.specimenSignature);
    try {
      const saveFn = Store.saveProfileAsync || Store.saveProfile;
      await saveFn(ROLE, { simulateFirstLogin: nextSim });
      refreshProfileUI();
      if (nextSim) {
        openFirstLoginModalIfNeeded();
        showBanner(
          approverBanner,
          'First-Login Simulation enabled. Please register your official signature first.'
        );
      } else {
        firstLoginModal?.classList.add('hidden');
        showBanner(approverBanner, 'First-Login Simulation turned off.');
      }
    } catch (err) {
      showBanner(approverBanner, err?.message || 'Could not save simulation setting to Cloud Firestore.', true);
    }
  });

  let firstLoginDraftSig = null;

  clearFirstSigBtn?.addEventListener('click', () => {
    hideBanner(firstLoginMessage);
    firstLoginPad?.clear();
    updateFirstLoginModalPreview();
  });

  registerFirstSigBtn?.addEventListener('click', async () => {
    if (!firstLoginPad || firstLoginPad.isEmpty()) {
      showBanner(
        firstLoginMessage,
        firstLoginDraftSig
          ? 'Please re-draw your signature to confirm before submitting.'
          : 'Please sign on the canvas before registering your signature.',
        true
      );
      return;
    }

    const dataUrl = firstLoginPad.toDataURL();
    if (!firstLoginDraftSig) {
      firstLoginDraftSig = dataUrl;
      firstLoginPad.clear();
      updateFirstLoginModalPreview();
      showBanner(
        firstLoginMessage,
        'First signature captured. Please re-draw your signature to confirm it matches.'
      );
      return;
    }

    if (Store?.verifySignatureMatch) {
      const res = await Store.verifySignatureMatch(dataUrl, firstLoginDraftSig);
      if (!res || !res.matched) {
        firstLoginDraftSig = null;
        firstLoginPad.clear();
        updateFirstLoginModalPreview();
        showBanner(
          firstLoginMessage,
          'Signatures do not match. Please start over and draw your signature again.',
          true
        );
        return;
      }
    }

    const confirmedSpecimen = firstLoginDraftSig;
    firstLoginDraftSig = null;
    Store.registerInitialSignature(ROLE, confirmedSpecimen);
    Store.setSessionLoginSignature?.(dataUrl);
    firstLoginModal?.classList.add('hidden');
    refreshProfileUI();
    showBanner(
      approverBanner,
      'Official signature confirmed and registered! You can now Approve & Sign on FM-PUR-05.'
    );
  });

  /* --------------------------------------------------------------------------
   * Navigation Tabs (Always-Visible Burger Menu / Create / Pending / History)
   * ----------------------------------------------------------------------- */
  function readSessionUserFallback() {
    const fbUser = window.LeyecoFirebaseSDK?.getAuthUser?.() || null;
    const popUser =
      typeof window.LeyecoUserPopover?.getCurrentUser === 'function'
        ? window.LeyecoUserPopover.getCurrentUser()
        : null;
    if (popUser && typeof popUser === 'object') {
      return Object.assign({}, popUser, {
        uid: fbUser?.uid || popUser.uid || '',
        email: fbUser?.email || popUser.email || '',
        full_name: popUser.full_name || popUser.name || fbUser?.displayName || '',
      });
    }
    if (fbUser && (fbUser.uid || fbUser.email || fbUser.displayName)) {
      return {
        uid: fbUser.uid || '',
        email: fbUser.email || '',
        full_name: fbUser.displayName || document.body.dataset.userName || '',
        role: document.body.dataset.userRole || DISPLAY_ROLE,
        department: document.body.dataset.userDept || '',
      };
    }
    const dsName = String(document.body.dataset.userName || '').trim();
    const dsDept = String(document.body.dataset.userDept || '').trim();
    if (dsName || dsDept) {
      return {
        full_name: dsName,
        role: document.body.dataset.userRole || DISPLAY_ROLE,
        department: dsDept,
      };
    }
    return null;
  }

  function applyApproverDeptMatch(selectEl, rawDept, forceUpdate = false) {
    if (!selectEl) return;
    const cleanDept = formatDisplayDept(rawDept || '').trim();
    if (!cleanDept) return;
    if (!forceUpdate && selectEl.value) return;

    const options = Array.from(selectEl.options || []);
    const lowerDept = cleanDept.toLowerCase();
    const deptCode = cleanDept.split(/[\s(]/)[0].trim().toLowerCase();

    let match =
      options.find((opt) => opt.value === cleanDept) ||
      options.find((opt) => opt.value.toLowerCase() === lowerDept) ||
      (deptCode
        ? options.find((opt) => {
            const optCode = opt.value.split(/[\s(]/)[0].trim().toLowerCase();
            return optCode && optCode === deptCode;
          })
        : null);

    if (!match) {
      const opt = document.createElement('option');
      opt.value = cleanDept;
      opt.textContent = cleanDept;
      selectEl.appendChild(opt);
      match = opt;
    }
    selectEl.value = match.value;
  }

  function formatApproverRoleSummary(sessionUser) {
    const primary = formatDisplayRole(String(sessionUser?.role || DISPLAY_ROLE).trim());
    const secRaw = String(sessionUser?.secondary_role || sessionUser?.secondaryRole || '').trim();
    const secondary = secRaw ? formatDisplayRole(secRaw) : '';
    if (secondary && secondary.toLowerCase() !== primary.toLowerCase()) {
      return `${primary} / ${secondary}`;
    }
    return primary;
  }

  function syncCreateFormIdentity(forceUpdate = false) {
    const profile = Store.getProfile(ROLE);
    const sessionUser = readSessionUserFallback();
    const resolvedName = String(sessionUser?.full_name || sessionUser?.name || profile.fullName || '').trim();
    const resolvedRole = formatApproverRoleSummary(sessionUser);
    const resolvedDept = String(sessionUser?.department || profile.department || '').trim();

    if (approverReqName && (forceUpdate || !approverReqName.value.trim())) {
      approverReqName.value = resolvedName;
    }
    if (approverReqRole && (forceUpdate || !approverReqRole.value.trim())) {
      approverReqRole.value = resolvedRole;
    }
    if (approverReqDept && resolvedDept) {
      applyApproverDeptMatch(approverReqDept, resolvedDept, forceUpdate);
    }
  }

  function ensureCreateSigPad() {
    if (!approverReqSigCanvas) return;
    requestAnimationFrame(() => {
      if (!approverReqSigPad) {
        approverReqSigPad = Store.createSignaturePad(approverReqSigCanvas);
      } else {
        approverReqSigPad.resize();
      }
    });
  }

  const MY_TRACKER_META = {
    'my-pending': {
      eyebrow: 'My Requisitions • Pending Approval',
      title: 'Pending Approval',
      hint: 'Requisitions you created awaiting signatures along the internal approval chain',
      bucket: 'pending',
      empty: 'No pending requisitions submitted by your account.',
    },
    'my-returned': {
      eyebrow: 'My Requisitions • Returned / Disapproved',
      title: 'Returned',
      hint: 'Your submitted requisitions returned with approver comments and remarks',
      bucket: 'returned',
      empty: 'No disapproved or returned requisitions from your account.',
    },
    'my-approved': {
      eyebrow: 'My Requisitions • Approved / Ready for BAC',
      title: 'Approved',
      hint: 'Your submitted requisitions cleared by the General Manager for BAC Canvassing',
      bucket: 'approved',
      empty: 'No fully approved requisitions from your account yet.',
    },
    'req-history': {
      eyebrow: 'My Own Submissions • Complete History',
      title: 'Requisition History',
      hint: 'Complete history of FM-PUR-05 requisitions submitted using your account',
      bucket: 'all',
      empty: 'You have not submitted any requisitions under this account yet.',
    },
  };

  function updateHeaderForView(viewKey) {
    const metaMap = {
      awaiting: defaultHeaderMeta,
      review: {
        eyebrow: `${DISPLAY_ROLE} Review — FM-PUR-05`,
        title: 'Inspect & Sign Requisition',
        subtitle: `Inspect the official FM-PUR-05 form and affix your live e-signature above your name.`,
      },
      menu: {
        eyebrow: `${DISPLAY_ROLE} Navigation Menu`,
        title: `${DISPLAY_ROLE} Menu`,
        subtitle:
          'Switch cleanly between Staff Approver Queue/History and your own Requestor Views.',
      },
      'approver-history': {
        eyebrow: `${DISPLAY_ROLE} Decisions • FM-PUR-05`,
        title: 'Approver History',
        subtitle: `View staff requests awaiting review, approved & signed, or returned by ${DISPLAY_ROLE}.`,
      },
      create: {
        eyebrow: 'Self-Service Request • FM-PUR-05',
        title: 'Create Requisition (FM-PUR-05)',
        subtitle: `Submit an official requisition using your ${DISPLAY_ROLE} account without creating another account.`,
      },
      'my-pending': MY_TRACKER_META['my-pending'],
      'my-returned': MY_TRACKER_META['my-returned'],
      'my-approved': MY_TRACKER_META['my-approved'],
      'req-history': MY_TRACKER_META['req-history'],
      'live-tracker': {
        eyebrow: 'My Requisitions • 3D Live Tracker',
        title: 'Live Request Tracker',
        subtitle: 'Follow every approval milestone of your submitted requisitions in real time.',
      },
    };
    const meta = metaMap[viewKey] || defaultHeaderMeta;
    if (portalHeaderEyebrow) portalHeaderEyebrow.textContent = meta.eyebrow;
    if (portalHeaderTitle) portalHeaderTitle.textContent = meta.title;
    if (portalHeaderSubtitle) portalHeaderSubtitle.textContent = meta.subtitle;
  }

  function switchView(viewKey) {
    const resolvedView = viewSections[viewKey] ? viewKey : lastNonMenuView || 'awaiting';
    lastNonMenuView = resolvedView;
    currentView = resolvedView;
    updateHeaderForView(resolvedView);

    const menuActiveView = resolvedView === 'review' ? 'awaiting' : resolvedView;

    document.querySelectorAll('[data-view]').forEach((btn) => {
      if (btn.classList.contains('nav-item') || btn.classList.contains('menu-option-card')) {
        btn.classList.toggle('active', btn.dataset.view === menuActiveView);
      }
    });

    const activeSection = viewSections[resolvedView];
    const seenSections = new Set();
    Object.values(viewSections).forEach((section) => {
      if (!section || seenSections.has(section)) return;
      seenSections.add(section);
      section.classList.toggle('hidden', section !== activeSection);
    });

    const smartCardsEl = document.getElementById('approverSmartCards');
    if (smartCardsEl) {
      smartCardsEl.classList.toggle('hidden', resolvedView === 'create' || resolvedView === 'review');
    }

    if (resolvedView === 'create') {
      syncCreateFormIdentity(false);
      recalcApproverTotals();
      ensureCreateSigPad();
    } else if (resolvedView === 'live-tracker') {
      window.LeyecoReqTracker?.mountInline?.(
        document.getElementById('liveTrackerMount'),
        () => Store.getRequisitions().filter(isOwnSubmission),
        {
          onInspect: (reqId) => {
            const target = Store.getRequisitionById(reqId);
            if (target) openFmPreviewModal(target);
          },
          onCreateNew: () => switchView('create'),
        }
      );
    } else if (MY_TRACKER_META[resolvedView]) {
      if (activeSection) activeSection.dataset.cardTone = resolvedView;
      renderMyTrackerTable();
    } else if (resolvedView === 'approver-history') {
      renderApproverHistoryTable();
    } else if (resolvedView === 'po-receiving') {
      renderPoReceivingTable();
    } else if (resolvedView === 'awaiting') {
      renderTables();
    }
  }

  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-view]');
    if (!trigger) return;
    const viewKey = trigger.dataset.view;
    if (viewSections[viewKey]) {
      switchView(viewKey);
    }
  });

  /* --------------------------------------------------------------------------
   * Queue & Live FM-PUR-05 Review Rendering
   * ----------------------------------------------------------------------- */
  function isSelfApprovalRestricted(req) {
    if (!req) return false;
    if (typeof Store.isSelfApprovalBlocked === 'function') {
      return Store.isSelfApprovalBlocked(req);
    }
    return isOwnSubmission(req);
  }

  function getStageStats(requisitions) {
    const awaiting = requisitions.filter(
      (r) => matchesRoleAlias(r.current_stage, ROLE) && r.status === 'Pending Approval'
    );
    const awaitingActionable = awaiting.filter((r) => !isSelfApprovalRestricted(r));

    let approvedByRole = 0;
    let disapprovedByRole = 0;

    requisitions.forEach((req) => {
      (req.approval_history || []).forEach((h) => {
        if (matchesRoleAlias(h.role, ROLE)) {
          if (h.action === 'Disapproved & Returned') disapprovedByRole += 1;
          else approvedByRole += 1;
        }
      });
    });

    return { awaiting, awaitingActionable, approvedByRole, disapprovedByRole };
  }

  function getApproverHistoryEntries(requisitions) {
    return requisitions
      .map((req) => {
        const roleEntries = (req.approval_history || []).filter((h) => matchesRoleAlias(h.role, ROLE));
        const awaitingMe =
          matchesRoleAlias(req.current_stage, ROLE) &&
          req.status === 'Pending Approval' &&
          !isSelfApprovalRestricted(req);
        if (!roleEntries.length && !awaitingMe) return null;

        const latestRoleEntry = roleEntries.length ? roleEntries[roleEntries.length - 1] : null;
        return {
          req,
          awaitingMe,
          latestRoleEntry,
          activityTimestamp:
            latestRoleEntry?.timestamp || req.signatories?.requested_by?.signed_at || req.date,
        };
      })
      .filter(Boolean);
  }

  function renderApproverSmartActionCards(requisitions, awaitingActionable, approverHistoryEntries, ownList) {
    const anchorSection = viewSections.awaiting;
    if (!anchorSection || !anchorSection.parentElement) return;
    let container = document.getElementById('approverSmartCards');
    if (!container) {
      container = document.createElement('div');
      container.id = 'approverSmartCards';
      container.className = 'smart-action-cards-grid no-print';
      anchorSection.parentElement.insertBefore(container, anchorSection);
    }
    container.classList.toggle('hidden', currentView === 'create' || currentView === 'review');

    const ownReturned = ownList.filter((r) => classifyReqStatus(r.status) === 'returned');
    const approvedTodayCount = approverHistoryEntries.filter(
      ({ latestRoleEntry }) =>
        latestRoleEntry &&
        latestRoleEntry.action !== 'Disapproved & Returned' &&
        Store.isTimestampToday?.(latestRoleEntry.timestamp)
    ).length;

    const arrowSvg =
      '<svg class="smart-action-card-arrow" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>';

    container.innerHTML = `
      <button type="button" class="smart-action-card is-urgent" data-smart-jump="awaiting">
        <div class="smart-action-card-body">
          <span class="smart-action-card-label">Needs Your Signature</span>
          <span class="smart-action-card-sub">${
            awaitingActionable.length
              ? `Ready for ${escapeHtml(DISPLAY_ROLE)} review`
              : 'All caught up for your role'
          }</span>
        </div>
        <div class="smart-action-card-right">
          <span class="smart-action-card-count">${awaitingActionable.length}</span>
          ${arrowSvg}
        </div>
      </button>
      <button type="button" class="smart-action-card is-danger" data-smart-jump="returned">
        <div class="smart-action-card-body">
          <span class="smart-action-card-label">Returned to You</span>
          <span class="smart-action-card-sub">${
            ownReturned.length ? 'Click to revise & resubmit' : 'No returned requests'
          }</span>
        </div>
        <div class="smart-action-card-right">
          <span class="smart-action-card-count">${ownReturned.length}</span>
          ${arrowSvg}
        </div>
      </button>
      <button type="button" class="smart-action-card is-success" data-smart-jump="approved-today">
        <div class="smart-action-card-body">
          <span class="smart-action-card-label">Approved Today</span>
          <span class="smart-action-card-sub">${
            approvedTodayCount ? 'Jump to approved history' : 'No approvals recorded today'
          }</span>
        </div>
        <div class="smart-action-card-right">
          <span class="smart-action-card-count">${approvedTodayCount}</span>
          ${arrowSvg}
        </div>
      </button>
    `;

    container.querySelector('[data-smart-jump="awaiting"]')?.addEventListener('click', () => {
      if (queueSearch) queueSearch.value = '';
      switchView('awaiting');
      renderTables();
      if (awaitingActionable.length === 1 && currentView === 'awaiting') {
        viewSections.awaiting?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
      }
    });

    container.querySelector('[data-smart-jump="returned"]')?.addEventListener('click', () => {
      if (ownList.length > 0 && ownReturned.length > 0) {
        switchView('my-returned');
      } else if (ownList.length > 0) {
        switchView('my-returned');
      } else {
        showBanner(approverBanner, 'You have no returned requisitions to revise right now.', false);
      }
    });

    container.querySelector('[data-smart-jump="approved-today"]')?.addEventListener('click', () => {
      if (approverHistoryFilter) approverHistoryFilter.value = 'approved';
      if (approverHistorySearch) approverHistorySearch.value = '';
      switchView('approver-history');
      renderApproverHistoryTable();
    });
  }

  function updateAllMenuBadges(requisitions) {
    const { awaitingActionable } = getStageStats(requisitions);
    const approverHistoryEntries = getApproverHistoryEntries(requisitions);
    const ownList = requisitions.filter(isOwnSubmission);

    renderApproverSmartActionCards(requisitions, awaitingActionable, approverHistoryEntries, ownList);

    if (statAwaiting) statAwaiting.textContent = awaitingActionable.length;
    if (menuAwaitingCount) menuAwaitingCount.textContent = awaitingActionable.length;
    if (pendingQueueCount) pendingQueueCount.textContent = awaitingActionable.length;
    if (menuApproverHistoryCount) menuApproverHistoryCount.textContent = approverHistoryEntries.length;

    if (menuMyPendingCount) {
      menuMyPendingCount.textContent = ownList.filter(
        (r) => classifyReqStatus(r.status) === 'pending'
      ).length;
    }
    if (menuMyReturnedCount) {
      menuMyReturnedCount.textContent = ownList.filter(
        (r) => classifyReqStatus(r.status) === 'returned'
      ).length;
    }
    if (menuMyApprovedCount) {
      menuMyApprovedCount.textContent = ownList.filter(
        (r) => classifyReqStatus(r.status) === 'approved'
      ).length;
    }
    if (menuReqHistoryCount) menuReqHistoryCount.textContent = ownList.length;

    const hasOwnReqs = ownList.length > 0;
    const ownViews = ['my-pending', 'my-returned', 'my-approved', 'req-history'];
    ownViews.forEach((v) => {
      document.querySelectorAll(`.req-top-tab[data-view="${v}"]`).forEach((tab) => {
        tab.classList.toggle('hidden', !hasOwnReqs);
      });
    });

    const topTrackerBtn = document.getElementById('openTopTrackerBtn');
    const topTrackerCount = document.getElementById('topTrackerCount');
    if (topTrackerCount) topTrackerCount.textContent = ownList.length;
    if (topTrackerBtn) {
      topTrackerBtn.classList.toggle('hidden', !hasOwnReqs);
    }

    if (!hasOwnReqs && [...ownViews, 'live-tracker'].includes(currentView)) {
      switchView('awaiting');
    } else if (currentView === 'live-tracker') {
      window.LeyecoReqTracker?.refreshInline?.();
    }
  }

  function renderTables() {
    const requisitions = Store.getRequisitions();
    const { awaiting } = getStageStats(requisitions);
    updateAllMenuBadges(requisitions);

    const q = (queueSearch?.value || '').trim().toLowerCase();
    const filteredAwaiting = awaiting.filter(
      (r) =>
        !q ||
        (r.rf_control_no || '').toLowerCase().includes(q) ||
        (r.requestor || '').toLowerCase().includes(q) ||
        (r.department || '').toLowerCase().includes(q) ||
        (r.purpose || '').toLowerCase().includes(q)
    );

    if (approvalsTableBody) {
      if (Store.isLoadingInitialData?.() && !q && Store.buildSkeletonRowsHtml) {
        approvalsTableBody.innerHTML = Store.buildSkeletonRowsHtml(6, 4);
      } else if (!filteredAwaiting.length) {
        approvalsTableBody.innerHTML = Store.buildFriendlyEmptyRowHtml
          ? Store.buildFriendlyEmptyRowHtml({
              colSpan: 6,
              title: q ? 'No matching requisitions' : 'All caught up!',
              subtitle: q
                ? 'Try clearing or adjusting your search query.'
                : `No pending requisitions for ${DISPLAY_ROLE} right now.`,
              icon: q ? 'search' : 'check',
            })
          : `<tr><td colspan="6" class="empty-cell">No pending requisitions awaiting ${escapeHtml(DISPLAY_ROLE)} action.</td></tr>`;
      } else {
        approvalsTableBody.innerHTML = filteredAwaiting
          .map((req) => {
            const selfBlocked = isSelfApprovalRestricted(req);
            return `
          <tr>
            <td>
              <strong>${escapeHtml(req.rf_control_no)}</strong>
              <div><small style="color: var(--text-muted);">${escapeHtml(req.date)}</small></div>
            </td>
            <td>
              <div>${escapeHtml(req.requestor)}</div>
              <small style="color: var(--text-muted);">${escapeHtml(formatDisplayDept(req.department))}</small>
            </td>
            <td>
              <div>${escapeHtml(req.purpose)}</div>
              <small style="color: var(--text-muted);">${(req.items || []).length} item(s)</small>
            </td>
            <td>
              <span class="stage-pill">${escapeHtml(formatDisplayRole(req.current_stage))}</span>
              ${
                selfBlocked
                  ? `<div style="margin-top:0.22rem;"><small style="color:#d97706;font-weight:700;">Own Request • Self-Approval Disabled</small></div>`
                  : ''
              }
            </td>
            <td><strong>${formatPeso(Store.computeRequisitionTotal(req))}</strong></td>
            <td>
              <div style="display:flex;gap:0.4rem;align-items:center;">
                <button type="button" class="btn-inspect btn-view-icon" data-inspect-id="${req.id}" aria-label="Inspect FM-PUR-05" title="Inspect FM-PUR-05"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg></button>
              </div>
            </td>
          </tr>`;
          })
          .join('');
      }
    }
  }

  function renderApproverHistoryTable() {
    const requisitions = Store.getRequisitions();
    updateAllMenuBadges(requisitions);
    const entries = getApproverHistoryEntries(requisitions);

    if (!approverHistoryTableBody) return;

    const filterMode = approverHistoryFilter?.value || 'all';
    const q = (approverHistorySearch?.value || '').trim().toLowerCase();

    const filtered = entries.filter(({ req, awaitingMe, latestRoleEntry }) => {
      if (filterMode === 'pending' && !awaitingMe) return false;
      if (
        filterMode === 'approved' &&
        (!latestRoleEntry || latestRoleEntry.action === 'Disapproved & Returned')
      ) {
        return false;
      }
      if (filterMode === 'returned' && latestRoleEntry?.action !== 'Disapproved & Returned') {
        return false;
      }
      if (!q) return true;
      return (
        (req.rf_control_no || '').toLowerCase().includes(q) ||
        (req.requestor || '').toLowerCase().includes(q) ||
        (req.department || '').toLowerCase().includes(q) ||
        (req.purpose || '').toLowerCase().includes(q) ||
        (req.status || '').toLowerCase().includes(q) ||
        (req.current_stage || '').toLowerCase().includes(q)
      );
    });

    if (Store.isLoadingInitialData?.() && !q && Store.buildSkeletonRowsHtml) {
      approverHistoryTableBody.innerHTML = Store.buildSkeletonRowsHtml(6, 4);
      return;
    }

    if (!filtered.length) {
      approverHistoryTableBody.innerHTML = Store.buildFriendlyEmptyRowHtml
        ? Store.buildFriendlyEmptyRowHtml({
            colSpan: 6,
            title: q ? 'No matching approval records' : 'No approval history yet',
            subtitle: q
              ? 'Try another search term or switch the status filter.'
              : `No staff submissions or ${DISPLAY_ROLE} approval records match this filter.`,
            icon: q ? 'search' : 'inbox',
          })
        : `<tr><td colspan="6" class="empty-cell">No staff submissions or ${escapeHtml(DISPLAY_ROLE)} approval records match this filter.</td></tr>`;
      return;
    }

    approverHistoryTableBody.innerHTML = filtered
      .map(({ req, awaitingMe, latestRoleEntry, activityTimestamp }) => {
        let decisionHtml = '';
        if (latestRoleEntry) {
          const isReturned = latestRoleEntry.action === 'Disapproved & Returned';
          decisionHtml = `<span class="role-pill-badge ${isReturned ? 'danger' : 'success'}">${escapeHtml(latestRoleEntry.action)}</span>`;
        } else if (awaitingMe) {
          decisionHtml = `<span class="role-pill-badge warn">Awaiting ${escapeHtml(DISPLAY_ROLE)}</span>`;
        }

        return `
          <tr>
            <td>
              <strong>${escapeHtml(req.rf_control_no)}</strong>
              <div><small style="color: var(--text-muted);">${escapeHtml(activityTimestamp || req.date)}</small></div>
            </td>
            <td>
              <div>${escapeHtml(req.requestor)} <small style="color: var(--text-muted);">(${escapeHtml(formatDisplayDept(req.department))})</small></div>
              <small style="color: var(--text-muted);">${escapeHtml(req.purpose)}</small>
            </td>
            <td>
              ${decisionHtml}
              ${
                latestRoleEntry?.remarks
                  ? `<small style="display:block;margin-top:0.25rem;color: var(--text-muted);">Remark: ${escapeHtml(latestRoleEntry.remarks)}</small>`
                  : ''
              }
            </td>
            <td>
              <span class="stage-pill">${escapeHtml(formatDisplayRole(req.current_stage))}</span>
              <div><small style="color: var(--text-muted);">${escapeHtml(req.status)}</small></div>
            </td>
            <td><strong>${formatPeso(Store.computeRequisitionTotal(req))}</strong></td>
            <td>
              <div style="display:flex;gap:0.4rem;align-items:center;">
                <button type="button" class="btn-inspect btn-view-icon" data-preview-fm-id="${req.id}" aria-label="View FM-PUR-05" title="View FM-PUR-05"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg></button>
              </div>
            </td>
          </tr>`;
      })
      .join('');
  }

  function renderApprovalHistoryCards(req) {
    if (!reviewHistoryGrid) return;
    const history = req.approval_history || [];

    if (!history.length) {
      reviewHistoryGrid.innerHTML = `<div class="empty-cell" style="grid-column: 1 / -1;">No signatures recorded on this requisition yet.</div>`;
      return;
    }

    reviewHistoryGrid.innerHTML = history
      .map((entry) => {
        const isReturned = entry.action === 'Disapproved & Returned';
        return `
          <div class="sig-history-card">
            <div class="sig-history-top">
              <div>
                <strong>${escapeHtml(entry.approverName)}</strong>
                <small>${escapeHtml(formatDisplayRole(entry.role))}</small>
              </div>
              <span class="role-pill-badge ${isReturned ? 'danger' : 'success'}">
                ${escapeHtml(entry.action)}
              </span>
            </div>
            <div class="sig-thumb-frame">
              ${
                entry.signatureDataUrl
                  ? `<img src="${entry.signatureDataUrl}" alt="E-Signature of ${escapeHtml(entry.approverName)}" />`
                  : `<span class="sig-thumb-empty">Returned without signature</span>`
              }
            </div>
            <div class="sig-history-meta">
              <div><strong>Signed / Acted:</strong> ${escapeHtml(entry.timestamp)}</div>
              ${entry.remarks ? `<div><strong>Remarks:</strong> ${escapeHtml(entry.remarks)}</div>` : ''}
            </div>
          </div>`;
      })
      .join('');
  }

  function ensureSelfApprovalNoticeEl() {
    let el = document.getElementById('selfApprovalNotice');
    if (!el && decisionControls && decisionControls.parentElement) {
      el = document.createElement('div');
      el.id = 'selfApprovalNotice';
      el.className = 'alert-banner is-error hidden no-print';
      el.style.marginTop = '0.85rem';
      decisionControls.parentElement.insertBefore(el, decisionControls);
    }
    return el;
  }

  function updateSelfApprovalUiState(req, stageMatches) {
    const selfBlocked = Boolean(stageMatches && isSelfApprovalRestricted(req));
    const noticeEl = ensureSelfApprovalNoticeEl();
    if (noticeEl) {
      if (selfBlocked) {
        noticeEl.innerHTML = `<strong>Self-Approval Disabled:</strong> You are the requestor of <strong>${escapeHtml(req?.rf_control_no || 'this requisition')}</strong>. Self-approval is blocked — another authorized ${escapeHtml(DISPLAY_ROLE)} or Admin must review and sign it.`;
        noticeEl.classList.remove('hidden');
      } else {
        noticeEl.classList.add('hidden');
      }
    }
    if (approveBtn) approveBtn.disabled = selfBlocked;
    if (disapproveBtn) disapproveBtn.disabled = selfBlocked;
    return selfBlocked;
  }

  function updateWarehouseReevalNotice(req, previewItems) {
    if (!whInventoryBox || !req) return;
    let notice = whInventoryBox.querySelector('#whReevalSummary');
    if (!notice) {
      notice = document.createElement('div');
      notice.id = 'whReevalSummary';
      notice.className = 'no-print';
      notice.style.cssText =
        'margin-top:0.65rem;padding:0.55rem 0.78rem;border-radius:8px;font-size:0.82rem;line-height:1.4;border:1px solid rgba(217,119,6,0.35);background:rgba(245,158,11,0.1);color:var(--text-main);';
      whInventoryBox.appendChild(notice);
    }
    const mergedReq = Object.assign({}, req, {
      items: (req.items || []).map((it, i) => Object.assign({}, it, previewItems?.[i] || {})),
    });
    const requestedTotal = Store.computeRequestedRequisitionTotal
      ? Store.computeRequestedRequisitionTotal(mergedReq)
      : Store.computeRequisitionTotal(req);
    const effectiveTotal = Store.computeRequisitionTotal(mergedReq);
    const isAdjusted =
      (Store.hasWarehouseBalanceAdjustment && Store.hasWarehouseBalanceAdjustment(mergedReq)) ||
      Math.abs(effectiveTotal - requestedTotal) > 0.005;

    if (isAdjusted) {
      notice.style.borderColor = 'rgba(217,119,6,0.45)';
      notice.style.background = 'rgba(245,158,11,0.12)';
      notice.innerHTML = `<strong>Re-evaluation Triggered:</strong> Balance for Purchase updated effective total from <strong>${formatPeso(requestedTotal)}</strong> to <strong>${formatPeso(effectiveTotal)}</strong>. Any stale downstream signatures are cleared so Budget Officer, Internal Auditor, and General Manager evaluate the updated figures.`;
      notice.classList.remove('hidden');
    } else {
      notice.classList.add('hidden');
    }
  }

  function renderWarehouseInventoryEditor(req, canAct) {
    if (!whInventoryBox || !whInventoryBody) return;

    if (!IS_WAREHOUSE_CHECK || !canAct) {
      whInventoryBox.classList.add('hidden');
      draftWarehouseItems = null;
      return;
    }

    draftWarehouseItems = (req.items || []).map((item) => ({
      warehouse_inventory: item.warehouse_inventory ?? '',
      balance_for_purchase: item.balance_for_purchase ?? `${item.qty} ${item.unit}`,
      remarks: item.remarks ?? '',
    }));

    whInventoryBody.innerHTML = (req.items || [])
      .map(
        (item, idx) => `
        <tr data-wh-row="${idx}">
          <td><strong>${escapeHtml(item.description)}</strong><br><small style="color: var(--text-muted);">Requested: ${escapeHtml(item.qty)} ${escapeHtml(item.unit)}</small></td>
          <td><input type="text" class="wh-inv-input" data-wh-field="warehouse_inventory" value="${escapeHtml(draftWarehouseItems[idx].warehouse_inventory)}" placeholder="e.g., 0 ${escapeHtml(item.unit)}" /></td>
          <td><input type="text" class="wh-inv-input" data-wh-field="balance_for_purchase" value="${escapeHtml(draftWarehouseItems[idx].balance_for_purchase)}" placeholder="e.g., ${escapeHtml(item.qty)} ${escapeHtml(item.unit)}" /></td>
          <td><input type="text" class="wh-inv-input" data-wh-field="remarks" value="${escapeHtml(draftWarehouseItems[idx].remarks)}" placeholder="Stock remarks" /></td>
        </tr>`
      )
      .join('');

    updateWarehouseReevalNotice(req, draftWarehouseItems);
    whInventoryBox.classList.remove('hidden');
  }

  whInventoryBody?.addEventListener('input', (e) => {
    const input = e.target.closest('.wh-inv-input');
    if (!input || !selectedReqId || !draftWarehouseItems) return;
    const row = input.closest('tr[data-wh-row]');
    const idx = Number(row?.dataset.whRow);
    const field = input.dataset.whField;
    if (!Number.isNaN(idx) && draftWarehouseItems[idx] && field) {
      draftWarehouseItems[idx][field] = input.value;
      const req = Store.getRequisitionById(selectedReqId);
      if (req && renderForm && fmReviewContainer) {
        const previewReq = Object.assign({}, req, {
          items: req.items.map((it, i) => Object.assign({}, it, draftWarehouseItems[i])),
        });
        renderForm(fmReviewContainer, previewReq);
        updateWarehouseReevalNotice(req, draftWarehouseItems);
      }
    }
  });

  function inspectRequisition(id, shouldScroll = true) {
    const req = Store.getRequisitionById(id);
    if (!req) return;

    selectedReqId = req.id;
    if (decisionComment) decisionComment.value = '';

    const stageMatches = matchesRoleAlias(req.current_stage, ROLE) && req.status === 'Pending Approval';
    const selfBlocked = updateSelfApprovalUiState(req, stageMatches);
    const canAct = stageMatches && !selfBlocked;

    if (renderForm && fmReviewContainer) {
      renderForm(fmReviewContainer, req);
    }

    renderWarehouseInventoryEditor(req, canAct);
    renderApprovalHistoryCards(req);

    if (decisionControls) {
      decisionControls.classList.toggle('hidden', !canAct);
    }

    switchView('review');
    if (shouldScroll) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function refreshActiveReviewInPlace(id) {
    const req = Store.getRequisitionById(id);
    if (!req) {
      selectedReqId = null;
      draftWarehouseItems = null;
      if (currentView === 'review') switchView('awaiting');
      return;
    }

    const stageMatches = matchesRoleAlias(req.current_stage, ROLE) && req.status === 'Pending Approval';
    const selfBlocked = updateSelfApprovalUiState(req, stageMatches);
    const canAct = stageMatches && !selfBlocked;
    const hasActiveWarehouseDraft =
      IS_WAREHOUSE_CHECK &&
      canAct &&
      Array.isArray(draftWarehouseItems) &&
      draftWarehouseItems.length === (req.items || []).length;

    if (renderForm && fmReviewContainer) {
      const displayReq = hasActiveWarehouseDraft
        ? Object.assign({}, req, {
            items: (req.items || []).map((it, i) => Object.assign({}, it, draftWarehouseItems[i])),
          })
        : req;
      renderForm(fmReviewContainer, displayReq);
    }

    if (!canAct && whInventoryBox) {
      whInventoryBox.classList.add('hidden');
      draftWarehouseItems = null;
    } else if (IS_WAREHOUSE_CHECK && canAct && !hasActiveWarehouseDraft) {
      renderWarehouseInventoryEditor(req, true);
    }

    renderApprovalHistoryCards(req);

    if (decisionControls) {
      decisionControls.classList.toggle('hidden', !canAct);
    }
  }

  /* --------------------------------------------------------------------------
   * Approver Create Requisition (FM-PUR-05 Submission Under Same Account)
   * ----------------------------------------------------------------------- */
  let editingOwnReqId = null;

  function createApproverItemRow(initial = null) {
    const tr = document.createElement('tr');
    tr.className = 'item-row';
    const desc = initial ? escapeHtml(initial.description || initial.desc || '') : '';
    const unit = initial ? escapeHtml(initial.unit || '') : '';
    const qty = initial ? Number(initial.qty || 1) : 1;
    const cost = initial ? Number(initial.est_unit_cost ?? initial.cost ?? 0).toFixed(2) : '0.00';
    const rem = initial ? escapeHtml(initial.remarks || '') : '';
    tr.innerHTML = `
      <td><textarea class="item-desc" rows="1" placeholder="e.g., Bond Paper A4 / Conductor Wire" required>${desc}</textarea></td>
      <td><input type="text" class="item-unit" placeholder="ream / pc / box" value="${unit}" required /></td>
      <td><input type="number" class="item-qty" min="1" value="${qty}" required /></td>
      <td><input type="number" class="item-cost" min="0" step="0.01" value="${cost}" required /></td>
      <td><textarea class="item-remarks" rows="1" placeholder="Optional note">${rem}</textarea></td>
      <td class="item-subtotal">&#8369;0.00</td>
      <td><button type="button" class="btn-remove-row" title="Remove row">&times;</button></td>
    `;
    return tr;
  }

  function recalcApproverTotals() {
    if (!approverItemsBody) return;
    let grandTotal = 0;
    approverItemsBody.querySelectorAll('.item-row').forEach((row) => {
      const qty = Number(row.querySelector('.item-qty')?.value || 0);
      const cost = Number(row.querySelector('.item-cost')?.value || 0);
      const subtotal = Math.max(0, qty) * Math.max(0, cost);
      grandTotal += subtotal;
      const cell = row.querySelector('.item-subtotal');
      if (cell) cell.textContent = formatPeso(subtotal);
    });
    if (approverReqGrandTotal) approverReqGrandTotal.textContent = formatPeso(grandTotal);
  }

  let approverDraftControls = null;

  function resetApproverReqForm() {
    editingOwnReqId = null;
    approverDraftControls?.clearActiveDraft?.();
    const submitBtn = approverReqForm?.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>';
    if (approverResetFormBtn) approverResetFormBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="1 4 1 10 7 10"></polyline><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path></svg>';
    approverReqForm?.reset();
    syncCreateFormIdentity(true);
    if (approverItemsBody) {
      approverItemsBody.innerHTML = '';
      approverItemsBody.appendChild(createApproverItemRow());
      approverAutoItemRows?.syncRowRequiredAttrs();
    }
    recalcApproverTotals();
    approverReqSigPad?.clear();
    updateApproverLiveSigPreview();
  }

  function renderLiveSigPreview(pad, imgEl, nameEl, nameText, fallbackName) {
    if (nameEl) {
      const n = String(nameText || '').trim();
      nameEl.textContent = (n || fallbackName).toUpperCase();
    }
    if (imgEl && pad) {
      if (!pad.isEmpty()) {
        imgEl.src = pad.toDataURL();
        imgEl.classList.remove('hidden');
      } else {
        imgEl.removeAttribute('src');
        imgEl.classList.add('hidden');
      }
    }
  }

  function bindLiveSigCanvas(canvas, updateFn) {
    if (!canvas) return;
    let rafId = 0;
    const schedule = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        updateFn();
      });
    };
    ['pointerdown', 'pointermove', 'mousedown', 'mousemove', 'touchstart', 'touchmove'].forEach((evt) => {
      canvas.addEventListener(evt, schedule, { passive: true });
    });
    ['pointerup', 'mouseup', 'touchend', 'pointercancel'].forEach((evt) => {
      canvas.addEventListener(evt, () => setTimeout(updateFn, 10));
    });
  }

  function updateApproverLiveSigPreview() {
    renderLiveSigPreview(
      approverReqSigPad,
      approverLiveReqSigPreviewImg,
      approverLiveReqSigPreviewName,
      approverReqName?.value,
      'STAFF REQUESTOR'
    );
  }

  function resolveApproverDisplayName() {
    const profile = Store.getProfile(ROLE);
    const sigState = Store.getCurrentUserSignatureState?.(ROLE);
    const sessionUser = readSessionUserFallback();
    return (
      String(sigState?.fullName || sessionUser?.full_name || sessionUser?.name || profile?.fullName || DISPLAY_ROLE).trim() ||
      DISPLAY_ROLE
    );
  }

  function updateFirstLoginModalPreview() {
    renderLiveSigPreview(
      firstLoginPad,
      firstLoginPreviewImg,
      firstLoginPreviewName,
      resolveApproverDisplayName(),
      'APPROVER'
    );
  }

  function updateLiveSignModalPreview() {
    renderLiveSigPreview(
      liveSignPad,
      liveSignPreviewImg,
      liveSignPreviewName,
      resolveApproverDisplayName(),
      'APPROVER'
    );
  }

  approverReqName?.addEventListener('input', updateApproverLiveSigPreview);
  bindLiveSigCanvas(approverReqSigCanvas, updateApproverLiveSigPreview);
  bindLiveSigCanvas(firstLoginCanvas, updateFirstLoginModalPreview);
  bindLiveSigCanvas(liveSignCanvas, updateLiveSignModalPreview);

  function startApproverEditOwnReq(reqId) {
    const req = Store.getRequisitionById(reqId);
    if (!req) return;
    if (!['Returned', 'Disapproved'].includes(req.status)) {
      showBanner(
        approverBanner,
        `Requisition ${req.rf_control_no} (${req.status}) can no longer be edited or resubmitted.`,
        true
      );
      return;
    }
    editingOwnReqId = req.id;
    switchView('create');

    if (approverReqName) approverReqName.value = req.requestor || '';
    if (approverReqRole) {
      approverReqRole.value =
        req.requestor_role ||
        (req.submitted_by_role ? formatDisplayRole(req.submitted_by_role) : '') ||
        formatApproverRoleSummary(readSessionUserFallback());
    }
    if (approverReqDept) applyApproverDeptMatch(approverReqDept, req.department || '', true);
    if (approverReqPurpose) approverReqPurpose.value = req.purpose || '';

    if (approverItemsBody) {
      approverItemsBody.innerHTML = '';
      const src = Array.isArray(req.items) && req.items.length ? req.items : [null];
      src.forEach((it) => approverItemsBody.appendChild(createApproverItemRow(it)));
      approverAutoItemRows?.syncRowRequiredAttrs();
    }
    recalcApproverTotals();
    approverReqSigPad?.clear();
    updateApproverLiveSigPreview();

    const submitBtn = approverReqForm?.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.textContent = `Re-Sign & Resubmit ${req.rf_control_no}`;
    if (approverResetFormBtn) approverResetFormBtn.textContent = 'Cancel Edit';

    showBanner(
      approverReqBanner,
      `Editing ${req.rf_control_no} (${req.status}). Revise details, affix a fresh signature, and resubmit.`
    );
  }

  const approverAutoItemRows = Store.attachAutoAddItemRows?.(
    approverItemsBody,
    createApproverItemRow,
    recalcApproverTotals
  );

  approverAddItemBtn?.addEventListener('click', () => {
    if (!approverItemsBody) return;
    approverItemsBody.appendChild(createApproverItemRow());
    approverAutoItemRows?.syncRowRequiredAttrs();
    recalcApproverTotals();
  });

  approverItemsBody?.addEventListener('input', recalcApproverTotals);

  approverItemsBody?.addEventListener('click', (e) => {
    const removeBtn = e.target.closest('.btn-remove-row');
    if (!removeBtn || !approverItemsBody) return;
    const rows = approverItemsBody.querySelectorAll('.item-row');
    const row = removeBtn.closest('.item-row');
    if (!row) return;
    if (rows.length > 1) {
      row.remove();
    } else {
      row.querySelectorAll('input, textarea').forEach((inp) => {
        if (inp.classList.contains('item-qty')) inp.value = '1';
        else if (inp.classList.contains('item-cost')) inp.value = '0.00';
        else inp.value = '';
      });
    }
    approverAutoItemRows?.syncRowRequiredAttrs();
    recalcApproverTotals();
  });

  approverClearReqSigBtn?.addEventListener('click', () => {
    hideBanner(approverReqBanner);
    approverReqSigPad?.clear();
    updateApproverLiveSigPreview();
  });

  approverResetFormBtn?.addEventListener('click', () => {
    hideBanner(approverReqBanner);
    resetApproverReqForm();
  });

  approverDraftControls = Store.mountRequisitionDraftControls?.({
    formEl: approverReqForm,
    getDraftData: () => {
      const items = Array.from(approverItemsBody?.querySelectorAll('.item-row') || [])
        .map((row) => ({
          description: (row.querySelector('.item-desc')?.value || '').trim(),
          unit: (row.querySelector('.item-unit')?.value || '').trim(),
          qty: Number(row.querySelector('.item-qty')?.value || 1),
          est_unit_cost: Number(row.querySelector('.item-cost')?.value || 0),
          remarks: (row.querySelector('.item-remarks')?.value || '').trim(),
        }))
        .filter((it) => it.description || it.unit || it.est_unit_cost > 0 || it.remarks);
      return {
        requestorName: (approverReqName?.value || '').trim(),
        requestorRole: (approverReqRole?.value || '').trim(),
        department: (approverReqDept?.value || '').trim(),
        purpose: (approverReqPurpose?.value || '').trim(),
        items,
      };
    },
    applyDraftData: (draft) => {
      if (!draft) return;
      editingOwnReqId = null;
      if (approverReqName && draft.requestorName) approverReqName.value = draft.requestorName;
      if (approverReqRole && draft.requestorRole) approverReqRole.value = draft.requestorRole;
      if (approverReqDept && draft.department) applyApproverDeptMatch(approverReqDept, draft.department, true);
      if (approverReqPurpose) approverReqPurpose.value = draft.purpose || '';
      if (approverItemsBody) {
        approverItemsBody.innerHTML = '';
        const src = Array.isArray(draft.items) && draft.items.length ? draft.items : [null];
        src.forEach((it) => approverItemsBody.appendChild(createApproverItemRow(it)));
        approverAutoItemRows?.syncRowRequiredAttrs();
      }
      recalcApproverTotals();
      updateApproverLiveSigPreview();
    },
    onStatus: (msg, type) => {
      showBanner(approverReqBanner, msg, type === 'error');
    },
  });

  approverReqForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideBanner(approverReqBanner);

    if (
      window.LeyecoUserPopover?.requireSignatureSecurity &&
      !window.LeyecoUserPopover.requireSignatureSecurity({ actionLabel: 'submit FM-PUR-05' })
    ) {
      return;
    }

    const profile = Store.getProfile(ROLE);
    const requestorName = (approverReqName?.value || profile.fullName || '').trim();
    const requestorRole = (approverReqRole?.value || formatApproverRoleSummary(readSessionUserFallback())).trim();
    const department = (approverReqDept?.value || profile.department || '').trim();
    const purpose = (approverReqPurpose?.value || '').trim();

    if (!requestorName || !requestorRole || !department || !purpose) {
      showBanner(approverReqBanner, 'Please fill in Name, Role, Department, and Purpose.', true);
      return;
    }

    const rows = Array.from(approverItemsBody?.querySelectorAll('.item-row') || []);
    const items = rows
      .map((row) => ({
        description: (row.querySelector('.item-desc')?.value || '').trim(),
        unit: (row.querySelector('.item-unit')?.value || '').trim() || 'pc',
        qty: Number(row.querySelector('.item-qty')?.value || 0),
        est_unit_cost: Number(row.querySelector('.item-cost')?.value || 0),
        remarks: (row.querySelector('.item-remarks')?.value || '').trim(),
      }))
      .filter((it) => it.description && it.qty > 0);

    if (!items.length) {
      showBanner(approverReqBanner, 'Please enter at least one valid requisition item.', true);
      return;
    }

    if (!approverReqSigPad || approverReqSigPad.isEmpty()) {
      showBanner(
        approverReqBanner,
        'Please affix your Requested By live e-signature before submitting FM-PUR-05.',
        true
      );
      return;
    }

    if (
      Store.canRunSignatureMatchNow?.({ phase: 'action', roleKey: ROLE }) &&
      !(await Store.verifyPadSignatureMatch(approverReqSigPad, {
        lockKey: 'approver_own_req_submit',
        roleKey: ROLE,
        buttonEl: approverReqForm?.querySelector?.('[type="submit"]') || null,
        onMismatch: (msg) => showBanner(approverReqBanner, msg, true),
      }))
    ) {
      return;
    }

    const ownSubmitBtn = approverReqForm?.querySelector?.('[type="submit"]') || null;
    if (ownSubmitBtn?.disabled) return;
    if (ownSubmitBtn) ownSubmitBtn.disabled = true;

    try {
      if (editingOwnReqId && (Store.resubmitRequisitionAsync || Store.resubmitRequisition)) {
        const resubmitFn = Store.resubmitRequisitionAsync || Store.resubmitRequisition;
        const updated = await resubmitFn({
          reqId: editingOwnReqId,
          requestorName,
          requestorRole,
          department,
          purpose,
          items,
          signatureDataUrl: approverReqSigPad.toDataURL(),
        });
        if (!updated || !updated.rf_control_no) {
          showBanner(approverReqBanner, 'Unable to resubmit this requisition. Please verify ownership and try again.', true);
          return;
        }
        resetApproverReqForm();
        renderTables();
        renderAllHistoryViews();
        openFmPreviewModal(updated);
        showBanner(
          approverReqBanner,
          `${updated.rf_control_no} revised, re-signed, and resubmitted to Department Head!`
        );
        return;
      }

      const createFn = Store.createRequisitionAsync || Store.createRequisition;
      const created = await createFn({
        requestorName,
        requestorRole,
        department,
        purpose,
        items,
        signatureDataUrl: approverReqSigPad.toDataURL(),
        submittedByRole: ROLE,
      });
      if (!created || !created.rf_control_no) {
        showBanner(approverReqBanner, 'Failed to save requisition to Cloud Firestore. Please try again.', true);
        return;
      }

      approverDraftControls?.clearActiveDraftOnSubmit?.();
      resetApproverReqForm();
      renderTables();
      renderAllHistoryViews();
      openFmPreviewModal(created);
      showBanner(
        approverReqBanner,
        `${created.rf_control_no} submitted! Your signature is placed under Requested By and recorded in your Requisition History.`
      );
    } catch (err) {
      showBanner(approverReqBanner, err?.message || 'Could not save to Cloud Firestore. Your form was preserved — please try again.', true);
    } finally {
      if (ownSubmitBtn) ownSubmitBtn.disabled = false;
    }
  });

  /* --------------------------------------------------------------------------
   * Separated Histories:
   *  1) Requisition History -> Own submitted requisitions (Requestor equivalent)
   *  2) Approver History    -> Requestor submissions & reviewed approvals
   * ----------------------------------------------------------------------- */
  function isOwnSubmission(req) {
    if (!req) return false;
    const authUid = window.LeyecoFirebaseSDK?.getAuthUser?.()?.uid || '';
    const sessionUser = readSessionUserFallback();
    const myUid = String(authUid || sessionUser?.uid || '').trim();
    const myEmail = String(sessionUser?.email || '').trim().toLowerCase();
    const myNumericId = Number(sessionUser?.id || 0);

    if (myUid && req.ownerUid) {
      return String(req.ownerUid).trim() === myUid;
    }
    if (myEmail && req.requestor_email) {
      return String(req.requestor_email).trim().toLowerCase() === myEmail;
    }
    if (myNumericId && Number(req.created_by_id || 0)) {
      return Number(req.created_by_id) === myNumericId;
    }
    if (req.submitted_by_role) {
      return matchesRoleAlias(req.submitted_by_role, ROLE);
    }
    const myName = resolveApproverDisplayName().trim().toLowerCase();
    return Boolean(
      myName &&
        ((req.requestor || '').trim().toLowerCase() === myName ||
          (req.signatories?.requested_by?.name || '').trim().toLowerCase() === myName)
    );
  }

  function countSignedSlots(req) {
    const sigs = req.signatories || {};
    return [
      'requested_by',
      'recommending_approval',
      'inventory_checked',
      'budget_approved',
      'checked_by',
      'approved_by',
    ].filter((k) => sigs[k]?.signature_data_url).length;
  }

  function classifyReqStatus(status = '') {
    const lower = String(status).toLowerCase();
    if (lower.includes('disapproved') || lower.includes('returned') || lower.includes('cancelled')) return 'returned';
    if (lower.includes('approved') || lower.includes('bac') || lower.includes('ready') || lower.includes('completed')) return 'approved';
    return 'pending';
  }

  function renderMyTrackerTable() {
    const requisitions = Store.getRequisitions();
    updateAllMenuBadges(requisitions);
    const ownList = requisitions.filter(isOwnSubmission);

    if (!reqHistoryTableBody) return;

    const viewMeta = MY_TRACKER_META[currentView] || MY_TRACKER_META['req-history'];
    if (myTrackerTitle) myTrackerTitle.textContent = viewMeta.title;
    if (myTrackerHint) myTrackerHint.textContent = viewMeta.hint;
    if (reqHistoryFilter) {
      reqHistoryFilter.classList.toggle('hidden', viewMeta.bucket !== 'all');
    }

    const activeBucket =
      viewMeta.bucket === 'all' ? reqHistoryFilter?.value || 'all' : viewMeta.bucket;
    const q = (reqHistorySearch?.value || '').trim().toLowerCase();

    const filtered = ownList.filter((r) => {
      const bucket = classifyReqStatus(r.status);
      if (activeBucket !== 'all' && bucket !== activeBucket) return false;
      if (!q) return true;
      return (
        (r.rf_control_no || '').toLowerCase().includes(q) ||
        (r.department || '').toLowerCase().includes(q) ||
        (r.purpose || '').toLowerCase().includes(q) ||
        (r.current_stage || '').toLowerCase().includes(q) ||
        (r.status || '').toLowerCase().includes(q)
      );
    });

    if (Store.isLoadingInitialData?.() && !q && Store.buildSkeletonRowsHtml) {
      reqHistoryTableBody.innerHTML = Store.buildSkeletonRowsHtml(6, 4);
      return;
    }

    if (!filtered.length) {
      reqHistoryTableBody.innerHTML = Store.buildFriendlyEmptyRowHtml
        ? Store.buildFriendlyEmptyRowHtml({
            colSpan: 6,
            title: q ? 'No matching requisitions' : viewMeta.empty,
            subtitle: q
              ? 'Try adjusting your search keywords.'
              : 'Your submitted requisitions will appear here in real time.',
            icon: q ? 'search' : 'inbox',
          })
        : `<tr><td colspan="6" class="empty-cell">${escapeHtml(viewMeta.empty)}</td></tr>`;
      return;
    }

    reqHistoryTableBody.innerHTML = filtered
      .map((r) => {
        const total = Store.computeRequisitionTotal(r);
        const signedCount = countSignedSlots(r);
        const bucket = classifyReqStatus(r.status);
        const pillClass = bucket === 'approved' ? 'approved' : bucket === 'returned' ? 'returned' : '';

        const canResubmit = r.status === 'Returned' || r.status === 'Disapproved';
        const canCancel = r.status === 'Pending Approval' || r.status === 'Returned' || r.status === 'Disapproved';

        return `
          <tr>
            <td>
              <strong>${escapeHtml(r.rf_control_no)}</strong>
              <div><small style="color: var(--text-muted);">${escapeHtml(r.date)}</small></div>
            </td>
            <td>
              <div>${escapeHtml(r.purpose)}</div>
              <small style="color: var(--text-muted);">${escapeHtml(formatDisplayDept(r.department))} &bull; ${escapeHtml(r.requestor)}</small>
            </td>
            <td>${escapeHtml(formatDisplayRole(r.current_stage))}</td>
            <td><strong>${formatPeso(total)}</strong></td>
            <td>
              <span class="status-pill ${pillClass}">${escapeHtml(r.status)}</span>
              <span class="sig-progress-text">${signedCount} / 6 signed on FM-PUR-05</span>
            </td>
            <td>
              <div style="display:flex;gap:0.45rem;flex-wrap:wrap;align-items:center;">
                <button type="button" class="btn-inspect btn-view-icon" data-preview-fm-id="${r.id}" aria-label="View FM-PUR-05" title="View FM-PUR-05"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg></button>
                ${
                  canResubmit
                    ? `<button type="button" class="primary-3d-btn" data-approver-edit-req="${r.id}">Edit &amp; Resubmit</button>`
                    : ''
                }
                ${
                  canCancel
                    ? `<button type="button" class="danger-3d-btn" data-approver-cancel-req="${r.id}" aria-label="Cancel" title="Cancel"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg></button>`
                    : ''
                }
              </div>
            </td>
          </tr>`;
      })
      .join('');
  }

  function renderAllHistoryViews() {
    renderApproverHistoryTable();
    renderMyTrackerTable();
  }

  function openFmPreviewModal(req) {
    if (!fmPreviewModal || !req) return;
    activePreviewReqId = req.id;
    if (fmPreviewTitle) fmPreviewTitle.textContent = '';
    if (fmPreviewSubtitle) fmPreviewSubtitle.textContent = '';
    if (renderForm && fmPreviewContainer) {
      renderForm(fmPreviewContainer, req);
    }
    if (fmPreviewRemarksBox) {
      fmPreviewRemarksBox.classList.add('hidden');
      fmPreviewRemarksBox.innerHTML = '';
    }
    fmPreviewModal.classList.remove('hidden');
  }

  function closeFmPreviewModal() {
    activePreviewReqId = null;
    fmPreviewModal?.classList.add('hidden');
  }

  function ensureCancelConfirmModal() {
    let modal = document.getElementById('approverCancelReqModal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'approverCancelReqModal';
    modal.className = 'modal-backdrop hidden';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'approverCancelReqTitle');
    modal.innerHTML = `
      <div class="modal-card" style="max-width: 440px;">
        <div class="modal-header">
          <div>
            <span class="modal-eyebrow">Confirm Cancellation</span>
            <h2 id="approverCancelReqTitle">Cancel Requisition</h2>
          </div>
          <button type="button" class="close-modal-btn" id="approverCancelReqCloseBtn" aria-label="Close">&times;</button>
        </div>
        <p id="approverCancelReqBody" style="margin: 0.75rem 0 1.25rem; color: var(--text-muted); line-height: 1.5;"></p>
        <div class="modal-actions" style="display:flex;justify-content:flex-end;gap:0.65rem;">
          <button type="button" class="secondary-3d-btn" id="approverCancelReqKeepBtn">Keep Requisition</button>
          <button type="button" class="danger-3d-btn" id="approverCancelReqConfirmBtn">Yes, Cancel</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);

    const closeModal = () => {
      pendingCancelReqId = null;
      modal.classList.add('hidden');
    };

    modal.querySelector('#approverCancelReqCloseBtn')?.addEventListener('click', closeModal);
    modal.querySelector('#approverCancelReqKeepBtn')?.addEventListener('click', closeModal);
    bindSafeBackdropClose(modal, closeModal);

    const cancelConfirmBtn = modal.querySelector('#approverCancelReqConfirmBtn');
    cancelConfirmBtn?.addEventListener('click', async () => {
      if (!pendingCancelReqId || cancelConfirmBtn.disabled) {
        if (!pendingCancelReqId) closeModal();
        return;
      }
      const targetId = pendingCancelReqId;
      const prevText = cancelConfirmBtn.textContent;
      cancelConfirmBtn.disabled = true;
      cancelConfirmBtn.textContent = 'Cancelling...';
      try {
        const cancelFn = Store.cancelRequisitionAsync || Store.cancelRequisition;
        const cancelled = await cancelFn?.({
          reqId: targetId,
          remarks: `Cancelled by ${DISPLAY_ROLE} via Approver Self-Service.`,
        });
        if (!cancelled) {
          showBanner(approverBanner, 'This requisition can no longer be cancelled.', true);
          return;
        }
        closeModal();
        renderTables();
        renderAllHistoryViews();
        showBanner(approverBanner, `Requisition ${cancelled.rf_control_no} has been cancelled.`);
      } catch (err) {
        showBanner(approverBanner, err?.message || 'Failed to cancel requisition in Cloud Firestore. Please try again.', true);
      } finally {
        cancelConfirmBtn.disabled = false;
        cancelConfirmBtn.textContent = prevText;
      }
    });

    return modal;
  }

  function openCancelConfirmModal(reqId) {
    const req = Store.getRequisitionById(reqId);
    if (!req) return;
    if (!isOwnSubmission(req)) {
      showBanner(approverBanner, 'You do not have permission to cancel this requisition.', true);
      return;
    }
    if (!['Pending Approval', 'Returned', 'Disapproved'].includes(req.status)) {
      showBanner(approverBanner, `Requisition ${req.rf_control_no} (${req.status}) can no longer be cancelled.`, true);
      return;
    }
    const modal = ensureCancelConfirmModal();
    pendingCancelReqId = req.id;
    const bodyEl = modal.querySelector('#approverCancelReqBody');
    if (bodyEl) {
      bodyEl.textContent = `Are you sure you want to permanently cancel ${req.rf_control_no} (${req.purpose || 'Requisition'})? Once cancelled, it can no longer be edited or resubmitted.`;
    }
    modal.classList.remove('hidden');
  }

  document.addEventListener('click', (e) => {
    const editOwnBtn = e.target.closest('[data-approver-edit-req]');
    if (editOwnBtn) {
      startApproverEditOwnReq(Number(editOwnBtn.dataset.approverEditReq));
      return;
    }

    const cancelOwnBtn = e.target.closest('[data-approver-cancel-req]');
    if (cancelOwnBtn) {
      openCancelConfirmModal(Number(cancelOwnBtn.dataset.approverCancelReq));
      return;
    }

    const previewBtn = e.target.closest('[data-preview-fm-id]');
    if (!previewBtn) return;
    const id = Number(previewBtn.dataset.previewFmId);
    const req = Store.getRequisitionById(id);
    if (req) openFmPreviewModal(req);
  });

  closeFmPreviewBtn?.addEventListener('click', closeFmPreviewModal);

  bindSafeBackdropClose(fmPreviewModal, closeFmPreviewModal);

  printFmPreviewBtn?.addEventListener('click', () => {
    document.body.classList.add('printing-fm-modal');
    window.addEventListener(
      'afterprint',
      () => {
        document.body.classList.remove('printing-fm-modal');
      },
      { once: true }
    );
    window.print();
  });

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-inspect-id]');
    if (!btn) return;
    const id = Number(btn.dataset.inspectId);
    if (id) inspectRequisition(id, true);
  });

  closeReviewBtn?.addEventListener('click', () => {
    selectedReqId = null;
    draftWarehouseItems = null;
    switchView('awaiting');
  });

  printReviewFmBtn?.addEventListener('click', () => {
    document.body.classList.remove('printing-fm-modal');
    window.print();
  });

  /* --------------------------------------------------------------------------
   * Disapprove & Return Action
   * ----------------------------------------------------------------------- */
  disapproveBtn?.addEventListener('click', async () => {
    if (!selectedReqId || isSubmittingDecision) return;
    const currentReq = Store.getRequisitionById(selectedReqId);
    if (isSelfApprovalRestricted(currentReq)) {
      showBanner(
        approverBanner,
        'Self-approval is disabled. Another authorized approver or Admin must review your requisition.',
        true
      );
      refreshActiveReviewInPlace(selectedReqId);
      return;
    }
    if (!currentReq || currentReq.status !== 'Pending Approval' || !matchesRoleAlias(currentReq.current_stage, ROLE)) {
      showBanner(
        approverBanner,
        'This requisition is no longer awaiting your action. Refreshing latest status.',
        true
      );
      renderTables();
      renderAllHistoryViews();
      refreshActiveReviewInPlace(selectedReqId);
      return;
    }
    const comment = (decisionComment?.value || '').trim();
    if (!comment) {
      showBanner(
        approverBanner,
        'A comment/remark is required before disapproving and returning the requisition to the requestor.',
        true
      );
      decisionComment?.focus();
      return;
    }

    isSubmittingDecision = true;
    disapproveBtn.disabled = true;
    try {
      const disapproveFn = Store.disapproveRequisitionAsync || Store.disapproveRequisition;
      const updated = await disapproveFn({
        reqId: selectedReqId,
        roleKey: ROLE,
        remarks: comment,
      });
      if (!updated) {
        showBanner(approverBanner, 'This requisition could not be disapproved because its stage already changed.', true);
        renderTables();
        renderAllHistoryViews();
        refreshActiveReviewInPlace(selectedReqId);
        return;
      }

      renderTables();
      renderAllHistoryViews();
      inspectRequisition(updated.id, false);
      showBanner(
        approverBanner,
        `${updated.rf_control_no} disapproved and returned to ${updated.requestor} with remark: "${comment}".`
      );
    } catch (err) {
      if (err?.isStageConflict) {
        renderTables();
        renderAllHistoryViews();
        refreshActiveReviewInPlace(selectedReqId);
      }
      showBanner(approverBanner, err?.message || 'Failed to save disapproval to Cloud Firestore. Please try again.', true);
    } finally {
      isSubmittingDecision = false;
      disapproveBtn.disabled = false;
    }
  });

  /* --------------------------------------------------------------------------
   * Approve & Sign -> Live Signature Pad Modal
   * ----------------------------------------------------------------------- */
  approveBtn?.addEventListener('click', () => {
    if (!selectedReqId || isSubmittingDecision) return;

    if (openFirstLoginModalIfNeeded()) {
      showBanner(
        approverBanner,
        'Please register your official signature before using Approve & Sign.',
        true
      );
      return;
    }

    const req = Store.getRequisitionById(selectedReqId);
    if (!req) return;
    if (isSelfApprovalRestricted(req)) {
      showBanner(
        approverBanner,
        'Self-approval is disabled. Another authorized approver or Admin must sign your requisition.',
        true
      );
      refreshActiveReviewInPlace(selectedReqId);
      return;
    }
    if (req.status !== 'Pending Approval' || !matchesRoleAlias(req.current_stage, ROLE)) {
      showBanner(
        approverBanner,
        'This requisition is no longer awaiting your signature. Refreshing latest status.',
        true
      );
      renderTables();
      renderAllHistoryViews();
      refreshActiveReviewInPlace(selectedReqId);
      return;
    }

    const nextStageIdx = Store.STAGE_FLOW.indexOf(normalizeRoleAlias(ROLE)) + 1;
    const nextStage = Store.STAGE_FLOW[nextStageIdx] || 'BAC Canvassing';
    const previewReq =
      IS_WAREHOUSE_CHECK && Array.isArray(draftWarehouseItems) && draftWarehouseItems.length === (req.items || []).length
        ? Object.assign({}, req, {
            items: (req.items || []).map((it, i) => Object.assign({}, it, draftWarehouseItems[i])),
          })
        : req;

    if (liveSignInfo) {
      liveSignInfo.innerHTML = `
        <strong>${escapeHtml(req.rf_control_no)} — ${escapeHtml(req.purpose)}</strong>
        <small>Requestor: ${escapeHtml(req.requestor)} (${escapeHtml(formatDisplayDept(req.department))}) &bull; Est. Purchase Total: ${formatPeso(Store.computeRequisitionTotal(previewReq))}</small>
        <small>Action: ${IS_FINAL_STAGE ? 'Final Internal Approval → Forward to BAC Canvassing' : `Sign FM-PUR-05 & Forward to ${escapeHtml(formatDisplayRole(nextStage))}`}</small>
      `;
    }

    hideBanner(liveSignMessage);
    liveSignModal?.classList.remove('hidden');
    updateLiveSignModalPreview();
    requestAnimationFrame(() => {
      if (!liveSignPad) {
        liveSignPad = Store.createSignaturePad(liveSignCanvas);
      } else {
        liveSignPad.clear();
        liveSignPad.resize();
      }
      updateLiveSignModalPreview();
    });
  });

  clearLiveSigBtn?.addEventListener('click', () => {
    hideBanner(liveSignMessage);
    liveSignPad?.clear();
    updateLiveSignModalPreview();
  });

  cancelLiveSigBtn?.addEventListener('click', () => {
    liveSignModal?.classList.add('hidden');
  });

  bindSafeBackdropClose(liveSignModal, () => {
    liveSignModal?.classList.add('hidden');
  });

  confirmLiveSigBtn?.addEventListener('click', async () => {
    if (!selectedReqId || isSubmittingDecision) return;
    if (!liveSignPad || liveSignPad.isEmpty()) {
      showBanner(liveSignMessage, 'Please sign on the pad before confirming the approval.', true);
      return;
    }

    isSubmittingDecision = true;
    confirmLiveSigBtn.disabled = true;
    try {
      if (
        Store.canRunSignatureMatchNow?.({ phase: 'action', roleKey: ROLE }) &&
        !(await Store.verifyPadSignatureMatch(liveSignPad, {
          lockKey: 'approver_stage_sign',
          roleKey: ROLE,
          buttonEl: confirmLiveSigBtn,
          onMismatch: (msg) => showBanner(liveSignMessage, msg, true),
        }))
      ) {
        return;
      }

      const approveFn = Store.approveAndSignRequisitionAsync || Store.approveAndSignRequisition;
      const updated = await approveFn({
        reqId: selectedReqId,
        roleKey: ROLE,
        signatureDataUrl: liveSignPad.toDataURL(),
        remarks: decisionComment?.value || '',
        updatedItems: draftWarehouseItems,
      });
      if (!updated) {
        liveSignModal?.classList.add('hidden');
        showBanner(
          approverBanner,
          'This requisition was already acted on or updated elsewhere. Refreshing latest status.',
          true
        );
        renderTables();
        renderAllHistoryViews();
        refreshActiveReviewInPlace(selectedReqId);
        return;
      }

      liveSignModal?.classList.add('hidden');
      renderTables();
      renderAllHistoryViews();
      // Immediately re-render FM-PUR-05 so the signature floats above the approver's printed name
      inspectRequisition(updated.id, false);

      hideBanner(approverBanner);
      // Notification Bell + Top Heads-Up Banner + Email are emitted by Store.approveAndSignRequisitionAsync
      window.LeyecoUserPopover?.notifyBanner?.(
        `${updated.rf_control_no} signed on FM-PUR-05 and forwarded to ${formatDisplayRole(updated.current_stage)}! Your signature now appears above your name on the form.`,
        false,
        {
          title: `${updated.rf_control_no} Signed & Forwarded`,
          type: 'signature',
          ref: updated.rf_control_no,
        }
      );
    } catch (err) {
      if (err?.isStageConflict) {
        liveSignModal?.classList.add('hidden');
        renderTables();
        renderAllHistoryViews();
        refreshActiveReviewInPlace(selectedReqId);
        showBanner(approverBanner, err.message, true);
      } else {
        showBanner(liveSignMessage, err?.message || 'Failed to save signature to Cloud Firestore. Please try again.', true);
      }
    } finally {
      isSubmittingDecision = false;
      confirmLiveSigBtn.disabled = false;
    }
  });

  /* --------------------------------------------------------------------------
   * Settings: Request Signature / Name Change + Delete Account
   * ----------------------------------------------------------------------- */
  function renderMyChangeRequests() {
    if (!myChangeRequestsBody) return;
    const authUid = String(window.LeyecoFirebaseSDK?.getAuthUser?.()?.uid || '').trim();
    const sessionUser = readSessionUserFallback();
    const myEmail = String(sessionUser?.email || '').trim().toLowerCase();
    const mine = Store.getChangeRequests().filter((r) => {
      if (!r) return false;
      if (authUid && r.ownerUid) return String(r.ownerUid).trim() === authUid;
      if (myEmail && r.userEmail) return String(r.userEmail).trim().toLowerCase() === myEmail;
      return matchesRoleAlias(r.roleKey, ROLE);
    });

    if (!mine.length) {
      myChangeRequestsBody.innerHTML = `<tr><td colspan="4" class="empty-cell">No signature or name change requests submitted yet.</td></tr>`;
      return;
    }

    myChangeRequestsBody.innerHTML = mine
      .map((req) => {
        const badgeClass =
          req.status === 'approved' ? 'success' : req.status === 'rejected' ? 'danger' : 'warn';
        return `
          <tr>
            <td>${escapeHtml(req.submittedAt)}</td>
            <td>
              <div>${escapeHtml(req.proposedName || '(Keep current name)')}</div>
              <small style="color: var(--text-muted);">${escapeHtml(req.reason)}</small>
            </td>
            <td>
              <div class="sig-thumb-frame" style="height: 56px; width: 150px;">
                <img src="${req.proposedSignature}" alt="New signature" />
              </div>
            </td>
            <td><span class="role-pill-badge ${badgeClass}">${escapeHtml(req.status.toUpperCase())}</span></td>
          </tr>`;
      })
      .join('');
  }

  openInlineSigChangeBtn?.addEventListener('click', () => {
    window.LeyecoUserPopover?.openSignatureChangeModal();
  });

  window.addEventListener('leyeco:sig-request-submitted', renderMyChangeRequests);
  window.addEventListener('leyeco:signature-verified', refreshProfileUI);

  /* --------------------------------------------------------------------------
   * Logout & Global Modal Escape Handling (Delete Account lives in the topbar Settings modal)
   * ----------------------------------------------------------------------- */
  logoutBtn?.addEventListener('click', async () => {
    try {
      await window.LeyecoFirebaseSDK?.signOutFirebase?.();
    } catch (_err) {
      // ignore
    }
    localStorage.removeItem(Store.STORAGE_KEYS.CURRENT_USER);
    window.location.href = '../auth/index.html';
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const cancelModal = document.getElementById('approverCancelReqModal');
    if (firstLoginModal && !firstLoginModal.classList.contains('hidden')) {
      e.preventDefault();
      return;
    } else if (cancelModal && !cancelModal.classList.contains('hidden')) {
      pendingCancelReqId = null;
      cancelModal.classList.add('hidden');
    } else if (liveSignModal && !liveSignModal.classList.contains('hidden')) {
      liveSignModal.classList.add('hidden');
    } else if (fmPreviewModal && !fmPreviewModal.classList.contains('hidden')) {
      closeFmPreviewModal();
    }
  });

  /* --------------------------------------------------------------------------
   * Cross-Tab Live Sync (`storage` event)
   * ----------------------------------------------------------------------- */
  Store.subscribeToStorage(() => {
    refreshProfileUI();
    syncCreateFormIdentity(false);
    approverDraftControls?.refresh?.();
    renderTables();
    renderAllHistoryViews();
    renderMyChangeRequests();
    if (selectedReqId && reviewCard && !reviewCard.classList.contains('hidden')) {
      refreshActiveReviewInPlace(selectedReqId);
    }
    if (activePreviewReqId && fmPreviewModal && !fmPreviewModal.classList.contains('hidden')) {
      const refreshedPreview = Store.getRequisitionById(activePreviewReqId);
      if (refreshedPreview && renderForm && fmPreviewContainer) {
        renderForm(fmPreviewContainer, refreshedPreview);
      }
    }
  });

  window.addEventListener('resize', () => {
    if (currentView === 'create') {
      approverReqSigPad?.resize();
    }
  });

  function applyApproverNotificationRoute(route) {
    if (!route || !route.view) return;
    const ref = (route.ref || '').trim().toLowerCase();
    if (ref) {
      const hit = Store.getRequisitions().find((r) => (r.rf_control_no || '').toLowerCase() === ref);
      if (hit) {
        inspectRequisition(hit.id, true);
        return;
      }
    }
    if (viewSections[route.view]) {
      switchView(route.view);
    }
  }

  window.addEventListener('leyeco:navigate', (e) => applyApproverNotificationRoute(e.detail));

  /* --------------------------------------------------------------------------
   * Initial Boot
   * ----------------------------------------------------------------------- */
  queueSearch?.addEventListener('input', renderTables);
  approverHistorySearch?.addEventListener('input', renderApproverHistoryTable);
  approverHistoryFilter?.addEventListener('change', renderApproverHistoryTable);
  reqHistorySearch?.addEventListener('input', renderMyTrackerTable);
  reqHistoryFilter?.addEventListener('change', renderMyTrackerTable);
  const handleApproverIdentityUpdate = () => {
    refreshProfileUI();
    if (!editingOwnReqId) {
      syncCreateFormIdentity(true);
      updateApproverLiveSigPreview();
    }
  };
  window.addEventListener('leyeco:user-updated', handleApproverIdentityUpdate);
  window.addEventListener('leyeco:firebase-auth-changed', handleApproverIdentityUpdate);

  // Warehouse PO Receiving (Partial Delivery & Complete & Archive — Cloud Firestore-authoritative)
  const poReceivingTableBody = document.getElementById('poReceivingTableBody');
  const poReceivingSearch = document.getElementById('poReceivingSearch');
  const menuPoReceivingCount = document.getElementById('menuPoReceivingCount');
  const poDeliveryModal = document.getElementById('poDeliveryModal');
  const poDeliveryModalTitle = document.getElementById('poDeliveryModalTitle');
  const poDeliverySummary = document.getElementById('poDeliverySummary');
  const poDeliveryRemarks = document.getElementById('poDeliveryRemarks');
  const poDeliveryBanner = document.getElementById('poDeliveryBanner');
  const closePoDeliveryModalBtn = document.getElementById('closePoDeliveryModalBtn');
  const cancelPoDeliveryBtn = document.getElementById('cancelPoDeliveryBtn');
  const confirmPoDeliveryBtn = document.getElementById('confirmPoDeliveryBtn');

  let activeDeliveryPoId = null;
  let activeDeliveryMode = 'partial';

  function renderPoReceivingTable() {
    if (!poReceivingTableBody && !menuPoReceivingCount) return;
    const allPos = (Store.getPurchaseOrders?.() || []).filter((p) =>
      ['PO Issued', 'Partially Delivered', 'Delivered', 'Completed'].includes(String(p?.status || ''))
    );
    const activeCount = allPos.filter((p) => p.status === 'PO Issued' || p.status === 'Partially Delivered').length;
    if (menuPoReceivingCount) menuPoReceivingCount.textContent = String(activeCount);
    if (!poReceivingTableBody) return;

    const q = String(poReceivingSearch?.value || '').trim().toLowerCase();
    const filtered = allPos.filter((p) => {
      if (!q) return true;
      return `${p.poNo || ''} ${p.reqNo || ''} ${p.supplier || ''} ${p.department || ''} ${p.status || ''}`
        .toLowerCase()
        .includes(q);
    });

    if (!filtered.length) {
      poReceivingTableBody.innerHTML =
        '<tr><td colspan="5" style="text-align:center; opacity:0.75;">No issued Purchase Orders awaiting delivery yet.</td></tr>';
      return;
    }

    poReceivingTableBody.innerHTML = filtered
      .map((p) => {
        const isDone = p.status === 'Completed' || p.status === 'Delivered';
        const actionsHtml = isDone
          ? `<span style="opacity:0.75; font-size:0.85rem;">Completed</span>`
          : `
            <button type="button" class="ghost-btn" data-po-delivery-mode="partial" data-po-delivery-id="${escapeHtml(String(p.id))}">Partial Delivery</button>
            <button type="button" class="primary-btn" data-po-delivery-mode="complete" data-po-delivery-id="${escapeHtml(String(p.id))}">Complete &amp; Archive</button>
          `;
        const remarksHtml = p.receivingRemarks
          ? `<br/><small style="opacity:0.78;">${escapeHtml(p.receivingRemarks)}</small>`
          : '';
        const emailHtml = p.supplierEmail
          ? `<br/><small style="opacity:0.75;">${escapeHtml(p.supplierEmail)}</small>`
          : '';
        return `
          <tr>
            <td><strong>${escapeHtml(p.poNo || 'Pending PO')}</strong><br/><small>${escapeHtml(p.reqNo || '')}</small></td>
            <td>${escapeHtml(p.supplier || '—')}${emailHtml}</td>
            <td>${escapeHtml(p.department || '—')}</td>
            <td><strong>${escapeHtml(p.status || 'PO Issued')}</strong>${remarksHtml}</td>
            <td style="display:flex; gap:6px; flex-wrap:wrap;">${actionsHtml}</td>
          </tr>
        `;
      })
      .join('');
  }

  function closePoDeliveryModal() {
    poDeliveryModal?.classList.add('hidden');
    activeDeliveryPoId = null;
  }

  closePoDeliveryModalBtn?.addEventListener('click', closePoDeliveryModal);
  cancelPoDeliveryBtn?.addEventListener('click', closePoDeliveryModal);
  poReceivingSearch?.addEventListener('input', renderPoReceivingTable);

  poReceivingTableBody?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-po-delivery-id][data-po-delivery-mode]');
    if (!btn) return;
    const poId = Number(btn.getAttribute('data-po-delivery-id'));
    const mode = btn.getAttribute('data-po-delivery-mode') === 'complete' ? 'complete' : 'partial';
    const po = (Store.getPurchaseOrders?.() || []).find((p) => Number(p.id) === poId);
    if (!po) return;
    activeDeliveryPoId = poId;
    activeDeliveryMode = mode;
    poDeliveryBanner?.classList.add('hidden');
    if (poDeliveryModalTitle) {
      poDeliveryModalTitle.textContent = mode === 'complete' ? 'Complete Delivery & Archive' : 'Log Partial Delivery';
    }
    if (poDeliverySummary) {
      poDeliverySummary.textContent = `${po.poNo || po.reqNo} — ${po.supplier || 'Supplier'} (${po.status})`;
    }
    if (poDeliveryRemarks) poDeliveryRemarks.value = '';
    poDeliveryModal?.classList.remove('hidden');
    poDeliveryRemarks?.focus();
  });

  confirmPoDeliveryBtn?.addEventListener('click', async () => {
    if (!activeDeliveryPoId) return;
    const remarks = String(poDeliveryRemarks?.value || '').trim();
    const u = readSessionUserFallback() || {};
    const receivedBy = u.full_name || u.name || u.email || 'Warehouse Head';
    confirmPoDeliveryBtn.disabled = true;
    try {
      if (activeDeliveryMode === 'complete') {
        const record = await (Store.completeDeliveryAndArchiveAsync
          ? Store.completeDeliveryAndArchiveAsync({ poId: activeDeliveryPoId, remarks, receivedBy })
          : Store.completeDeliveryAndArchive({ poId: activeDeliveryPoId, remarks, receivedBy }));
        if (!record) throw new Error('Could not complete delivery in Cloud Firestore.');
        showBanner(approverBanner, `${record.poNo || record.reqNo} marked Completed & Archived in Cloud Firestore.`);
      } else {
        const updated = await (Store.logPartialDeliveryAsync
          ? Store.logPartialDeliveryAsync({ poId: activeDeliveryPoId, remarks, receivedBy })
          : Store.logPartialDelivery({ poId: activeDeliveryPoId, remarks, receivedBy }));
        if (!updated) throw new Error('Could not log partial delivery in Cloud Firestore.');
        showBanner(approverBanner, `${updated.poNo || updated.reqNo} updated to Partially Delivered in Cloud Firestore.`);
      }
      renderPoReceivingTable();
      renderTables();
      closePoDeliveryModal();
    } catch (err) {
      showBanner(poDeliveryBanner, err?.message || 'Failed to update delivery in Cloud Firestore.', true);
    } finally {
      confirmPoDeliveryBtn.disabled = false;
    }
  });

  refreshProfileUI();
  syncCreateFormIdentity(true);
  renderTables();
  renderAllHistoryViews();
  renderMyChangeRequests();
  renderPoReceivingTable();
  switchView('awaiting');
  Store.subscribeToStorage?.(() => {
    renderPoReceivingTable();
  });
  const pendingApproverNav = window.LeyecoUserPopover?.consumePendingNavigation?.();
  if (pendingApproverNav) applyApproverNotificationRoute(pendingApproverNav);

  // Handle direct email deep-link (?view=awaiting&ref=RF-...&emailAction=approve|disapprove)
  try {
    const urlParams = new URLSearchParams(window.location.search || '');
    const urlView = (urlParams.get('view') || '').trim();
    const urlRef = (urlParams.get('ref') || '').trim();
    const urlEmailAction = (urlParams.get('emailAction') || '').trim().toLowerCase();
    if (urlView || urlRef || urlEmailAction) {
      applyApproverNotificationRoute({ view: urlView || 'awaiting', ref: urlRef });
      if (urlEmailAction === 'approve' && selectedReqId) {
        approveBtn?.click();
      } else if (urlEmailAction === 'disapprove' && selectedReqId) {
        showBanner(
          approverBanner,
          'Enter your disapproval remarks below, then click Disapprove to return this requisition.',
          true
        );
        decisionComment?.focus();
      }
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  } catch (e) {
    // ignore URL param errors
  }

  // Startup signature security prompt is handled uniformly by user_popover.js (#globalSigSecurityModal)
})();
