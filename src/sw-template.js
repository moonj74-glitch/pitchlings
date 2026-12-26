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

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('pitchlings-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

const saved = (req) => caches.match('./', { ignoreSearch: true }).then((r) => r || caches.match(req, { ignoreSearch: true }));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((res) => {
        return res.status >= 500 ? saved(req).then((r) => r || res) : res;
      }, () => saved(req)),
    );
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req)));
});
