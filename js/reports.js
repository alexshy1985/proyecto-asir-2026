/**
 * Reports Module – Charts and data export (RF04, RF05)
 */
import { getState } from './store.js';
import { getEventsByDateRange } from './supabaseWrapper.js';
import { showToast, formatDuration, getWeekDayName, $ } from './ui.js';

let weeklyChartInstance = null;
let monthlyChartInstance = null;

/** Get Monday of the current week */
function getWeekStart(date = new Date()) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

/** Compute daily hours from a set of events */
function computeDailyHours(events) {
  const dayMap = new Map();

  for (const event of events) {
    const dateKey = new Date(event.server_timestamp).toISOString().split('T')[0];
    if (!dayMap.has(dateKey)) dayMap.set(dateKey, []);
    dayMap.get(dateKey).push(event);
  }

  const result = new Map();
  for (const [dateKey, dayEvents] of dayMap) {
    const sorted = dayEvents.sort((a, b) =>
      new Date(a.server_timestamp) - new Date(b.server_timestamp)
    );
    const clockIn = sorted.find(e => e.event_type === 'clock_in');
    const clockOut = [...sorted].reverse().find(e => e.event_type === 'clock_out');

    if (!clockIn || !clockOut) {
      result.set(dateKey, 0);
      continue;
    }

    let pauseMs = 0;
    let pauseStart = null;
    for (const e of sorted) {
      if (e.event_type === 'pause_start') pauseStart = new Date(e.server_timestamp).getTime();
      else if (e.event_type === 'pause_end' && pauseStart) {
        pauseMs += new Date(e.server_timestamp).getTime() - pauseStart;
        pauseStart = null;
      }
    }

    const totalMs = new Date(clockOut.server_timestamp).getTime() - new Date(clockIn.server_timestamp).getTime();
    const activeHours = Math.max(0, (totalMs - pauseMs) / 3600000);
    result.set(dateKey, activeHours);
  }
  return result;
}

/** Load and render the weekly chart on the dashboard */
export async function loadWeeklyChart() {
  const { user } = getState();
  if (!user || typeof Chart === 'undefined') return;

  const weekStart = getWeekStart();
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 6);
  weekEnd.setHours(23, 59, 59, 999);

  try {
    const events = await getEventsByDateRange(user.id, weekStart.toISOString(), weekEnd.toISOString());
    const dailyHours = computeDailyHours(events);

    const labels = [];
    const data = [];
    let totalWeekHours = 0;

    for (let i = 0; i < 7; i++) {
      const d = new Date(weekStart);
      d.setDate(d.getDate() + i);
      const key = d.toISOString().split('T')[0];
      labels.push(getWeekDayName(d.getDay()));
      const hours = dailyHours.get(key) || 0;
      data.push(parseFloat(hours.toFixed(2)));
      totalWeekHours += hours;
    }

    /* Update week stats */
    const weekHoursEl = $('#stat-hours-week');
    if (weekHoursEl) weekHoursEl.textContent = formatDuration(totalWeekHours * 60);

    const targetHours = 40;
    const overtime = Math.max(0, totalWeekHours - targetHours);
    const overtimeEl = $('#stat-overtime');
    if (overtimeEl) overtimeEl.textContent = formatDuration(overtime * 60);
    const overtimePct = $('#stat-overtime-pct');
    if (overtimePct) {
      const pct = targetHours > 0 ? Math.round((totalWeekHours / targetHours) * 100 - 100) : 0;
      overtimePct.textContent = `${pct >= 0 ? '+' : ''}${pct}%`;
    }

    renderWeeklyChart(labels, data);
  } catch (error) {
    console.error('[Reports] loadWeeklyChart error:', error);
  }
}

function renderWeeklyChart(labels, data) {
  const canvas = $('#weekly-chart');
  if (!canvas) return;

  if (weeklyChartInstance) weeklyChartInstance.destroy();

  const ctx = canvas.getContext('2d');
  const accentColor = getComputedStyle(document.documentElement).getPropertyValue('--color-accent').trim();
  const darkColor = getComputedStyle(document.documentElement).getPropertyValue('--color-dark').trim();

  weeklyChartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Horas trabajadas',
        data,
        backgroundColor: data.map(v => v > 8 ? accentColor : `${accentColor}99`),
        borderRadius: 8,
        borderSkipped: false,
        maxBarThickness: 40,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: darkColor,
          titleColor: accentColor,
          bodyColor: '#e8e8f0',
          borderColor: accentColor,
          borderWidth: 1,
          cornerRadius: 12,
          padding: 12,
          callbacks: {
            label: (ctx) => `${ctx.parsed.y.toFixed(1)}h`
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { font: { family: 'Inter', weight: '600' } }
        },
        y: {
          beginAtZero: true,
          max: 12,
          grid: { color: '#e8ecda' },
          ticks: {
            font: { family: 'Inter' },
            callback: (v) => `${v}h`
          }
        }
      }
    }
  });
}

/** Load and render the monthly chart on the Reports page */
export async function loadMonthlyChart() {
  const { user } = getState();
  if (!user || typeof Chart === 'undefined') return;

  const select = $('#report-month-select');
  const now = new Date();
  let year = now.getFullYear();
  let month = now.getMonth();

  if (select && select.value === 'last') {
    month -= 1;
    if (month < 0) { month = 11; year -= 1; }
  }

  const startDate = new Date(year, month, 1).toISOString();
  const endDate = new Date(year, month + 1, 0, 23, 59, 59).toISOString();

  try {
    const events = await getEventsByDateRange(user.id, startDate, endDate);
    const dailyHours = computeDailyHours(events);

    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const labels = [];
    const data = [];
    let totalHours = 0;
    let daysWorked = 0;
    let totalPauseMin = 0;

    for (let i = 1; i <= daysInMonth; i++) {
      const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(i).padStart(2, '0')}`;
      labels.push(i);
      const hours = dailyHours.get(key) || 0;
      data.push(parseFloat(hours.toFixed(2)));
      totalHours += hours;
      if (hours > 0) daysWorked++;
    }

    /* Calculate pause stats from events */
    let pauseStart = null;
    for (const event of events) {
      if (event.event_type === 'pause_start') pauseStart = new Date(event.server_timestamp).getTime();
      else if (event.event_type === 'pause_end' && pauseStart) {
        totalPauseMin += (new Date(event.server_timestamp).getTime() - pauseStart) / 60000;
        pauseStart = null;
      }
    }

    /* Update summary stats */
    const avgDaily = daysWorked > 0 ? totalHours / daysWorked : 0;
    const expectedHours = daysWorked * 8;
    const overtime = Math.max(0, totalHours - expectedHours);

    const el = (id) => document.getElementById(id);
    if (el('report-total-hours'))   el('report-total-hours').textContent = formatDuration(totalHours * 60);
    if (el('report-days-worked'))   el('report-days-worked').textContent = daysWorked;
    if (el('report-avg-daily'))     el('report-avg-daily').textContent = formatDuration(avgDaily * 60);
    if (el('report-overtime'))      el('report-overtime').textContent = formatDuration(overtime * 60);
    if (el('report-total-pauses'))  el('report-total-pauses').textContent = formatDuration(totalPauseMin);

    renderMonthlyChart(labels, data);
  } catch (error) {
    showToast('Error al cargar reporte', 'error');
    console.error('[Reports] loadMonthlyChart error:', error);
  }
}

function renderMonthlyChart(labels, data) {
  const canvas = $('#monthly-chart');
  if (!canvas) return;

  if (monthlyChartInstance) monthlyChartInstance.destroy();

  const ctx = canvas.getContext('2d');
  const accentColor = getComputedStyle(document.documentElement).getPropertyValue('--color-accent').trim();
  const darkColor = getComputedStyle(document.documentElement).getPropertyValue('--color-dark').trim();

  /* Gradient fill */
  const gradient = ctx.createLinearGradient(0, 0, 0, 320);
  gradient.addColorStop(0, `${accentColor}66`);
  gradient.addColorStop(1, `${accentColor}05`);

  monthlyChartInstance = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'Horas',
        data,
        borderColor: accentColor,
        backgroundColor: gradient,
        fill: true,
        tension: 0.4,
        pointRadius: 3,
        pointHoverRadius: 6,
        pointBackgroundColor: accentColor,
        pointBorderColor: '#fff',
        pointBorderWidth: 2,
        borderWidth: 2.5,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: darkColor,
          titleColor: accentColor,
          bodyColor: '#e8e8f0',
          borderColor: accentColor,
          borderWidth: 1,
          cornerRadius: 12,
          padding: 12,
          callbacks: {
            title: (items) => `Día ${items[0].label}`,
            label: (ctx) => `${ctx.parsed.y.toFixed(1)} horas`
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { font: { family: 'Inter', size: 11 }, maxTicksLimit: 15 }
        },
        y: {
          beginAtZero: true,
          max: 12,
          grid: { color: '#e8ecda' },
          ticks: {
            font: { family: 'Inter' },
            callback: (v) => `${v}h`
          }
        }
      }
    }
  });
}

/** CSV Export */
export async function exportCSV() {
  const { user, profile } = getState();
  if (!user) return;

  const now = new Date();
  const startDate = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59).toISOString();

  try {
    const events = await getEventsByDateRange(user.id, startDate, endDate);
    const dailyHours = computeDailyHours(events);

    let csv = 'Fecha,Horas Trabajadas\n';
    for (const [date, hours] of dailyHours) {
      csv += `${date},${hours.toFixed(2)}\n`;
    }

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `reporte_${profile?.full_name || 'usuario'}_${now.toISOString().slice(0, 7)}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
    showToast('CSV exportado correctamente', 'success');
  } catch (error) {
    showToast('Error al exportar CSV', 'error');
  }
}

/** PDF Export (simple text-based, no external lib) */
export async function exportPDF() {
  showToast('Generando reporte para impresión...', 'info');

  const { user, profile } = getState();
  if (!user) return;

  const now = new Date();
  const startDate = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
  const endDate = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59).toISOString();

  try {
    const events = await getEventsByDateRange(user.id, startDate, endDate);
    const dailyHours = computeDailyHours(events);

    let totalHours = 0;
    let rows = '';
    for (const [date, hours] of dailyHours) {
      totalHours += hours;
      rows += `<tr><td>${date}</td><td>${hours.toFixed(2)}h</td></tr>`;
    }

    const printWindow = window.open('', '_blank');
    printWindow.document.write(`
      <!DOCTYPE html><html><head><title>Reporte Horario</title>
      <style>
        body { font-family: Inter, sans-serif; padding: 40px; color: #1a1a2e; }
        h1 { font-size: 24px; margin-bottom: 8px; }
        p { color: #5a5a7a; margin-bottom: 24px; }
        table { width: 100%; border-collapse: collapse; }
        th, td { padding: 8px 12px; text-align: left; border-bottom: 1px solid #e8ecda; }
        th { font-weight: 600; color: #9999b3; font-size: 13px; }
        .total { font-weight: 700; font-size: 18px; margin-top: 24px; }
      </style></head><body>
        <h1>Reporte de Control Horario</h1>
        <p>${profile?.full_name || 'Usuario'} — ${now.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}</p>
        <table><thead><tr><th>Fecha</th><th>Horas Trabajadas</th></tr></thead>
        <tbody>${rows}</tbody></table>
        <p class="total">Total: ${totalHours.toFixed(1)} horas</p>
        <script>window.print();</script>
      </body></html>
    `);
    printWindow.document.close();
  } catch (error) {
    showToast('Error al generar PDF', 'error');
  }
}

export function initReports() {
  $('#btn-export-csv')?.addEventListener('click', exportCSV);
  $('#btn-export-pdf')?.addEventListener('click', exportPDF);
  $('#report-month-select')?.addEventListener('change', loadMonthlyChart);
  $('#chart-period')?.addEventListener('change', loadWeeklyChart);

  window.addEventListener('pagechange', (event) => {
    if (event.detail.page === 'reports') loadMonthlyChart();
  });
}
