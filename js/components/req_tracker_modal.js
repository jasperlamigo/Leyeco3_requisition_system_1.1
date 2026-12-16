(function (global) {
  'use strict';

  function isAdminPath() {
    const path = String(global.location?.pathname || '')
      .replaceAll('\\', '/')
      .toLowerCase();
    return path.includes('/admin/');
  }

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

  const TRACKER_STAGES = [
    { key: 'Requestor', slotKey: 'requested_by', shortLabel: 'Requestor', fullLabel: 'Requestor' },
    { key: 'Department Head', slotKey: 'recommending_approval', shortLabel: 'Dept Head', fullLabel: 'Department Head' },
    { key: 'Warehouse Section Head', slotKey: 'inventory_checked', shortLabel: 'Warehouse', fullLabel: 'Warehouse Head' },
    { key: 'Budget Officer', slotKey: 'budget_approved', shortLabel: 'Budget', fullLabel: 'Budget Officer' },
    { key: 'Auditor', slotKey: 'checked_by', shortLabel: 'Auditor', fullLabel: 'Internal Auditor' },
    { key: 'General Manager', slotKey: 'approved_by', shortLabel: 'GM', fullLabel: 'General Manager' },
    { key: 'BAC Canvassing', slotKey: null, shortLabel: 'Canvasing', fullLabel: 'Canvasing / PO' },
  ];

  let modalEl = null;
  let bodyEl = null;
  let activeTrackRef = null;
  let focusedStepIdx = null;

  function buttonHtml(reqId, title = 'Track Request') {
    return `<button type="button" class="btn-track-icon" data-track-req-id="${escapeHtml(reqId)}" aria-label="${escapeHtml(title)}" title="${escapeHtml(title)}"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline></svg></button>`;
  }

  function ensureModalDom() {
    if (isAdminPath() || modalEl) return modalEl;

    modalEl = document.createElement('div');
    modalEl.id = 'reqLiveTrackerModal';
    modalEl.className = 'tracker-modal-backdrop hidden no-print';
    modalEl.setAttribute('role', 'dialog');
    modalEl.setAttribute('aria-modal', 'true');
    modalEl.setAttribute('aria-label', 'Request Tracker');

    modalEl.innerHTML = `
      <div class="tracker-modal-card">
        <div id="reqTrackerContent"></div>
      </div>
    `;

    document.body.appendChild(modalEl);
    bodyEl = modalEl.querySelector('#reqTrackerContent');

    let downOnBackdrop = false;
    modalEl.addEventListener('pointerdown', (e) => {
      downOnBackdrop = e.target === modalEl;
    });
    modalEl.addEventListener('click', (e) => {
      if (downOnBackdrop && e.target === modalEl) {
        closeTrackerModal();
        return;
      }
      if (e.target.closest('[data-tracker-close="true"]')) {
        closeTrackerModal();
        return;
      }
      const stepBtn = e.target.closest('[data-tracker-step-idx]');
      if (stepBtn && activeTrackRef) {
        focusedStepIdx = Number(stepBtn.getAttribute('data-tracker-step-idx'));
        renderTrackerModal(activeTrackRef);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modalEl && !modalEl.classList.contains('hidden')) {
        closeTrackerModal();
      }
    });

    return modalEl;
  }

  function findReturnRemark(req, stageKey) {
    const history = Array.isArray(req?.approval_history) ? req.approval_history : [];
    for (let i = history.length - 1; i >= 0; i--) {
      const h = history[i];
      if (!h) continue;
      const roleNorm = String(h.role || '').trim().toLowerCase();
      const isMatch =
        roleNorm === stageKey.toLowerCase() ||
        (stageKey === 'Warehouse Section Head' && roleNorm === 'warehouse head') ||
        (stageKey === 'Auditor' && roleNorm === 'internal auditor');
      if (isMatch && String(h.action || '').toLowerCase().includes('disapproved')) {
        return h.remarks || '';
      }
    }
    return '';
  }

  function resolveRequisition(reqIdOrNo) {
    const Store = global.LeyecoRequisitionStore;
    if (!Store) return null;
    if (reqIdOrNo && typeof reqIdOrNo === 'object') return reqIdOrNo;
    const list = Store.getRequisitions();
    return (
      list.find((r) => Number(r.id) === Number(reqIdOrNo)) ||
      list.find((r) => String(r.rf_control_no).toUpperCase() === String(reqIdOrNo || '').toUpperCase()) ||
      null
    );
  }

  function computeStageModels(req, mergedPo) {
    const sigs = req.signatories || {};
    const statusText = String(req.status || 'Pending Approval');

    return TRACKER_STAGES.map((stage, idx) => {
      if (stage.key === 'BAC Canvassing') {
        const poSigned = Boolean(mergedPo?.poSignatories?.prepared_by?.signature_data_url);
        const gmDone = Boolean(sigs.approved_by?.signature_data_url || statusText === 'Approved' || statusText === 'Completed');
        const state = poSigned ? 'done' : gmDone ? 'current' : 'pending';
        const signer = poSigned ? mergedPo?.poSignatories?.prepared_by?.name || '' : '';
        const detail = [
          mergedPo?.poNo || '',
          mergedPo?.supplier || '',
          signer,
        ]
          .filter(Boolean)
          .join(' • ');
        return {
          idx,
          shortLabel: stage.shortLabel,
          fullLabel: stage.fullLabel,
          state,
          badge: poSigned ? 'Done' : gmDone ? 'Now' : 'Pending',
          sub: detail || (gmDone ? 'Ready for PO' : 'Waiting'),
          remark: '',
        };
      }

      const slot = sigs[stage.slotKey] || {};
      const signed = Boolean(slot.signature_data_url);
      const returned = slot.status === 'disapproved';
      const isCurrent = !signed && !returned && statusText === 'Pending Approval' && req.current_stage === stage.key;
      const state = signed ? 'done' : returned ? 'returned' : isCurrent ? 'current' : 'pending';
      const badge = signed
        ? 'Done'
        : returned
          ? 'Returned'
          : isCurrent
            ? 'Now'
            : statusText === 'Cancelled'
              ? 'Cancelled'
              : 'Pending';

      const subParts = [];
      if (slot.name) subParts.push(slot.name);
      if ((signed || returned) && slot.signed_at) subParts.push(slot.signed_at);

      return {
        idx,
        shortLabel: stage.shortLabel,
        fullLabel: stage.fullLabel,
        state,
        badge,
        sub: subParts.join(' • ') || (isCurrent ? 'Reviewing' : 'Waiting'),
        remark: returned ? findReturnRemark(req, stage.key) : '',
      };
    });
  }

  function renderTrackerModal(reqIdOrNo) {
    if (isAdminPath()) return;
    ensureModalDom();
    if (!bodyEl) return;

    const Store = global.LeyecoRequisitionStore;
    const req = resolveRequisition(reqIdOrNo);
    if (!req || !Store) {
      bodyEl.innerHTML = `
        <div class="tracker-shell">
          <div class="tracker-head">
            <span class="tracker-rf-chip">Tracker</span>
            <button type="button" class="tracker-close-btn" data-tracker-close="true" aria-label="Close" title="Close">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
            </button>
          </div>
          <div class="empty-cell">No record found.</div>
        </div>
      `;
      return;
    }

    activeTrackRef = req.id;
    const mergedPo = Store.buildMergedCanvassPo ? Store.buildMergedCanvassPo(req) : null;
    const totalAmt = mergedPo?.grandTotal > 0 ? mergedPo.grandTotal : Store.computeRequisitionTotal(req);
    const statusText = String(req.status || 'Pending Approval');
    const shortStatus =
      statusText === 'Pending Approval'
        ? 'Pending'
        : statusText === 'Disapproved'
          ? 'Returned'
          : statusText;
    const pillClass =
      statusText === 'Approved' || statusText === 'Completed'
        ? 'approved'
        : statusText === 'Returned' || statusText === 'Disapproved' || statusText === 'Cancelled'
          ? 'returned'
          : 'pending';

    const stages = computeStageModels(req, mergedPo);
    const activeIdx = stages.findIndex((s) => s.state === 'current' || s.state === 'returned');
    const lastDoneIdx = stages.reduce((acc, s, i) => (s.state === 'done' ? i : acc), 0);
    const defaultIdx = activeIdx >= 0 ? activeIdx : lastDoneIdx;
    const spotIdx =
      Number.isInteger(focusedStepIdx) && focusedStepIdx >= 0 && focusedStepIdx < stages.length
        ? focusedStepIdx
        : defaultIdx;
    const spot = stages[spotIdx];

    const railIdx = activeIdx >= 0 ? activeIdx : lastDoneIdx;
    const railPercent = Math.round((railIdx / (stages.length - 1)) * 100);
    const isReturnedRail = stages.some((s) => s.state === 'returned');

    const nodesHtml = stages
      .map((s) => {
        const orbContent =
          s.state === 'done'
            ? '✓'
            : s.state === 'returned'
              ? '✕'
              : s.state === 'current'
                ? '●'
                : String(s.idx + 1);
        const pinHtml =
          s.state === 'current'
            ? `<span class="tracker-3d-pin">Now</span>`
            : s.state === 'returned'
              ? `<span class="tracker-3d-pin">Back</span>`
              : '';
        const selectedCls = s.idx === spotIdx ? ' selected' : '';
        return `
          <button
            type="button"
            class="tracker-3d-node ${s.state}${selectedCls}"
            data-tracker-step-idx="${s.idx}"
            title="${escapeHtml(s.fullLabel)} — ${escapeHtml(s.badge)}"
          >
            ${pinHtml}
            <span class="tracker-3d-orb">${orbContent}</span>
            <span class="tracker-3d-label">${escapeHtml(s.shortLabel)}</span>
          </button>`;
      })
      .join('');

    bodyEl.innerHTML = `
      <div class="tracker-shell">
        <div class="tracker-head">
          <div class="tracker-head-meta">
            <span class="tracker-rf-chip">${escapeHtml(req.rf_control_no)}</span>
            <span class="tracker-status-pill ${pillClass}">${escapeHtml(shortStatus)}</span>
            ${mergedPo?.poNo ? `<span class="tracker-po-chip">${escapeHtml(mergedPo.poNo)}</span>` : ''}
            <span class="tracker-amount-chip">${escapeHtml(formatPeso(totalAmt))}</span>
          </div>
          <button type="button" class="tracker-close-btn" data-tracker-close="true" aria-label="Close" title="Close">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>

        <div class="tracker-3d-stage-wrap">
          <div class="tracker-3d-steps">
            <div class="tracker-3d-rail" aria-hidden="true">
              <div class="tracker-3d-rail-fill${isReturnedRail ? ' returned' : ''}" style="width:${railPercent}%;"></div>
            </div>
            ${nodesHtml}
          </div>
        </div>

        <div class="tracker-3d-spotlight ${spot.state}">
          <div class="tracker-spot-left">
            <span class="tracker-spot-title">${escapeHtml(spot.fullLabel)}</span>
            <span class="tracker-spot-sub">${escapeHtml(spot.sub)}</span>
          </div>
          <span class="tracker-spot-badge">${escapeHtml(spot.badge)}</span>
          ${spot.remark ? `<div class="tracker-spot-remark">${escapeHtml(spot.remark)}</div>` : ''}
        </div>
      </div>
    `;
  }

  function openTrackerModal(reqIdOrNo) {
    if (isAdminPath()) return;
    activeTrackRef = reqIdOrNo;
    focusedStepIdx = null;
    renderTrackerModal(reqIdOrNo);
    modalEl?.classList.remove('hidden');
  }

  function closeTrackerModal() {
    modalEl?.classList.add('hidden');
    activeTrackRef = null;
    focusedStepIdx = null;
  }

  if (!isAdminPath()) {
    document.addEventListener('click', (e) => {
      const trackBtn = e.target.closest('[data-track-req-id]');
      if (!trackBtn) return;
      const ref = trackBtn.getAttribute('data-track-req-id');
      if (ref) openTrackerModal(ref);
    });

    if (global.LeyecoRequisitionStore?.subscribeToStorage) {
      global.LeyecoRequisitionStore.subscribeToStorage(() => {
        if (modalEl && !modalEl.classList.contains('hidden') && activeTrackRef) {
          renderTrackerModal(activeTrackRef);
        }
      });
    }
  }

  global.LeyecoReqTracker = {
    open: openTrackerModal,
    close: closeTrackerModal,
    buttonHtml,
  };
})(window);
