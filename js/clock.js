/**
 * Clock Module – Handles clock-in/out/pause logic and real-time timer
 */
import { getState, updateState } from './store.js';
import { insertTimeEvent, getTodayEvents } from './supabaseWrapper.js';
import { showToast, formatTime, formatDuration, getEventTypeLabel, $ } from './ui.js';

let timerInterval = null;

/** Calculate the current clock state from today's events */
function deriveClockState(events) {
  if (!events || events.length === 0) return { clockState: 'idle', timerStartedAt: null, timerPausedAccumulated: 0 };

  const lastEvent = events[events.length - 1];
  let clockState = 'idle';
  let timerStartedAt = null;
  let totalPauseMs = 0;

  const clockInEvent = events.find(e => e.event_type === 'clock_in');
  if (!clockInEvent) return { clockState: 'idle', timerStartedAt: null, timerPausedAccumulated: 0 };

  timerStartedAt = new Date(clockInEvent.server_timestamp).getTime();

  /* Calculate total pause time */
  let pauseStartTime = null;
  for (const event of events) {
    if (event.event_type === 'pause_start') {
      pauseStartTime = new Date(event.server_timestamp).getTime();
    } else if (event.event_type === 'pause_end' && pauseStartTime) {
      totalPauseMs += new Date(event.server_timestamp).getTime() - pauseStartTime;
      pauseStartTime = null;
    }
  }

  if (lastEvent.event_type === 'clock_out') {
    clockState = 'finished';
  } else if (lastEvent.event_type === 'pause_start') {
    clockState = 'paused';
    /* Current pause is ongoing, add elapsed pause to accumulated */
    totalPauseMs += Date.now() - new Date(lastEvent.server_timestamp).getTime();
  } else {
    clockState = 'working';
  }

  return { clockState, timerStartedAt, timerPausedAccumulated: totalPauseMs };
}

/** Compute active working time in ms */
function getActiveTimeMs() {
  const { clockState, timerStartedAt, timerPausedAccumulated, todayEvents } = getState();
  if (!timerStartedAt || clockState === 'idle') return 0;

  let endTime = Date.now();
  if (clockState === 'finished') {
    const lastClockOut = [...todayEvents].reverse().find(e => e.event_type === 'clock_out');
    if (lastClockOut) endTime = new Date(lastClockOut.server_timestamp).getTime();
  }

  return endTime - timerStartedAt - timerPausedAccumulated;
}

/** Update the clock display */
function updateClockDisplay() {
  const { clockState } = getState();
  const clockTimeEl = $('#clock-time');
  const clockLabelEl = $('#clock-label');
  const statusDot = $('#clock-status-dot');

  if (!clockTimeEl) return;

  const activeMs = getActiveTimeMs();
  const totalSec = Math.max(0, Math.floor(activeMs / 1000));
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  clockTimeEl.textContent = `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  const labels = {
    idle: 'Sin fichar',
    working: 'Trabajando',
    paused: 'En pausa',
    finished: 'Jornada finalizada'
  };
  clockLabelEl.textContent = labels[clockState] || 'Sin fichar';

  statusDot.className = 'clock-status-indicator';
  if (clockState === 'working') statusDot.classList.add('working');
  else if (clockState === 'paused') statusDot.classList.add('paused');
  else if (clockState === 'finished') statusDot.classList.add('finished');

  updateClockButtons(clockState);
  updateDashboardStats();
}

function updateClockButtons(clockState) {
  const btnIn = $('#btn-clock-in');
  const btnPause = $('#btn-pause');
  const btnOut = $('#btn-clock-out');

  if (!btnIn) return;

  btnIn.disabled = clockState !== 'idle';
  btnPause.disabled = clockState === 'idle' || clockState === 'finished';
  btnOut.disabled = clockState === 'idle' || clockState === 'finished';

  /* Toggle pause button text */
  if (clockState === 'paused') {
    btnPause.classList.add('paused');
    btnPause.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="5 3 19 12 5 21 5 3"/></svg> Reanudar';
  } else {
    btnPause.classList.remove('paused');
    btnPause.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg> Pausa';
  }
}

function updateDashboardStats() {
  const activeMs = getActiveTimeMs();
  const activeMin = Math.max(0, activeMs / 60000);

  const hoursToday = $('#stat-hours-today');
  if (hoursToday) hoursToday.textContent = formatDuration(activeMin);

  /* Pause stats */
  const { todayEvents } = getState();
  let pauseCount = 0;
  let totalPauseMin = 0;
  let pauseStart = null;
  for (const event of todayEvents) {
    if (event.event_type === 'pause_start') {
      pauseCount++;
      pauseStart = new Date(event.server_timestamp).getTime();
    } else if (event.event_type === 'pause_end' && pauseStart) {
      totalPauseMin += (new Date(event.server_timestamp).getTime() - pauseStart) / 60000;
      pauseStart = null;
    }
  }
  const pausesToday = $('#stat-pauses-today');
  if (pausesToday) pausesToday.textContent = pauseCount;
  const pauseDuration = $('#stat-pause-duration');
  if (pauseDuration) pauseDuration.textContent = `${Math.round(totalPauseMin)} min en pausas`;
}

/** Build the timeline for today */
function renderTimeline() {
  const { todayEvents } = getState();
  const container = $('#timeline-container');
  if (!container) return;

  if (todayEvents.length === 0) {
    container.innerHTML = '<div class="timeline-empty"><p>No hay registros para hoy</p></div>';
    return;
  }

  container.innerHTML = todayEvents.map(event => `
    <div class="timeline-item animate-fade-in">
      <div class="timeline-dot ${event.event_type.replace('_', '-')} ${event.is_system_generated ? 'system' : ''}"></div>
      <div class="timeline-content">
        <div class="timeline-label">${getEventTypeLabel(event.event_type)}${event.is_system_generated ? ' (Sistema)' : ''}</div>
        <div class="timeline-time">${formatTime(event.server_timestamp)}</div>
      </div>
    </div>
  `).join('');
}

/** Refresh today's data from backend */
export async function refreshTodayData() {
  const { user } = getState();
  if (!user) return;

  try {
    const events = await getTodayEvents(user.id);
    const derived = deriveClockState(events);
    updateState({
      todayEvents: events,
      ...derived
    });
    renderTimeline();
    updateClockDisplay();
  } catch (error) {
    showToast('Error al cargar datos del día', 'error');
    console.error('[Clock] refreshTodayData error:', error);
  }
}

/** Handle clock actions */
async function handleClockAction(eventType) {
  try {
    await insertTimeEvent(eventType);
    showToast(`${getEventTypeLabel(eventType)} registrada`, 'success');
    await refreshTodayData();
  } catch (error) {
    showToast(`Error: ${error.message}`, 'error');
    console.error('[Clock] handleClockAction error:', error);
  }
}

export function initClock() {
  $('#btn-clock-in')?.addEventListener('click', () => handleClockAction('clock_in'));
  $('#btn-clock-out')?.addEventListener('click', () => handleClockAction('clock_out'));
  $('#btn-pause')?.addEventListener('click', () => {
    const { clockState } = getState();
    if (clockState === 'paused') {
      handleClockAction('pause_end');
    } else {
      handleClockAction('pause_start');
    }
  });

  /* Start timer interval */
  timerInterval = setInterval(() => {
    const { clockState } = getState();
    if (clockState === 'working' || clockState === 'paused') {
      updateClockDisplay();
    }
  }, 1000);

  /* Set current date */
  const dateEl = $('#current-date');
  if (dateEl) {
    const now = new Date();
    dateEl.textContent = now.toLocaleDateString('es-ES', {
      day: 'numeric', month: 'long', year: 'numeric'
    });
  }
}

export function destroyClock() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}
