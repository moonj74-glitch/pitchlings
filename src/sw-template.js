// Pitchlings offline worker (generated at build time from src/sw-template.js).
// - Installs every file the game needs, so it plays with no connection.
// - The page itself is fetched fresh when online (so a new version is seen),
//   and comes from the cache when offline or when the server answers with an
//   error of its own (500 and up). The kept page is only ever the one that was
//   installed together with its own files, never a newer page on its own.
// - Built files have content hashes in their names, so they are served from
//   the cache first.
// - A new version waits until every Pitchlings tab is closed before taking
//   over, so a running game never loses a file it still needs.
// - Nothing about the player is stored here: progress stays in localStorage,
//   and nothing is sent anywhere.
const CACHE = 'pitchlings-__VERSION__';
const FILES = __FILES__;
const integrity = /* build integrity */ {};
const scope = self.registration?.scope ?? self.location.origin + '/';
const prefix = 'pitchlings-' + encodeURIComponent(scope) + ':';
const owned = prefix + CACHE;
const match = req => caches.match(req, { cacheName: owned, ignoreSearch: true });

self.addEventListener('install', (e) => {
  // A successful HTTP response can still belong to a different deployment.
  // addAll rejects the whole batch on an integrity mismatch.
  const requests = FILES.map(path => self.Request && integrity[path]
    ? new self.Request(new URL(path, scope), { integrity: integrity[path] }) : path);
  e.waitUntil(caches.open(owned).then((c) => c.addAll(requests)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith(prefix) && k !== owned).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const saved = async req => {
  try { return await match('./') || await match(req); } catch { return undefined; }
};

// The page can distinguish registration from a complete, controlled install.
self.addEventListener('message', e => {
  if (e.data !== 'offline-ready' || !e.ports?.[0]) return;
  e.waitUntil(Promise.all(FILES.map(match)).then(files => e.ports[0].postMessage(files.every(Boolean)),
    () => e.ports[0].postMessage(false)));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(scope)) return;
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(async (res) => {
        // Do not combine another release's page with this worker's files.
        // Registration can still update in the background on the kept page.
        const entry = FILES.find(path => path.startsWith('./assets/index-') && path.endsWith('.js'));
        if (res.ok && entry && !(await res.clone().text()).includes('src="' + entry + '"')) {
          return await saved(req) || res;
        }
        return res.status >= 500 ? saved(req).then((r) => r || res) : res;
      }, async () => await saved(req) || new Response(null, { status: 503, headers: { 'Retry-After': '60' } })),
    );
    return;
  }
  e.respondWith(match(req).then((hit) => hit || fetch(req)));
});
