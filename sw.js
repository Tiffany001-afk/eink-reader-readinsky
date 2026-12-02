const CACHE_NAME = 'eink-reader-offline-v50';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './libs/jszip.min.js',
  './libs/epub.min.js'
];

const OPTIONAL_ASSETS = [
  './bookmark_2.png',
  './libs/opencc.min.js',
  './libs/pdf.min.js',
  './libs/pdf.worker.min.js',
  './libs/tesseract.min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      const allAssets = [...CORE_ASSETS, ...OPTIONAL_ASSETS];
      await Promise.all(
        allAssets.map(async (url) => {
          try {
            const res = await fetch(url);
            const ctype = (res.headers.get('content-type') || '').toLowerCase();
            if (res.ok && (!url.endsWith('.js') || !ctype.includes('text/html'))) {
              await cache.put(url, res);
            }
          } catch (e) {}
        })
      );
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const reqUrl = new URL(event.request.url);
  if (reqUrl.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) return cachedResponse;
      return fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, clone).catch(() => {});
            });
          }
          return networkResponse;
        })
        .catch(() => {
          if (event.request.mode === 'navigate') {
            return caches.match('./index.html');
          }
          return new Response('', { status: 404, statusText: 'Not Found' });
        });
    })
  );
});