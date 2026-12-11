// Keep the screen on while umpiring (Screen Wake Lock API, where supported).
let lock = null;

export async function keepAwake() {
  keepAwake.wanted = true;
  try {
    if ('wakeLock' in navigator && !lock) {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => { lock = null; });
    }
  } catch { /* battery saver or unsupported: ignore */ }
}

export async function allowSleep() {
  keepAwake.wanted = false;
  try { await lock?.release(); } catch { /* ignore */ }
  lock = null;
}

// The lock is dropped when the tab is hidden; take it again on return.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && lock === null && keepAwake.wanted) keepAwake();
});
