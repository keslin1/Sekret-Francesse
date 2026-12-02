// Service worker Clear Gas : fonctionnement hors connexion.
// Les fichiers de l'application sont servis depuis le cache (rapide, même avec une mauvaise connexion)
// et mis à jour en arrière-plan : une nouvelle version apparaît à l'ouverture suivante.
const V = 'cg-v9';
const LOCAL = ['./', 'index.html', 'style.css', 'app.js', 'excel.js', 'manifest.json', 'cleargas.jpg', 'francesse.jpg'];
const JSZIP = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(V);
    await Promise.all(LOCAL.map((u) => c.add(u).catch(() => {})));
    await c.add(new Request(JSZIP, { mode: 'no-cors' })).catch(() => {});
  })());
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const ks = await caches.keys();
    await Promise.all(ks.filter((k) => k.startsWith('cg-') && k !== V).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  e.respondWith((async () => {
    const cache = await caches.open(V);
    const hit = await cache.match(req, { ignoreSearch: url.origin === self.location.origin });
    const reseau = fetch(req).then((r) => {
      if (r && (r.ok || r.type === 'opaque')) cache.put(req, r.clone()).catch(() => {});
      return r;
    });
    if (hit) { e.waitUntil(reseau.catch(() => {})); return hit; }
    try {
      return await reseau;
    } catch (err) {
      if (req.mode === 'navigate') {
        const page = (await cache.match('index.html')) || (await cache.match('./'));
        if (page) return page;
      }
      return Response.error();
    }
  })());
});
