const CACHE_NAME = 'kikes-huevo-cauca-pwa-v17';
const STATIC_ASSETS = [
  './',
  './index.html',
  './style.css',
  './sqlite-store.js',
  './app.js',
  './manifest.json',
  './egg.svg',
  './Kikes_image_1.png',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './favicon.png',
  './favicon.ico',
  './lib/sql-wasm.js',
  './lib/sql-wasm.wasm',
  './lib/chart.umd.min.js',
  './lib/xlsx.full.min.js',
  './lib/mqtt.min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((c) =>
      Promise.all(STATIC_ASSETS.map((url) => c.add(new Request(url, { cache: 'no-cache' }))))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.url.includes('googleapis.com') || event.request.url.includes('google.com')) return;
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  const fetchReq = url.origin === self.location.origin
    ? new Request(event.request, { cache: 'no-cache' })
    : event.request;

  event.respondWith(
    fetch(fetchReq)
      .then((res) => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(event.request, { ignoreSearch: true }).then((c) => c || (event.request.mode === 'navigate' ? caches.match('./index.html') : undefined)))
  );
});
