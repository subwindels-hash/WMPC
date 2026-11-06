// Session 5 — PWA service worker (Step 48).
// Minimal app-shell + offline-fallback caching. Network-first for navigations
// (so users get fresh content when online, the offline page when not),
// stale-while-revalidate for static GETs. The full CDN/offline-first strategy
// (Step 189 Edge/Offline platform) extends this — it does not replace it.

// v2: v1 cached API responses too. A dashboard list read straight after a save
// was served from cache, so a committed write looked unsaved until a reload.
// Bumping the name deletes the old cache (and its API entries) on activation.
//
// v3: stale-while-revalidate returned an OLD stylesheet for a NEW document. The
// homepage category row referenced Tailwind track utilities the cached sheet
// did not define, so the grid fell back to one column and the catalog stacked
// above the slider instead of sitting beside it. The row now carries an inline
// track (see MarketplaceHero) so it cannot drift; bumping the cache also evicts
// every asset cached under v2 so existing clients pick up the current sheet.
const CACHE = 'wmpc-shell-v3';
const OFFLINE_URL = '/offline';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll([OFFLINE_URL, '/store'])).catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

// Only static assets are cacheable. Everything else (API calls, uploads,
// documents) goes straight to the network.
const STATIC_DESTINATIONS = ['style', 'script', 'image', 'font'];

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // API traffic must never be cached. Responses are user- and tenant-scoped and
  // many change minute to minute (feature flags, orders, balances); serving a
  // stale copy is a correctness bug, not an optimisation.
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return;

  // Network-first for page navigations with offline fallback.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => undefined);
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match(OFFLINE_URL)))
    );
    return;
  }

  // Stale-while-revalidate for same-origin static assets only. HTML, JSON and
  // any other dynamic document stays network-only.
  const isStaticAsset =
    url.pathname.startsWith('/_next/static/') || STATIC_DESTINATIONS.includes(req.destination);
  if (!isStaticAsset) return;

  event.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req)
        .then((res) => {
          // Never persist a failed or opaque error response over a good asset.
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => undefined);
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
