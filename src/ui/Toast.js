const ROOT_ID = 'toast-root';
const TOAST_LIFETIME_MS = 2500; // must stay in sync with the CSS toast-out animation delay+duration

/**
 * Fire-and-forget glass toast notification (e.g. "COMING SOON" cabinets).
 * @param {string} message
 * @param {'info'|'success'|'warn'} [tone]
 */
export function showToast(message, tone = 'info') {
  const root = document.getElementById(ROOT_ID);
  if (!root) return;

  const toneColor = { info: '#d9a441', success: '#8fae5c', warn: '#d9503c' }[tone] || '#d9a441';

  const el = document.createElement('div');
  el.className = 'toast glass';
  el.style.borderLeft = `3px solid ${toneColor}`;
  el.textContent = message;

  root.appendChild(el);
  setTimeout(() => el.remove(), TOAST_LIFETIME_MS);
}
