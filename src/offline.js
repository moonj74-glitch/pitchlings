// Install to the home screen and play offline: register the offline worker
// (dist/sw.js, written at build time). Only on secure pages of a built game —
// never in the dev server, where files change all the time.
export async function registerOffline({ isBuilt = !import.meta.env?.DEV } = {}) {
  if (!isBuilt || !('serviceWorker' in navigator) || !window.isSecureContext) return false;
  const sw = navigator.serviceWorker;
  let timer, port, onControl;
  let expired = false;
  const check = async () => {
    const registration = await sw.register('./sw.js', { scope: './' });
    await sw.ready;
    if (expired) return false;
    if (!sw.controller) await new Promise(resolve => {
      onControl = resolve;
      sw.addEventListener('controllerchange', onControl, { once: true });
    });
    const worker = sw.controller;
    if (expired || !worker || worker !== registration.active) return false;
    const channel = new MessageChannel();
    port = channel.port1;
    return new Promise(resolve => {
      port.onmessage = e => resolve(e.data === true && sw.controller === worker);
      worker.postMessage('offline-ready', [channel.port2]);
    });
  };
  try {
    return await Promise.race([check(), new Promise(resolve => { timer = setTimeout(() => resolve(false), 15000); })]);
  } catch { return false; }
  finally {
    expired = true;
    clearTimeout(timer);
    port?.close();
    if (onControl) sw.removeEventListener('controllerchange', onControl);
  }
}
