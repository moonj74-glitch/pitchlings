// Install to the home screen and play offline: register the offline worker
// (dist/sw.js, written at build time). Only on secure pages of a built game —
// never in the dev server, where files change all the time.
export function registerOffline({ isBuilt = !import.meta.env?.DEV } = {}) {
  if (!isBuilt || !('serviceWorker' in navigator) || !window.isSecureContext) return Promise.resolve(false);
  return navigator.serviceWorker.register('./sw.js', { scope: './' }).then(() => true).catch(() => false);
}
