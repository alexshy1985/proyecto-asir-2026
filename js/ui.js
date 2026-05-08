/**
 * UI Utilities – Toasts, modals, date formatting
 */

/* ─────────── Toast Notifications ─────────── */

export function showToast(message, type = 'success', duration = 3500) {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('removing');
    setTimeout(() => toast.remove(), 300);
  }, duration);
}

/* ─────────── Modal ─────────── */

export function showModal(title, bodyHtml, footerHtml = '') {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = bodyHtml;
  document.getElementById('modal-footer').innerHTML = footerHtml;
  document.getElementById('modal-overlay').classList.remove('hidden');
}

export function closeModal() {
  document.getElementById('modal-overlay').classList.add('hidden');
}

export function initModal() {
  document.getElementById('modal-close')?.addEventListener('click', closeModal);
  document.getElementById('modal-overlay')?.addEventListener('click', (event) => {
    if (event.target.id === 'modal-overlay') closeModal();
  });
}

/* ─────────── Date / Time Helpers ─────────── */

export function formatTime(date) {
  return new Date(date).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
}

export function formatDate(date) {
  return new Date(date).toLocaleDateString('es-ES', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  });
}

export function formatDateShort(date) {
  return new Date(date).toLocaleDateString('es-ES', {
    day: '2-digit', month: '2-digit', year: 'numeric'
  });
}

export function formatDuration(totalMinutes) {
  if (totalMinutes < 0) totalMinutes = 0;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = Math.round(totalMinutes % 60);
  return `${hours}h ${minutes}m`;
}

export function formatDurationFromMs(ms) {
  if (ms < 0) ms = 0;
  return formatDuration(ms / 60000);
}

export function getWeekDayName(dayIndex) {
  const names = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  return names[dayIndex];
}

export function getEventTypeLabel(eventType) {
  const labels = {
    clock_in: 'Entrada',
    pause_start: 'Inicio Pausa',
    pause_end: 'Fin Pausa',
    clock_out: 'Salida',
  };
  return labels[eventType] || eventType;
}

export function getStatusBadge(status) {
  const map = {
    pending: '<span class="badge badge-warning">Pendiente</span>',
    approved: '<span class="badge badge-success">Aprobada</span>',
    rejected: '<span class="badge badge-danger">Rechazada</span>',
  };
  return map[status] || status;
}

/* ─────────── DOM Helpers ─────────── */

export function $(selector) {
  return document.querySelector(selector);
}

export function $$(selector) {
  return document.querySelectorAll(selector);
}
