(function () {
  'use strict';

  const Store = window.LeyecoRequisitionStore;
  const renderPoForm = window.renderPurchaseOrderForm;
  const renderFmForm = window.renderFmPur05Form;

  if (!Store || !renderPoForm) {
    console.error('Required Canvasing / Purchase Order modules are not loaded.');
    return;
  }

  const canvassMessage = document.getElementById('canvassMessage');
  const canvassFormView = document.getElementById('canvassFormView');
  const canvassListView = document.getElementById('canvassListView');
  const canvassHistoryView = document.getElementById('canvassHistoryView');
  const canvassHistoryTableBody = document.getElementById('canvassHistoryTableBody');
  const viewCreateRequisition = document.getElementById('viewCreateRequisition');
  const viewMyTracker = document.getElementById('viewMyTracker');
  const viewLiveTracker = document.getElementById('viewLiveTracker');
  const liveTrackerMount = document.getElementById('liveTrackerMount');
  const canvassPendingBadge = document.getElementById('canvassPendingBadge');
  const canvassHistoryBadge = document.getElementById('canvassHistoryBadge');
  const canvassReqCountBadge = document.getElementById('canvassReqCountBadge');
  const myPendingBadge = document.getElementById('myPendingBadge');
  const myReturnedBadge = document.getElementById('myReturnedBadge');
  const myApprovedBadge = document.getElementById('myApprovedBadge');
  const reqHistoryBadge = document.getElementById('reqHistoryBadge');

  const canvassReqSelect = document.getElementById('canvassReqSelect');
  const poAddLineToolbarBtn = document.getElementById('poAddLineToolbarBtn');
  const poRemoveLineToolbarBtn = document.getElementById('poRemoveLineToolbarBtn');
  const poSaveStatus = document.getElementById('poSaveStatus');
  const openPreparedSignBtn = document.getElementById('openPreparedSignBtn');
  const viewFmPur05Btn = document.getElementById('viewFmPur05Btn');
  const printPoBtn = document.getElementById('printPoBtn');
  const poFormPreviewContainer = document.getElementById('poFormPreviewContainer');

  const canvassListSearch = document.getElementById('canvassListSearch');
  const canvassReqTableBody = document.getElementById('canvassReqTableBody');

  // Self-Service Create Requisition & Trackers
  const createReqFormTitle = document.getElementById('createReqFormTitle');
  const approverReqBanner = document.getElementById('approverReqBanner');
  const approverReqForm = document.getElementById('approverReqForm');
  const approverReqName = document.getElementById('approverReqName');
  const approverReqRole = document.getElementById('approverReqRole');
  const approverReqDept = document.getElementById('approverReqDept');
  const approverReqPurpose = document.getElementById('approverReqPurpose');
  const approverAddItemBtn = document.getElementById('approverAddItemBtn');
  const approverItemsBody = document.getElementById('approverItemsBody');
  const approverReqGrandTotal = document.getElementById('approverReqGrandTotal');
  const approverClearReqSigBtn = document.getElementById('approverClearReqSigBtn');
  const approverReqSigCanvas = document.getElementById('approverReqSigCanvas');
  const approverLiveReqSigPreviewImg = document.getElementById('approverLiveReqSigPreviewImg');
  const approverLiveReqSigPreviewName = document.getElementById('approverLiveReqSigPreviewName');
  const approverResetFormBtn = document.getElementById('approverResetFormBtn');
  const myTrackerTitle = document.getElementById('myTrackerTitle');
  const reqHistorySearch = document.getElementById('reqHistorySearch');
  const reqHistoryFilter = document.getElementById('reqHistoryFilter');
  const reqHistoryTableBody = document.getElementById('reqHistoryTableBody');

  // Signature pad modal for Prepared by (BAC Secretary)
  const liveSignModal = document.getElementById('liveSignModal');
  const cancelLiveSigBtn = document.getElementById('cancelLiveSigBtn');
  const clearLiveSigBtn = document.getElementById('clearLiveSigBtn');
  const confirmLiveSigBtn = document.getElementById('confirmLiveSigBtn');
  const liveSignCanvas = document.getElementById('liveSignCanvas');
  const liveSignPreviewImg = document.getElementById('liveSignPreviewImg');
  const liveSignPreviewName = document.getElementById('liveSignPreviewName');
  const liveSignMessage = document.getElementById('liveSignMessage');

  // FM-PUR-05 modal
  const fmPreviewModal = document.getElementById('fmPreviewModal');
  const fmPreviewContainer = document.getElementById('fmPreviewContainer');
  const printFmPreviewBtn = document.getElementById('printFmPreviewBtn');
  const closeFmPreviewBtn = document.getElementById('closeFmPreviewBtn');

  // Inline Bottom Signature Card (Prepared by / Same Flow as Approver)
  const poInlineSigBanner = document.getElementById('poInlineSigBanner');
  const poInlineSignCanvas = document.getElementById('poInlineSignCanvas');
  const poInlineSignPreviewImg = document.getElementById('poInlineSignPreviewImg');
  const poInlineSignPreviewName = document.getElementById('poInlineSignPreviewName');
  const clearPoInlineSignBtn = document.getElementById('clearPoInlineSignBtn');
  const submitPoInlineSignBtn = document.getElementById('submitPoInlineSignBtn');

  const SUBMIT_SVG_HTML =
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>';
  const RESET_SVG_HTML =
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="1 4 1 10 7 10"></polyline><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path></svg>';

  let activeView = 'form';
  let selectedReqNo = null;
  let activeFmReqId = null;
  let editingOwnReqId = null;
  let knownMaxReqId = 0;
  let liveSignPad = null;
  let poInlineSignPad = null;
  let approverReqSigPad = null;
  let isSigningPo = false;
  let pendingCancelReqId = null;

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

  function bindSafeBackdropClose(backdropEl, onClose) {
    if (!backdropEl) return;
    let pointerDownOnBackdrop = false;
    backdropEl.addEventListener('pointerdown', (e) => {
      pointerDownOnBackdrop = e.target === backdropEl;
    });
    backdropEl.addEventListener('click', (e) => {
      if (pointerDownOnBackdrop && e.target === backdropEl) {
        onClose();
      }
      pointerDownOnBackdrop = false;
    });
  }

  function resolveCurrentSignerName() {
    const u = resolveCurrentUserObj();
    const sigState = Store.getCurrentUserSignatureState?.();
    const candidate = String(
      sigState?.fullName ||
        u.full_name ||
        u.name ||
        document.body?.dataset?.userName ||
        document.body?.dataset?.userRole ||
        'BAC Secretary'
    ).trim();
    return candidate || 'BAC Secretary';
  }

  function resolveCurrentSignerRoleLabel() {
    const u = resolveCurrentUserObj();
    const primary = String(u.role || '').trim();
    const secondary = String(u.secondary_role || u.secondaryRole || '').trim();
    const isBac = (r) => /bac|canvas/i.test(r);
    if (isBac(primary)) return primary;
    if (isBac(secondary)) return secondary;
    return primary || document.body?.dataset?.userRole || 'BAC Secretary';
  }

  function isPoInlineFocused() {
    const active = document.activeElement;
    if (!active || !poFormPreviewContainer) return false;
    return poFormPreviewContainer.contains(active) && active.classList.contains('po-inline-input');
  }

  function getSelectedRequisition(reqs) {
    const list = Array.isArray(reqs) ? reqs : Store.getRequisitions();
    if (!list.length) return null;
    if (selectedReqNo) {
      const hit = list.find((r) => String(r.rf_control_no) === String(selectedReqNo));
      if (hit) return hit;
    }
    selectedReqNo = list[0].rf_control_no;
    return list[0];
  }

  function updateCanvassBadgesAndHistory(reqs) {
    const list = Array.isArray(reqs) ? reqs : Store.getRequisitions();
    let pendingCount = 0;
    const signedRows = [];

    list.forEach((r) => {
      const po = Store.buildMergedCanvassPo(r);
      const prep = po?.poSignatories?.prepared_by;
      if (po && prep?.signature_data_url) {
        signedRows.push({ req: r, po, prep });
      } else if (r.status !== 'Cancelled') {
        pendingCount += 1;
      }
    });

    if (canvassPendingBadge) canvassPendingBadge.textContent = String(pendingCount);
    if (canvassHistoryBadge) canvassHistoryBadge.textContent = String(signedRows.length);

    if (canvassHistoryTableBody) {
      if (!signedRows.length) {
        canvassHistoryTableBody.innerHTML =
          '<tr><td colspan="7" class="muted-text" style="text-align:center;padding:18px;">No signed Purchase Orders yet.</td></tr>';
      } else {
        canvassHistoryTableBody.innerHTML = signedRows
          .map(({ req, po, prep }) => {
            const poNo = escapeHtml(po.poNo || '—');
            const rfNo = escapeHtml(req.rf_control_no);
            const reqBy = `${escapeHtml(req.requestor || '—')} <span class="muted-text">(${escapeHtml(req.department || '')})</span>`;
            const supplier = escapeHtml(po.supplier || '—');
            const total = formatPeso(po.grandTotal || 0);
            const signedBy = `${escapeHtml(prep?.name || 'BAC Secretary')}${prep?.signed_at ? `<br><span class="muted-text" style="font-size:0.78rem;">${escapeHtml(prep.signed_at)}</span>` : ''}`;
            return `<tr>
              <td><strong>${poNo}</strong></td>
              <td>${rfNo}</td>
              <td>${reqBy}</td>
              <td>${supplier}</td>
              <td><strong>${total}</strong></td>
              <td>${signedBy}</td>
              <td><button type="button" class="btn btn-sm btn-outline open-canvass-history-btn" data-rf="${rfNo}">Open</button></td>
            </tr>`;
          })
          .join('');
        canvassHistoryTableBody.querySelectorAll('.open-canvass-history-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            selectedReqNo = btn.dataset.rf || null;
            renderWorkspace();
            switchView('form');
          });
        });
      }
    }
  }

  function renderRequisitionSelector(reqs) {
    if (!canvassReqSelect) return;
    if (canvassReqCountBadge) {
      canvassReqCountBadge.textContent = reqs.length;
    }
    updateCanvassBadgesAndHistory(reqs);
    if (!reqs.length) {
      canvassReqSelect.innerHTML = `<option value="">No requisitions available</option>`;
      selectedReqNo = null;
      return;
    }
    const activeReq = getSelectedRequisition(reqs);
    canvassReqSelect.innerHTML = reqs
      .map((r) => {
        const sel = String(r.rf_control_no) === String(activeReq?.rf_control_no) ? 'selected' : '';
        return `<option value="${escapeHtml(r.rf_control_no)}" ${sel}>${escapeHtml(r.rf_control_no)} — ${escapeHtml(r.requestor)} (${escapeHtml(r.department)}) • ${escapeHtml(r.status)}</option>`;
      })
      .join('');
  }

  function updateInlineTotalsInDom(mergedPo) {
    if (!poFormPreviewContainer || !mergedPo) return;
    (mergedPo.items || []).forEach((it, idx) => {
      const cell = poFormPreviewContainer.querySelector(`[data-po-total-cell="${idx}"]`);
      if (cell) {
        const show = Number(it.total || 0) > 0 || Number(it.unitPrice || 0) > 0;
        cell.textContent = show ? formatPeso(it.total) : '';
      }
    });
    const grandCell = poFormPreviewContainer.querySelector('[data-po-grand-total]');
    if (grandCell) {
      const g = Number(mergedPo.grandTotal || 0);
      grandCell.textContent = g > 0 ? formatPeso(g) : '₱0.00';
    }
  }

  function renderRequisitionsTable(reqs) {
    if (!canvassReqTableBody) return;
    const q = (canvassListSearch?.value || '').trim().toLowerCase();
    const pos = Store.getPurchaseOrders();

    const filtered = reqs.filter((r) => {
      if (!q) return true;
      const po = pos.find((p) => String(p.reqNo) === String(r.rf_control_no));
      const haystack = `${r.rf_control_no} ${r.requestor} ${r.department} ${r.purpose} ${r.current_stage} ${r.status} ${po?.poNo || ''} ${po?.supplier || ''}`.toLowerCase();
      return haystack.includes(q);
    });

    if (!filtered.length) {
      canvassReqTableBody.innerHTML = `<tr><td colspan="6" class="empty-cell">No matching requisitions found.</td></tr>`;
      return;
    }

    canvassReqTableBody.innerHTML = filtered
      .map((r) => {
        const mergedPo = Store.buildMergedCanvassPo(r);
        const poDisplay = mergedPo?.poNo ? escapeHtml(mergedPo.poNo) : '<span style="color:var(--text-muted);">No PO #</span>';
        const supDisplay = mergedPo?.supplier ? escapeHtml(mergedPo.supplier) : '—';
        const badgeCls =
          r.status === 'Approved' || r.status === 'Completed'
            ? 'success'
            : r.status === 'Returned' || r.status === 'Disapproved' || r.status === 'Cancelled'
              ? 'danger'
              : 'warn';

        return `
          <tr>
            <td>
              <strong>${escapeHtml(r.rf_control_no)}</strong>
              <div><small style="color:var(--text-muted);">${escapeHtml(r.date || '')}</small></div>
            </td>
            <td>
              <div>${escapeHtml(r.requestor)} <small style="color:var(--text-muted);">(${escapeHtml(r.department)})</small></div>
              <small style="color:var(--text-muted);">${escapeHtml(r.purpose || '')}</small>
            </td>
            <td>
              <span class="stage-pill">${escapeHtml(r.current_stage || '')}</span>
              <div><span class="role-pill-badge ${badgeCls}" style="margin-top:0.2rem;">${escapeHtml(r.status)}</span></div>
            </td>
            <td>
              <strong>${poDisplay}</strong>
              <div><small style="color:var(--text-muted);">${supDisplay}</small></div>
            </td>
            <td><strong>${escapeHtml(formatPeso(mergedPo?.grandTotal || 0))}</strong></td>
            <td>
              <div class="action-group">
                <button
                  type="button"
                  class="decision-icon-btn canvass-icon-sky"
                  data-open-canvass-req="${escapeHtml(r.rf_control_no)}"
                  aria-label="Open in Canvasing"
                  title="Open in Canvasing"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                    <circle cx="12" cy="12" r="3"></circle>
                  </svg>
                </button>
              </div>
            </td>
          </tr>`;
      })
      .join('');
  }

  function renderWorkspace({ checkNewArrival = false, preserveInlineFocus = false } = {}) {
    const reqs = Store.getRequisitions();
    const maxId = reqs.reduce((m, r) => Math.max(m, Number(r.id || 0)), 0);

    if (checkNewArrival && knownMaxReqId > 0 && maxId > knownMaxReqId && !isPoInlineFocused()) {
      const newest = reqs.find((r) => Number(r.id || 0) === maxId);
      if (newest) {
        selectedReqNo = newest.rf_control_no;
      }
    }
    if (maxId > knownMaxReqId) knownMaxReqId = maxId;

    const req = getSelectedRequisition(reqs);
    const mergedPo = req ? Store.buildMergedCanvassPo(req) : null;

    renderRequisitionSelector(reqs);
    if (preserveInlineFocus && isPoInlineFocused()) {
      updateInlineTotalsInDom(mergedPo);
    } else {
      renderPoForm(poFormPreviewContainer, mergedPo, { editable: true });
    }
    if (poRemoveLineToolbarBtn) {
      const hasExtras = Boolean(mergedPo?.items?.some((it) => it && it.isExtra));
      poRemoveLineToolbarBtn.classList.toggle('hidden', !hasExtras);
    }
    renderRequisitionsTable(reqs);
    ensurePoInlineSignPad();
    renderOwnRequisitionTracker(reqs);

    if (!fmPreviewModal?.classList.contains('hidden') && renderFmForm) {
      const targetFmReq = activeFmReqId ? Store.getRequisitionById(activeFmReqId) : req;
      if (targetFmReq) renderFmForm(fmPreviewContainer, targetFmReq);
    }
  }

  function resolveCurrentUserObj() {
    let primary = null;
    let fbSession = null;
    try {
      primary = JSON.parse(localStorage.getItem('leyeco_current_user') || 'null');
    } catch (e) {
      primary = null;
    }
    try {
      fbSession = JSON.parse(localStorage.getItem('leyeco_firebase_session_v1') || 'null');
    } catch (e) {
      fbSession = null;
    }
    const merged = Object.assign(
      {},
      fbSession && typeof fbSession === 'object' ? fbSession : {},
      primary && typeof primary === 'object' ? primary : {}
    );
    if (merged.full_name || merged.name || merged.email || merged.uid || merged.role) {
      return merged;
    }
    return {
      full_name: document.body?.dataset?.userName || '',
      role: document.body?.dataset?.userRole || 'BAC Secretary',
      department: document.body?.dataset?.userDept || 'BAC',
    };
  }

  function formatCanvassRoleSummary(u) {
    const primary = String(u?.role || 'Canvasing').trim();
    const sec = String(u?.secondary_role || u?.secondaryRole || '').trim();
    if (sec && sec.toLowerCase() !== primary.toLowerCase()) {
      return `${primary} / ${sec}`;
    }
    return primary;
  }

  function selectDepartmentOption(selectEl, deptValue) {
    if (!selectEl) return;
    const dept = String(deptValue || '').trim();
    if (!dept) {
      selectEl.value = '';
      return;
    }
    const options = Array.from(selectEl.options || []);
    const lowerDept = dept.toLowerCase();
    const deptCode = dept.split(/[\s(]/)[0].trim().toLowerCase();
    let match =
      options.find((o) => o.value === dept) ||
      options.find((o) => o.value.toLowerCase() === lowerDept) ||
      options.find((o) => o.value.toLowerCase().startsWith(lowerDept)) ||
      (deptCode
        ? options.find((o) => {
            const optCode = o.value.split(/[\s(]/)[0].trim().toLowerCase();
            return optCode && optCode === deptCode;
          })
        : null);
    if (!match) {
      const opt = document.createElement('option');
      opt.value = dept;
      opt.textContent = dept;
      selectEl.appendChild(opt);
      match = opt;
    }
    selectEl.value = match.value;
  }

  function loadCreateIdentityFields(forceUpdate = false) {
    const u = resolveCurrentUserObj();
    const fullName = String(u.full_name || u.name || 'Canvasing Staff').trim();
    const roleLabel = formatCanvassRoleSummary(u);
    const dept = String(u.department || '').trim();
    if (approverReqName && (forceUpdate || !approverReqName.value.trim())) {
      approverReqName.value = fullName;
    }
    if (approverReqRole && (forceUpdate || !approverReqRole.value.trim())) {
      approverReqRole.value = roleLabel;
    }
    if (approverReqDept && (forceUpdate || !approverReqDept.value) && dept) {
      selectDepartmentOption(approverReqDept, dept);
    }
    updateCreateLiveSigPreview();
  }

  function createApproverItemRow(initial = null) {
    const tr = document.createElement('tr');
    tr.className = 'item-row';
    const desc = initial ? escapeHtml(initial.description || initial.desc || '') : '';
    const unit = initial ? escapeHtml(initial.unit || '') : '';
    const qty = initial ? Number(initial.qty || 1) : 1;
    const cost = initial ? Number(initial.est_unit_cost ?? initial.cost ?? 0).toFixed(2) : '0.00';
    const rem = initial ? escapeHtml(initial.remarks || '') : '';
    tr.innerHTML = `
      <td><textarea class="item-desc" rows="1" placeholder="Item description / specs" required>${desc}</textarea></td>
      <td><input type="text" class="item-unit" placeholder="unit" value="${unit}" required /></td>
      <td><input type="number" class="item-qty" min="1" value="${qty}" required /></td>
      <td><input type="number" class="item-cost" min="0" step="0.01" value="${cost}" required /></td>
      <td><textarea class="item-remarks" rows="1" placeholder="Optional note">${rem}</textarea></td>
      <td class="item-subtotal">₱0.00</td>
      <td><button type="button" class="btn-remove-row" title="Remove row">&times;</button></td>
    `;
    return tr;
  }

  function recalcApproverTotals() {
    let total = 0;
    approverItemsBody?.querySelectorAll('.item-row').forEach((row) => {
      const qty = parseFloat(row.querySelector('.item-qty')?.value || 0);
      const cost = parseFloat(row.querySelector('.item-cost')?.value || 0);
      const sub = Math.max(0, qty) * Math.max(0, cost);
      total += sub;
      const cell = row.querySelector('.item-subtotal');
      if (cell) cell.textContent = formatPeso(sub);
    });
    if (approverReqGrandTotal) approverReqGrandTotal.textContent = formatPeso(total);
    return total;
  }

  function updateCreateLiveSigPreview() {
    const typedName = (approverReqName?.value || resolveCurrentSignerName()).trim();
    if (approverLiveReqSigPreviewName) {
      approverLiveReqSigPreviewName.textContent = (typedName || 'STAFF REQUESTOR').toUpperCase();
    }
    if (approverLiveReqSigPreviewImg && approverReqSigPad) {
      if (!approverReqSigPad.isEmpty()) {
        approverLiveReqSigPreviewImg.src = approverReqSigPad.toDataURL();
        approverLiveReqSigPreviewImg.classList.remove('hidden');
      } else {
        approverLiveReqSigPreviewImg.removeAttribute('src');
        approverLiveReqSigPreviewImg.classList.add('hidden');
      }
    }
  }

  function ensureCreateSigPad() {
    if (!approverReqSigCanvas) return;
    requestAnimationFrame(() => {
      if (!approverReqSigPad) {
        approverReqSigPad = Store.createSignaturePad(approverReqSigCanvas);
        const schedule = () => requestAnimationFrame(updateCreateLiveSigPreview);
        ['pointerdown', 'pointermove', 'pointerup', 'mouseup', 'touchend'].forEach((evt) => {
          approverReqSigCanvas.addEventListener(evt, schedule, { passive: true });
        });
      } else if (approverReqSigPad.isEmpty() || approverReqSigCanvas.width === 0) {
        approverReqSigPad.resize();
      }
      updateCreateLiveSigPreview();
    });
  }

  const approverAutoItemRows = Store.attachAutoAddItemRows?.(
    approverItemsBody,
    createApproverItemRow,
    recalcApproverTotals
  );

  function resetApproverReqForm() {
    editingOwnReqId = null;
    if (approverReqForm) approverReqForm.reset();
    loadCreateIdentityFields(true);
    if (approverItemsBody) {
      approverItemsBody.innerHTML = '';
      approverItemsBody.appendChild(createApproverItemRow());
      approverAutoItemRows?.syncRowRequiredAttrs();
    }
    recalcApproverTotals();
    approverReqSigPad?.clear();
    updateCreateLiveSigPreview();
    if (createReqFormTitle) createReqFormTitle.textContent = 'Create Requisition Form';
    const submitBtn = approverReqForm?.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.innerHTML = SUBMIT_SVG_HTML;
    if (approverResetFormBtn) approverResetFormBtn.innerHTML = RESET_SVG_HTML;
  }

  function isOwnSubmission(req) {
    if (!req) return false;
    const u = resolveCurrentUserObj();
    const authUid = String(window.LeyecoFirebaseSDK?.getAuthUser?.()?.uid || u.uid || '').trim();
    const reqOwnerUid = String(req.ownerUid || '').trim();
    if (authUid && reqOwnerUid) return authUid === reqOwnerUid;

    const myEmail = String(u.email || '').trim().toLowerCase();
    const reqEmail = String(req.requestor_email || '').trim().toLowerCase();
    if (myEmail && reqEmail) return myEmail === reqEmail;

    if (u.id != null && req.created_by_id != null && String(u.id) === String(req.created_by_id)) {
      return true;
    }

    const myName = String(u.full_name || u.name || '').trim().toLowerCase();
    const myRole = String(u.role || 'Canvasing').trim().toLowerCase();
    const subRole = String(req.submitted_by_role || '').trim().toLowerCase();
    if (subRole) {
      if (subRole === myRole) {
        return !myName || !req.requestor || String(req.requestor).trim().toLowerCase() === myName;
      }
      if (['canvasing', 'canvassing', 'canvasser', 'bac secretary'].includes(subRole) && ['canvasing', 'canvassing', 'canvasser', 'bac secretary'].includes(myRole)) {
        return !myName || !req.requestor || String(req.requestor).trim().toLowerCase() === myName;
      }
      return false;
    }
    return Boolean(myName && String(req.requestor || '').trim().toLowerCase() === myName);
  }

  function classifyOwnBucket(req) {
    if (req.status === 'Approved' || req.status === 'Completed') return 'approved';
    if (req.status === 'Returned' || req.status === 'Disapproved' || req.status === 'Cancelled') return 'returned';
    return 'pending';
  }

  function startOwnEditReq(reqId) {
    const req = Store.getRequisitionById(reqId);
    if (!req || (req.status !== 'Returned' && req.status !== 'Disapproved')) return;
    editingOwnReqId = req.id;
    switchView('create');

    if (approverReqName) approverReqName.value = req.requestor || '';
    if (approverReqRole) {
      approverReqRole.value = req.requestor_role || req.submitted_by_role || formatCanvassRoleSummary(resolveCurrentUserObj());
    }
    selectDepartmentOption(approverReqDept, req.department || '');
    if (approverReqPurpose) approverReqPurpose.value = req.purpose || '';

    if (approverItemsBody) {
      approverItemsBody.innerHTML = '';
      const src = Array.isArray(req.items) && req.items.length ? req.items : [null];
      src.forEach((it) => approverItemsBody.appendChild(createApproverItemRow(it)));
      approverAutoItemRows?.syncRowRequiredAttrs();
    }
    recalcApproverTotals();
    approverReqSigPad?.clear();
    updateCreateLiveSigPreview();

    if (createReqFormTitle) createReqFormTitle.textContent = `Revise & Resubmit (${req.rf_control_no})`;
    const submitBtn = approverReqForm?.querySelector('button[type="submit"]');
    if (submitBtn) submitBtn.textContent = `Re-Sign & Resubmit ${req.rf_control_no}`;
    if (approverResetFormBtn) approverResetFormBtn.textContent = 'Cancel Edit';
    showBanner(approverReqBanner, `Editing ${req.rf_control_no} (${req.status}). Update items, affix a fresh signature, and resubmit.`);
  }

  function renderOwnRequisitionTracker(reqs) {
    const allOwn = (reqs || Store.getRequisitions()).filter(isOwnSubmission);
    const pendingList = allOwn.filter((r) => classifyOwnBucket(r) === 'pending');
    const returnedList = allOwn.filter((r) => classifyOwnBucket(r) === 'returned');
    const approvedList = allOwn.filter((r) => classifyOwnBucket(r) === 'approved');

    if (myPendingBadge) myPendingBadge.textContent = pendingList.length;
    if (myReturnedBadge) myReturnedBadge.textContent = returnedList.length;
    if (myApprovedBadge) myApprovedBadge.textContent = approvedList.length;
    if (reqHistoryBadge) reqHistoryBadge.textContent = allOwn.length;

    const hasOwnReqs = allOwn.length > 0;
    const ownViews = ['my-pending', 'my-returned', 'my-approved', 'req-history'];
    ownViews.forEach((v) => {
      document.querySelectorAll(`.req-top-tab[data-view="${v}"]`).forEach((tab) => {
        tab.classList.toggle('hidden', !hasOwnReqs);
      });
    });

    const topTrackerBtn = document.getElementById('openTopTrackerBtn');
    const topTrackerCount = document.getElementById('topTrackerCount');
    if (topTrackerCount) topTrackerCount.textContent = allOwn.length;
    if (topTrackerBtn) {
      topTrackerBtn.classList.toggle('hidden', !hasOwnReqs);
    }

    if (!hasOwnReqs && [...ownViews, 'live-tracker'].includes(activeView)) {
      switchView('form');
    } else if (activeView === 'live-tracker') {
      window.LeyecoReqTracker?.refreshInline?.();
    }

    if (!reqHistoryTableBody) return;

    const filterVal = reqHistoryFilter?.value || 'all';
    const q = (reqHistorySearch?.value || '').trim().toLowerCase();
    const bucketList =
      filterVal === 'pending'
        ? pendingList
        : filterVal === 'returned'
          ? returnedList
          : filterVal === 'approved'
            ? approvedList
            : allOwn;

    const filtered = bucketList.filter((r) => {
      if (!q) return true;
      return `${r.rf_control_no} ${r.requestor} ${r.department} ${r.purpose} ${r.current_stage} ${r.status}`
        .toLowerCase()
        .includes(q);
    });

    if (!filtered.length) {
      reqHistoryTableBody.innerHTML = `<tr><td colspan="6" class="empty-cell">No submitted requisitions found under this view.</td></tr>`;
      return;
    }

    reqHistoryTableBody.innerHTML = filtered
      .map((req) => {
        const sigs = Object.values(req.signatories || {}).filter((s) => s && s.signature_data_url).length;
        const bucket = classifyOwnBucket(req);
        const badgeCls = bucket === 'approved' ? 'success' : bucket === 'returned' ? 'danger' : 'warn';
        const canResubmit = req.status === 'Returned' || req.status === 'Disapproved';
        const canCancel = req.status === 'Pending Approval' || req.status === 'Returned' || req.status === 'Disapproved';

        return `
          <tr>
            <td>
              <strong>${escapeHtml(req.rf_control_no)}</strong>
              <div><small style="color:var(--text-muted);">${escapeHtml(req.date || '')}</small></div>
            </td>
            <td>
              <div>${escapeHtml(req.purpose || '')}</div>
              <small style="color:var(--text-muted);">${escapeHtml(req.department || '')}</small>
            </td>
            <td><span class="stage-pill">${escapeHtml(req.current_stage || '')}</span></td>
            <td><strong>${escapeHtml(formatPeso(Store.computeRequisitionTotal(req)))}</strong></td>
            <td>
              <span class="role-pill-badge ${badgeCls}">${escapeHtml(req.status)}</span>
              <div><small style="color:var(--text-muted);">${sigs} / 6 Signatures</small></div>
            </td>
            <td>
              <div class="action-group">
                <button
                  type="button"
                  class="decision-icon-btn btn-view-icon canvass-icon-sky"
                  data-preview-fm-id="${req.id}"
                  aria-label="Inspect FM-PUR-05"
                  title="Inspect FM-PUR-05"
                >
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                    <circle cx="12" cy="12" r="3"></circle>
                  </svg>
                </button>
                ${
                  canResubmit
                    ? `<button type="button" class="decision-icon-btn canvass-icon-emerald" data-edit-own-req-id="${req.id}" aria-label="Revise &amp; Resubmit" title="Revise &amp; Resubmit"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"></path><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg></button>`
                    : ''
                }
                ${
                  canCancel
                    ? `<button type="button" class="decision-icon-btn decision-icon-danger" data-cancel-own-req-id="${req.id}" aria-label="Withdraw Request" title="Withdraw Request"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line></svg></button>`
                    : ''
                }
              </div>
            </td>
          </tr>`;
      })
      .join('');
  }

  function switchView(nextView) {
    const aliasMap = {
      form: 'form',
      builder: 'form',
      'canvass-history': 'canvass-history',
      list: 'list',
      approvals: 'list',
      create: 'create',
      'my-pending': 'my-pending',
      pending: 'my-pending',
      'my-returned': 'my-returned',
      returned: 'my-returned',
      'my-approved': 'my-approved',
      approved: 'my-approved',
      'req-history': 'req-history',
      history: 'req-history',
      'live-tracker': 'live-tracker',
      tracker: 'live-tracker',
    };
    const normalized = aliasMap[nextView] || 'form';
    activeView = normalized;

    const isTracker = ['my-pending', 'my-returned', 'my-approved', 'req-history'].includes(normalized);
    canvassFormView?.classList.toggle('hidden', normalized !== 'form');
    canvassListView?.classList.toggle('hidden', normalized !== 'list');
    canvassHistoryView?.classList.toggle('hidden', normalized !== 'canvass-history');
    viewCreateRequisition?.classList.toggle('hidden', normalized !== 'create');
    viewMyTracker?.classList.toggle('hidden', !isTracker);
    viewLiveTracker?.classList.toggle('hidden', normalized !== 'live-tracker');

    document.querySelectorAll('.req-top-tab[data-view]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.view === normalized);
    });

    if (normalized === 'create') {
      loadCreateIdentityFields();
      recalcApproverTotals();
      ensureCreateSigPad();
    } else if (normalized === 'live-tracker') {
      window.LeyecoReqTracker?.mountInline?.(
        liveTrackerMount,
        () => Store.getRequisitions().filter(isOwnSubmission),
        {
          onInspect: (reqId) => {
            const target = Store.getRequisitionById(reqId);
            if (target && renderFmForm && fmPreviewContainer) {
              activeFmReqId = target.id;
              renderFmForm(fmPreviewContainer, target);
              fmPreviewModal?.classList.remove('hidden');
            }
          },
          onCreateNew: () => switchView('create'),
        }
      );
    } else if (isTracker) {
      if (viewMyTracker) viewMyTracker.dataset.cardTone = normalized;
      const titleMap = {
        'my-pending': 'Pending Approval',
        'my-returned': 'Returned',
        'my-approved': 'Approved',
        'req-history': 'Requisition History',
      };
      const filterMap = {
        'my-pending': 'pending',
        'my-returned': 'returned',
        'my-approved': 'approved',
        'req-history': 'all',
      };
      if (myTrackerTitle) myTrackerTitle.textContent = titleMap[normalized] || 'Requisition History';
      if (reqHistoryFilter) reqHistoryFilter.value = filterMap[normalized] || 'all';
      renderOwnRequisitionTracker();
    }
  }

  document.querySelectorAll('.req-top-tab[data-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      switchView(btn.dataset.view);
    });
  });

  canvassReqSelect?.addEventListener('change', () => {
    selectedReqNo = canvassReqSelect.value || null;
    hideBanner(canvassMessage);
    renderWorkspace();
  });

  canvassListSearch?.addEventListener('input', () => {
    renderRequisitionsTable(Store.getRequisitions());
  });

  canvassReqTableBody?.addEventListener('click', (e) => {
    const openBtn = e.target.closest('[data-open-canvass-req]');
    if (!openBtn) return;
    selectedReqNo = openBtn.getAttribute('data-open-canvass-req');
    hideBanner(canvassMessage);
    switchView('form');
    renderWorkspace();
  });

  // Inline editing directly inside the white Purchase Order sheet
  poFormPreviewContainer?.addEventListener('focusin', (e) => {
    const input = e.target.closest('input[data-po-item-field="unitPrice"], input[data-po-extra-field="unitPrice"]');
    if (!input) return;
    const raw = input.getAttribute('data-raw-price') || '';
    input.value = raw;
  });

  poFormPreviewContainer?.addEventListener('focusout', (e) => {
    const priceInput = e.target.closest('input[data-po-item-field="unitPrice"], input[data-po-extra-field="unitPrice"]');
    if (priceInput) {
      const num = Number(String(priceInput.value || '').replace(/[^0-9.]/g, ''));
      if (Number.isFinite(num) && num > 0) {
        priceInput.setAttribute('data-raw-price', String(num));
        priceInput.value = formatPeso(num);
      } else {
        priceInput.setAttribute('data-raw-price', '');
        priceInput.value = '';
      }
      return;
    }

    const conformeInput = e.target.closest('input[data-po-header="conforme"]');
    if (conformeInput) {
      const upper = String(conformeInput.value || '').toUpperCase();
      conformeInput.value = upper;
      const sizer = conformeInput.closest('.po-conforme-sizer');
      if (sizer) {
        sizer.setAttribute('data-value', upper);
        sizer.setAttribute('data-has-value', upper.trim() ? 'true' : 'false');
      }
    }
  });

  let poSaveTimer = null;
  function flashPoSavedIndicator() {
    if (!poSaveStatus) return;
    poSaveStatus.classList.add('is-visible');
    if (poSaveTimer) clearTimeout(poSaveTimer);
    poSaveTimer = setTimeout(() => {
      poSaveStatus.classList.remove('is-visible');
    }, 2200);
  }

  poAddLineToolbarBtn?.addEventListener('click', () => {
    if (!selectedReqNo) return;
    const mergedPo = Store.addCanvassPoExtraItem(selectedReqNo);
    if (mergedPo) {
      renderPoForm(poFormPreviewContainer, mergedPo, { editable: true });
      poRemoveLineToolbarBtn?.classList.remove('hidden');
      flashPoSavedIndicator();
      const addedInputs = poFormPreviewContainer?.querySelectorAll('input[data-po-extra-field="description"]');
      const lastDesc = addedInputs?.[addedInputs.length - 1];
      lastDesc?.focus();
    }
  });

  poRemoveLineToolbarBtn?.addEventListener('click', () => {
    if (!selectedReqNo) return;
    const current = Store.buildMergedCanvassPo(selectedReqNo);
    const extras = (current?.items || []).filter((it) => it && it.isExtra);
    if (!extras.length) return;
    const mergedPo = Store.removeCanvassPoExtraItem(selectedReqNo, extras.length - 1);
    if (mergedPo) {
      renderPoForm(poFormPreviewContainer, mergedPo, { editable: true });
      const stillHasExtras = Boolean(mergedPo?.items?.some((it) => it && it.isExtra));
      poRemoveLineToolbarBtn?.classList.toggle('hidden', !stillHasExtras);
      flashPoSavedIndicator();
    }
  });

  poFormPreviewContainer?.addEventListener('input', (e) => {
    if (!selectedReqNo) return;
    const headerInput = e.target.closest('input[data-po-header]');
    if (headerInput) {
      const fieldKey = headerInput.getAttribute('data-po-header');
      let val = headerInput.value;
      if (fieldKey === 'conforme') {
        const start = headerInput.selectionStart;
        const end = headerInput.selectionEnd;
        val = String(val || '').toUpperCase();
        if (headerInput.value !== val) {
          headerInput.value = val;
          if (typeof start === 'number' && typeof end === 'number') {
            headerInput.setSelectionRange(start, end);
          }
        }
        const sizer = headerInput.closest('.po-conforme-sizer');
        if (sizer) {
          sizer.setAttribute('data-value', val);
          sizer.setAttribute('data-has-value', val.trim() ? 'true' : 'false');
        }
      }
      const patch = { [fieldKey]: val };
      if (fieldKey === 'poNo') patch.poAutoAssigned = true;
      Store.saveCanvassPoDraft(selectedReqNo, patch);
      flashPoSavedIndicator();
      return;
    }

    const extraInput = e.target.closest('input[data-po-extra-idx][data-po-extra-field]');
    if (extraInput) {
      const extraIdx = Number(extraInput.getAttribute('data-po-extra-idx'));
      const field = extraInput.getAttribute('data-po-extra-field');
      let val = extraInput.value;
      if (field === 'unitPrice') {
        const cleaned = String(val || '').replace(/[^0-9.]/g, '');
        const num = cleaned === '' ? '' : Number(cleaned);
        val = num === '' || !Number.isFinite(num) ? '' : num;
        extraInput.setAttribute('data-raw-price', val === '' ? '' : String(val));
      } else if (field === 'qty') {
        const num = val === '' ? '' : Number(val);
        val = num === '' || !Number.isFinite(num) ? '' : num;
      }
      const mergedPo = Store.updateCanvassPoExtraItem(selectedReqNo, extraIdx, { [field]: val });
      if (mergedPo) updateInlineTotalsInDom(mergedPo);
      flashPoSavedIndicator();
      return;
    }

    const itemInput = e.target.closest('input[data-po-item-idx][data-po-item-field]');
    if (itemInput) {
      const idx = Number(itemInput.getAttribute('data-po-item-idx'));
      const field = itemInput.getAttribute('data-po-item-field');
      let val = itemInput.value;
      if (field === 'unitPrice') {
        const cleaned = String(val || '').replace(/[^0-9.]/g, '');
        const num = cleaned === '' ? '' : Number(cleaned);
        val = num === '' || !Number.isFinite(num) ? '' : num;
        itemInput.setAttribute('data-raw-price', val === '' ? '' : String(val));
      }
      const mergedPo = Store.saveCanvassPoDraft(selectedReqNo, {
        itemOverrides: {
          [idx]: { [field]: val },
        },
      });
      if (mergedPo) updateInlineTotalsInDom(mergedPo);
      flashPoSavedIndicator();
    }
  });

  printPoBtn?.addEventListener('click', () => {
    fmPreviewModal?.classList.add('hidden');
    document.body.classList.remove('printing-fm-modal');
    window.print();
  });

  // Self-Service Create Requisition & Tracker Events
  approverReqName?.addEventListener('input', updateCreateLiveSigPreview);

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
    updateCreateLiveSigPreview();
  });

  approverResetFormBtn?.addEventListener('click', () => {
    hideBanner(approverReqBanner);
    resetApproverReqForm();
  });

  approverReqForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    hideBanner(approverReqBanner);

    if (
      window.LeyecoUserPopover?.requireSignatureSecurity &&
      !window.LeyecoUserPopover.requireSignatureSecurity({ actionLabel: 'submit this requisition' })
    ) {
      return;
    }

    const u = resolveCurrentUserObj();
    const requestorName = (approverReqName?.value || u.full_name || '').trim();
    const requestorRole = (approverReqRole?.value || formatCanvassRoleSummary(u)).trim();
    const department = (approverReqDept?.value || u.department || '').trim();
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
      showBanner(approverReqBanner, 'Please affix your live e-signature before submitting.', true);
      return;
    }

    if (
      Store.canRunSignatureMatchNow?.({ phase: 'action' }) &&
      !(await Store.verifyPadSignatureMatch(approverReqSigPad, {
        lockKey: 'canvass_own_req_submit',
        buttonEl: approverReqForm?.querySelector?.('[type="submit"]') || null,
        onMismatch: (msg) => showBanner(approverReqBanner, msg, true),
      }))
    ) {
      return;
    }

    if (editingOwnReqId && Store.resubmitRequisition) {
      const updated = Store.resubmitRequisition({
        reqId: editingOwnReqId,
        requestorName,
        requestorRole,
        department,
        purpose,
        items,
        signatureDataUrl: approverReqSigPad.toDataURL(),
      });
      resetApproverReqForm();
      if (updated) {
        selectedReqNo = updated.rf_control_no;
        activeFmReqId = updated.id;
        renderWorkspace();
        if (renderFmForm && fmPreviewContainer) {
          renderFmForm(fmPreviewContainer, updated);
          fmPreviewModal?.classList.remove('hidden');
        }
        showBanner(approverReqBanner, `${updated.rf_control_no} revised, re-signed, and resubmitted to Department Head!`);
      }
      return;
    }

    const created = Store.createRequisition({
      requestorName,
      requestorRole,
      department,
      purpose,
      items,
      signatureDataUrl: approverReqSigPad.toDataURL(),
      submittedByRole: u.role || 'Canvasing',
    });

    resetApproverReqForm();
    if (created) {
      selectedReqNo = created.rf_control_no;
      activeFmReqId = created.id;
      renderWorkspace();
      if (renderFmForm && fmPreviewContainer) {
        renderFmForm(fmPreviewContainer, created);
        fmPreviewModal?.classList.remove('hidden');
      }
      showBanner(approverReqBanner, `${created.rf_control_no} submitted! It is now auto-filled in Canvasing and tracked in Requisition History.`);
    }
  });

  reqHistorySearch?.addEventListener('input', () => renderOwnRequisitionTracker());
  reqHistoryFilter?.addEventListener('change', () => renderOwnRequisitionTracker());

  reqHistoryTableBody?.addEventListener('click', (e) => {
    const previewBtn = e.target.closest('[data-preview-fm-id]');
    if (previewBtn) {
      const req = Store.getRequisitionById(Number(previewBtn.getAttribute('data-preview-fm-id')));
      if (req && renderFmForm && fmPreviewContainer) {
        activeFmReqId = req.id;
        renderFmForm(fmPreviewContainer, req);
        fmPreviewModal?.classList.remove('hidden');
      }
      return;
    }

    const editBtn = e.target.closest('[data-edit-own-req-id]');
    if (editBtn) {
      startOwnEditReq(Number(editBtn.getAttribute('data-edit-own-req-id')));
      return;
    }

    const cancelBtn = e.target.closest('[data-cancel-own-req-id]');
    if (cancelBtn) {
      openBacCancelModal(Number(cancelBtn.getAttribute('data-cancel-own-req-id')));
    }
  });

  function ensureBacCancelModal() {
    let modal = document.getElementById('bacCancelReqModal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'bacCancelReqModal';
    modal.className = 'modal-backdrop hidden';
    modal.innerHTML = `
      <div class="modal-card" style="max-width:440px;">
        <div class="modal-head">
          <h3 style="margin:0;">Withdraw Requisition</h3>
        </div>
        <div class="modal-body" style="padding:1rem 1.25rem;">
          <p id="bacCancelReqText" style="margin:0 0 1rem;line-height:1.5;">Are you sure you want to withdraw this requisition? Cancelled requisitions cannot be resubmitted.</p>
          <div style="display:flex;justify-content:flex-end;gap:0.6rem;">
            <button type="button" id="bacCancelReqDismissBtn" class="btn btn-outline">Keep Request</button>
            <button type="button" id="bacCancelReqConfirmBtn" class="btn btn-danger">Confirm Withdraw</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(modal);
    const close = () => closeBacCancelModal();
    modal.querySelector('#bacCancelReqDismissBtn')?.addEventListener('click', close);
    bindSafeBackdropClose(modal, close);
    modal.querySelector('#bacCancelReqConfirmBtn')?.addEventListener('click', () => {
      if (!pendingCancelReqId) return;
      const targetId = pendingCancelReqId;
      closeBacCancelModal();
      const cancelled = Store.cancelRequisition?.({
        reqId: targetId,
        remarks: 'Withdrawn / cancelled by requestor via Canvasing Portal.',
      });
      if (cancelled) {
        renderWorkspace();
        showBanner(canvassMessage, `${cancelled.rf_control_no} has been withdrawn and cancelled.`);
      }
    });
    return modal;
  }

  function openBacCancelModal(reqId) {
    const req = Store.getRequisitionById(reqId);
    if (!req) return;
    pendingCancelReqId = req.id;
    const modal = ensureBacCancelModal();
    const textEl = modal.querySelector('#bacCancelReqText');
    if (textEl) {
      textEl.textContent = `Withdraw ${req.rf_control_no}? This marks the requisition as Cancelled and removes it from the approval queue.`;
    }
    modal.classList.remove('hidden');
  }

  function closeBacCancelModal() {
    pendingCancelReqId = null;
    document.getElementById('bacCancelReqModal')?.classList.add('hidden');
  }

  // Inspect FM-PUR-05 Modal
  function closeFmModal() {
    fmPreviewModal?.classList.add('hidden');
    activeFmReqId = null;
    document.body.classList.remove('printing-fm-modal');
  }

  viewFmPur05Btn?.addEventListener('click', () => {
    const req = getSelectedRequisition();
    if (!req || !renderFmForm || !fmPreviewContainer) return;
    activeFmReqId = req.id;
    renderFmForm(fmPreviewContainer, req);
    fmPreviewModal?.classList.remove('hidden');
  });

  closeFmPreviewBtn?.addEventListener('click', closeFmModal);
  bindSafeBackdropClose(fmPreviewModal, closeFmModal);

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

  // Live Signature Pad for Prepared By (BAC Secretary)
  function updateLiveSigPreview() {
    const signerName = resolveCurrentSignerName();
    if (liveSignPreviewName) {
      liveSignPreviewName.textContent = signerName.toUpperCase();
    }
    if (liveSignPreviewImg && liveSignPad) {
      if (!liveSignPad.isEmpty()) {
        liveSignPreviewImg.src = liveSignPad.toDataURL();
        liveSignPreviewImg.classList.remove('hidden');
      } else {
        liveSignPreviewImg.removeAttribute('src');
        liveSignPreviewImg.classList.add('hidden');
      }
    }
  }

  function closeLiveSigModal() {
    liveSignModal?.classList.add('hidden');
    hideBanner(liveSignMessage);
  }

  function openPreparedSignModal() {
    if (
      window.LeyecoUserPopover?.requireSignatureSecurity &&
      !window.LeyecoUserPopover.requireSignatureSecurity({ actionLabel: 'sign the Purchase Order' })
    ) {
      return;
    }
    if (!selectedReqNo) return;
    hideBanner(liveSignMessage);
    liveSignModal?.classList.remove('hidden');
    requestAnimationFrame(() => {
      if (!liveSignPad && liveSignCanvas) {
        liveSignPad = Store.createSignaturePad(liveSignCanvas);
        const schedule = () => requestAnimationFrame(updateLiveSigPreview);
        ['pointerdown', 'pointermove', 'pointerup', 'mouseup', 'touchend'].forEach((evt) => {
          liveSignCanvas.addEventListener(evt, schedule, { passive: true });
        });
      } else {
        liveSignPad?.clear();
        liveSignPad?.resize();
      }
      updateLiveSigPreview();
    });
  }

  openPreparedSignBtn?.addEventListener('click', openPreparedSignModal);

  clearLiveSigBtn?.addEventListener('click', () => {
    liveSignPad?.clear();
    updateLiveSigPreview();
  });

  cancelLiveSigBtn?.addEventListener('click', closeLiveSigModal);
  bindSafeBackdropClose(liveSignModal, closeLiveSigModal);

  confirmLiveSigBtn?.addEventListener('click', async () => {
    if (isSigningPo) return;
    if (!selectedReqNo) return;
    if (!liveSignPad || liveSignPad.isEmpty()) {
      showBanner(liveSignMessage, 'Please draw your signature before confirming.', true);
      return;
    }

    isSigningPo = true;
    confirmLiveSigBtn.disabled = true;
    try {
      if (
        Store.canRunSignatureMatchNow?.({ phase: 'action' }) &&
        !(await Store.verifyPadSignatureMatch(liveSignPad, {
          lockKey: 'canvass_modal_sign',
          buttonEl: confirmLiveSigBtn,
          onMismatch: (msg) => showBanner(liveSignMessage, msg, true),
        }))
      ) {
        return;
      }
      const signerName = resolveCurrentSignerName();
      const signatureDataUrl = liveSignPad.toDataURL();
      const signedAt = Store.formatNow();
      Store.saveCanvassPoDraft(selectedReqNo, {
        preparedByName: signerName,
        preparedBySignature: signatureDataUrl,
        preparedBySignedAt: signedAt,
      });
      Store.notifyRequestorBacSigned?.({
        rfControlNo: selectedReqNo,
        signerName,
        signerRole: resolveCurrentSignerRoleLabel(),
        formLabel: 'Purchase Order (Canvassing)',
      });
      closeLiveSigModal();
      renderWorkspace();
      flashPoSavedIndicator();
    } finally {
      isSigningPo = false;
      confirmLiveSigBtn.disabled = false;
    }
  });

  function updatePoInlineSigPreview() {
    const signerName = resolveCurrentSignerName();
    if (poInlineSignPreviewName) {
      poInlineSignPreviewName.textContent = signerName.toUpperCase();
    }
    if (poInlineSignPreviewImg && poInlineSignPad) {
      if (!poInlineSignPad.isEmpty()) {
        poInlineSignPreviewImg.src = poInlineSignPad.toDataURL();
        poInlineSignPreviewImg.classList.remove('hidden');
      } else {
        poInlineSignPreviewImg.removeAttribute('src');
        poInlineSignPreviewImg.classList.add('hidden');
      }
    }
  }

  function ensurePoInlineSignPad() {
    if (!poInlineSignCanvas) return;
    if (!poInlineSignPad) {
      poInlineSignPad = Store.createSignaturePad(poInlineSignCanvas, updatePoInlineSigPreview);
      let raf = 0;
      const schedule = () => {
        if (raf) return;
        raf = requestAnimationFrame(() => {
          raf = 0;
          updatePoInlineSigPreview();
        });
      };
      ['pointerdown', 'pointermove', 'pointerup', 'mouseup', 'touchend'].forEach((evt) => {
        poInlineSignCanvas.addEventListener(evt, schedule, { passive: true });
      });
    } else if (poInlineSignPad.isEmpty() || poInlineSignCanvas.width === 0) {
      poInlineSignPad.resize();
    }
    updatePoInlineSigPreview();
  }

  window.addEventListener('resize', () => {
    if (poInlineSignPad?.isEmpty()) poInlineSignPad.resize();
    if (approverReqSigPad?.isEmpty()) approverReqSigPad.resize();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!document.getElementById('bacCancelReqModal')?.classList.contains('hidden')) {
      closeBacCancelModal();
    } else if (liveSignModal && !liveSignModal.classList.contains('hidden')) {
      closeLiveSigModal();
    } else if (fmPreviewModal && !fmPreviewModal.classList.contains('hidden')) {
      closeFmModal();
    }
  });

  clearPoInlineSignBtn?.addEventListener('click', () => {
    hideBanner(poInlineSigBanner);
    poInlineSignPad?.clear();
    updatePoInlineSigPreview();
  });

  submitPoInlineSignBtn?.addEventListener('click', async () => {
    if (isSigningPo) return;
    hideBanner(poInlineSigBanner);
    if (
      window.LeyecoUserPopover?.requireSignatureSecurity &&
      !window.LeyecoUserPopover.requireSignatureSecurity({ actionLabel: 'sign the Purchase Order' })
    ) {
      return;
    }
    if (!selectedReqNo) return;
    if (!poInlineSignPad || poInlineSignPad.isEmpty()) {
      showBanner(poInlineSigBanner, 'Please draw your signature first before submitting.', true);
      return;
    }

    isSigningPo = true;
    submitPoInlineSignBtn.disabled = true;
    try {
      if (
        Store.canRunSignatureMatchNow?.({ phase: 'action' }) &&
        !(await Store.verifyPadSignatureMatch(poInlineSignPad, {
          lockKey: 'canvass_inline_sign',
          buttonEl: submitPoInlineSignBtn,
          onMismatch: (msg) => showBanner(poInlineSigBanner, msg, true),
        }))
      ) {
        return;
      }
      const signerName = resolveCurrentSignerName();
      const signatureDataUrl = poInlineSignPad.toDataURL();
      const signedAt = Store.formatNow();
      Store.saveCanvassPoDraft(selectedReqNo, {
        preparedByName: signerName,
        preparedBySignature: signatureDataUrl,
        preparedBySignedAt: signedAt,
      });
      Store.notifyRequestorBacSigned?.({
        rfControlNo: selectedReqNo,
        signerName,
        signerRole: resolveCurrentSignerRoleLabel(),
        formLabel: 'Purchase Order (Canvassing)',
      });
      poInlineSignPad.clear();
      renderWorkspace();
      flashPoSavedIndicator();
      showBanner(poInlineSigBanner, `Signature submitted for ${signerName}.`);
    } finally {
      isSigningPo = false;
      submitPoInlineSignBtn.disabled = false;
    }
  });

  // Initial URL query handling (?view=...&ref=...)
  const params = new URLSearchParams(window.location.search || '');
  const refParam = (params.get('ref') || '').trim();
  if (refParam) {
    const reqs = Store.getRequisitions();
    const pos = Store.getPurchaseOrders();
    const directReq = reqs.find((r) => String(r.rf_control_no).toUpperCase() === refParam.toUpperCase());
    if (directReq) {
      selectedReqNo = directReq.rf_control_no;
    } else {
      const hitPo = pos.find((p) => String(p.poNo || '').toUpperCase() === refParam.toUpperCase());
      if (hitPo?.reqNo) selectedReqNo = hitPo.reqNo;
    }
  }
  const viewParam = (params.get('view') || '').trim();
  if (viewParam) switchView(viewParam);

  const handleCanvassIdentityUpdate = () => {
    if (!editingOwnReqId) loadCreateIdentityFields(true);
    renderWorkspace({ preserveInlineFocus: true });
  };
  window.addEventListener('leyeco:user-updated', handleCanvassIdentityUpdate);
  window.addEventListener('leyeco:firebase-auth-changed', handleCanvassIdentityUpdate);

  // Real-time storage & in-tab sync
  Store.ensureAllCanvassPoNumbers?.();
  renderWorkspace();
  Store.subscribeToStorage(() => {
    renderWorkspace({ checkNewArrival: true, preserveInlineFocus: true });
  });
})();
