const ROLES = [
  'Requestor',
  'Department Head',
  'Warehouse Head',
  'Budget Officer',
  'Internal Auditor',
  'General Manager',
  'Canvasing',
  'BAC Member',
  'BAC Vice-Chairperson',
  'BAC Chairperson',
  'BAC Secretary',
  'Admin'
];

const SECONDARY_ROLES = [
  'Requestor',
  'Department Head',
  'Warehouse Head',
  'Budget Officer',
  'Internal Auditor',
  'General Manager',
  'Canvasing',
  'BAC Member',
  'BAC Vice-Chairperson',
  'BAC Chairperson',
  'BAC Secretary'
];

const ACCOUNTS_STORAGE_KEY = 'leyeco_accounts_v1';

const DEFAULT_LOCAL_ACCOUNTS = [
  { id: 1, full_name: 'System Administrator', email: 'admin@leyeco.com', department: 'Administration', gender: 'male', role: 'Admin', status: 'active', created_at: '2026-12-01 08:00:00' },
  { id: 2, full_name: 'Juan Dela Cruz', email: 'juan@leyeco.com', department: 'Engineering', gender: 'male', role: 'Requestor', status: 'active', created_at: '2026-12-01 08:05:00' },
  { id: 3, full_name: 'Engr. Roberto Mendoza', email: 'depthead@leyeco.com', department: 'Engineering', gender: 'male', role: 'Department Head', status: 'active', created_at: '2026-12-01 08:10:00' },
  { id: 5, full_name: 'Elena Bautista', email: 'budget@leyeco.com', department: 'Finance', gender: 'female', role: 'Budget Officer', status: 'active', created_at: '2026-12-01 08:20:00' },
  { id: 6, full_name: 'Atty. Marco Navarro', email: 'auditor@leyeco.com', department: 'Finance', gender: 'male', role: 'Auditor', status: 'active', created_at: '2026-12-01 08:25:00' },
  { id: 7, full_name: 'Dir. Arturo Villanueva', email: 'gm@leyeco.com', department: 'Administration', gender: 'male', role: 'General Manager', status: 'active', created_at: '2026-12-01 08:30:00' },
  { id: 8, full_name: 'Approvals Queue Supervisor', email: 'queue@leyeco.com', department: 'Administration', gender: 'female', role: 'Approvals Queue', status: 'active', created_at: '2026-12-01 08:35:00' },
  { id: 9, full_name: 'ABDON B. BRIT JR., MPM', email: 'bacmember1@leyeco.com', department: 'BAC', gender: 'male', role: 'BAC Member', status: 'active', created_at: '2026-12-01 08:40:00' },
  { id: 10, full_name: 'FILOMENO TABADA JR.', email: 'bacmember2@leyeco.com', department: 'BAC', gender: 'male', role: 'BAC Member', status: 'active', created_at: '2026-12-01 08:45:00' },
  { id: 16, full_name: 'HAIDE M. MORANTE, CPA', email: 'bacmember3@leyeco.com', department: 'BAC', gender: 'female', role: 'BAC Member', status: 'active', created_at: '2026-12-01 08:46:00' },
  { id: 11, full_name: 'ENGR. DENNIS J. GASPANG', email: 'bacchair@leyeco.com', department: 'BAC', gender: 'male', role: 'BAC Chairperson', status: 'active', created_at: '2026-12-01 08:48:00' },
  { id: 12, full_name: 'Lorna Mercado', email: 'purchaser@leyeco.com', department: 'Procurement', gender: 'female', role: 'Purchaser', status: 'active', created_at: '2026-12-01 08:50:00' },
  { id: 13, full_name: 'Ramonito Villanueva', email: 'warehouse@leyeco.com', department: 'Warehouse', gender: 'male', role: 'Warehouse Head', status: 'active', created_at: '2026-12-01 08:55:00' },
  { id: 14, full_name: 'Maria Santos', email: 'maria@leyeco.com', department: 'Finance', gender: 'female', role: '', status: 'pending', created_at: '2026-12-07 09:00:00' },
  { id: 15, full_name: 'Engr. Thomas John C. Bureres', email: 'bacsec@leyeco.com', department: 'BAC', gender: 'male', role: 'BAC Secretary', status: 'active', created_at: '2026-12-07 09:05:00' },
  { id: 17, full_name: 'EDUARDO QUILAQUIL', email: 'bacvicechair@leyeco.com', department: 'BAC', gender: 'male', role: 'BAC Vice-Chairperson', status: 'active', created_at: '2026-12-01 08:47:00' }
];

function getLocalAccountDirectory() {
  try {
    const raw = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(DEFAULT_LOCAL_ACCOUNTS));
      return DEFAULT_LOCAL_ACCOUNTS;
    }
    const parsed = JSON.parse(raw);
    let changed = false;
    parsed.forEach((acc) => {
      if (acc && Object.prototype.hasOwnProperty.call(acc, 'password')) {
        delete acc.password;
        changed = true;
      }
    });
    const legacySecIdx = parsed.findIndex(
      (a) =>
        a &&
        (Number(a.id) === 15 ||
          ((String(a.email || '').toLowerCase() === 'canvasing@leyeco.com' ||
            String(a.email || '').toLowerCase() === 'canvassing@leyeco.com') &&
            String(a.full_name || '').toLowerCase().includes('bureres')))
    );
    if (legacySecIdx >= 0 && String(parsed[legacySecIdx].email || '').toLowerCase() !== 'bacsec@leyeco.com') {
      const legacySec = parsed[legacySecIdx];
      const dup = parsed.find((a) => String(a?.email || '').toLowerCase() === 'bacsec@leyeco.com');
      if (!dup) {
        legacySec.email = 'bacsec@leyeco.com';
        legacySec.role = 'BAC Secretary';
        legacySec.department = 'BAC';
        legacySec.status = legacySec.status || 'active';
        changed = true;
      } else {
        parsed.splice(legacySecIdx, 1);
        changed = true;
      }
    }
    for (let i = parsed.length - 1; i >= 0; i--) {
      const em = String(parsed[i]?.email || '').toLowerCase();
      const nm = String(parsed[i]?.full_name || '').toLowerCase();
      if (
        em === 'bac@leyeco.com' ||
        nm === 'clarissa lim' ||
        em === 'bacmember@leyeco.com' ||
        em === 'warehousecheck@leyeco.com' ||
        em === 'canvasing@leyeco.com' ||
        em === 'canvassing@leyeco.com'
      ) {
        parsed.splice(i, 1);
        changed = true;
      } else {
        if (em === 'bacchair@leyeco.com' && nm.includes('sofia gomez')) {
          parsed[i].full_name = 'ENGR. DENNIS J. GASPANG';
          parsed[i].gender = 'male';
          parsed[i].role = 'BAC Chairperson';
          changed = true;
        }
        if (String(parsed[i]?.role || '').trim().toLowerCase() === 'bac') {
          parsed[i].role = 'BAC Member';
          changed = true;
        }
      }
    }
    DEFAULT_LOCAL_ACCOUNTS.forEach((def) => {
      const hit = parsed.find((a) => (a.email || '').toLowerCase() === def.email.toLowerCase());
      if (!hit) {
        parsed.push(def);
        changed = true;
      } else if (!hit.gender && def.gender) {
        hit.gender = def.gender;
        changed = true;
      }
    });
    if (changed) localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(parsed));
    return parsed;
  } catch (e) {
    return DEFAULT_LOCAL_ACCOUNTS;
  }
}

function updateLocalAccount(userId, patch) {
  const list = getLocalAccountDirectory();
  const idx = list.findIndex((u) => Number(u.id) === Number(userId));
  if (idx === -1) return false;
  list[idx] = Object.assign({}, list[idx], patch);
  localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(list));
  allUsers = list;
  renderTables();
  return true;
}

const adminBurgerBtn = document.getElementById('adminBurgerBtn');
const refreshAdminViewBtn = document.getElementById('refreshAdminViewBtn');
const adminHeaderEyebrow = document.getElementById('adminHeaderEyebrow');
const adminHeaderTitle = document.getElementById('adminHeaderTitle');
const adminHeaderSub = document.getElementById('adminHeaderSub');

const pendingUsersBody = document.getElementById('pendingUsersBody');
const managedUsersBody = document.getElementById('managedUsersBody');
const pendingUserSearch = document.getElementById('pendingUserSearch');
const pendingDeptFilter = document.getElementById('pendingDeptFilter');
const managedUserSearch = document.getElementById('managedUserSearch');
const managedDeptFilter = document.getElementById('managedDeptFilter');
const adminMessage = document.getElementById('adminMessage');
const themeToggle = document.getElementById('themeToggle');

let allUsers = [];

function showBanner(msg, isError = false, opts = {}) {
  if (adminMessage) adminMessage.classList.add('hidden');
  if (window.LeyecoUserPopover?.notifyBanner) {
    window.LeyecoUserPopover.notifyBanner(msg, isError, opts);
  } else if (adminMessage) {
    adminMessage.textContent = msg;
    adminMessage.classList.remove('hidden', 'error');
    if (isError) adminMessage.classList.add('error');
  }
}

function getSavedTheme() {
  return localStorage.getItem('leyeco_theme') || localStorage.getItem('theme') || 'light';
}

function applyTheme(theme) {
  const normalized = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', normalized);
  document.body.setAttribute('data-theme', normalized);
  localStorage.setItem('leyeco_theme', normalized);
  localStorage.setItem('theme', normalized);
  if (themeToggle) {
    themeToggle.textContent = normalized === 'light' ? '🌞 Light Mode' : '🌙 Dark Mode';
  }
}

applyTheme(getSavedTheme());
if (themeToggle) {
  themeToggle.addEventListener('click', () => {
    const current = document.body.getAttribute('data-theme') || 'light';
    applyTheme(current === 'light' ? 'dark' : 'light');
  });
}

function roleOptionsHtml(selectedRole = '', allowNone = false) {
  const placeholder = allowNone
    ? `<option value="">None</option>`
    : `<option value="">Select Role</option>`;
  const list = allowNone ? [...SECONDARY_ROLES] : [...ROLES];
  if (selectedRole && !list.includes(selectedRole)) {
    list.push(selectedRole);
  }
  const options = list.map((role) => {
    const sel = role === selectedRole ? 'selected' : '';
    return `<option value="${escapeHtml(role)}" ${sel}>${escapeHtml(role)}</option>`;
  }).join('');
  return placeholder + options;
}

function renderStats(users) {
  const pendingCount = users.filter((u) => u.status === 'pending' || u.status === 'deactivated').length;
  const activeCount = users.filter((u) => u.status === 'active').length;

  const menuPendingEl = document.getElementById('menuPendingUsersCount');
  const menuActiveEl = document.getElementById('menuActiveUsersCount');
  if (menuPendingEl) menuPendingEl.textContent = pendingCount;
  if (menuActiveEl) menuActiveEl.textContent = activeCount;
}

function filterUsers(users, queryText, deptValue) {
  const q = (queryText || '').trim().toLowerCase();
  const dept = deptValue || '';

  return users.filter((u) => {
    const matchesDept = !dept || (u.department || '').toLowerCase() === dept.toLowerCase();
    const matchesText =
      !q ||
      (u.full_name || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q) ||
      (u.role || '').toLowerCase().includes(q) ||
      (u.department || '').toLowerCase().includes(q);
    return matchesDept && matchesText;
  });
}

function renderTables() {
  renderStats(allUsers);

  const pending = filterUsers(
    allUsers.filter((u) => u.status === 'pending' || u.status === 'deactivated'),
    pendingUserSearch?.value,
    pendingDeptFilter?.value
  );
  const managed = filterUsers(
    allUsers.filter((u) => u.status !== 'pending' && u.status !== 'deactivated'),
    managedUserSearch?.value,
    managedDeptFilter?.value
  );

  if (!pending.length) {
    pendingUsersBody.innerHTML = `<tr><td colspan="6" class="empty-cell">No pending accounts awaiting approval.</td></tr>`;
  } else {
    pendingUsersBody.innerHTML = pending
      .map(
        (u) => `
        <tr data-id="${u.id}">
          <td class="user-meta">
            <strong>${escapeHtml(u.full_name)}</strong>
            <small>${escapeHtml(u.email)}</small>
          </td>
          <td>${escapeHtml(u.department || 'N/A')}</td>
          <td>${escapeHtml(u.created_at || '-')}</td>
          <td>
            <span class="status-badge status-deactivated">Pending Approval</span>
          </td>
          <td>
            <div style="display:flex;flex-direction:column;gap:0.35rem;min-width:165px;">
              <select class="role-select" data-role-select="${u.id}" title="Primary Role">
                ${roleOptionsHtml(u.role)}
              </select>
              <select class="role-select" data-secondary-role-select="${u.id}" title="Secondary Role (Optional)">
                ${roleOptionsHtml(u.secondary_role || '', true)}
              </select>
            </div>
          </td>
            <td>
              <div class="action-group">
                <button type="button" class="btn-approve" onclick="approveUser(${u.id})" aria-label="Approve" title="Approve"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg></button>
                <button type="button" class="btn-reject" onclick="rejectUser(${u.id})" aria-label="Reject" title="Reject"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button>
              </div>
            </td>
        </tr>`
      )
      .join('');
  }

  if (!managed.length) {
    managedUsersBody.innerHTML = `<tr><td colspan="5" class="empty-cell">No active or managed accounts found.</td></tr>`;
  } else {
    managedUsersBody.innerHTML = managed
      .map((u) => {
        const isActive = u.status === 'active';
        return `
          <tr data-id="${u.id}">
            <td class="user-meta">
              <strong>${escapeHtml(u.full_name)}</strong>
              <small>${escapeHtml(u.email)}</small>
            </td>
            <td>${escapeHtml(u.department || 'N/A')}</td>
            <td>
              <div style="display:flex;flex-direction:column;gap:0.35rem;min-width:165px;">
                <select class="role-select" data-role-select="${u.id}" title="Primary Role">
                  ${roleOptionsHtml(u.role)}
                </select>
                <select class="role-select" data-secondary-role-select="${u.id}" title="Secondary Role (Optional)">
                  ${roleOptionsHtml(u.secondary_role || '', true)}
                </select>
              </div>
            </td>
            <td>
              <span class="status-badge ${isActive ? 'status-active' : 'status-deactivated'}">
                ${escapeHtml(u.status)}
              </span>
            </td>
            <td>
              <div class="action-group">
                <button type="button" class="btn-save" onclick="updateUserRole(${u.id})" aria-label="Save Role" title="Save Role"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path><polyline points="17 21 17 13 7 13 7 21"></polyline><polyline points="7 3 7 8 15 8"></polyline></svg></button>
                <button type="button" class="btn-reject" onclick="toggleUserStatus(${u.id}, '${isActive ? 'inactive' : 'active'}')" aria-label="${isActive ? 'Deactivate' : 'Activate'}" title="${isActive ? 'Deactivate' : 'Activate'}"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18.36 6.64a9 9 0 1 1-12.73 0"></path><line x1="12" y1="2" x2="12" y2="12"></line></svg></button>
              </div>
            </td>
          </tr>`;
      })
      .join('');
  }
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

async function loadUsers() {
  try {
    const res = await window.LeyecoData.fetch('admin/get_users', {
      method: 'GET',
      cache: 'no-store',
    });
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = await res.json();
      if (res.status === 401 || res.status === 403) {
        window.location.replace(data.redirect || '../auth/index.html?auth=required');
        return;
      }
      if (!res.ok || !data.success) {
        if (res.status >= 500) {
          allUsers = getLocalAccountDirectory();
          renderTables();
          return;
        }
        showBanner(data.error || 'Unable to load user directory.', true);
        return;
      }
      allUsers = data.users || [];
      renderTables();
      return;
    }
    allUsers = getLocalAccountDirectory();
    renderTables();
  } catch (err) {
    allUsers = getLocalAccountDirectory();
    renderTables();
  }
}

async function postAccountAction(route, payload, localPatch, successMessage, failMessage) {
  try {
    const res = await window.LeyecoData.fetch(route, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = await res.json();
      if (res.status === 401 || res.status === 403) {
        window.location.replace(data.redirect || '../auth/index.html?auth=required');
        return;
      }
      if (!res.ok || !data.success) {
        if (res.status >= 500 && updateLocalAccount(payload.user_id, localPatch)) {
          showBanner(successMessage);
          return;
        }
        showBanner(data.error || failMessage, true);
        return;
      }
      updateLocalAccount(payload.user_id, localPatch);
      showBanner(data.message || successMessage);
      await loadUsers();
      window.LeyecoRequisitionStore?.syncFromServer?.();
      return;
    }
    if (updateLocalAccount(payload.user_id, localPatch)) {
      showBanner(successMessage);
      return;
    }
    showBanner(failMessage, true);
  } catch (err) {
    if (updateLocalAccount(payload.user_id, localPatch)) {
      showBanner(successMessage);
    } else {
      showBanner(failMessage, true);
    }
  }
}

async function approveUser(userId) {
  const select = document.querySelector(`[data-role-select="${userId}"]`);
  const secSelect = document.querySelector(`[data-secondary-role-select="${userId}"]`);
  const role = select ? select.value : '';
  const secondaryRole = secSelect && secSelect.value !== role ? secSelect.value : '';
  if (!role) {
    showBanner('Please select a system role before approving and activating this account.', true);
    return;
  }
  await postAccountAction(
    'admin/approve_user',
    { user_id: userId, role, secondary_role: secondaryRole, status: 'active' },
    { role, secondary_role: secondaryRole, status: 'active' },
    `Account activated and assigned role: ${role}${secondaryRole ? ' + ' + secondaryRole : ''}.`,
    'Unable to approve account.'
  );
  window.LeyecoRequisitionStore?.addNotification?.({
    targetRole: role,
    title: 'Account Activated',
    message: `Administrator activated account and assigned role ${role}${secondaryRole ? ' + ' + secondaryRole : ''}.`,
    type: 'info',
  });
}

async function rejectUser(userId) {
  const note = window.prompt(
    'Reason for rejection (optional). It will be included in the email sent to the applicant:',
    ''
  );
  if (note === null) return; // Admin cancelled
  await postAccountAction(
    'admin/approve_user',
    { user_id: userId, status: 'rejected', note: note.trim() },
    { status: 'rejected' },
    'Account status updated to rejected.',
    'Unable to reject account.'
  );
}

async function updateUserRole(userId) {
  const select = document.querySelector(`[data-role-select="${userId}"]`);
  const secSelect = document.querySelector(`[data-secondary-role-select="${userId}"]`);
  const role = select ? select.value : '';
  const secondaryRole = secSelect && secSelect.value !== role ? secSelect.value : '';
  if (!role) {
    showBanner('Please select a role before saving.', true);
    return;
  }
  await postAccountAction(
    'admin/update_role',
    { user_id: userId, role, secondary_role: secondaryRole },
    { role, secondary_role: secondaryRole },
    `Updated assigned role to ${role}${secondaryRole ? ' + ' + secondaryRole : ''}.`,
    'Unable to save role update.'
  );
}

async function toggleUserStatus(userId, nextStatus) {
  await postAccountAction(
    'admin/approve_user',
    { user_id: userId, status: nextStatus },
    { status: nextStatus },
    `Account status set to ${nextStatus}.`,
    'Unable to change account status.'
  );
}

pendingUserSearch?.addEventListener('input', renderTables);
pendingDeptFilter?.addEventListener('change', renderTables);
managedUserSearch?.addEventListener('input', renderTables);
managedDeptFilter?.addEventListener('change', renderTables);

/* --------------------------------------------------------------------------
 * Signature Registry & Audit History + Single-View Navigation
 * ----------------------------------------------------------------------- */
const adminMenuSection = document.getElementById('adminMenuSection');
const pendingUsersView = document.getElementById('pendingUsersView');
const activeUsersView = document.getElementById('activeUsersView');
const requisitionPipelineSection = document.getElementById('requisitionPipelineSection');
const sigRequestsView = document.getElementById('sigRequestsView');
const sigSpecimensView = document.getElementById('sigSpecimensView');
const sigHistoryView = document.getElementById('sigHistoryView');
const loginHistoryView = document.getElementById('loginHistoryView');
const loginHistoryBody = document.getElementById('loginHistoryBody');
const loginHistorySearch = document.getElementById('loginHistorySearch');
const menuLoginHistoryCount = document.getElementById('menuLoginHistoryCount');

const pendingSigRequestsContainer = document.getElementById('pendingSigRequestsContainer');
const activeRegistryBody = document.getElementById('activeRegistryBody');
const sigHistoryBody = document.getElementById('sigHistoryBody');
const sigHistorySearch = document.getElementById('sigHistorySearch');
const pipelineSearch = document.getElementById('pipelineSearch');
const adminPipelineBody = document.getElementById('adminPipelineBody');

const menuPipelineCount = document.getElementById('menuPipelineCount');
const menuSigPendingCount = document.getElementById('menuSigPendingCount');
const menuSigActiveCount = document.getElementById('menuSigActiveCount');
const menuSigHistoryCount = document.getElementById('menuSigHistoryCount');

function showRegistryBanner(msg, isError = false) {
  showBanner(msg, isError);
}

function updateSignatureRegistryStats() {
  const Store = window.LeyecoSignatureStore;
  if (!Store) return { pendingReqs: [], profiles: [], history: [] };

  const requests = Store.getChangeRequests();
  const pendingReqs = requests.filter((r) => r.status === 'pending');
  const profiles = Store.getAllRegisteredUserSignatures
    ? Store.getAllRegisteredUserSignatures()
    : Object.values(Store.getProfiles());
  const activeSpecimens = profiles.filter((p) => Boolean(p.specimenSignature) && !p.simulateFirstLogin);
  const history = Store.getSigHistory();

  if (menuSigPendingCount) menuSigPendingCount.textContent = pendingReqs.length;
  if (menuSigActiveCount) menuSigActiveCount.textContent = activeSpecimens.length;
  if (menuSigHistoryCount) menuSigHistoryCount.textContent = history.length;

  return { pendingReqs, profiles, history };
}

function formatAdminDisplayRole(roleText) {
  return String(roleText || '').replace(/\bWarehouse Section Head\b/gi, 'Warehouse Head');
}

function formatAdminDisplayDepartment(deptText) {
  return String(deptText || '').replace(/\s*\/\s*Internal Audit\b/gi, '').trim();
}

function renderSignatureRegistry() {
  const Store = window.LeyecoSignatureStore;
  if (!Store) return;

  const { pendingReqs, profiles, history } = updateSignatureRegistryStats();

  // 1. Pending Signature / Name Change Requests (Side-by-Side)
  if (pendingSigRequestsContainer) {
    if (!pendingReqs.length) {
      pendingSigRequestsContainer.innerHTML = `<div class="empty-cell">No pending signature or name change requests.</div>`;
    } else {
      pendingSigRequestsContainer.innerHTML = pendingReqs
        .map(
          (req) => `
          <div class="sig-compare-card">
            <div class="sig-compare-head">
              <div>
                <strong>${escapeHtml(req.approverName)} &bull; ${escapeHtml(formatAdminDisplayRole(req.role))}</strong>
                <small>${escapeHtml(formatAdminDisplayDepartment(req.department))} &bull; Submitted ${escapeHtml(req.submittedAt)}</small>
              </div>
              <div class="action-group">
                <button type="button" class="btn-approve" data-sig-decision="approve" data-sig-id="${req.id}" aria-label="Approve Change" title="Approve Change"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg></button>
                <button type="button" class="btn-reject" data-sig-decision="reject" data-sig-id="${req.id}" aria-label="Reject" title="Reject"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg></button>
              </div>
            </div>

            <div class="sig-reason-box">
              <strong>Reason:</strong> ${escapeHtml(req.reason)}
            </div>

            <div class="sig-pair">
              <div class="sig-slot">
                <span class="sig-slot-label">Current Signature</span>
                <div class="sig-frame-box">
                  ${
                    req.currentSignature
                      ? `<img src="${req.currentSignature}" alt="Current signature" />`
                      : `<span class="sig-empty-note">No prior signature registered</span>`
                  }
                </div>
              </div>
              <div class="sig-slot">
                <span class="sig-slot-label">New Signature</span>
                <div class="sig-frame-box">
                  <img src="${req.proposedSignature}" alt="New signature" />
                </div>
              </div>
            </div>
          </div>`
        )
        .join('');
    }
  }

  // 2. Active Approver Specimen Registry
  if (activeRegistryBody) {
    if (!profiles.length) {
      activeRegistryBody.innerHTML = `<tr><td colspan="4" class="empty-cell">No approver profiles found.</td></tr>`;
    } else {
      activeRegistryBody.innerHTML = profiles
        .map((p) => {
          const hasSig = Boolean(p.specimenSignature) && !p.simulateFirstLogin;
          return `
            <tr>
              <td class="user-meta">
                <strong>${escapeHtml(p.fullName)}</strong>
                <small>${escapeHtml(p.email || formatAdminDisplayRole(p.role))}</small>
              </td>
              <td>
                <div>${escapeHtml(formatAdminDisplayRole(p.role))}</div>
                <small style="color: var(--text-muted);">${escapeHtml(formatAdminDisplayDepartment(p.department))}</small>
              </td>
              <td>${escapeHtml(p.registeredAt || 'Pending First Login')}</td>
              <td>
                <div class="sig-frame-box compact">
                  ${
                    hasSig
                      ? `<img src="${p.specimenSignature}" alt="Signature of ${escapeHtml(p.fullName)}" />`
                      : `<span class="sig-empty-note">Not yet registered</span>`
                  }
                </div>
              </td>
            </tr>`;
        })
        .join('');
    }
  }

  // 3. Immutable Signature History
  if (sigHistoryBody) {
    const q = (sigHistorySearch?.value || '').trim().toLowerCase();
    const filteredHistory = history.filter(
      (h) =>
        !q ||
        (h.approverName || '').toLowerCase().includes(q) ||
        formatAdminDisplayRole(h.role).toLowerCase().includes(q) ||
        formatAdminDisplayDepartment(h.department).toLowerCase().includes(q) ||
        (h.reason || '').toLowerCase().includes(q)
    );

    if (!filteredHistory.length) {
      sigHistoryBody.innerHTML = `<tr><td colspan="5" class="empty-cell">No signature history records match your filter.</td></tr>`;
    } else {
      sigHistoryBody.innerHTML = filteredHistory
        .map((h) => {
          const badgeClass = h.status === 'Active' ? 'status-active' : 'status-archived';
          const cleanReason = String(h.reason || '')
            .replace(/\bSpecimen\b/g, 'Signature')
            .replace(/\bspecimen\b/gi, 'signature');
          return `
            <tr>
              <td><small>${escapeHtml(h.timestamp)}</small></td>
              <td class="user-meta">
                <strong>${escapeHtml(h.approverName)}</strong>
                <small>${escapeHtml(formatAdminDisplayRole(h.role))} &bull; ${escapeHtml(formatAdminDisplayDepartment(h.department))}</small>
              </td>
              <td>
                <div class="sig-frame-box compact">
                  <img src="${h.signatureDataUrl}" alt="Historical signature of ${escapeHtml(h.approverName)}" />
                </div>
              </td>
              <td><span class="status-badge ${badgeClass}">${escapeHtml(h.status)}</span></td>
              <td><small>${escapeHtml(cleanReason)}</small></td>
            </tr>`;
        })
        .join('');
    }
  }
}

pendingSigRequestsContainer?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-sig-decision]');
  if (!btn || !window.LeyecoSignatureStore) return;

  const decision = btn.dataset.sigDecision;
  const reqId = Number(btn.dataset.sigId);
  const updated = window.LeyecoSignatureStore.reviewChangeRequest(reqId, decision);

  if (updated) {
    const isApproved = decision === 'approve';
    const decisionMsg = isApproved
      ? `Approved signature change for ${updated.approverName}. Old signature archived to history.`
      : `Rejected signature change request from ${updated.approverName}. Current signature remains unchanged.`;
    showRegistryBanner(decisionMsg);

    const matchedUser = (Array.isArray(allUsers) ? allUsers : []).find(
      (u) =>
        (updated.approverEmail && String(u.email || '').toLowerCase() === String(updated.approverEmail).toLowerCase()) ||
        (updated.approverName && String(u.full_name || '').toLowerCase() === String(updated.approverName).toLowerCase())
    );
    window.LeyecoUserPopover?.sendEmailNotification?.({
      to: matchedUser?.email ? [matchedUser.email] : updated.approverEmail ? [updated.approverEmail] : [],
      targetRoles: updated.role ? [updated.role] : [],
      title: isApproved ? 'Signature Change Request Approved' : 'Signature Change Request Rejected',
      message: isApproved
        ? `Hi ${updated.approverName || 'Approver'}, your official signature change request has been approved by the Administrator. Your new signature is now active for FM-PUR-05 approvals.`
        : `Hi ${updated.approverName || 'Approver'}, your signature change request was not approved by the Administrator. Your current official signature remains active.`,
      ref: `SIG-REQ-${reqId}`,
      stage: isApproved ? 'Signature Updated' : 'Request Rejected',
    });

    renderSignatureRegistry();
  }
});

sigHistorySearch?.addEventListener('input', renderSignatureRegistry);
pipelineSearch?.addEventListener('input', renderAdminPipeline);

const ADMIN_VIEW_META = {
  menu: {
    eyebrow: 'Administration • Control Menu',
    title: 'Admin Control Menu',
    sub: 'Select any workspace view below. Only one panel displays at a time.',
  },
  approvals: {
    eyebrow: 'Administrator Access • Registrations',
    title: 'Approvals',
    sub: 'Review newly registered staff accounts and assign initial system roles.',
  },
  'active-users': {
    eyebrow: 'Administrator Access • Directory',
    title: 'Users',
    sub: 'Update staff role assignments and activate or deactivate portal accounts.',
  },
  requisitions: {
    eyebrow: 'Administrator Access • Live Pipeline',
    title: 'Requisition',
    sub: 'Monitor live FM-PUR-05 requisitions across every internal stage.',
  },
  'sig-requests': {
    eyebrow: 'Administrator Access • E-Signature Governance',
    title: 'Signatures Request',
    sub: 'Review pending signature change requests side-by-side.',
  },
  'sig-specimens': {
    eyebrow: 'Administrator Access • E-Signature Governance',
    title: 'Approver Signatures',
    sub: 'Inspect official signatures currently authorized for approvals.',
  },
  'sig-history': {
    eyebrow: 'Administrator Access • History',
    title: 'History',
    sub: 'Inspect immutable approver signature history records.',
  },
  'login-history': {
    eyebrow: 'Administrator Access • Attendance',
    title: 'Login History',
    sub: '',
  },
};

const ADMIN_VIEWS = {
  approvals: pendingUsersView,
  'active-users': activeUsersView,
  requisitions: requisitionPipelineSection,
  'sig-requests': sigRequestsView,
  'sig-specimens': sigSpecimensView,
  'sig-history': sigHistoryView,
  'login-history': loginHistoryView,
};

let allLoginHistory = [];

function getFallbackLoginHistory() {
  try {
    const mirror = JSON.parse(localStorage.getItem('leyeco_firebase_mirror_v1') || 'null');
    if (Array.isArray(mirror?.login_history) && mirror.login_history.length) {
      return mirror.login_history;
    }
  } catch (e) {
    // ignore
  }
  return [];
}

function renderLoginHistory() {
  const list = Array.isArray(allLoginHistory) ? allLoginHistory : [];
  if (menuLoginHistoryCount) menuLoginHistoryCount.textContent = list.length;
  if (!loginHistoryBody) return;

  const q = (loginHistorySearch?.value || '').trim().toLowerCase();
  const filtered = list.filter(
    (item) =>
      !q ||
      (item.full_name || '').toLowerCase().includes(q) ||
      (item.email || '').toLowerCase().includes(q) ||
      (item.role || '').toLowerCase().includes(q) ||
      (item.department || '').toLowerCase().includes(q) ||
      (item.method || '').toLowerCase().includes(q) ||
      (item.status || '').toLowerCase().includes(q)
  );

  if (!filtered.length) {
    loginHistoryBody.innerHTML = `<tr><td colspan="5" class="empty-cell">No login records found.</td></tr>`;
    return;
  }

  loginHistoryBody.innerHTML = filtered
    .map((item) => {
      const stLower = String(item.status || 'Success').toLowerCase();
      const badgeCls = stLower === 'verified' || stLower === 'success' ? 'status-active' : 'status-pending';
      return `
        <tr>
          <td>${escapeHtml(item.timestamp || item.created_at || '-')}</td>
          <td class="user-meta">
            <strong>${escapeHtml(item.full_name || item.email || 'Staff User')}</strong>
            <small>${escapeHtml(item.email || '')}</small>
          </td>
          <td>${escapeHtml(formatAdminDisplayRole(item.role || 'Staff'))}${item.department ? ` • ${escapeHtml(formatAdminDisplayDepartment(item.department))}` : ''}</td>
          <td>${escapeHtml(item.method || 'Credentials')}</td>
          <td><span class="status-badge ${badgeCls}">${escapeHtml(item.status || 'Success')}</span></td>
        </tr>`;
    })
    .join('');
}

async function loadLoginHistory() {
  try {
    const res = await window.LeyecoData.fetch('admin/login_history', {
      method: 'GET',
      cache: 'no-store',
    });
    const ct = res.headers?.get?.('content-type') || '';
    if (res.ok && ct.includes('application/json')) {
      const data = await res.json();
      if (data?.success && Array.isArray(data.history)) {
        allLoginHistory = data.history;
        renderLoginHistory();
        return;
      }
    }
  } catch (err) {
    // fallback below
  }
  allLoginHistory = getFallbackLoginHistory();
  renderLoginHistory();
}

loginHistorySearch?.addEventListener('input', renderLoginHistory);

let currentAdminView = 'approvals';
let lastAdminWorkspaceView = 'approvals';

function renderAdminPipeline() {
  const Store = window.LeyecoRequisitionStore;
  if (!Store) return;
  const reqs = Store.getRequisitions();
  if (menuPipelineCount) menuPipelineCount.textContent = reqs.length;

  if (!adminPipelineBody) return;
  const q = (pipelineSearch?.value || '').trim().toLowerCase();
  const filteredReqs = reqs.filter(
    (r) =>
      !q ||
      (r.rf_control_no || '').toLowerCase().includes(q) ||
      (r.requestor || '').toLowerCase().includes(q) ||
      (r.department || '').toLowerCase().includes(q) ||
      (r.purpose || '').toLowerCase().includes(q) ||
      (r.current_stage || '').toLowerCase().includes(q) ||
      (r.status || '').toLowerCase().includes(q)
  );

  if (!filteredReqs.length) {
    adminPipelineBody.innerHTML = `<tr><td colspan="5" class="empty-cell">No requisitions in the pipeline match your filter.</td></tr>`;
    return;
  }

  adminPipelineBody.innerHTML = filteredReqs
    .map((r) => {
      const badgeClass =
        r.status === 'Approved' || r.status === 'Completed'
          ? 'status-active'
          : r.status === 'Returned' || r.status === 'Disapproved'
            ? 'status-deactivated'
            : 'status-pending';
      return `
        <tr>
          <td><strong>${escapeHtml(r.rf_control_no)}</strong><br><small style="color:var(--text-muted);">${escapeHtml(r.date)}</small></td>
          <td class="user-meta"><strong>${escapeHtml(r.requestor)}</strong><small>${escapeHtml(formatAdminDisplayDepartment(r.department))}</small></td>
          <td>${escapeHtml(r.purpose)}</td>
          <td>${escapeHtml(formatAdminDisplayRole(r.current_stage))}</td>
          <td><span class="status-badge ${badgeClass}">${escapeHtml(r.status)}</span></td>
        </tr>`;
    })
    .join('');
}

function switchAdminView(viewKey) {
  const resolvedView = ADMIN_VIEWS[viewKey] ? viewKey : lastAdminWorkspaceView || 'approvals';
  lastAdminWorkspaceView = resolvedView;
  currentAdminView = resolvedView;

  const meta = ADMIN_VIEW_META[resolvedView] || ADMIN_VIEW_META.approvals;
  if (adminHeaderEyebrow) adminHeaderEyebrow.textContent = meta.eyebrow;
  if (adminHeaderTitle) adminHeaderTitle.textContent = meta.title;
  if (adminHeaderSub) adminHeaderSub.textContent = meta.sub;

  document.querySelectorAll('.menu-option-card[data-view]').forEach((card) => {
    card.classList.toggle('active', card.dataset.view === resolvedView);
  });

  Object.entries(ADMIN_VIEWS).forEach(([key, section]) => {
    section?.classList.toggle('hidden', key !== resolvedView);
  });

  if (resolvedView === 'requisitions') {
    renderAdminPipeline();
  } else if (resolvedView === 'login-history') {
    loadLoginHistory();
  } else if (resolvedView === 'sig-requests' || resolvedView === 'sig-specimens' || resolvedView === 'sig-history') {
    renderSignatureRegistry();
  } else {
    renderTables();
  }
}

refreshAdminViewBtn?.addEventListener('click', async () => {
  await loadUsers();
  await loadLoginHistory();
  renderSignatureRegistry();
  renderAdminPipeline();
  showBanner('Admin workspace data refreshed.');
});

document.addEventListener('click', (e) => {
  const viewCard = e.target.closest('.menu-option-card[data-view]');
  if (viewCard) {
    switchAdminView(viewCard.dataset.view);
  }
});

function applyAdminNotificationRoute(route) {
  if (!route || !route.view) return;
  if (ADMIN_VIEWS[route.view]) {
    switchAdminView(route.view);
  }
}

window.addEventListener('leyeco:navigate', (e) => applyAdminNotificationRoute(e.detail));

loadUsers().then(() => {
  handleAdminEmailActionDeepLink();
});
loadLoginHistory();

async function handleAdminEmailActionDeepLink() {
  try {
    const params = new URLSearchParams(window.location.search || '');
    const viewParam = (params.get('view') || '').trim();
    const refParam = (params.get('ref') || '').trim();
    const emailAction = (params.get('emailAction') || '').trim().toLowerCase();
    if (!viewParam && !refParam && !emailAction) return;

    if (viewParam && ADMIN_VIEWS[viewParam]) {
      switchAdminView(viewParam);
    }

    if (refParam && (!viewParam || viewParam === 'approvals')) {
      if (pendingUserSearch) {
        pendingUserSearch.value = refParam;
        renderTables();
      }
      const targetUser = allUsers.find(
        (u) =>
          String(u.email || '').toLowerCase() === refParam.toLowerCase() ||
          String(u.id) === refParam
      );
      if (targetUser) {
        const isPending =
          targetUser.status === 'pending' ||
          targetUser.status === 'deactivated' ||
          !String(targetUser.role || '').trim();
        if (!isPending && targetUser.status === 'active') {
          showBanner(`Account ${targetUser.email} is already active (${targetUser.role || 'Staff'}).`);
        } else if (emailAction === 'accept') {
          const roleSel = document.querySelector(`[data-role-select="${targetUser.id}"]`);
          if (roleSel && !roleSel.value) roleSel.value = targetUser.role || 'Requestor';
          const chosenRole = roleSel?.value || targetUser.role || 'Requestor';
          if (
            window.confirm(
              `Approve & Activate account for ${targetUser.full_name} (${targetUser.email}) with role "${chosenRole}"?`
            )
          ) {
            await approveUser(targetUser.id);
          }
        } else if (emailAction === 'reject') {
          await rejectUser(targetUser.id);
        }
      } else if (emailAction) {
        showBanner(`No pending registration found matching "${refParam}".`, true);
      }
    }

    const cleanUrl = window.location.pathname;
    window.history.replaceState({}, document.title, cleanUrl);
  } catch (e) {
    // ignore invalid query params
  }
}

/* Live sync: decisions made from the emailed Approve / Reject links (or by another Admin)
   appear here automatically without a manual refresh. */
let lastUsersSnapshot = '';
async function silentRefreshUsers() {
  if (document.hidden) return;
  const active = document.activeElement;
  if (active && (active.tagName === 'SELECT' || active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) return;
  try {
    const res = await window.LeyecoData.fetch('admin/get_users', {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) return;
    const data = await res.json();
    if (!data.success) return;
    const snapshot = JSON.stringify(data.users || []);
    if (snapshot === lastUsersSnapshot) return;
    const first = lastUsersSnapshot === '';
    lastUsersSnapshot = snapshot;
    if (first) return; // initial load is handled by loadUsers()
    allUsers = data.users || [];
    if (currentAdminView === 'approvals' || currentAdminView === 'active-users') {
      renderTables();
    } else if (currentAdminView === 'login-history') {
      await loadLoginHistory();
    } else {
      renderStats(allUsers);
    }
    window.LeyecoRequisitionStore?.syncFromServer?.();
  } catch (err) {
    // ignore transient network errors
  }
}
silentRefreshUsers();
setInterval(silentRefreshUsers, 15000);
document.addEventListener('visibilitychange', silentRefreshUsers);
updateSignatureRegistryStats();
renderAdminPipeline();
switchAdminView('approvals');
const pendingAdminNav = window.LeyecoUserPopover?.consumePendingNavigation?.();
if (pendingAdminNav) applyAdminNotificationRoute(pendingAdminNav);

if (window.LeyecoRequisitionStore?.subscribeToStorage) {
  window.LeyecoRequisitionStore.subscribeToStorage(() => {
    updateSignatureRegistryStats();
    renderAdminPipeline();
    if (currentAdminView === 'sig-requests' || currentAdminView === 'sig-specimens' || currentAdminView === 'sig-history') {
      renderSignatureRegistry();
    }
  });
}