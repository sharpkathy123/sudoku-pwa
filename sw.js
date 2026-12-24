// sw.js
// Offline support with "always the latest version when online" (REQ-ONLINE-12).
//
// Strategy: network-first, falling back to the cache only when offline.
// Every network fetch uses cache: 'no-store' so the browser's own HTTP cache
// cannot hand back a stale file. GitHub Pages sends Cache-Control: max-age=600,
// so without this a reload can show the previous version for up to 10 minutes.
// No version number needs bumping for content changes: every online load
// refreshes the cache. Change CACHE_NAME only if the caching strategy changes.
const CACHE_NAME = 'sudoku-pwa-auto';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './src/schemas.js',
  './src/engine.js',
  './src/expert-bank.js',
  './src/state.js',
  './src/app.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        ASSETS.map((url) =>
          fetch(url, { cache: 'no-store' })
            .then((res) => (res.ok ? cache.put(url, res) : undefined))
            .catch(() => undefined)
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(
    fetch(request, { cache: 'no-store' })
      .then((networkResponse) => {
        if (networkResponse.ok) {
          const copy = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return networkResponse;
      })
      .catch(() =>
        caches.match(request, { ignoreSearch: true }).then(
          (cached) => cached || (request.mode === 'navigate' ? caches.match('./index.html') : undefined)
        )
      )
  );
});
