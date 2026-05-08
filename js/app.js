/**
 * App – Main entry point. Wires auth, routing, and all modules.
 */
import { getState, updateState, resetState } from './store.js';
import { signIn, signUp, signOut, getCurrentUser, getUserProfile } from './supabaseWrapper.js';
import { initRouter, navigateTo } from './router.js';
import { showToast, initModal, $ } from './ui.js';
import { initClock, refreshTodayData, destroyClock } from './clock.js';
import { initHistory } from './history.js';
import { initReports, loadWeeklyChart } from './reports.js';
import { initCorrections } from './corrections.js';
import { initAdmin, loadAdminData } from './admin.js';

/* ─────────── Screen Management ─────────── */

function showScreen(screenId) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById(screenId)?.classList.add('active');
}

/* ─────────── Auth Handlers ─────────── */

function initAuth() {
  const loginForm = $('#login-form');
  const registerForm = $('#register-form');
  const authError = $('#auth-error');

  /* Tab switching */
  document.querySelectorAll('.auth-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');
      authError?.classList.add('hidden');

      if (tab.dataset.tab === 'login') {
        loginForm?.classList.remove('hidden');
        registerForm?.classList.add('hidden');
      } else {
        loginForm?.classList.add('hidden');
        registerForm?.classList.remove('hidden');
      }
    });
  });

  /* Login */
  loginForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = $('#login-email').value.trim();
    const password = $('#login-password').value;

    try {
      const data = await signIn(email, password);
      await initSession(data.user);
    } catch (error) {
      showAuthError(error.message);
    }
  });

  /* Register */
  registerForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = $('#register-name').value.trim();
    const email = $('#register-email').value.trim();
    const password = $('#register-password').value;

    try {
      const data = await signUp(email, password, name);
      await initSession(data.user);
    } catch (error) {
      showAuthError(error.message);
    }
  });

  /* Logout */
  $('#btn-logout')?.addEventListener('click', async () => {
    await signOut();
    destroyClock();
    resetState();
    showScreen('auth-screen');
    showToast('Sesión cerrada', 'info');
  });
}

function showAuthError(message) {
  const authError = $('#auth-error');
  if (!authError) return;
  authError.textContent = message;
  authError.classList.remove('hidden');
}

/* ─────────── Session Init ─────────── */

async function initSession(user) {
  if (!user) return;

  try {
    const profile = await getUserProfile(user.id);
    updateState({
      user,
      profile,
      isAuthenticated: true,
    });

    /* Update UI with user info */
    const nameEl = $('#user-name');
    const roleEl = $('#user-role');
    const avatarEl = $('#user-avatar');
    if (nameEl) nameEl.textContent = profile?.full_name || user.email;
    if (roleEl) roleEl.textContent = getRoleLabel(profile?.role);
    if (avatarEl) avatarEl.textContent = getInitials(profile?.full_name || user.email);

    /* Show/hide admin nav */
    const adminItems = document.querySelectorAll('.admin-only');
    const isAdminOrManager = profile?.role === 'admin' || profile?.role === 'manager';
    adminItems.forEach(item => item.classList.toggle('hidden', !isAdminOrManager));

    showScreen('app-shell');

    /* Load initial data */
    await refreshTodayData();
    loadWeeklyChart();

    if (isAdminOrManager) {
      loadAdminData();
    }

    showToast(`¡Bienvenido, ${profile?.full_name || 'Usuario'}!`, 'success');
  } catch (error) {
    showToast('Error al iniciar sesión', 'error');
    console.error('[App] initSession error:', error);
  }
}

function getRoleLabel(role) {
  const labels = { employee: 'Empleado', manager: 'Manager', admin: 'Administrador' };
  return labels[role] || 'Empleado';
}

function getInitials(name) {
  if (!name) return '??';
  return name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
}

/* ─────────── Mobile Sidebar ─────────── */

function initMobileSidebar() {
  const sidebar = $('#sidebar');
  const overlay = $('#sidebar-overlay');
  const toggle = $('#btn-menu-toggle');

  toggle?.addEventListener('click', () => {
    sidebar?.classList.toggle('open');
    overlay?.classList.toggle('active');
  });

  overlay?.addEventListener('click', () => {
    sidebar?.classList.remove('open');
    overlay?.classList.remove('active');
  });
}

/* ─────────── Boot ─────────── */

async function boot() {
  /* Init all modules */
  initAuth();
  initRouter();
  initModal();
  initClock();
  initHistory();
  initReports();
  initCorrections();
  initAdmin();
  initMobileSidebar();

  /* Check for existing session */
  try {
    const user = await getCurrentUser();
    if (user) {
      await initSession(user);
    } else {
      showScreen('auth-screen');
    }
  } catch (error) {
    showScreen('auth-screen');
  }
}

/* Launch when DOM is ready */
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
