/* Funzionamento senza rete: l'app resta utilizzabile anche offline. */
const CACHE = 'gd-v3';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'js/engine.js', 'js/ods.js', 'js/store.js', 'js/charts.js', 'js/ui-core.js', 'js/ui-cassa.js', 'js/ui-stat.js', 'js/ui-gestione.js', 'vendor/xlsx.mini.min.js', 'icons/icon-192.png', 'icons/apple-touch-icon.png', 'icons/logo-mark.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  // rete prima (per avere sempre l'ultima versione), cache se offline
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok && (new URL(e.request.url).origin === location.origin || e.request.url.includes('fonts.'))) { const cp = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, cp)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((m) => m || caches.match('index.html'))));
});
