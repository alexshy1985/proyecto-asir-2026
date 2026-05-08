/**
 * Admin Module – User management, correction approval, audit logs
 */
import { getState } from './store.js';
import {
  getAllUsers, updateUserRole, getPendingCorrections,
  reviewCorrection, getAuditLogs
} from './supabaseWrapper.js';
import {
  showToast, formatDateShort, formatTime, getEventTypeLabel,
  getStatusBadge, $
} from './ui.js';

/* ─────────── Users Tab ─────────── */

async function loadUsers() {
  try {
    const users = await getAllUsers();
    renderUsersTable(users);
  } catch (error) {
    showToast('Error al cargar usuarios', 'error');
    console.error('[Admin] loadUsers error:', error);
  }
}

function renderUsersTable(users) {
  const tbody = $('#admin-users-tbody');
  if (!tbody) return;

  tbody.innerHTML = users.map(user => `
    <tr>
      <td><strong>${user.full_name}</strong></td>
      <td>${user.email}</td>
      <td>
        <select class="role-select" data-user-id="${user.id}" data-current-role="${user.role}">
          <option value="employee" ${user.role === 'employee' ? 'selected' : ''}>Empleado</option>
          <option value="manager" ${user.role === 'manager' ? 'selected' : ''}>Manager</option>
          <option value="admin" ${user.role === 'admin' ? 'selected' : ''}>Admin</option>
        </select>
      </td>
      <td>${user.department || '—'}</td>
      <td><span class="badge badge-neutral">${user.role}</span></td>
    </tr>
  `).join('');

  /* Attach role change handlers */
  tbody.querySelectorAll('.role-select').forEach(select => {
    select.addEventListener('change', async (event) => {
      const userId = event.target.dataset.userId;
      const newRole = event.target.value;
      try {
        await updateUserRole(userId, newRole);
        showToast('Rol actualizado', 'success');
        await loadUsers();
      } catch (error) {
        showToast(`Error: ${error.message}`, 'error');
        event.target.value = event.target.dataset.currentRole;
      }
    });
  });
}

/* ─────────── Pending Corrections Tab ─────────── */

async function loadPendingCorrections() {
  try {
    const pending = await getPendingCorrections();
    renderPendingList(pending);

    const badge = $('#pending-count');
    const corrBadge = $('#corrections-badge');
    if (badge) {
      badge.textContent = pending.length;
      badge.classList.toggle('hidden', pending.length === 0);
    }
    if (corrBadge) {
      corrBadge.textContent = pending.length;
      corrBadge.classList.toggle('hidden', pending.length === 0);
    }
  } catch (error) {
    showToast('Error al cargar correcciones pendientes', 'error');
    console.error('[Admin] loadPendingCorrections error:', error);
  }
}

function renderPendingList(corrections) {
  const container = $('#admin-pending-list');
  if (!container) return;

  if (corrections.length === 0) {
    container.innerHTML = '<div class="table-empty"><p>No hay correcciones pendientes</p></div>';
    return;
  }

  container.innerHTML = corrections.map(corr => `
    <div class="pending-card">
      <dl class="pending-detail">
        <dt>Empleado</dt>
        <dd>${corr.user_profiles?.full_name || 'Desconocido'} (${corr.user_profiles?.email || ''})</dd>
        <dt>Tipo</dt>
        <dd>${getEventTypeLabel(corr.requested_event_type)}</dd>
        <dt>Fecha/Hora</dt>
        <dd>${formatDateShort(corr.requested_timestamp)} ${formatTime(corr.requested_timestamp)}</dd>
        <dt>Motivo</dt>
        <dd>${corr.reason}</dd>
        <dt>Enviada</dt>
        <dd>${formatDateShort(corr.created_at)}</dd>
      </dl>
      <div class="pending-card-actions">
        <button class="btn btn-primary" data-action="approve" data-id="${corr.id}">✓ Aprobar</button>
        <button class="btn btn-outline" data-action="reject" data-id="${corr.id}" style="color: var(--color-danger); border-color: var(--color-danger);">✕ Rechazar</button>
      </div>
    </div>
  `).join('');

  /* Attach approve/reject handlers */
  container.querySelectorAll('[data-action]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const correctionId = btn.dataset.id;
      const action = btn.dataset.action;
      const status = action === 'approve' ? 'approved' : 'rejected';
      const { user } = getState();

      try {
        await reviewCorrection(correctionId, status, user.id);
        showToast(
          action === 'approve' ? 'Corrección aprobada' : 'Corrección rechazada',
          action === 'approve' ? 'success' : 'warning'
        );
        await loadPendingCorrections();
      } catch (error) {
        showToast(`Error: ${error.message}`, 'error');
      }
    });
  });
}

/* ─────────── Audit Tab ─────────── */

async function loadAuditLogs() {
  try {
    const logs = await getAuditLogs();
    renderAuditTable(logs);
  } catch (error) {
    showToast('Error al cargar auditoría', 'error');
    console.error('[Admin] loadAuditLogs error:', error);
  }
}

function renderAuditTable(logs) {
  const tbody = $('#admin-audit-tbody');
  if (!tbody) return;

  if (logs.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="table-empty">No hay registros de auditoría</td></tr>';
    return;
  }

  tbody.innerHTML = logs.map(log => `
    <tr>
      <td>${formatDateShort(log.created_at)} ${formatTime(log.created_at)}</td>
      <td>${log.user_id || '—'}</td>
      <td>${log.action}</td>
      <td><span class="badge badge-neutral">${log.table_name}</span></td>
      <td><code style="font-size: var(--font-xs);">${log.new_data ? JSON.stringify(log.new_data).slice(0, 60) : '—'}...</code></td>
    </tr>
  `).join('');
}

/* ─────────── Init ─────────── */

export async function loadAdminData() {
  const { profile } = getState();
  if (profile?.role !== 'admin' && profile?.role !== 'manager') return;

  await Promise.all([
    loadUsers(),
    loadPendingCorrections(),
    loadAuditLogs()
  ]);
}

export function initAdmin() {
  /* Admin sub-tab navigation */
  document.querySelectorAll('.admin-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.admin-tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.admin-panel').forEach(p => p.classList.remove('active'));
      tab.classList.add('active');
      const panelId = `admin-${tab.dataset.adminTab}`;
      document.getElementById(panelId)?.classList.add('active');
    });
  });

  window.addEventListener('pagechange', (event) => {
    if (event.detail.page === 'admin') loadAdminData();
  });
}
