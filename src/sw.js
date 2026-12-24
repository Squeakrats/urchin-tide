// Service worker. The build prepends VERSION and FILES (every file in dist/).
// Page: network first, so online players always get the latest build;
// cached copy when offline. Hashed assets: cache first, since their names
// change whenever their contents do.
/* global VERSION, FILES */

const CACHE = `urchin-tide-${VERSION}`;
const scope = self.registration.scope;
const INDEX = new URL('./index.html', scope).href;
const NETWORK_TIMEOUT_MS = 4000;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES.map((f) => new Request(new URL(f, scope), { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('urchin-tide-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(scope)) return;

  if (req.mode === 'navigate') {
    event.respondWith(networkFirst(req, INDEX));
  } else if (new URL(req.url).pathname.includes('/assets/')) {
    event.respondWith(cacheFirst(req));
  } else {
    event.respondWith(networkFirst(req, req.url));
  }
});

async function networkFirst(req, cacheKey) {
  const cache = await caches.open(CACHE);
  try {
    // no-cache: revalidate with the server instead of trusting the HTTP cache.
    const res = await withTimeout(fetch(req, { cache: 'no-cache' }), NETWORK_TIMEOUT_MS);
    if (res.ok) cache.put(cacheKey, res.clone());
    return res;
  } catch {
    const hit = await cache.match(cacheKey, { ignoreSearch: true });
    if (hit) return hit;
    return Response.error();
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e)),
    );
  });
}
