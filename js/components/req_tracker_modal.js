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

  const STAGE_ICONS = {
    Requestor:
      '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>',
    'Department Head':
      '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="8.5" cy="7" r="4"></circle><polyline points="17 11 19 13 23 9"></polyline></svg>',
    'Warehouse Section Head':
      '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line></svg>',
    'Budget Officer':
      '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2"></rect><line x1="2" y1="10" x2="22" y2="10"></line><line x1="6" y1="15" x2="10" y2="15"></line></svg>',
    Auditor:
      '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><polyline points="9 12 11 14 15 10"></polyline></svg>',
    'General Manager':
      '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="7"></circle><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"></polyline></svg>',
    'BAC Canvassing':
      '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path><line x1="3" y1="6" x2="21" y2="6"></line><path d="M16 10a4 4 0 0 1-8 0"></path></svg>',
    'BAC Abstract':
      '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path><circle cx="9" cy="7" r="4"></circle><path d="M23 21v-2a4 4 0 0 0-3-3.87"></path><path d="M16 3.13a4 4 0 0 1 0 7.75"></path></svg>',
  };

  const TRACKER_STAGES = [
    { key: 'Requestor', slotKey: 'requested_by', shortLabel: 'Requestor', fullLabel: 'Requestor Submission' },
    { key: 'Department Head', slotKey: 'recommending_approval', shortLabel: 'Dept Head', fullLabel: 'Department Head' },
    { key: 'Warehouse Section Head', slotKey: 'inventory_checked', shortLabel: 'Warehouse', fullLabel: 'Warehouse Head' },
    { key: 'Budget Officer', slotKey: 'budget_approved', shortLabel: 'Budget', fullLabel: 'Budget Officer' },
    { key: 'Auditor', slotKey: 'checked_by', shortLabel: 'Auditor', fullLabel: 'Internal Auditor' },
    { key: 'General Manager', slotKey: 'approved_by', shortLabel: 'GM', fullLabel: 'General Manager' },
    { key: 'BAC Canvassing', slotKey: null, shortLabel: 'Canvasing', fullLabel: 'Canvasing / Purchase Order' },
    { key: 'BAC Abstract', slotKey: null, shortLabel: 'BAC Abstract', fullLabel: 'BAC Abstract of Bids' },
  ];

  let inlineHostEl = null;
  let activeTrackRef = null;
  let focusedStepIdx = null;
  let activeListGetter = null;
  let activeOptions = {};

  function buttonHtml() {
    return '';
  }

  function bindHostEvents(hostEl) {
    if (!hostEl || hostEl.dataset.trackerBound) return;
    hostEl.dataset.trackerBound = '1';

    hostEl.addEventListener('click', (e) => {
      const switchBtn = e.target.closest('[data-tracker-select-id]');
      if (switchBtn) {
        const nextId = switchBtn.getAttribute('data-tracker-select-id');
        if (nextId) {
          activeTrackRef = Number(nextId) || nextId;
          focusedStepIdx = null;
          renderInlineState();
        }
        return;
      }

      const stepBtn = e.target.closest('[data-tracker-step-idx]');
      if (stepBtn && activeTrackRef !== null) {
        focusedStepIdx = Number(stepBtn.getAttribute('data-tracker-step-idx'));
        renderInlineState();
        return;
      }

      const navBtn = e.target.closest('[data-tracker-step-nav]');
      if (navBtn && activeTrackRef !== null) {
        const delta = Number(navBtn.getAttribute('data-tracker-step-nav'));
        const next = Math.max(0, Math.min(TRACKER_STAGES.length - 1, (focusedStepIdx ?? 0) + delta));
        focusedStepIdx = next;
        renderInlineState();
        return;
      }

      const inspectBtn = e.target.closest('[data-tracker-inspect-id]');
      if (inspectBtn) {
        const id = Number(inspectBtn.getAttribute('data-tracker-inspect-id'));
        const cb = activeOptions?.onInspect;
        if (typeof cb === 'function' && id) cb(id);
        return;
      }

      const createBtn = e.target.closest('[data-tracker-create-new="true"]');
      if (createBtn) {
        const cb = activeOptions?.onCreateNew;
        if (typeof cb === 'function') cb();
      }
    });

    // Subtle spatial 3D tilt on desktop mouse move over the 3D stage deck
    hostEl.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      if (global.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
      const deck = hostEl.querySelector('.tracker-3d-stage-wrap');
      if (!deck) return;
      const rect = deck.getBoundingClientRect();
      if (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      ) {
        deck.style.setProperty('--tilt-x', '0deg');
        deck.style.setProperty('--tilt-y', '0deg');
        return;
      }
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      deck.style.setProperty('--tilt-y', `${(nx * 4.5).toFixed(2)}deg`);
      deck.style.setProperty('--tilt-x', `${(-ny * 4).toFixed(2)}deg`);
    });

    hostEl.addEventListener('pointerleave', () => {
      const deck = hostEl.querySelector('.tracker-3d-stage-wrap');
      if (deck) {
        deck.style.setProperty('--tilt-x', '0deg');
        deck.style.setProperty('--tilt-y', '0deg');
      }
    });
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

  function resolveOwnList() {
    if (typeof activeListGetter === 'function') {
      const res = activeListGetter();
      return Array.isArray(res) ? res : [];
    }
    if (Array.isArray(activeListGetter)) {
      return activeListGetter;
    }
    return null;
  }

  function resolveRequisition(reqIdOrNo, scopedList) {
    const Store = global.LeyecoRequisitionStore;
    if (!Store) return null;
    if (reqIdOrNo && typeof reqIdOrNo === 'object') return reqIdOrNo;
    const pool = Array.isArray(scopedList) && scopedList.length ? scopedList : Store.getRequisitions();
    return (
      pool.find((r) => Number(r.id) === Number(reqIdOrNo)) ||
      pool.find((r) => String(r.rf_control_no).toUpperCase() === String(reqIdOrNo || '').toUpperCase()) ||
      null
    );
  }

  function pickDefaultReq(list) {
    if (!Array.isArray(list) || !list.length) return null;
    const sorted = [...list].sort((a, b) => Number(b.id || 0) - Number(a.id || 0));
    const livePriority = sorted.find(
      (r) =>
        r.status === 'Pending Approval' ||
        r.status === 'Returned' ||
        r.status === 'Disapproved'
    );
    return livePriority || sorted[0];
  }

  function computeStageModels(req, mergedPo, mergedBac) {
    const sigs = req.signatories || {};
    const statusText = String(req.status || 'Pending Approval');
    const gmDone = Boolean(
      sigs.approved_by?.signature_data_url || statusText === 'Approved' || statusText === 'Completed'
    );

    return TRACKER_STAGES.map((stage, idx) => {
      const icon = STAGE_ICONS[stage.key] || '';
      if (stage.key === 'BAC Canvassing') {
        const poSigUrl = mergedPo?.poSignatories?.prepared_by?.signature_data_url || '';
        const poSigned = Boolean(poSigUrl);
        const state = poSigned ? 'done' : gmDone ? 'current' : 'pending';
        const signer = poSigned ? mergedPo?.poSignatories?.prepared_by?.name || '' : '';
        const signedAt = poSigned ? mergedPo?.poSignatories?.prepared_by?.signed_at || '' : '';
        const detail = [mergedPo?.poNo || '', mergedPo?.supplier || '', signer, signedAt]
          .filter(Boolean)
          .join(' · ');
        return {
          idx,
          key: stage.key,
          icon,
          shortLabel: stage.shortLabel,
          fullLabel: stage.fullLabel,
          state,
          badge: poSigned ? 'Signed' : gmDone ? 'In Progress' : 'Open',
          pinText: (poSigned || gmDone) && !poSigned ? 'LIVE' : '',
          signer: signer || (gmDone ? 'BAC Secretary' : 'BAC Canvassing (Open)'),
          timestamp: signedAt || (mergedPo?.poNo ? mergedPo.poNo : ''),
          sub: detail || 'Purchase Order ready for BAC Secretary signature',
          remark: '',
          signatureUrl: poSigUrl,
        };
      }

      if (stage.key === 'BAC Abstract') {
        const bacSigs = Object.values(mergedBac?.signatories || {}).filter(Boolean);
        const signedBac = bacSigs.filter((s) => Boolean(s.signature_data_url));
        const totalBac = bacSigs.length;
        const allSigned = totalBac > 0 && signedBac.length === totalBac;
        const someSigned = signedBac.length > 0;
        const state = allSigned ? 'done' : someSigned || gmDone ? 'current' : 'pending';
        const signedNames = signedBac.map((s) => s.name || s.roleLabel).filter(Boolean).join(', ');
        return {
          idx,
          key: stage.key,
          icon,
          shortLabel: stage.shortLabel,
          fullLabel: stage.fullLabel,
          state,
          badge: totalBac ? `${signedBac.length}/${totalBac} Signed` : 'Open',
          pinText: someSigned && !allSigned ? 'LIVE' : '',
          signer: signedNames || 'BAC Members & Chairperson',
          timestamp: someSigned ? `${signedBac.length} signed` : '',
          sub: someSigned
            ? `Signed by: ${signedNames}`
            : 'Open for BAC Secretary, Members, Vice-Chair & Chairperson signatures',
          remark: '',
          bacSignatories: bacSigs,
        };
      }

      const slot = sigs[stage.slotKey] || {};
      const signed = Boolean(slot.signature_data_url);
      const returned = slot.status === 'disapproved';
      const isCurrent = !signed && !returned && statusText === 'Pending Approval' && req.current_stage === stage.key;
      const state = signed ? 'done' : returned ? 'returned' : isCurrent ? 'current' : 'pending';
      const badge = signed
        ? 'Completed'
        : returned
          ? 'Returned'
          : isCurrent
            ? 'In Progress'
            : statusText === 'Cancelled'
              ? 'Cancelled'
              : 'Upcoming';

      const subParts = [];
      if (slot.name) subParts.push(slot.name);
      if ((signed || returned) && slot.signed_at) subParts.push(slot.signed_at);

      return {
        idx,
        key: stage.key,
        icon,
        shortLabel: stage.shortLabel,
        fullLabel: stage.fullLabel,
        state,
        badge,
        pinText: isCurrent ? 'LIVE' : returned ? 'ACTION' : '',
        signer: slot.name || (isCurrent ? `Awaiting ${stage.fullLabel}` : 'Pending previous stage'),
        timestamp: signed || returned ? slot.signed_at || '' : '',
        sub: subParts.join(' · ') || (isCurrent ? 'Currently under review for live signature' : 'Waiting in approval queue'),
        remark: returned ? findReturnRemark(req, stage.key) : '',
        signatureUrl: slot.signature_data_url || '',
      };
    });
  }

  function renderEmptyInto(hostEl) {
    const canCreate = typeof activeOptions?.onCreateNew === 'function';
    hostEl.innerHTML = `
      <div class="tracker-shell tracker-empty-shell">
        <div class="tracker-top-bar">
          <div class="tracker-brand">
            <span class="tracker-brand-cube" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2.5"></circle><path d="M12 2v3"></path><path d="M12 19v3"></path><path d="M2 12h3"></path><path d="M19 12h3"></path></svg>
            </span>
            <div class="tracker-brand-copy">
              <h3>Live Request Tracker</h3>
              <span>Real-time 3D approval milestone monitor</span>
            </div>
          </div>
        </div>

        <div class="tracker-3d-empty-card">
          <div class="tracker-3d-empty-orb" aria-hidden="true">
            <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line></svg>
          </div>
          <h4>No requisitions to track yet</h4>
          <p>Create your first requisition form and watch every signature update live in 3D from Department Head to Purchase Order.</p>
          ${
            canCreate
              ? `<button type="button" class="tracker-3d-cta-btn" data-tracker-create-new="true">Create Requisition</button>`
              : ''
          }
        </div>
      </div>
    `;
  }

  function renderTrackerInto(hostEl, req, scopedList) {
    const Store = global.LeyecoRequisitionStore;
    if (!req || !Store || !hostEl) {
      if (hostEl) renderEmptyInto(hostEl);
      return;
    }

    activeTrackRef = req.id;
    const mergedPo = Store.buildMergedCanvassPo ? Store.buildMergedCanvassPo(req) : null;
    const mergedBac = Store.buildMergedBacAbstract ? Store.buildMergedBacAbstract(req) : null;
    const totalAmt = mergedPo?.grandTotal > 0 ? mergedPo.grandTotal : Store.computeRequisitionTotal(req);
    const statusText = String(req.status || 'Pending Approval');
    const shortStatus =
      statusText === 'Pending Approval'
        ? 'In Transit'
        : statusText === 'Disapproved'
          ? 'Returned'
          : statusText;
    const statusTone =
      statusText === 'Approved' || statusText === 'Completed'
        ? 'approved'
        : statusText === 'Returned' || statusText === 'Disapproved' || statusText === 'Cancelled'
          ? 'returned'
          : 'pending';

    const stages = computeStageModels(req, mergedPo, mergedBac);
    const doneCount = stages.filter((s) => s.state === 'done').length;
    const progressPct = Math.round((doneCount / stages.length) * 100);
    const activeIdx = stages.findIndex((s) => s.state === 'current' || s.state === 'returned');
    const lastDoneIdx = stages.reduce((acc, s, i) => (s.state === 'done' ? i : acc), 0);
    const defaultIdx = activeIdx >= 0 ? activeIdx : lastDoneIdx;
    const spotIdx =
      Number.isInteger(focusedStepIdx) && focusedStepIdx >= 0 && focusedStepIdx < stages.length
        ? focusedStepIdx
        : defaultIdx;
    focusedStepIdx = spotIdx;
    const spot = stages[spotIdx];

    const railIdx = activeIdx >= 0 ? activeIdx : lastDoneIdx;
    const railPercent = Math.round((railIdx / (stages.length - 1)) * 100);
    const isReturnedRail = stages.some((s) => s.state === 'returned');
    const isLiveTransit = statusTone === 'pending' && activeIdx >= 0;

    let switcherHtml = '';
    if (Array.isArray(scopedList) && scopedList.length > 1) {
      const sorted = [...scopedList].sort((a, b) => Number(b.id || 0) - Number(a.id || 0));
      switcherHtml = `
        <div class="tracker-switcher-strip" role="tablist" aria-label="Your Requisitions">
          ${sorted
            .map((item) => {
              const isSelected = Number(item.id) === Number(req.id);
              const itemTone =
                item.status === 'Approved' || item.status === 'Completed'
                  ? 'approved'
                  : item.status === 'Returned' || item.status === 'Disapproved' || item.status === 'Cancelled'
                    ? 'returned'
                    : 'pending';
              const stageShort =
                item.status === 'Approved' || item.status === 'Completed'
                  ? 'Approved'
                  : item.status === 'Returned' || item.status === 'Disapproved'
                    ? 'Returned'
                    : item.current_stage || 'Pending';
              return `
                <button
                  type="button"
                  role="tab"
                  aria-selected="${isSelected ? 'true' : 'false'}"
                  class="tracker-switch-card${isSelected ? ' active' : ''} ${itemTone}"
                  data-tracker-select-id="${escapeHtml(item.id)}"
                >
                  <span class="tracker-switch-dot ${itemTone}" aria-hidden="true"></span>
                  <span class="tracker-switch-text">
                    <strong>${escapeHtml(item.rf_control_no)}</strong>
                    <small>${escapeHtml(stageShort)}</small>
                  </span>
                </button>`;
            })
            .join('')}
        </div>
      `;
    }

    const nodesHtml = stages
      .map((s) => {
        const isSelected = s.idx === spotIdx;
        const orbIcon =
          s.state === 'done'
            ? '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>'
            : s.state === 'returned'
              ? '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>'
              : s.icon;
        const pinHtml = s.pinText
          ? `<span class="tracker-3d-pin">${escapeHtml(s.pinText)}</span>`
          : '';
        const pulseRing =
          s.state === 'current'
            ? '<span class="tracker-3d-sonar" aria-hidden="true"></span>'
            : '';

        return `
          <button
            type="button"
            class="tracker-3d-node ${s.state}${isSelected ? ' selected' : ''}"
            data-tracker-step-idx="${s.idx}"
            aria-pressed="${isSelected ? 'true' : 'false'}"
            title="${escapeHtml(s.fullLabel)} — ${escapeHtml(s.badge)}"
          >
            ${pinHtml}
            <span class="tracker-3d-orb-wrap">
              ${pulseRing}
              <span class="tracker-3d-orb">${orbIcon}</span>
              <span class="tracker-3d-orb-shadow" aria-hidden="true"></span>
            </span>
            <span class="tracker-3d-node-copy">
              <span class="tracker-3d-label">${escapeHtml(s.shortLabel)}</span>
              <span class="tracker-3d-mobile-sub">${escapeHtml(s.signer)}</span>
            </span>
            <span class="tracker-3d-mobile-state">${escapeHtml(s.badge)}</span>
          </button>`;
      })
      .join('');

    const canInspect = typeof activeOptions?.onInspect === 'function';
    const metaParts = [req.department || '', req.date || '', formatPeso(totalAmt)]
      .filter(Boolean)
      .map((part) => escapeHtml(part))
      .join(' &middot; ');

    hostEl.innerHTML = `
      <div class="tracker-shell">
        <div class="tracker-top-bar">
          <div class="tracker-brand">
            <span class="tracker-brand-cube ${statusTone}" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2.5"></circle><path d="M12 2v3"></path><path d="M12 19v3"></path><path d="M4.93 4.93l2.12 2.12"></path><path d="M16.95 16.95l2.12 2.12"></path><path d="M2 12h3"></path><path d="M19 12h3"></path></svg>
            </span>
            <div class="tracker-brand-copy">
              <h3>Live Request Tracker</h3>
              <span>${doneCount} of ${stages.length} milestones completed &middot; ${progressPct}%</span>
            </div>
          </div>

          <div class="tracker-top-actions">
            ${
              canInspect
                ? `<button type="button" class="tracker-inspect-btn" data-tracker-inspect-id="${escapeHtml(req.id)}" title="Inspect Official FM-PUR-05">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                    <span>View Form</span>
                  </button>`
                : ''
            }
          </div>
        </div>

        ${switcherHtml}

        <div class="tracker-hero-strip">
          <div class="tracker-hero-left">
            <div class="tracker-hero-title-row">
              <span class="tracker-rf-chip">${escapeHtml(req.rf_control_no)}</span>
              ${mergedPo?.poNo ? `<span class="tracker-po-tag">${escapeHtml(mergedPo.poNo)}</span>` : ''}
              <span class="tracker-status-pill ${statusTone}">
                ${isLiveTransit ? '<span class="tracker-live-dot" aria-hidden="true"></span>' : ''}
                ${escapeHtml(shortStatus)}
              </span>
            </div>
            ${req.purpose ? `<p class="tracker-purpose-line">${escapeHtml(req.purpose)}</p>` : ''}
            <div class="tracker-meta-line">${metaParts}</div>
          </div>

          <div class="tracker-hero-gauge" aria-label="Progress ${progressPct}%">
            <div class="tracker-gauge-pct">${progressPct}%</div>
            <div class="tracker-gauge-bar">
              <div class="tracker-gauge-fill ${statusTone}" style="width:${Math.max(progressPct, 6)}%;"></div>
            </div>
          </div>
        </div>

        <div class="tracker-3d-stage-wrap">
          <div class="tracker-3d-stage-plane">
            <div class="tracker-3d-rail" aria-hidden="true">
              <div class="tracker-3d-rail-fill${isReturnedRail ? ' returned' : ''}${isLiveTransit ? ' live' : ''}" style="width:${railPercent}%;">
                <span class="tracker-3d-rail-beam"></span>
              </div>
            </div>
            <div class="tracker-3d-steps">
              ${nodesHtml}
            </div>
          </div>
        </div>

        <div class="tracker-3d-spotlight ${spot.state}">
          <div class="tracker-spot-main">
            <div class="tracker-spot-icon ${spot.state}" aria-hidden="true">
              ${spot.icon}
            </div>
            <div class="tracker-spot-copy">
              <div class="tracker-spot-title-row">
                <span class="tracker-spot-step-num">Step ${spot.idx + 1} of ${stages.length}</span>
                <span class="tracker-spot-badge">${escapeHtml(spot.badge)}</span>
              </div>
              <div class="tracker-spot-title">${escapeHtml(spot.fullLabel)}</div>
              <div class="tracker-spot-sub">${escapeHtml(spot.sub)}</div>
            </div>
          </div>

          <div class="tracker-spot-nav">
            <button type="button" class="tracker-step-nav-btn" data-tracker-step-nav="-1" ${spot.idx === 0 ? 'disabled' : ''} aria-label="Previous stage" title="Previous stage">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"></polyline></svg>
            </button>
            <button type="button" class="tracker-step-nav-btn" data-tracker-step-nav="1" ${spot.idx === stages.length - 1 ? 'disabled' : ''} aria-label="Next stage" title="Next stage">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="9 18 15 12 9 6"></polyline></svg>
            </button>
          </div>

          ${
            spot.remark
              ? `<div class="tracker-spot-remark"><strong>Return Remark:</strong> ${escapeHtml(spot.remark)}</div>`
              : ''
          }
          ${
            Array.isArray(spot.bacSignatories) && spot.bacSignatories.length
              ? `<div class="tracker-bac-sig-grid">
                  ${spot.bacSignatories
                    .map(
                      (s) => `
                    <div class="tracker-bac-sig-card ${s.signature_data_url ? 'is-signed' : 'is-pending'}">
                      <div class="tracker-bac-sig-head">
                        <span class="tracker-bac-sig-role">${escapeHtml(s.roleLabel || 'BAC')}</span>
                        <span class="tracker-bac-sig-state">${s.signature_data_url ? 'Signed ✓' : 'Pending'}</span>
                      </div>
                      <div class="tracker-bac-sig-img-wrap">
                        ${
                          s.signature_data_url
                            ? `<img src="${s.signature_data_url}" alt="Signature of ${escapeHtml(s.name || s.roleLabel || 'BAC')}" />`
                            : `<span class="tracker-bac-sig-empty">No signature yet</span>`
                        }
                      </div>
                      <div class="tracker-bac-sig-name">${escapeHtml(s.name || s.roleLabel || 'BAC Signatory')}</div>
                      ${s.signed_at ? `<div class="tracker-bac-sig-time">${escapeHtml(s.signed_at)}</div>` : ''}
                    </div>`
                    )
                    .join('')}
                </div>`
              : spot.signatureUrl
                ? `<div class="tracker-spot-sig-preview">
                    <img src="${spot.signatureUrl}" alt="Signature for ${escapeHtml(spot.fullLabel)}" />
                    <span>${escapeHtml(spot.signer || spot.fullLabel)}${spot.timestamp ? ` · ${escapeHtml(spot.timestamp)}` : ''}</span>
                  </div>`
                : ''
          }
        </div>
        ${(() => {
          const poSig = mergedPo?.poSignatories?.prepared_by;
          const bacEntries = Object.values(mergedBac?.signatories || {}).filter((s) => Boolean(s?.signature_data_url));
          if (!poSig?.signature_data_url && !bacEntries.length) return '';
          const pills = [];
          if (poSig?.signature_data_url) {
            pills.push({
              name: poSig.name || 'BAC Secretary',
              role: 'PO Canvasing',
              sig: poSig.signature_data_url,
              time: poSig.signed_at || '',
            });
          }
          bacEntries.forEach((s) => {
            pills.push({
              name: s.name || s.roleLabel || 'BAC',
              role: s.roleLabel || 'BAC Abstract',
              sig: s.signature_data_url,
              time: s.signed_at || '',
            });
          });
          return `<div class="tracker-bac-strip">
            <div class="tracker-bac-strip-title">BAC Signatures (${pills.length})</div>
            <div class="tracker-bac-strip-list">
              ${pills
                .map(
                  (p) => `<div class="tracker-bac-pill">
                    <img src="${p.sig}" alt="${escapeHtml(p.name)}" />
                    <div>
                      <strong>${escapeHtml(p.name)}</strong>
                      <small>${escapeHtml(p.role)}${p.time ? ` · ${escapeHtml(p.time)}` : ''}</small>
                    </div>
                  </div>`
                )
                .join('')}
            </div>
          </div>`;
        })()}
      </div>
    `;
  }

  function renderInlineState() {
    if (isAdminPath() || !inlineHostEl) return;
    const Store = global.LeyecoRequisitionStore;
    if (!Store) return;

    const scopedList = resolveOwnList();
    if (Array.isArray(scopedList)) {
      if (!scopedList.length) {
        activeTrackRef = null;
        renderEmptyInto(inlineHostEl);
        return;
      }
      const existing = activeTrackRef ? resolveRequisition(activeTrackRef, scopedList) : null;
      const chosen = existing || pickDefaultReq(scopedList);
      activeTrackRef = chosen ? chosen.id : null;
      renderTrackerInto(inlineHostEl, chosen, scopedList);
      return;
    }

    const req = resolveRequisition(activeTrackRef, null);
    if (!req) {
      renderEmptyInto(inlineHostEl);
      return;
    }
    renderTrackerInto(inlineHostEl, req, null);
  }

  function mountInline(hostEl, listOrGetter, options = {}) {
    if (isAdminPath() || !hostEl) return;
    inlineHostEl = hostEl;
    bindHostEvents(hostEl);
    activeListGetter = listOrGetter;
    activeOptions = options || {};
    if (options?.initialId !== undefined) {
      activeTrackRef = options.initialId;
      focusedStepIdx = null;
    }
    renderInlineState();
  }

  function refreshInline() {
    if (isAdminPath() || !inlineHostEl) return;
    const parentSection = inlineHostEl.closest('#viewLiveTracker');
    if (parentSection && parentSection.classList.contains('hidden')) return;
    renderInlineState();
  }

  if (!isAdminPath() && global.LeyecoRequisitionStore?.subscribeToStorage) {
    global.LeyecoRequisitionStore.subscribeToStorage(() => {
      refreshInline();
    });
  }

  global.LeyecoReqTracker = {
    mountInline,
    refreshInline,
    buttonHtml,
  };
})(window);
