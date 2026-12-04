const CACHE_NAME = 'eink-reader-offline-v55';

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
  './libs/tesseract.min.js',
  './dicts/en2zh.tsv',
  './dicts/ja2zh.tsv',
  './dicts/zh2en.tsv',
  './dicts/zh2ja.tsv'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      const allAssets = [...CORE_ASSETS, ...OPTIONAL_ASSETS];
      await Promise.all(
        allAssets.map(async (url) => {
          try {
            const res = await fetch(url, { cache: 'no-cache' });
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

  const isHtmlNav =
    event.request.mode === 'navigate' ||
    reqUrl.pathname.endsWith('/') ||
    reqUrl.pathname.endsWith('/index.html');

  // 主頁面採「網路優先、離線備援」，確保 GitHub 更新能即時生效，斷網仍可正常開啟
  if (isHtmlNav) {
    event.respondWith(
      fetch(event.request, { cache: 'no-cache' })
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put('./index.html', clone).catch(() => {});
            });
          }
          return networkResponse;
        })
        .catch(() => caches.match(event.request).then((c) => c || caches.match('./index.html')))
    );
    return;
  }

  // 靜態引擎與資源採「快取優先、網路補齊」
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) return cachedResponse;
      return fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const ctype = (networkResponse.headers.get('content-type') || '').toLowerCase();
            if (!reqUrl.pathname.endsWith('.js') || !ctype.includes('text/html')) {
              const clone = networkResponse.clone();
              caches.open(CACHE_NAME).then((cache) => {
                cache.put(event.request, clone).catch(() => {});
              });
            }
          }
          return networkResponse;
        })
        .catch(() => new Response('', { status: 404, statusText: 'Not Found' }));
    })
  );
});