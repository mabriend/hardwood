// The interface works offline; data is never served from this cache,
// so that an old score is never shown as current.
const CACHE = 'hardwood-v7';
const SHELL = ['./', './style.css', './theme.js', './app.js', './lib.js', './charts.js', './views/scores.js', './views/game.js', './views/standings.js',
  './views/stats.js', './views/teams.js', './views/player.js', './views/news.js', './views/bracket.js', './views/five.js', './views/mvp.js', './data/api.js', './data/espn.js', './data/transform.js', './data/bracket.js', './data/five.js', './data/highlights.js', './fonts/archivo.woff2', './icons/icon.svg', './manifest.webmanifest'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((ks) => Promise.all(ks.filter((k) => k.startsWith('hardwood-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Always revalidate, so that a new release never mixes old and new files.
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((res) => {
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))); }
    return res;
  }).catch(async () => (await caches.match(e.request)) || Response.error()));
});
