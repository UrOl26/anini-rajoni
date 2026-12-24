// Lets the translator open without internet (translating itself needs it).
// Network first, so a new version is used right away; the last copy is the fallback.
const CACHE = 'prevajalnik-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const { request } = e;
  // Only the app's own files; calls to the Claude API are never touched or cached.
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await fetch(request);
        if (res.ok) e.waitUntil(cache.put(request, res.clone()));
        return res;
      } catch (err) {
        const hit = await cache.match(request, { ignoreSearch: true });
        if (hit) return hit;
        throw err;
      }
    })(),
  );
});
