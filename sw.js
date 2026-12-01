// Cache hors connexion. Changez le numero de version a chaque mise a jour des fichiers.
const V = 'cg-v3';
const LOCAL = ['./', 'index.html', 'style.css', 'app.js', 'excel.js', 'manifest.json', 'cleargas.jpg', 'francesse.jpg'];
const JSZIP = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(V).then(async (c) => {
    await Promise.all(LOCAL.map((u) => c.add(u).catch(() => {})));
    await c.add(new Request(JSZIP, { mode: 'no-cors' })).catch(() => {});
  }));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then((r) => {
    if (r && (r.ok || r.type === 'opaque')) { const copy = r.clone(); caches.open(V).then((c) => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match('index.html'))));
});
