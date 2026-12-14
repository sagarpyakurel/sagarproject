/* Extreme Boost Racing service worker: caches the game shell so the installed
   (home-screen) copy opens instantly and single-player works offline.
   Bump CACHE_VERSION whenever game assets change materially, otherwise returning
   players may keep an older shell until the cache name changes. */
const CACHE_VERSION = 'ebr-pwa-v65'; // bumped for the unified page design (one card language, gradient headings, consistent button rows)
const PRECACHE = [
  './',
  './index.html',
  './style.css',
  './game.js',
  './multiplayer.js',
  './vendor/three.min.js',
  './vendor/peerjs.min.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './images/worlds/countryside.jpg',
  './images/worlds/forest.jpg',
  './images/worlds/desert.jpg',
  './images/worlds/mountain.jpg',
  './images/worlds/snow.jpg',
  './images/worlds/tropical.jpg',
  './images/worlds/sunset-city.jpg',
  './images/worlds/neon-night.jpg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // analytics/CDN/PeerJS signalling: always live network

  if (request.mode === 'navigate') {
    // Page loads: fresh HTML when online (deploys land immediately), cache offline.
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put('./index.html', copy));
          return response;
        })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Code assets: NETWORK FIRST (fall back to cache offline). Cache-first here once trapped an installed copy on a
  // broken shell for multiple reloads (dead LET'S RACE) - code must always update immediately; images stay cache-first.
  if (/\/(game|multiplayer)\.js$/.test(url.pathname) || url.pathname.endsWith('style.css')) {
    event.respondWith(
      fetch(request).then((response) => {
        const copy = response.clone();
        caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
        return response;
      }).catch(() => caches.match(request))
    );
    return;
  }
  // Static assets: cache first (the shell is versioned), then network + backfill.
  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request).then((response) => {
      const copy = response.clone();
      caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
      return response;
    }))
  );
});
