/**
 * Router – Client-side page navigation
 */
import { getState, updateState } from './store.js';

const PAGES = ['dashboard', 'history', 'reports', 'corrections', 'admin'];

export function navigateTo(pageName) {
  if (!PAGES.includes(pageName)) return;

  const profile = getState().profile;
  if (pageName === 'admin' && profile?.role !== 'admin' && profile?.role !== 'manager') return;

  /* Update active page in DOM */
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const target = document.getElementById(`page-${pageName}`);
  if (target) {
    target.classList.add('active');
    target.style.animation = 'none';
    target.offsetHeight; // force reflow
    target.style.animation = 'fadeIn 0.35s ease';
  }

  /* Update active nav item */
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  const navItem = document.querySelector(`.nav-item[data-page="${pageName}"]`);
  if (navItem) navItem.classList.add('active');

  /* Close mobile sidebar */
  document.getElementById('sidebar')?.classList.remove('open');
  document.getElementById('sidebar-overlay')?.classList.remove('active');

  updateState({ currentPage: pageName });

  /* Dispatch custom event so page modules can react */
  window.dispatchEvent(new CustomEvent('pagechange', { detail: { page: pageName } }));
}

export function initRouter() {
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', (event) => {
      event.preventDefault();
      const page = item.dataset.page;
      if (page) navigateTo(page);
    });
  });
}
