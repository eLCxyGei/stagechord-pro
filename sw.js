const CACHE_NAME = 'stagechord-chartbuilder-v5';
const APP_SHELL = ['./', './index.html', './manifest.json'];

// 1. Install: Pre-cache the core StageChord app shell for instant offline launch
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

// 2. Activate: Clean up older cached versions (v1-v4) immediately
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

// 3. Fetch: Smart caching for StageChord & Master Song Database
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const requestUrl = new URL(event.request.url);

  // Never cache GitHub API calls (used when publishing from Music Director device)
  if (requestUrl.hostname === 'api.github.com') {
    return;
  }

  // Network-First for library.json so tablets always pull the latest Master songs when online
  if (requestUrl.pathname.endsWith('/library.json')) {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              // Store under clean URL without ?t= timestamp to prevent cache bloat
              cache.put('./library.json', clone);
            });
          }
          return networkResponse;
        })
        .catch(() => caches.match('./library.json'))
    );
    return;
  }

  // Stale-While-Revalidate for App Shell, Fonts, and CDN libraries (0ms stage boot)
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      const fetchPromise = fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => {
              cache.put(event.request, responseClone);
            });
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || fetchPromise;
    })
  );
});
