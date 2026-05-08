/**
 * Store – Centralized application state (immutable by convention)
 * 
 * Single source of truth. All state changes go through `updateState`.
 * Subscribers are notified on every change.
 */

const initialState = {
  user: null,
  profile: null,
  isAuthenticated: false,
  currentPage: 'dashboard',
  todayEvents: [],
  clockState: 'idle', // idle | working | paused | finished
  timerStartedAt: null,
  timerPausedAccumulated: 0,
};

let state = { ...initialState };
const subscribers = new Set();

export function getState() {
  return Object.freeze({ ...state });
}

export function updateState(partial) {
  state = { ...state, ...partial };
  notifySubscribers();
}

export function resetState() {
  state = { ...initialState };
  notifySubscribers();
}

export function subscribe(callback) {
  subscribers.add(callback);
  return () => subscribers.delete(callback);
}

function notifySubscribers() {
  const frozen = getState();
  subscribers.forEach(fn => fn(frozen));
}
