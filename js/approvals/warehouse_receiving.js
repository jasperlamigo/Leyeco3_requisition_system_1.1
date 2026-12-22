import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js';
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js';
import {
  getFirestore,
  collection,
  doc,
  addDoc,
  updateDoc,
  query,
  where,
  onSnapshot,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';
import {
  getStorage,
  ref as storageRef,
  uploadBytes,
  getDownloadURL,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-storage.js';

const escapeHtml = (v) =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

const hostSection = document.getElementById('viewPoReceiving');
if (hostSection) {
  let db = null;
  let storage = null;
  let auth = null;
  let currentUser = null;
  let receivingPos = [];
  let activePo = null;

  function notify(msg, isError = false) {
    if (window.LeyecoUserPopover?.notifyBanner) {
      window.LeyecoUserPopover.notifyBanner(msg, isError);
    }
  }

  function ensureReceivingCard() {
    let card = document.getElementById('whDigitalRrCard');
    if (card) return card;
    card = document.createElement('div');
    card.id = 'whDigitalRrCard';
    card.className = 'wh-rr-card';
    card.innerHTML = `
      <div class="panel-head" style="padding:0 0 0.75rem;">
        <div>
          <h3 style="margin:0;">Digital Receiving &amp; Inspection Report (RR)</h3>
          <span class="panel-hint">Queue: POs with status "For Delivery" or "Partially Delivered".</span>
        </div>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>PO No.</th><th>RF No.</th><th>Supplier</th><th>Status</th><th>Action</th></tr></thead>
          <tbody id="whRrQueueBody"><tr><td colspan="5" class="empty-cell">Loading POs for delivery...</td></tr></tbody>
        </table>
      </div>
      <form id="whRrForm" class="wh-rr-form hidden">
        <h4 id="whRrFormTitle" style="margin:0 0 0.65rem;">Inspect &amp; Receive PO</h4>
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Item Description</th><th>Ordered</th><th>Actual Received</th><th>Brand / Condition</th></tr></thead>
            <tbody id="whRrItemsBody"></tbody>
          </table>
        </div>
        <div class="wh-rr-meta-grid">
          <div class="field-group">
            <label for="whRrDeliveryType">Delivery Outcome</label>
            <select id="whRrDeliveryType">
              <option value="Completed / Ready for Payment">Full Delivery (100% → Completed / Ready for Payment)</option>
              <option value="Partially Delivered">Partial Delivery (Items Remain → Partially Delivered)</option>
            </select>
          </div>
          <div class="field-group">
            <label for="whRrDrFile">Delivery Receipt (DR) Upload (Firebase Storage)</label>
            <input type="file" id="whRrDrFile" accept=".pdf,image/*" />
          </div>
          <div class="field-group">
            <label for="whRrPhotoFile">Item Inspection Photo (Optional)</label>
            <input type="file" id="whRrPhotoFile" accept="image/*" />
          </div>
          <div class="field-group">
            <label for="whRrRemarks">Inspection Remarks</label>
            <input type="text" id="whRrRemarks" placeholder="Condition notes, discrepancies, or DR #" />
          </div>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:0.6rem;margin-top:0.85rem;">
          <button type="button" id="whRrCancelBtn" class="ghost-3d-btn">Cancel</button>
          <button type="submit" class="primary-3d-btn">Generate Digital RR &amp; Update Status</button>
        </div>
      </form>
    `;
    hostSection.appendChild(card);

    card.querySelector('#whRrCancelBtn')?.addEventListener('click', () => {
      activePo = null;
      card.querySelector('#whRrForm')?.classList.add('hidden');
    });

    card.querySelector('#whRrQueueBody')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-wh-rr-po]');
      if (!btn) return;
      const hit = receivingPos.find((p) => p.id === btn.dataset.whRrPo);
      if (hit) openRrForm(hit);
    });

    card.querySelector('#whRrForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!activePo || !db || !currentUser) return;
      try {
        const items = [];
        card.querySelectorAll('#whRrItemsBody tr[data-rr-idx]').forEach((row) => {
          const idx = Number(row.dataset.rrIdx);
          const base = (activePo.items || [])[idx] || {};
          items.push({
            description: base.description || '',
            unit: base.unit || '',
            orderedQty: Number(base.qty || 0),
            receivedQty: Number(row.querySelector('.rr-qty')?.value || 0),
            condition: row.querySelector('.rr-cond')?.value || 'Good',
          });
        });

        let drUrl = '';
        const drFile = card.querySelector('#whRrDrFile')?.files?.[0];
        if (drFile && storage) {
          const drRef = storageRef(storage, `receiving_reports/${activePo.id}/dr_${Date.now()}_${drFile.name}`);
          await uploadBytes(drRef, drFile);
          drUrl = await getDownloadURL(drRef);
        }

        let photoUrl = '';
        const photoFile = card.querySelector('#whRrPhotoFile')?.files?.[0];
        if (photoFile && storage) {
          const pRef = storageRef(storage, `receiving_reports/${activePo.id}/photo_${Date.now()}_${photoFile.name}`);
          await uploadBytes(pRef, photoFile);
          photoUrl = await getDownloadURL(pRef);
        }

        const nextStatus = card.querySelector('#whRrDeliveryType')?.value || 'Completed / Ready for Payment';
        const remarks = card.querySelector('#whRrRemarks')?.value.trim() || '';
        const rrNo = `RR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

        await addDoc(collection(db, 'receiving_reports'), {
          rrNo,
          poId: activePo.id,
          poNo: activePo.poNo || activePo.id,
          rfNo: activePo.reqNo || activePo.rfNo || '',
          ownerUid: activePo.reqOwnerUid || activePo.ownerUid || '',
          receivedByUid: currentUser.uid,
          receivedByEmail: currentUser.email || '',
          supplier: activePo.supplier || '',
          items,
          drUrl,
          attachments: photoUrl ? [photoUrl] : [],
          remarks,
          status: nextStatus,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await updateDoc(doc(db, 'purchase_orders', activePo.id), {
          status: nextStatus,
          rrNo,
          receivedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        // Notify Requestor + FSD / Budget Officer
        const notifs = [
          {
            numericId: Date.now(),
            targetRole: 'Budget Officer',
            title: `${rrNo} — ${nextStatus}`,
            message: `Warehouse recorded ${rrNo} for ${activePo.poNo || activePo.id} (${activePo.supplier || 'Supplier'}).`,
            type: 'delivery',
            ref: activePo.poNo || activePo.reqNo || '',
            read: false,
            createdAt: serverTimestamp(),
          },
        ];
        if (activePo.reqOwnerUid || activePo.ownerUid) {
          notifs.push({
            numericId: Date.now() + 1,
            targetUid: activePo.reqOwnerUid || activePo.ownerUid,
            targetRole: 'User',
            title: `${activePo.reqNo || activePo.poNo} — ${nextStatus}`,
            message: `Warehouse recorded ${rrNo} for your requisition (${nextStatus}).`,
            type: 'delivery',
            ref: activePo.reqNo || activePo.poNo || '',
            read: false,
            createdAt: serverTimestamp(),
          });
        }
        await Promise.all(notifs.map((n) => addDoc(collection(db, 'notifications'), n).catch(() => {})));

        notify(`Generated digital ${rrNo} (${nextStatus}) in Cloud Firestore.`);
        card.querySelector('#whRrForm')?.classList.add('hidden');
        activePo = null;
      } catch (err) {
        notify(`Receiving Report error: ${err.message}`, true);
      }
    });

    return card;
  }

  function openRrForm(po) {
    activePo = po;
    const card = ensureReceivingCard();
    const form = card.querySelector('#whRrForm');
    const title = card.querySelector('#whRrFormTitle');
    const body = card.querySelector('#whRrItemsBody');
    if (title) title.textContent = `Inspect & Receive: ${po.poNo || po.id} (${po.supplier || 'Supplier'})`;
    if (body) {
      const items = Array.isArray(po.items) ? po.items : [];
      body.innerHTML = items.length
        ? items
            .map(
              (it, idx) => `<tr data-rr-idx="${idx}">
                <td><strong>${escapeHtml(it.description || '')}</strong></td>
                <td>${Number(it.qty || 0)} ${escapeHtml(it.unit || '')}</td>
                <td><input type="number" class="rr-qty" min="0" value="${Number(it.qty || 0)}" style="width:90px;" /></td>
                <td>
                  <select class="rr-cond">
                    <option value="Good">Good / Matches Spec</option>
                    <option value="Brand Mismatch">Brand Mismatch</option>
                    <option value="Damaged">Damaged / Defective</option>
                  </select>
                </td>
              </tr>`
            )
            .join('')
        : '<tr><td colspan="4" class="empty-cell">No PO line items attached.</td></tr>';
    }
    form?.classList.remove('hidden');
  }

  function renderQueue() {
    const card = ensureReceivingCard();
    const tbody = card.querySelector('#whRrQueueBody');
    if (!tbody) return;
    if (!receivingPos.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="empty-cell">No POs awaiting receiving right now.</td></tr>';
      return;
    }
    tbody.innerHTML = receivingPos
      .map(
        (po) => `<tr>
          <td><strong>${escapeHtml(po.poNo || po.id)}</strong></td>
          <td>${escapeHtml(po.reqNo || po.rfNo || '—')}</td>
          <td>${escapeHtml(po.supplier || '—')}</td>
          <td><span class="status-pill">${escapeHtml(po.status || '')}</span></td>
          <td><button type="button" class="primary-3d-btn" data-wh-rr-po="${escapeHtml(po.id)}">Receive / Inspect</button></td>
        </tr>`
      )
      .join('');
  }

  async function init() {
    const res = await fetch('/firebase-applet-config.json', { cache: 'no-store' });
    const cfg = await res.json();
    const app = getApps().length ? getApps()[0] : initializeApp(cfg);
    auth = getAuth(app);
    db = cfg.firestoreDatabaseId ? getFirestore(app, cfg.firestoreDatabaseId) : getFirestore(app);
    storage = getStorage(app);

    onAuthStateChanged(auth, (user) => {
      if (!user) return;
      currentUser = user;
      ensureReceivingCard();
      const q = query(
        collection(db, 'purchase_orders'),
        where('status', 'in', ['For Delivery', 'Partially Delivered'])
      );
      onSnapshot(
        q,
        (snap) => {
          receivingPos = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          renderQueue();
        },
        (err) => console.warn('Receiving queue listener:', err.message)
      );
    });
  }

  init().catch((err) => console.warn('Warehouse receiving init:', err.message));
}
