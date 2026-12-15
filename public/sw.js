/**
 * Gurukulam Service Worker (PWA)
 * Enables standalone offline installation on Android, iOS, Windows, Linux, and macOS.
 * Uses Network-First for HTML/RSC navigations so new deployments never serve stale chunks.
 */

const CACHE_NAME = 'gurukulam-pwa-v5';
const AUDIT_BUNDLE_RE =
  /\/prosody-audits\.json$|\/grammar-audits\.json$|\/search-index\/.*\.json$|\/panini-data\/manifest\.json$|\/panini-knowledge-extended\.json$/;
const CORE_ASSETS = [
  './',
  './manifest.webmanifest',
  './favicon.ico',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        cache.addAll(CORE_ASSETS).catch((err) => {
          console.warn('PWA initial cache warning:', err);
        })
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.map((key) => (key !== CACHE_NAME ? caches.delete(key) : undefined)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (!url.protocol.startsWith('http')) return;

  // Skip cross-origin requests (e.g. Google Fonts)
  if (url.origin !== self.location.origin) return;

  const isAuditBundle = AUDIT_BUNDLE_RE.test(url.pathname);
  const isNavigation =
    event.request.mode === 'navigate' ||
    url.pathname.endsWith('.html') ||
    url.pathname.endsWith('.txt') ||
    url.pathname.endsWith('/');

  if (isNavigation || isAuditBundle) {
    // Network-First for pages/RSC payloads & Shodhan audit JSON bundles so updates never serve stale data
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return networkResponse;
        })
        .catch(() =>
          caches
            .match(event.request)
            .then((cached) => cached || (isNavigation ? caches.match('./') : Response.error()))
        )
    );
    return;
  }

  // Cache-First for immutable hashed assets, images, fonts, PDFs, audio
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) return cachedResponse;

      return fetch(event.request).then((networkResponse) => {
        // Never cache 4xx/5xx or opaque/partial 206 responses
        if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
          const clone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return networkResponse;
      });
    })
  );
});
