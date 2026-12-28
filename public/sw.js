// Interface disponible hors ligne ; les données ne sont jamais servies depuis ce cache,
// pour ne pas présenter un ancien score comme actuel.
const CACHE = 'parquet-v2';
const SHELL = ['/', '/style.css', '/theme.js', '/app.js', '/lib.js', '/charts.js', '/views/scores.js', '/views/game.js', '/views/standings.js',
  '/views/stats.js', '/views/teams.js', '/views/player.js', '/views/news.js', '/fonts/archivo.woff2', '/icons/icon.svg', '/manifest.webmanifest'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))); }
    return res;
  }).catch(async () => (await caches.match(e.request)) || Response.error()));
});
