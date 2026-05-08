/**
 * History Module – Displays past time events grouped by day
 */
import { getState } from './store.js';
import { getEventsByDateRange } from './supabaseWrapper.js';
import { showToast, formatTime, formatDateShort, formatDuration, getEventTypeLabel, $ } from './ui.js';

/** Group events by calendar day and compute daily summaries */
function groupEventsByDay(events) {
  const dayMap = new Map();

  for (const event of events) {
    const dateKey = new Date(event.server_timestamp).toLocaleDateString('es-ES');
    if (!dayMap.has(dateKey)) {
      dayMap.set(dateKey, {
        date: dateKey,
        rawDate: new Date(event.server_timestamp),
        events: [],
        clockIn: null,
        clockOut: null,
        pauseMinutes: 0,
        activeMinutes: 0,
        isComplete: false,
        isSystemClosed: false,
      });
    }
    dayMap.get(dateKey).events.push(event);
  }

  /* Compute daily stats */
  for (const [, day] of dayMap) {
    const sorted = day.events.sort((a, b) =>
      new Date(a.server_timestamp) - new Date(b.server_timestamp)
    );

    const clockInEvent = sorted.find(e => e.event_type === 'clock_in');
    const clockOutEvent = [...sorted].reverse().find(e => e.event_type === 'clock_out');

    if (clockInEvent) day.clockIn = formatTime(clockInEvent.server_timestamp);
    if (clockOutEvent) {
      day.clockOut = formatTime(clockOutEvent.server_timestamp);
      day.isComplete = true;
      day.isSystemClosed = clockOutEvent.is_system_generated === true;
    }

    /* Compute pause time */
    let pauseStart = null;
    let pauseCount = 0;
    for (const event of sorted) {
      if (event.event_type === 'pause_start') {
        pauseStart = new Date(event.server_timestamp).getTime();
        pauseCount++;
      } else if (event.event_type === 'pause_end' && pauseStart) {
        day.pauseMinutes += (new Date(event.server_timestamp).getTime() - pauseStart) / 60000;
        pauseStart = null;
      }
    }

    /* Compute active time */
    if (clockInEvent && clockOutEvent) {
      const totalMs = new Date(clockOutEvent.server_timestamp).getTime() -
        new Date(clockInEvent.server_timestamp).getTime();
      day.activeMinutes = (totalMs / 60000) - day.pauseMinutes;
    }
    day.pauseCount = pauseCount;
  }

  return [...dayMap.values()].sort((a, b) => b.rawDate - a.rawDate);
}

export async function loadHistory() {
  const { user } = getState();
  if (!user) return;

  const monthInput = $('#history-month');
  let year, month;

  if (monthInput && monthInput.value) {
    [year, month] = monthInput.value.split('-').map(Number);
  } else {
    const now = new Date();
    year = now.getFullYear();
    month = now.getMonth() + 1;
    if (monthInput) monthInput.value = `${year}-${String(month).padStart(2, '0')}`;
  }

  const startDate = new Date(year, month - 1, 1).toISOString();
  const endDate = new Date(year, month, 0, 23, 59, 59).toISOString();

  try {
    const events = await getEventsByDateRange(user.id, startDate, endDate);
    const days = groupEventsByDay(events);
    renderHistoryTable(days);
  } catch (error) {
    showToast('Error al cargar historial', 'error');
    console.error('[History] loadHistory error:', error);
  }
}

function renderHistoryTable(days) {
  const tbody = $('#history-tbody');
  const emptyEl = $('#history-empty');
  if (!tbody) return;

  if (days.length === 0) {
    tbody.innerHTML = '';
    emptyEl?.classList.remove('hidden');
    return;
  }

  emptyEl?.classList.add('hidden');

  tbody.innerHTML = days.map(day => {
    let statusHtml;
    if (day.isSystemClosed) {
      statusHtml = '<span class="badge badge-danger">Cierre forzoso</span>';
    } else if (day.isComplete) {
      statusHtml = '<span class="badge badge-success">Completo</span>';
    } else {
      statusHtml = '<span class="badge badge-warning">Incompleto</span>';
    }

    return `
      <tr>
        <td>${day.date}</td>
        <td>${day.clockIn || '—'}</td>
        <td>${day.clockOut || '—'}</td>
        <td>${day.pauseCount} (${Math.round(day.pauseMinutes)} min)</td>
        <td>${formatDuration(day.activeMinutes)}</td>
        <td>${statusHtml}</td>
      </tr>
    `;
  }).join('');
}

export function initHistory() {
  $('#history-month')?.addEventListener('change', loadHistory);

  window.addEventListener('pagechange', (event) => {
    if (event.detail.page === 'history') loadHistory();
  });
}
