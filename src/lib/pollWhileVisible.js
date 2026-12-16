/**
 * Runs `load` every `ms` while the tab is visible, and straight away when it is shown again (hidden tabs don't
 * poll). With `focus`, also when the window gets focus. Returns the cleanup function.
 */
export function pollWhileVisible(load, ms, { focus = false } = {}) {
  const timer = setInterval(() => { if (document.visibilityState === 'visible') load(); }, ms);
  let last = 0;
  const onShow = () => {
    if (document.visibilityState !== 'visible' || Date.now() - last < 1000) return; // focus + visibilitychange fire together
    last = Date.now();
    load();
  };
  document.addEventListener('visibilitychange', onShow);
  if (focus) window.addEventListener('focus', onShow);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onShow);
    window.removeEventListener('focus', onShow);
  };
}
