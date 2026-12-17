(function (global) {
  'use strict';

  function escapeHtml(value) {
    return String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  }

  function formatAmount(val) {
    const n = Number(val || 0);
    if (!Number.isFinite(n) || n <= 0) return '-';
    return n.toLocaleString('en-PH', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }

  function renderBacAbstractForm(containerEl, abstractObj, options = {}) {
    if (!containerEl) return;
    if (!abstractObj) {
      containerEl.innerHTML = `<div class="empty-cell">No requisition selected for BAC Abstract.</div>`;
      return;
    }

    const editable = options.editable !== false;
    const suppliers = Array.isArray(abstractObj.suppliers) ? abstractObj.suppliers : [];
    const items = Array.isArray(abstractObj.items) ? abstractObj.items : [];
    const grandTotals = Array.isArray(abstractObj.grandTotals) ? abstractObj.grandTotals : [];
    const sigs = abstractObj.signatories || {};
    const supCount = Math.max(1, suppliers.length);

    const wrapPrintableField = (inputHtml, mirrorVal, extraCls = '') =>
      editable
        ? `<span class="bac-print-field-wrap${extraCls ? ' ' + extraCls : ''}">${inputHtml}<span class="bac-print-val${extraCls ? ' ' + extraCls : ''}">${escapeHtml(mirrorVal || '')}</span></span>`
        : inputHtml;

    const supplierNameHeadersHtml = suppliers
      .map((sup, sIdx) => {
        const displayName = (sup.name || `SUPPLIER ${sIdx + 1}`).toUpperCase();
        const nameControl = editable
          ? wrapPrintableField(
              `<input type="text" class="bac-inline-input bac-sup-name-input" data-bac-sup-idx="${sIdx}" data-bac-sup-field="name" value="${escapeHtml(sup.name || '')}" placeholder="SUPPLIER ${sIdx + 1} NAME" aria-label="Supplier ${sIdx + 1} Name" />`,
              sup.name ? String(sup.name).toUpperCase() : '',
              'bac-sup-name-mirror'
            )
          : `<span>${escapeHtml(displayName)}</span>`;
        return `<th colspan="3" class="bac-sup-name-cell">${nameControl}</th>`;
      })
      .join('');

    const supplierAddrHeadersHtml = suppliers
      .map((sup, sIdx) => {
        const addrControl = editable
          ? wrapPrintableField(
              `<input type="text" class="bac-inline-input bac-sup-addr-input" data-bac-sup-idx="${sIdx}" data-bac-sup-field="address" value="${escapeHtml(sup.address || '')}" placeholder="Supplier Address / City" aria-label="Supplier ${sIdx + 1} Address" />`,
              sup.address || '',
              'bac-sup-addr-mirror'
            )
          : `<span>${escapeHtml(sup.address || '')}</span>`;
        return `<th colspan="3" class="bac-sup-addr-cell">${addrControl}</th>`;
      })
      .join('');

    const supplierSubHeadersHtml = suppliers
      .map(
        () => `
          <th class="bac-sub-th">Unit Price</th>
          <th class="bac-sub-th">Brand</th>
          <th class="bac-sub-th">Amount</th>
        `
      )
      .join('');

    const colWidthsHtml = `
      <col style="width: 44px;" />
      <col style="width: 46px;" />
      <col style="width: 50px;" />
      <col style="width: 210px;" />
      ${suppliers
        .map(
          () => `
            <col style="width: 78px;" />
            <col style="width: 74px;" />
            <col style="width: 86px;" />
          `
        )
        .join('')}
    `;

    const minBodyRows = Math.max(6, items.length);
    const bodyRowsHtml = [];

    for (let i = 0; i < minBodyRows; i++) {
      const it = items[i];
      if (it) {
        const quotesHtml = suppliers
          .map((_, sIdx) => {
            const q = (it.quotes && it.quotes[sIdx]) || {};
            const hasPrice = q.unitPrice !== '' && q.unitPrice !== undefined && Number(q.unitPrice) > 0;
            const winCls = q.isWinner ? ' is-winner-cell' : '';
            const priceInput = editable
              ? `<input type="number" min="0" step="any" class="bac-inline-input bac-price-input" data-bac-item-idx="${i}" data-bac-sup-idx="${sIdx}" data-bac-quote-field="unitPrice" value="${hasPrice ? escapeHtml(q.unitPrice) : ''}" placeholder="0.00" aria-label="Item ${it.itemNo} Supplier ${sIdx + 1} Unit Price" />`
              : (hasPrice ? formatAmount(q.unitPrice) : '');
            const brandInput = editable
              ? `<input type="text" class="bac-inline-input bac-brand-input" data-bac-item-idx="${i}" data-bac-sup-idx="${sIdx}" data-bac-quote-field="brand" value="${escapeHtml(q.brand || '')}" placeholder="Brand" aria-label="Item ${it.itemNo} Supplier ${sIdx + 1} Brand" />`
              : escapeHtml(q.brand || '');
            const amtText = Number(q.amount || 0) > 0 ? `${formatAmount(q.amount)}${q.isWinner ? ' *' : ''}` : '';
            const amtCell = editable
              ? `<button type="button" class="bac-amt-win-btn" data-bac-win-item="${i}" data-bac-win-sup="${sIdx}" title="Click to toggle awarded supplier for Item ${it.itemNo}">${escapeHtml(amtText || '—')}</button>`
              : escapeHtml(amtText);

            return `
              <td class="bac-col-right${winCls}">${priceInput}</td>
              <td class="bac-col-center${winCls}">${brandInput}</td>
              <td class="bac-col-right bac-amt-cell${winCls}" data-bac-amt-cell="${i}-${sIdx}">${amtCell}</td>
            `;
          })
          .join('');

        bodyRowsHtml.push(`
          <tr>
            <td class="bac-col-center">${escapeHtml(it.itemNo)}</td>
            <td class="bac-col-center">${escapeHtml(it.qty)}</td>
            <td class="bac-col-center">${escapeHtml(it.unit)}</td>
            <td class="bac-col-desc">${escapeHtml(it.description)}</td>
            ${quotesHtml}
          </tr>
        `);
      } else {
        const blankCells = suppliers.map(() => '<td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td>').join('');
        bodyRowsHtml.push(`
          <tr class="bac-spacer-row">
            <td>&nbsp;</td>
            <td>&nbsp;</td>
            <td>&nbsp;</td>
            <td>&nbsp;</td>
            ${blankCells}
          </tr>
        `);
      }
    }

    const purposeEmptyCells = suppliers.map(() => '<td>&nbsp;</td><td>&nbsp;</td><td>&nbsp;</td>').join('');
    const grandTotalCells = suppliers
      .map(
        (_, sIdx) => `
          <td class="bac-gt-blank">&nbsp;</td>
          <td class="bac-gt-blank">&nbsp;</td>
          <td class="bac-gt-val" data-bac-gt-sup="${sIdx}">${escapeHtml(formatAmount(grandTotals[sIdx]))}</td>
        `
      )
      .join('');

    const canvassPropControl = editable
      ? wrapPrintableField(
          `<input type="text" class="bac-inline-input bac-meta-input" data-bac-meta="canvassProposalNo" value="${escapeHtml(abstractObj.canvassProposalNo || '')}" placeholder="2026-001" aria-label="Canvass Proposal Number" />`,
          abstractObj.canvassProposalNo || ''
        )
      : `<span>${escapeHtml(abstractObj.canvassProposalNo || '')}</span>`;

    const abstractNoControl = editable
      ? wrapPrintableField(
          `<input type="text" class="bac-inline-input bac-meta-input" data-bac-meta="abstractNo" value="${escapeHtml(abstractObj.abstractNo || '')}" placeholder="2026-01-001" aria-label="Abstract Number" />`,
          abstractObj.abstractNo || ''
        )
      : `<span>${escapeHtml(abstractObj.abstractNo || '')}</span>`;

    const fundControl = editable
      ? wrapPrintableField(
          `<input type="text" class="bac-inline-input bac-meta-input" data-bac-meta="fundSource" value="${escapeHtml(abstractObj.fundSource || '')}" placeholder="General Fund" aria-label="Fund Source" />`,
          abstractObj.fundSource || ''
        )
      : `<span>${escapeHtml(abstractObj.fundSource || '')}</span>`;

    const venueControl = editable
      ? wrapPrintableField(
          `<input type="text" class="bac-inline-input bac-meta-input" data-bac-meta="venue" value="${escapeHtml(abstractObj.venue || '')}" placeholder="LEYECO III MAIN OFFICE" aria-label="Venue" />`,
          abstractObj.venue || ''
        )
      : `<span>${escapeHtml(abstractObj.venue || '')}</span>`;

    const dateOpeningControl = editable
      ? wrapPrintableField(
          `<input type="text" class="bac-inline-input bac-meta-input" data-bac-meta="dateOpening" value="${escapeHtml(abstractObj.dateOpening || '')}" placeholder="Date Opening" aria-label="Date Opening" />`,
          abstractObj.dateOpening || ''
        )
      : `<span>${escapeHtml(abstractObj.dateOpening || '')}</span>`;

    const remarksControl = editable
      ? `<textarea class="bac-remarks-input" rows="3" data-bac-meta="remarks" placeholder="REMARKS: Evaluation & award recommendation..." aria-label="BAC Remarks">${escapeHtml(abstractObj.remarks || '')}</textarea>`
      : `<div class="bac-remarks-static">${escapeHtml(abstractObj.remarks || '')}</div>`;

    const renderSigSlot = (sigKey) => {
      const s = sigs[sigKey] || {};
      const imgHtml = s.signature_data_url
        ? `<img class="bac-sig-img" src="${s.signature_data_url}" alt="Signature of ${escapeHtml(s.name || '')}" />`
        : '';
      const sigActionAttrs = editable
        ? ` data-bac-sig-key="${escapeHtml(sigKey)}" role="button" tabindex="0" title="Click to sign (${escapeHtml(s.name || '')})" style="cursor:pointer;"`
        : '';
      return `
        <div class="bac-sig-person"${sigActionAttrs}>
          <div class="bac-sig-ink">${imgHtml}</div>
          <div class="bac-sig-name">${escapeHtml(s.name || '')}</div>
          <div class="bac-sig-role">${escapeHtml(s.roleLabel || '')}</div>
        </div>
      `;
    };

    const compactCls = items.length >= 14 ? ' bac-dense-print' : items.length >= 10 ? ' bac-compact-print' : '';
    const totalTableCols = 4 + suppliers.length * 3;

    containerEl.innerHTML = `
      <div class="bac-form-scroll">
        <article class="bac-form-sheet${compactCls}" style="--bac-sup-count: ${supCount};" aria-label="Official LEYECO III BAC Abstract of Quotations">
          <table class="bac-items-table">
            <colgroup>${colWidthsHtml}</colgroup>
            <thead>
              <tr class="bac-repeat-header-row">
                <th colspan="${totalTableCols}" class="bac-repeat-header-cell">
                  <div class="bac-header">
                    <div class="bac-brand-left">
                      <img class="bac-logo-img" src="../../assets/leyeco-logo.webp" alt="LEYECO III Logo" />
                      <div class="bac-brand-text">
                        <span class="bac-coop-abbr">LEYECO III</span>
                        <span class="bac-coop-full">LEYTE III ELECTRIC COOPERATIVE, INC.</span>
                        <span class="bac-coop-tagline">Lighting Houses, Lighting Homes, Lighting Hopes</span>
                      </div>
                    </div>
                    <div class="bac-header-right">
                      <img class="bac-iso-img" src="../../assets/nqa-iso9001.png" alt="NQA ISO 9001 UKAS" />
                      <div class="bac-committee-banner">BIDS AND AWARDS COMMITTEE</div>
                    </div>
                  </div>

                  <div class="bac-double-rule"></div>

                  <div class="bac-meta-grid">
                    <div class="bac-meta-col">
                      <div class="bac-meta-row">
                        <span class="bac-meta-lbl">Canvass Proposal #:</span>
                        <span class="bac-meta-val">${canvassPropControl}</span>
                      </div>
                      <div class="bac-meta-row">
                        <span class="bac-meta-lbl">RF NO.</span>
                        <span class="bac-meta-val bac-rf-inline">
                          <strong>${escapeHtml(abstractObj.reqNo || '')}</strong>
                          <span class="bac-dated-lbl">dated</span>
                          <span>${escapeHtml(abstractObj.rfDate || '')}</span>
                        </span>
                      </div>
                      <div class="bac-meta-row">
                        <span class="bac-meta-lbl">Fund Source:</span>
                        <span class="bac-meta-val">${fundControl}</span>
                      </div>
                    </div>

                    <div class="bac-meta-col bac-meta-col-right">
                      <div class="bac-meta-row">
                        <span class="bac-meta-lbl">ABSTRACT No.:</span>
                        <span class="bac-meta-val">${abstractNoControl}</span>
                      </div>
                      <div class="bac-meta-row">
                        <span class="bac-meta-lbl">Venue :</span>
                        <span class="bac-meta-val">${venueControl}</span>
                      </div>
                      <div class="bac-meta-row">
                        <span class="bac-meta-lbl">Date Opening:</span>
                        <span class="bac-meta-val">${dateOpeningControl}</span>
                      </div>
                    </div>
                  </div>
                </th>
              </tr>
              <tr>
                <th rowspan="3" class="bac-fixed-th">Item<br />No.</th>
                <th rowspan="3" class="bac-fixed-th">QTY.</th>
                <th rowspan="3" class="bac-fixed-th">UNIT</th>
                <th rowspan="3" class="bac-fixed-th">PARTICULARS</th>
                ${supplierNameHeadersHtml}
              </tr>
              <tr>
                ${supplierAddrHeadersHtml}
              </tr>
              <tr class="bac-yellow-row">
                ${supplierSubHeadersHtml}
              </tr>
            </thead>
            <tbody>
              ${bodyRowsHtml.join('')}
              <tr class="bac-purpose-row">
                <td>&nbsp;</td>
                <td>&nbsp;</td>
                <td>&nbsp;</td>
                <td class="bac-purpose-highlight">${escapeHtml(abstractObj.purpose || '')}</td>
                ${purposeEmptyCells}
              </tr>
              <tr class="bac-grand-total-row">
                <td>&nbsp;</td>
                <td>&nbsp;</td>
                <td>&nbsp;</td>
                <td class="bac-gt-label">GRAND TOTAL</td>
                ${grandTotalCells}
              </tr>
            </tbody>
          </table>

          <div class="bac-remarks-box">
            ${remarksControl}
          </div>

          <div class="bac-signatories-wrap">
            <div class="bac-sig-col-left">
              <div class="bac-sig-caption">Prepared by:</div>
              ${renderSigSlot('prepared_by')}
            </div>

            <div class="bac-sig-col-right">
              <div class="bac-sig-caption">Certified Correct:</div>
              <div class="bac-certified-grid">
                ${renderSigSlot('bac_member_1')}
                ${renderSigSlot('bac_member_2')}
                ${renderSigSlot('bac_member_3')}
                ${renderSigSlot('bac_vice_chair')}
                ${renderSigSlot('bac_chair')}
              </div>
            </div>
          </div>
        </article>
      </div>
    `;

    if (editable && containerEl.dataset && !containerEl.dataset.bacPrintMirrorBound && typeof containerEl.addEventListener === 'function') {
      containerEl.dataset.bacPrintMirrorBound = '1';
      containerEl.addEventListener('input', (ev) => {
        const inp = ev.target?.closest?.('.bac-print-field-wrap > input');
        if (!inp) return;
        const mirror = inp.parentElement?.querySelector?.('.bac-print-val');
        if (mirror) {
          mirror.textContent = inp.classList.contains('bac-sup-name-input')
            ? String(inp.value || '').toUpperCase()
            : (inp.value || '');
        }
      });
    }
  }

  global.renderBacAbstractForm = renderBacAbstractForm;
  global.BacAbstractComponent = { render: renderBacAbstractForm };
})(window);
