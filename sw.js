/* TM HUB service worker: app shell + OpenStreetMap tile cache. */
const SHELL_CACHE = 'tmhub-shell-v30';
const TILE_CACHE = 'tmlink-tiles-v1';

const SHELL = [
  './',
  './index.html',
  './privacy.html',
  './css/app.css',
  './js/i18n.js?v=30',
  './js/app.js?v=30',
  './manifest.webmanifest',
  './vendor/leaflet/leaflet.js',
  './vendor/leaflet/leaflet.css',
  './vendor/leaflet/images/marker-icon.png',
  './vendor/leaflet/images/marker-icon-2x.png',
  './vendor/leaflet/images/marker-shadow.png',
  './icons/icon-1024.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/icon-192.png',
  './icons/icon-180.png',
  './icons/icon-167.png',
  './icons/icon-152.png',
  './icons/icon-120.png',
  './icons/logo-mark.svg',
  './icons/favicon-32.png'
];

const OFFLINE_TILE = `
<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256">
  <rect width="256" height="256" fill="#08130f"/>
  <path d="M0 64h256M0 128h256M0 192h256M64 0v256M128 0v256M192 0v256" stroke="#123326" stroke-width="1"/>
  <circle cx="128" cy="128" r="7" fill="#10b981" opacity=".45"/>
</svg>`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys
        .filter((key) => key !== SHELL_CACHE && key !== TILE_CACHE)
        .map((key) => caches.delete(key))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  if (request.headers.has('range')) return;
  if (request.destination === 'audio' || request.destination === 'video') return;

  const url = new URL(request.url);

  // Never let the service worker intercept its own update request.
  if (url.origin === self.location.origin && url.pathname.endsWith('/sw.js')) return;

  // Same-origin tile proxy: cache tiles so the map works offline.
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/tiles/')) {
    event.respondWith(cacheFirstTile(request));
    return;
  }

  // API responses are live data: let the browser handle them directly.
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
    return;
  }

  if (url.origin === self.location.origin) {
    event.respondWith(networkFirstAsset(request));
  }
});

function isCacheable(response) {
  if (!response || !response.ok) return false;
  const cacheControl = response.headers.get('cache-control') || '';
  return !/no-store/i.test(cacheControl);
}

async function cacheFirstTile(request) {
  const cache = await caches.open(TILE_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (isCacheable(response)) {
      cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    return new Response(OFFLINE_TILE, {
      headers: { 'Content-Type': 'image/svg+xml' }
    });
  }
}

async function networkFirst(request) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const response = await fetch(request);
    if (isCacheable(response)) {
      cache.put(request, response.clone());
    }
    if (response.ok) return response;

    // If a proxy or network error returns 5xx, keep the cached app usable.
    return (await cache.match(request)) ||
      (await cache.match(request, { ignoreSearch: true })) ||
      (await cache.match('./index.html')) ||
      response;
  } catch (error) {
    return (await cache.match(request)) ||
      (await cache.match(request, { ignoreSearch: true })) ||
      (await cache.match('./index.html')) ||
      new Response('TM HUB is offline.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  }
}

async function networkFirstAsset(request) {
  const cache = await caches.open(SHELL_CACHE);
  const matchCache = async () =>
    (await cache.match(request)) ||
    (await cache.match(request, { ignoreSearch: true })) ||
    null;

  try {
    const response = await fetch(request);
    // A proxy or dead server can answer 5xx even when the device is "online".
    // Treat that like an offline failure so the cached shell still boots.
    if (response.status >= 500) return (await matchCache()) || response;
    if (isCacheable(response) && response.type === 'basic') {
      cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    return (await matchCache()) || new Response('Offline', { status: 503 });
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(SHELL_CACHE);
  const cached = (await cache.match(request)) ||
    (await cache.match(request, { ignoreSearch: true }));
  const network = fetch(request).then((response) => {
    if (isCacheable(response) && response.type === 'basic') cache.put(request, response.clone());
    return response;
  }).catch(() => null);

  return cached || (await network) || new Response('Offline', { status: 503 });
}
