(function (global) {
  'use strict';

  function escapeHtml(value) {
    return String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  }

  const SIGNATORY_LAYOUT = [
    {
      slotKey: 'requested_by',
      stageName: 'Requestor',
      boxTitle: 'Requested by:',
      defaultRoleLabel: 'Name & Signature',
    },
    {
      slotKey: 'recommending_approval',
      stageName: 'Department Head',
      boxTitle: 'Recommending Approval:',
      defaultRoleLabel: 'Section Head/ Div. Head/Department Head',
    },
    {
      slotKey: 'inventory_checked',
      stageName: 'Warehouse Section Head',
      boxTitle: 'Inventory Checked:',
      defaultRoleLabel: 'Warehouse Head',
    },
    {
      slotKey: 'budget_approved',
      stageName: 'Budget Officer',
      boxTitle: 'Budget Approved:',
      defaultRoleLabel: 'Acctg. Div. Supervisor/Budget Officer',
    },
    {
      slotKey: 'checked_by',
      stageName: 'Auditor',
      boxTitle: 'Checked by:',
      defaultRoleLabel: 'Internal Auditor',
    },
    {
      slotKey: 'approved_by',
      stageName: 'General Manager',
      boxTitle: 'Approved By:',
      defaultRoleLabel: 'General Manager',
    },
  ];

  /**
   * Renders the official LEYTE III ELECTRIC COOPERATIVE INC. — REQUISITION FORM (FM-PUR-05)
   * with live floating signatures positioned neatly right above each printed uppercase name.
   */
  function renderFmPur05Form(containerEl, requisitionObj) {
    if (!containerEl) return;
    if (!requisitionObj) {
      containerEl.innerHTML = `<div class="empty-cell">No requisition selected.</div>`;
      return;
    }

    const items = Array.isArray(requisitionObj.items) ? requisitionObj.items : [];
    const minRows = Math.max(6, items.length);
    const fmDensityClass =
      items.length >= 16 ? ' fm-dense-print' : items.length >= 12 ? ' fm-compact-print' : '';
    const paddedRows = [];

    for (let i = 0; i < minRows; i++) {
      const item = items[i];
      if (item) {
        paddedRows.push(`
          <tr>
            <td class="fm-col-center">${escapeHtml(item.qty)}</td>
            <td class="fm-col-center">${escapeHtml(item.unit)}</td>
            <td>${escapeHtml(item.description || item.desc || '')}</td>
            <td class="fm-col-center">${escapeHtml(item.warehouse_inventory ?? '')}</td>
            <td class="fm-col-center">${escapeHtml(item.balance_for_purchase ?? '')}</td>
            <td>${escapeHtml(item.remarks ?? '')}</td>
          </tr>
        `);
      } else {
        paddedRows.push(`
          <tr>
            <td>&nbsp;</td>
            <td>&nbsp;</td>
            <td>&nbsp;</td>
            <td>&nbsp;</td>
            <td>&nbsp;</td>
            <td>&nbsp;</td>
          </tr>
        `);
      }
    }

    const signatories = requisitionObj.signatories || {};
    const statusText = requisitionObj.status || 'Pending Approval';
    const statusClass =
      statusText === 'Approved' || statusText === 'Completed'
        ? 'approved'
        : statusText === 'Returned' || statusText === 'Disapproved'
          ? 'returned'
          : '';

    const signatoryBoxesHtml = SIGNATORY_LAYOUT.map((meta) => {
      const slot = signatories[meta.slotKey] || {};
      const printedName = (slot.name || '').trim();
      const roleLabel = slot.role_label || meta.defaultRoleLabel;
      const sigUrl = slot.signature_data_url || '';
      const slotStatus = slot.status || (sigUrl ? 'signed' : 'pending');
      const isCurrentStage =
        requisitionObj.status === 'Pending Approval' &&
        requisitionObj.current_stage === meta.stageName;

      const cellClasses = ['fm-sig-cell'];
      if (isCurrentStage) cellClasses.push('is-active-stage');
      if (slotStatus === 'disapproved') cellClasses.push('is-disapproved');

      const stateLabel =
        slotStatus === 'signed'
          ? 'Signed'
          : slotStatus === 'disapproved'
            ? 'Returned'
            : isCurrentStage
              ? 'Next'
              : 'Pending';

      return `
        <div class="${cellClasses.join(' ')}">
          <div class="fm-sig-cell-head">
            <span class="fm-sig-title">${escapeHtml(meta.boxTitle)}</span>
            <span class="fm-sig-state ${escapeHtml(slotStatus)}">${escapeHtml(stateLabel)}</span>
          </div>

          <div class="fm-sig-stage">
            <div class="fm-sig-ink-slot">
              ${
                sigUrl
                  ? `<img class="fm-sig-overlay" src="${sigUrl}" alt="Signature of ${escapeHtml(printedName || meta.stageName)}" />`
                  : ''
              }
            </div>
            <div class="fm-sig-name">${escapeHtml(printedName || '______________________')}</div>
            <div class="fm-sig-role">${escapeHtml(roleLabel)}</div>
          </div>
        </div>
      `;
    }).join('');

    containerEl.innerHTML = `
      <div class="fm-pur-05-scroll">
        <article class="fm-pur-05-sheet${fmDensityClass}" aria-label="Official Requisition Form FM-PUR-05">
          <table class="fm-items-table">
            <colgroup>
              <col style="width: 7%;" />
              <col style="width: 10%;" />
              <col style="width: 39%;" />
              <col style="width: 15%;" />
              <col style="width: 15%;" />
              <col style="width: 14%;" />
            </colgroup>
            <thead>
              <tr class="fm-repeat-header-row">
                <th colspan="6" class="fm-repeat-header-cell">
                  <div class="fm-header">
                    <div class="fm-logo-badge" aria-hidden="true">
                      <img src="../../assets/leyeco-logo.webp" alt="LEYECO III Logo" />
                    </div>

                    <div class="fm-title-block">
                      <h2 class="fm-coop-name">LEYTE III ELECTRIC COOPERATIVE INC.</h2>
                      <div class="fm-doc-title">REQUISITION FORM</div>
                    </div>

                    <div class="fm-meta-right">
                      <div class="fm-meta-line">
                        <span>Date:</span>
                        <strong>${escapeHtml(requisitionObj.date || '-')}</strong>
                      </div>
                      <div class="fm-meta-line">
                        <span>RF Control No.:</span>
                        <strong>${escapeHtml(requisitionObj.rf_control_no || requisitionObj.controlNo || '-')}</strong>
                      </div>
                    </div>
                  </div>

                  <div class="fm-dept-bar">
                    <div class="fm-dept-field">
                      <span>Department:</span>
                      <strong>${escapeHtml(requisitionObj.department || '-')}</strong>
                    </div>
                  </div>
                </th>
              </tr>
              <tr class="fm-col-head-row">
                <th style="width: 7%;">QTY</th>
                <th style="width: 10%;">Unit</th>
                <th style="width: 39%;">Description/Specifications</th>
                <th style="width: 15%;">Warehouse Inventory</th>
                <th style="width: 15%;">Balance for Purchase</th>
                <th style="width: 14%;">Remarks</th>
              </tr>
            </thead>
            <tbody>
              ${paddedRows.join('')}
            </tbody>
          </table>

          <div class="fm-purpose-box">
            <span class="fm-purpose-label">Purpose:</span>
            <span>${escapeHtml(requisitionObj.purpose || '')}</span>
          </div>

          <div class="fm-sig-grid">
            ${signatoryBoxesHtml}
          </div>
        </article>
      </div>
    `;
  }

  global.renderFmPur05Form = renderFmPur05Form;
  global.FmPur05Component = { render: renderFmPur05Form };
})(window);
