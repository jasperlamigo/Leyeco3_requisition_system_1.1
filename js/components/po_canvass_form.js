(function (global) {
  'use strict';

  function escapeHtml(value) {
    return String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  }

  function formatMoney(amount) {
    return `₱${Number(amount || 0).toLocaleString('en-PH', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }

  const SIGNATORY_SLOTS = [
    {
      key: 'prepared_by',
      defaultCaption: 'Prepared by:',
      defaultName: 'ENGR. THOMAS JOHN C. BURERES',
      defaultRole: 'BAC Secretary',
    },
    {
      key: 'funds_availability',
      defaultCaption: 'Funds Availability:',
      defaultName: 'ABRAHAM MENDIOLA ABARCA, JR.',
      defaultRole: 'Accounting Div. Supervisor/Budget Officer',
    },
    {
      key: 'pre_audited_by',
      defaultCaption: 'Pre-Audited by:',
      defaultName: 'RENEE AGUIRRE ONG, CPA',
      defaultRole: 'Internal Audit Dept. Manager',
    },
    {
      key: 'approved_by',
      defaultCaption: 'Approved by:',
      defaultName: 'DR. ALLAN LAMPARAZ LANIBA, OFS',
      defaultRole: 'General Manager',
    },
  ];

  /**
   * Renders the official LEYECO III Purchase Order / Canvasing Sheet
   * matching PURCHASE-ORDER-NO.docx with live requisition item auto-fill,
   * optional direct inline inputs, dynamic `+` item rows, and live floating approver e-signatures.
   */
  function renderPurchaseOrderForm(containerEl, canvassPoObj, options = {}) {
    if (!containerEl) return;
    if (!canvassPoObj) {
      containerEl.innerHTML = `<div class="empty-cell">No requisition selected for Canvasing / Purchase Order.</div>`;
      return;
    }

    const editable = options.editable !== false;
    const items = Array.isArray(canvassPoObj.items) ? canvassPoObj.items : [];
    const totalRowsTarget = Math.max(10, items.length + 1);
    const densityClass =
      items.length >= 16 ? ' po-dense-print' : items.length >= 12 ? ' po-compact-print' : '';
    const bodyRowsHtml = [];

    for (let i = 0; i < totalRowsTarget; i++) {
      if (i < items.length) {
        const it = items[i];
        const isExtra = Boolean(it.isExtra);
        const hasPrice = Number(it.unitPrice || 0) > 0;
        const hasTotal = Number(it.total || 0) > 0 || hasPrice;
        const priceDisplay = hasPrice ? formatMoney(it.unitPrice) : '';

        const itemNoCell = escapeHtml(it.itemNo || i + 1);

        const attrIdx = isExtra
          ? `data-po-extra-idx="${it.extraIdx}"`
          : `data-po-item-idx="${it.reqItemIdx ?? i}"`;
        const attrFieldName = isExtra ? 'data-po-extra-field' : 'data-po-item-field';

        const qtyCell = isExtra && editable
          ? `<input type="number" min="0" step="any" class="po-inline-input po-inline-center" ${attrIdx} ${attrFieldName}="qty" value="${it.qty !== '' && it.qty !== undefined ? escapeHtml(it.qty) : ''}" placeholder="Qty" aria-label="Row ${i + 1} Qty" />`
          : escapeHtml(it.qty);

        const unitCell = isExtra && editable
          ? `<input type="text" class="po-inline-input po-inline-center" ${attrIdx} ${attrFieldName}="unit" value="${escapeHtml(it.unit || '')}" placeholder="unit" aria-label="Row ${i + 1} Unit" />`
          : escapeHtml(it.unit);

        const descCell = isExtra && editable
          ? `<input type="text" class="po-inline-input" ${attrIdx} ${attrFieldName}="description" value="${escapeHtml(it.description || '')}" placeholder="Item description / specs" aria-label="Row ${i + 1} Description" />`
          : escapeHtml(it.description || '');

        const fundCell = editable
          ? `<input type="text" class="po-inline-input po-inline-center" ${attrIdx} ${attrFieldName}="sourceOfFund" value="${escapeHtml(it.sourceOfFund || '')}" placeholder="Fund" aria-label="Item ${i + 1} Source of Fund" />`
          : escapeHtml(it.sourceOfFund || '');

        const unitPriceCell = editable
          ? `<input type="text" inputmode="decimal" class="po-inline-input po-inline-right" ${attrIdx} ${attrFieldName}="unitPrice" data-raw-price="${hasPrice ? Number(it.unitPrice) : ''}" value="${escapeHtml(priceDisplay)}" placeholder="₱0.00" aria-label="Item ${i + 1} Unit Price" />`
          : (hasPrice ? escapeHtml(priceDisplay) : '');

        const brandCell = editable
          ? `<input type="text" class="po-inline-input po-inline-center" ${attrIdx} ${attrFieldName}="brand" value="${escapeHtml(it.brand || '')}" placeholder="Brand" aria-label="Item ${i + 1} Brand" />`
          : escapeHtml(it.brand || '');

        bodyRowsHtml.push(`
          <tr>
            <td class="po-col-center">${itemNoCell}</td>
            <td class="po-col-center">${qtyCell}</td>
            <td class="po-col-center">${unitCell}</td>
            <td>${descCell}</td>
            <td class="po-col-center">${fundCell}</td>
            <td class="po-col-right">${unitPriceCell}</td>
            <td class="po-col-center">${brandCell}</td>
            <td class="po-col-right" data-po-total-cell="${i}">${hasTotal ? escapeHtml(formatMoney(it.total)) : ''}</td>
          </tr>
        `);
      } else {
        bodyRowsHtml.push(`
          <tr class="po-spacer-row">
            <td>&nbsp;</td>
            <td>&nbsp;</td>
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

    const poSigs = canvassPoObj.poSignatories || {};
    const signatoriesHtml = SIGNATORY_SLOTS.map((meta) => {
      const slot = poSigs[meta.key] || {};
      const sigUrl = slot.signature_data_url || '';
      const printedName = slot.name || meta.defaultName;
      const roleLabel = slot.roleLabel || meta.defaultRole;

      return `
        <div class="po-sig-block">
          <div class="po-sig-caption">
            <span>${escapeHtml(slot.title || meta.defaultCaption)}</span>
          </div>
          <div class="po-sig-stage">
            <div class="po-sig-ink-slot">
              ${
                sigUrl
                  ? `<img class="po-sig-overlay" src="${sigUrl}" alt="Signature of ${escapeHtml(printedName)}" />`
                  : ''
              }
            </div>
            <div class="po-sig-name">${escapeHtml(printedName)}</div>
            <div class="po-sig-role">${escapeHtml(roleLabel)}</div>
          </div>
        </div>
      `;
    }).join('');

    const grandTotalVal = Number(canvassPoObj.grandTotal || 0);
    const grandTotalDisplay = grandTotalVal > 0 ? formatMoney(grandTotalVal) : '₱0.00';

    const wrapPrintableField = (inputHtml, mirrorVal, extraClass = '') =>
      editable
        ? `<span class="po-print-field-wrap${extraClass ? ' ' + extraClass : ''}">${inputHtml}<span class="po-print-val${extraClass ? ' ' + extraClass : ''}">${escapeHtml(mirrorVal || '')}</span></span>`
        : inputHtml;

    const poNoControl = editable
      ? wrapPrintableField(
          `<input type="text" class="po-inline-input po-inline-pono" data-po-header="poNo" value="${escapeHtml(canvassPoObj.poNo || '')}" placeholder="PO-2026-000" aria-label="Purchase Order Number" />`,
          canvassPoObj.poNo || '',
          'po-doc-number-wrap'
        )
      : `<span class="po-doc-number">${escapeHtml(canvassPoObj.poNo || '')}</span>`;

    const supplierControl = editable
      ? wrapPrintableField(
          `<input type="text" class="po-inline-input" data-po-header="supplier" value="${escapeHtml(canvassPoObj.supplier || '')}" placeholder="Enter Supplier / Vendor" aria-label="TO Supplier" />`,
          canvassPoObj.supplier || ''
        )
      : escapeHtml(canvassPoObj.supplier || '');

    const dateControl = editable
      ? wrapPrintableField(
          `<input type="text" class="po-inline-input" data-po-header="date" value="${escapeHtml(canvassPoObj.date || '')}" placeholder="Date" aria-label="Purchase Order Date" />`,
          canvassPoObj.date || ''
        )
      : escapeHtml(canvassPoObj.date || '');

    const conformeUpper = String(canvassPoObj.conforme || '').toUpperCase();
    const hasConforme = Boolean(conformeUpper.trim());
    const conformeControl = editable
      ? `<div class="po-conforme-sizer" data-value="${escapeHtml(conformeUpper)}" data-has-value="${hasConforme ? 'true' : 'false'}">
          <input type="text" size="1" class="po-inline-input po-inline-conforme" data-po-header="conforme" value="${escapeHtml(conformeUpper)}" placeholder="REPRESENTATIVE / DATE" aria-label="Conforme Representative and Date" />
        </div>`
      : `<div class="po-conforme-line">${escapeHtml(conformeUpper)}</div>`;

    containerEl.innerHTML = `
      <div class="po-form-scroll">
        <article class="po-form-sheet${densityClass}" aria-label="Official LEYECO III Purchase Order and Canvasing Form">
          <table class="po-items-table">
            <colgroup>
              <col style="width: 6.5%;" />
              <col style="width: 6.5%;" />
              <col style="width: 6.5%;" />
              <col style="width: 36.5%;" />
              <col style="width: 9%;" />
              <col style="width: 11.5%;" />
              <col style="width: 9%;" />
              <col style="width: 14.5%;" />
            </colgroup>
            <thead>
              <tr class="po-repeat-header-row">
                <th colspan="8" class="po-repeat-header-cell">
                  <div class="po-header">
                    <div class="po-brand-left">
                      <img class="po-logo-img" src="../../assets/leyeco-logo.webp" alt="LEYECO III Logo" />
                      <div class="po-brand-text">
                        <span class="po-coop-abbr">LEYECO III</span>
                        <span class="po-coop-full">LEYTE III ELECTRIC COOPERATIVE, INC.</span>
                        <span class="po-coop-tagline">Lighting Houses, Lighting Homes, Lighting Hopes</span>
                      </div>
                    </div>
                    <div class="po-iso-right">
                      <img class="po-iso-img" src="../../assets/nqa-iso9001.png" alt="NQA ISO 9001 Registered UKAS Quality Management" />
                    </div>
                  </div>

                  <div class="po-title-row">
                    <h2 class="po-doc-title">PURCHASE ORDER NO.:</h2>
                    ${poNoControl}
                  </div>

                  <table class="po-meta-table">
                    <colgroup>
                      <col style="width: 6%;" />
                      <col style="width: 58%;" />
                      <col style="width: 7%;" />
                      <col style="width: 29%;" />
                    </colgroup>
                    <tbody>
                      <tr>
                        <td class="po-meta-label">TO:</td>
                        <td class="po-meta-val">${supplierControl}</td>
                        <td class="po-meta-label">Date:</td>
                        <td class="po-meta-val">${dateControl}</td>
                      </tr>
                      <tr class="po-meta-spacer">
                        <td colspan="4">&nbsp;</td>
                      </tr>
                    </tbody>
                  </table>

                  <p class="po-directive">
                    Immediately upon your receipt of this ORDER, please furnish the following materials/items/services at prices quoted/offered. Be informed further to DELIVER the same to ${escapeHtml(canvassPoObj.deliveryPlace || 'LEYECO III Office, Real St., Balire, Tunga, Leyte')}.
                  </p>
                </th>
              </tr>
              <tr class="po-col-head-row">
                <th>ITEM NO.</th>
                <th>QTY.</th>
                <th>UNIT</th>
                <th>DESCRIPTION</th>
                <th>Source of Fund</th>
                <th>UNIT PRICE</th>
                <th>BRAND</th>
                <th>TOTAL</th>
              </tr>
            </thead>
            <tbody>
              ${bodyRowsHtml.join('')}
              <tr class="po-grand-total-row">
                <td>&nbsp;</td>
                <td>&nbsp;</td>
                <td>&nbsp;</td>
                <td class="po-grand-total-label">GRAND TOTAL</td>
                <td class="po-grand-total-yellow">&nbsp;</td>
                <td class="po-grand-total-yellow">&nbsp;</td>
                <td class="po-grand-total-val" colspan="2" data-po-grand-total>${escapeHtml(grandTotalDisplay)}</td>
              </tr>
            </tbody>
          </table>

          <div class="po-signatories-grid">
            ${signatoriesHtml}
          </div>

          <div class="po-conforme-wrap">
            <div class="po-conforme-label">Conforme:</div>
            ${conformeControl}
            <div class="po-conforme-sub">Representative/Supplier &amp; Date</div>
          </div>
        </article>
      </div>
    `;

    if (editable && containerEl.dataset && !containerEl.dataset.poPrintMirrorBound && typeof containerEl.addEventListener === 'function') {
      containerEl.dataset.poPrintMirrorBound = '1';
      containerEl.addEventListener('input', (ev) => {
        const inp = ev.target?.closest?.('.po-print-field-wrap > input');
        if (!inp) return;
        const mirror = inp.parentElement?.querySelector?.('.po-print-val');
        if (mirror) mirror.textContent = inp.value || '';
      });
    }
  }

  global.renderPurchaseOrderForm = renderPurchaseOrderForm;
  global.PoCanvassFormComponent = { render: renderPurchaseOrderForm };
})(window);
