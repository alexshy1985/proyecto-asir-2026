/**
 * Supabase Wrapper – Dependency Agnostic Layer
 * 
 * All Supabase interactions go through this module.
 * If we switch to a different BaaS, only this file changes.
 * 
 * IMPORTANT: Replace SUPABASE_URL and SUPABASE_ANON_KEY
 * with your actual project credentials.
 */

const SUPABASE_URL  = 'https://tjhwiartecogzqdrlbhf.supabase.co';
const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRqaHdpYXJ0ZWNvZ3pxZHJsYmhmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzgyNDcyMzcsImV4cCI6MjA5MzgyMzIzN30.GijoxZGsxdvAXlblSWf708-_4SSdXfrbONV4L65TCc4';

/** @type {boolean} Flag for demo mode when Supabase is not configured */
const isDemoMode = SUPABASE_URL === 'YOUR_SUPABASE_URL';

let supabaseClient = null;

/**
 * Lazy-initialize the Supabase client from CDN
 */
async function getClient() {
  if (supabaseClient) return supabaseClient;

  if (isDemoMode) {
    console.warn('[TimeFlux] Running in DEMO MODE – no Supabase configured.');
    return null;
  }

  const { createClient } = await import(
    'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm'
  );
  supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON);
  return supabaseClient;
}

/* ─────────── AUTH ─────────── */

export async function signIn(email, password) {
  if (isDemoMode) return demoSignIn(email, password);
  const client = await getClient();
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(error.message);
  return data;
}

export async function signUp(email, password, fullName) {
  if (isDemoMode) return demoSignUp(email, password, fullName);
  const client = await getClient();
  const { data, error } = await client.auth.signUp({
    email, password,
    options: { data: { full_name: fullName } }
  });
  if (error) throw new Error(error.message);
  return data;
}

export async function signOut() {
  if (isDemoMode) { demoSignOut(); return; }
  const client = await getClient();
  await client.auth.signOut();
}

export async function getCurrentUser() {
  if (isDemoMode) return demoGetCurrentUser();
  const client = await getClient();
  const { data: { user } } = await client.auth.getUser();
  return user;
}

export async function getUserProfile(userId) {
  if (isDemoMode) return demoGetProfile(userId);
  const client = await getClient();
  const { data, error } = await client
    .from('user_profiles')
    .select('*')
    .eq('id', userId)
    .single();
  if (error) throw new Error(error.message);
  return data;
}

/* ─────────── TIME EVENTS ─────────── */

export async function insertTimeEvent(eventType) {
  if (isDemoMode) return demoInsertEvent(eventType);
  const client = await getClient();
  const { data, error } = await client
    .from('time_events')
    .insert({ event_type: eventType })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function getTodayEvents(userId) {
  if (isDemoMode) return demoGetTodayEvents(userId);
  const client = await getClient();
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const { data, error } = await client
    .from('time_events')
    .select('*')
    .eq('user_id', userId)
    .gte('server_timestamp', todayStart.toISOString())
    .order('server_timestamp', { ascending: true });
  if (error) throw new Error(error.message);
  return data || [];
}

export async function getEventsByDateRange(userId, startDate, endDate) {
  if (isDemoMode) return demoGetEventsByRange(userId, startDate, endDate);
  const client = await getClient();
  const { data, error } = await client
    .from('time_events')
    .select('*')
    .eq('user_id', userId)
    .gte('server_timestamp', startDate)
    .lte('server_timestamp', endDate)
    .order('server_timestamp', { ascending: true });
  if (error) throw new Error(error.message);
  return data || [];
}

/* ─────────── CORRECTIONS ─────────── */

export async function submitCorrection(eventType, requestedTimestamp, reason) {
  if (isDemoMode) return demoSubmitCorrection(eventType, requestedTimestamp, reason);
  const client = await getClient();
  const { data, error } = await client
    .from('correction_requests')
    .insert({
      requested_event_type: eventType,
      requested_timestamp: requestedTimestamp,
      reason
    })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function getMyCorrections(userId) {
  if (isDemoMode) return demoGetMyCorrections(userId);
  const client = await getClient();
  const { data, error } = await client
    .from('correction_requests')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data || [];
}

export async function getPendingCorrections() {
  if (isDemoMode) return demoGetPendingCorrections();
  const client = await getClient();
  const { data, error } = await client
    .from('correction_requests')
    .select('*, user_profiles(full_name, email)')
    .eq('status', 'pending')
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data || [];
}

export async function reviewCorrection(correctionId, status, reviewerId) {
  if (isDemoMode) return demoReviewCorrection(correctionId, status, reviewerId);
  const client = await getClient();
  const { data, error } = await client
    .from('correction_requests')
    .update({
      status,
      reviewed_by: reviewerId,
      reviewed_at: new Date().toISOString()
    })
    .eq('id', correctionId)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data;
}

/* ─────────── ADMIN ─────────── */

export async function getAllUsers() {
  if (isDemoMode) return demoGetAllUsers();
  const client = await getClient();
  const { data, error } = await client
    .from('user_profiles')
    .select('*')
    .order('full_name');
  if (error) throw new Error(error.message);
  return data || [];
}

export async function updateUserRole(userId, newRole) {
  if (isDemoMode) return demoUpdateRole(userId, newRole);
  const client = await getClient();
  const { data, error } = await client
    .from('user_profiles')
    .update({ role: newRole })
    .eq('id', userId)
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function getAuditLogs() {
  if (isDemoMode) return demoGetAuditLogs();
  const client = await getClient();
  const { data, error } = await client
    .from('audit_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return data || [];
}

/* ══════════════════════════════════════════════
   DEMO MODE - In-memory data for demonstration
   ══════════════════════════════════════════════ */

const DEMO_STORAGE_KEY = 'timeflux_demo';

function getDemoStore() {
  const raw = localStorage.getItem(DEMO_STORAGE_KEY);
  if (raw) return JSON.parse(raw);
  const initial = {
    currentUser: null,
    profiles: [
      { id: 'admin-1', full_name: 'Admin RRHH', email: 'admin@empresa.com', role: 'admin', department: 'RRHH', avatar_url: null },
      { id: 'emp-1', full_name: 'Ana García', email: 'ana@empresa.com', role: 'employee', department: 'Desarrollo', avatar_url: null },
      { id: 'mgr-1', full_name: 'Carlos López', email: 'carlos@empresa.com', role: 'manager', department: 'Desarrollo', avatar_url: null },
    ],
    users: [
      { id: 'admin-1', email: 'admin@empresa.com', password: '123456' },
      { id: 'emp-1', email: 'ana@empresa.com', password: '123456' },
      { id: 'mgr-1', email: 'carlos@empresa.com', password: '123456' },
    ],
    timeEvents: generateDemoHistory(),
    corrections: [],
    auditLogs: [
      { id: 'al-1', action: 'Creación de usuario', table_name: 'user_profiles', record_id: 'emp-1', user_id: 'admin-1', old_data: null, new_data: { name: 'Ana García' }, created_at: new Date(Date.now() - 86400000 * 3).toISOString() },
      { id: 'al-2', action: 'Cambio de rol', table_name: 'user_profiles', record_id: 'mgr-1', user_id: 'admin-1', old_data: { role: 'employee' }, new_data: { role: 'manager' }, created_at: new Date(Date.now() - 86400000 * 2).toISOString() },
    ]
  };
  saveDemoStore(initial);
  return initial;
}

function saveDemoStore(store) {
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(store));
}

function generateDemoHistory() {
  const events = [];
  const today = new Date();
  /* Generate 14 days of history for emp-1 */
  for (let dayOffset = 13; dayOffset >= 1; dayOffset--) {
    const day = new Date(today);
    day.setDate(day.getDate() - dayOffset);
    if (day.getDay() === 0 || day.getDay() === 6) continue;

    const entryHour = 8 + Math.floor(Math.random() * 2);
    const entryMin = Math.floor(Math.random() * 30);
    const entry = new Date(day); entry.setHours(entryHour, entryMin, 0, 0);

    const pauseStartH = 13; const pauseStartM = Math.floor(Math.random() * 30);
    const pStart = new Date(day); pStart.setHours(pauseStartH, pauseStartM, 0, 0);

    const pauseEndH = 14; const pauseEndM = Math.floor(Math.random() * 15);
    const pEnd = new Date(day); pEnd.setHours(pauseEndH, pauseEndM, 0, 0);

    const exitHour = 17 + Math.floor(Math.random() * 2);
    const exitMin = Math.floor(Math.random() * 30);
    const exit = new Date(day); exit.setHours(exitHour, exitMin, 0, 0);

    events.push(
      { id: `te-${dayOffset}-1`, user_id: 'emp-1', event_type: 'clock_in',    server_timestamp: entry.toISOString(), is_system_generated: false },
      { id: `te-${dayOffset}-2`, user_id: 'emp-1', event_type: 'pause_start', server_timestamp: pStart.toISOString(), is_system_generated: false },
      { id: `te-${dayOffset}-3`, user_id: 'emp-1', event_type: 'pause_end',   server_timestamp: pEnd.toISOString(), is_system_generated: false },
      { id: `te-${dayOffset}-4`, user_id: 'emp-1', event_type: 'clock_out',   server_timestamp: exit.toISOString(), is_system_generated: false },
    );
  }
  return events;
}

function demoSignIn(email, password) {
  const store = getDemoStore();
  const user = store.users.find(u => u.email === email && u.password === password);
  if (!user) throw new Error('Credenciales incorrectas');
  store.currentUser = user.id;
  saveDemoStore(store);
  return { user: { id: user.id, email: user.email } };
}

function demoSignUp(email, password, fullName) {
  const store = getDemoStore();
  if (store.users.find(u => u.email === email)) throw new Error('El email ya está registrado');
  const id = 'user-' + Date.now();
  store.users.push({ id, email, password });
  store.profiles.push({ id, full_name: fullName, email, role: 'employee', department: 'Sin asignar', avatar_url: null });
  store.currentUser = id;
  saveDemoStore(store);
  return { user: { id, email } };
}

function demoSignOut() {
  const store = getDemoStore();
  store.currentUser = null;
  saveDemoStore(store);
}

function demoGetCurrentUser() {
  const store = getDemoStore();
  if (!store.currentUser) return null;
  const user = store.users.find(u => u.id === store.currentUser);
  return user ? { id: user.id, email: user.email } : null;
}

function demoGetProfile(userId) {
  const store = getDemoStore();
  return store.profiles.find(p => p.id === userId) || null;
}

function demoInsertEvent(eventType) {
  const store = getDemoStore();
  const event = {
    id: 'te-' + Date.now(),
    user_id: store.currentUser,
    event_type: eventType,
    server_timestamp: new Date().toISOString(),
    is_system_generated: false,
  };
  store.timeEvents.push(event);
  saveDemoStore(store);
  return event;
}

function demoGetTodayEvents(userId) {
  const store = getDemoStore();
  const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
  return store.timeEvents.filter(e =>
    e.user_id === userId && new Date(e.server_timestamp) >= todayStart
  ).sort((a, b) => new Date(a.server_timestamp) - new Date(b.server_timestamp));
}

function demoGetEventsByRange(userId, startDate, endDate) {
  const store = getDemoStore();
  const start = new Date(startDate);
  const end = new Date(endDate);
  return store.timeEvents.filter(e => {
    const ts = new Date(e.server_timestamp);
    return e.user_id === userId && ts >= start && ts <= end;
  }).sort((a, b) => new Date(a.server_timestamp) - new Date(b.server_timestamp));
}

function demoSubmitCorrection(eventType, requestedTimestamp, reason) {
  const store = getDemoStore();
  const correction = {
    id: 'cr-' + Date.now(),
    user_id: store.currentUser,
    requested_event_type: eventType,
    requested_timestamp: requestedTimestamp,
    reason,
    status: 'pending',
    reviewed_by: null,
    reviewed_at: null,
    created_at: new Date().toISOString()
  };
  store.corrections.push(correction);
  saveDemoStore(store);
  return correction;
}

function demoGetMyCorrections(userId) {
  const store = getDemoStore();
  return store.corrections
    .filter(c => c.user_id === userId)
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

function demoGetPendingCorrections() {
  const store = getDemoStore();
  return store.corrections
    .filter(c => c.status === 'pending')
    .map(c => ({
      ...c,
      user_profiles: store.profiles.find(p => p.id === c.user_id) || { full_name: 'Desconocido', email: '' }
    }))
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

function demoReviewCorrection(correctionId, status, reviewerId) {
  const store = getDemoStore();
  const idx = store.corrections.findIndex(c => c.id === correctionId);
  if (idx === -1) throw new Error('Corrección no encontrada');
  store.corrections[idx].status = status;
  store.corrections[idx].reviewed_by = reviewerId;
  store.corrections[idx].reviewed_at = new Date().toISOString();

  if (status === 'approved') {
    const corr = store.corrections[idx];
    const event = {
      id: 'te-corr-' + Date.now(),
      user_id: corr.user_id,
      event_type: corr.requested_event_type,
      server_timestamp: corr.requested_timestamp,
      is_system_generated: false,
      created_by: reviewerId,
    };
    store.timeEvents.push(event);
    store.auditLogs.push({
      id: 'al-' + Date.now(),
      action: 'Corrección aprobada',
      table_name: 'time_events',
      record_id: event.id,
      user_id: reviewerId,
      old_data: null,
      new_data: { correction_id: correctionId, event },
      created_at: new Date().toISOString()
    });
  }

  saveDemoStore(store);
  return store.corrections[idx];
}

function demoGetAllUsers() {
  return getDemoStore().profiles;
}

function demoUpdateRole(userId, newRole) {
  const store = getDemoStore();
  const idx = store.profiles.findIndex(p => p.id === userId);
  if (idx === -1) throw new Error('Usuario no encontrado');
  const oldRole = store.profiles[idx].role;
  store.profiles[idx].role = newRole;
  store.auditLogs.push({
    id: 'al-' + Date.now(),
    action: 'Cambio de rol',
    table_name: 'user_profiles',
    record_id: userId,
    user_id: store.currentUser,
    old_data: { role: oldRole },
    new_data: { role: newRole },
    created_at: new Date().toISOString()
  });
  saveDemoStore(store);
  return store.profiles[idx];
}

function demoGetAuditLogs() {
  return getDemoStore().auditLogs.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}
