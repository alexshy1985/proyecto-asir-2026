/**
 * Corrections Module – Correction request workflow (RF06)
 */
import { getState } from './store.js';
import { submitCorrection, getMyCorrections } from './supabaseWrapper.js';
import { showToast, formatDateShort, formatTime, getEventTypeLabel, getStatusBadge, $ } from './ui.js';

export async function loadCorrections() {
  const { user } = getState();
  if (!user) return;

  try {
    const corrections = await getMyCorrections(user.id);
    renderCorrectionsList(corrections);
  } catch (error) {
    showToast('Error al cargar correcciones', 'error');
    console.error('[Corrections] loadCorrections error:', error);
  }
}

function renderCorrectionsList(corrections) {
  const container = $('#corrections-list');
  const emptyEl = $('#corrections-empty');
  if (!container) return;

  if (corrections.length === 0) {
    container.innerHTML = '';
    if (emptyEl) container.appendChild(emptyEl);
    emptyEl?.classList.remove('hidden');
    return;
  }

  container.innerHTML = corrections.map(corr => `
    <div class="correction-card">
      <div class="correction-card-header">
        <strong>${getEventTypeLabel(corr.requested_event_type)}</strong>
        ${getStatusBadge(corr.status)}
      </div>
      <div class="correction-card-body">
        <p><strong>Fecha/Hora solicitada:</strong> ${formatDateShort(corr.requested_timestamp)} ${formatTime(corr.requested_timestamp)}</p>
        <p><strong>Motivo:</strong> ${corr.reason}</p>
      </div>
      <div class="correction-card-footer">
        <span>Enviada: ${formatDateShort(corr.created_at)}</span>
        ${corr.reviewed_at ? `<span>Revisada: ${formatDateShort(corr.reviewed_at)}</span>` : ''}
      </div>
    </div>
  `).join('');
}

export function initCorrections() {
  const formContainer = $('#correction-form-container');
  const form = $('#correction-form');

  $('#btn-new-correction')?.addEventListener('click', () => {
    formContainer?.classList.toggle('hidden');
  });

  $('#btn-cancel-correction')?.addEventListener('click', () => {
    formContainer?.classList.add('hidden');
    form?.reset();
  });

  form?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const eventType = $('#correction-type').value;
    const datetime = $('#correction-datetime').value;
    const reason = $('#correction-reason').value;

    if (!eventType || !datetime || !reason) {
      showToast('Completa todos los campos', 'warning');
      return;
    }

    try {
      await submitCorrection(eventType, new Date(datetime).toISOString(), reason);
      showToast('Solicitud enviada correctamente', 'success');
      formContainer?.classList.add('hidden');
      form?.reset();
      await loadCorrections();
    } catch (error) {
      showToast(`Error: ${error.message}`, 'error');
    }
  });

  window.addEventListener('pagechange', (event) => {
    if (event.detail.page === 'corrections') loadCorrections();
  });
}
