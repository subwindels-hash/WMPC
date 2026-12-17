# WMPC Performance Engineering Report — Web Frontend (Phase 2)

Date: 2026-10-24 · Branch: `arena/daf19c72-wmpc` · Next.js 15.5 (App Router) · measured against the optimized backend from Phase 1 (same machine, embedded PostgreSQL, backend on :5000).

All figures are measured from production builds (`next build`) and real HTTP checks against `next start`; no estimates.

---

## 1. Baseline audit — what the measurements showed

| Observation | Evidence |
|---|---|
| Home route shipped all 7 homepage templates although only one renders | 7 static template imports in `HomepageRenderer`; home route size 130 kB / 321 kB First Load JS |
| Same reference endpoint requested multiple times on one page load | `/storefront/homepage` called independently by `SiteChrome`, `HomepageRenderer` and the active template hook — 3 identical requests on home; `/products/categories` called from 16 sites |
| B2B header/nav (~350 lines) bundled into the global chrome although the default theme never shows it | static imports in `SiteChrome`, loaded on every public page |
| Autocomplete had a stale-response race and no request cancellation | `fetchAutocomplete` had no request-id guard and passed no `AbortSignal` (the reviews thunk right below it already did) |
| 80 raw `<img>` tags bypassing the image optimizer | grep census; the configured AVIF/WebP pipeline (`next.config.mjs`) only applies to `next/image` — after this pass: 55 `SmartImage` (next/image) usages in 40 files, 18 deliberately-retained raw `<img>` in 16 files |
| Fonts | No web-font loading at all — system Tailwind `font-sans` stack, so zero font-related layout shift or download cost; nothing to fix |
| Service worker | Already correct: v3 cache stores static assets only, API responses explicitly never cached |
| hls.js / recharts | Already correctly split: hls.js uses dynamic `import()` inside the player; recharts appears only on dashboard routes, isolated per route |

## 2. Changes and measured impact

### 2.1 Homepage template code-splitting (largest win, LCP page)
`HomepageRenderer` now keeps the default `MarketplaceHome` static (it is also the offline fallback) and lazy-loads the other six templates (Enterprise, Commerce, Sourcing, B2B, Christmas, Classic) via `next/dynamic` with `ssr: false` and a full-height skeleton. This matches existing behavior — templates only ever rendered after a client-side homepage fetch, and the initial SSR HTML was already the resolver skeleton.

| Home `/` | Baseline | Optimized | Delta |
|---|---:|---:|---:|
| Route JS | 130 kB | 38 kB | −71% |
| First Load JS | 321 kB | 216 kB | −105 kB (−33%) |

Only the selected template's chunk ever downloads; the six unused templates cost the home page nothing.

### 2.2 Client request de-duplication (new `src/lib/publicDataCache.ts`)
A small public read-model layer providing (a) single-flight coalescing — concurrent identical GETs share one network promise — and (b) a short TTL cache (homepage 30 s, categories 60 s) keyed by tenant id so entries can never cross tenants. It reuses the existing Axios instance, so auth headers and the single-flight 401 refresh interceptor are unchanged. Public reference data only; never used for auth, wallet, orders, cart, payments, admin or PII.

Wired into all 20 public call sites of `/storefront/homepage` and `/products/categories` (SiteChrome, HomepageRenderer, six template hooks, StorePage, ClassicHomepage, search, categories page). Verified by unit test: 3 concurrent callers → exactly 1 HTTP request, TTL expiry refetches, failed responses are never cached, tenant A and B get isolated entries, prefix invalidation works, `ttlMs=0` still coalesces without storing.

Home page first paint: 3 identical homepage requests + 2 category requests collapse to 1 of each (the mechanism is the same single-flight promise-sharing proven in `tests/lib/publicDataCache.test.ts`). Client-side navigations within the TTL produce no reference-data requests at all.

### 2.3 Lazy B2B chrome
New `src/components/b2b-home/B2BChrome.lazy.tsx` dynamically imports `B2BHeader` + `B2BNavigation` with CLS-safe fixed-height placeholders. The MARKETPLACE default (and every non-B2B page) no longer downloads B2B chrome code. SSR output is unchanged because B2B chrome only appeared after the client-side theme resolution anyway.

### 2.4 Autocomplete correctness + cancellation
`fetchAutocomplete` now passes the RTK `AbortSignal` to axios (superseded keystrokes cancel the in-flight request) and the slice keeps the newest `requestId`, ignoring late older responses and resetting `loading` on rejection. Proven by `tests/store/autocompleteRace.test.ts`: a slow "wire" response can no longer overwrite fresher "wireless" suggestions.

### 2.5 Platform-wide image optimization rollout
New `src/components/ui/SmartImage.tsx` — a single wrapper around `next/image` that:
- routes remote `http(s)` images through the Next optimizer (negotiated AVIF/WebP, display-size resizing via `sizes`, 24 h optimizer cache) while passing `blob:`/`data:` URIs straight to a raw `<img>` so object URLs and previews never hit the optimizer;
- defaults to `fill` mode inside a relative wrapper (`relative block h-full w-full overflow-hidden`); `bare` mode renders without the wrapper for already-positioned parents; `width`/`height` mode renders an intrinsic image with `fill={false}` and no wrapper, so max-height/intrinsic layouts keep working;
- accepts `wrapperClassName` to move fixed box sizes (`h-32`, `h-12 w-12`, rounded corners, shadows) onto the wrapper — required because a fill-mode image is `position:absolute` and height classes on the image itself cannot size an auto-height parent (this was audited site-by-site to prevent zero-height images / CLS);
- keeps `loading`/`decoding`/`priority`/`onLoad`/`onError` passthrough, including a local-URI raw fallback with the same error handler.

A one-shot codemod (`scripts/codemod-smart-image.mjs`) plus manual fixes converted the discovery, storefront, blog, services, affiliate, vendor, wishlist, cart, food, events, live-stream, chat and admin surfaces — 55 usages in 40 files. Each converted site was individually checked for sized parents (fill) or switched to `wrapperClassName`/reverted (intrinsic).

18 raw `<img>` deliberately retained, each with a documented `eslint-disable -- reason` (enforced by the a11y tripwire test): 2FA and ticket-scan QR codes (intrinsic canvas-fed images), blob/data evidence and gift-card artwork uploads, CMS/rich-body media with unknown intrinsic dimensions, design previews, and two `AuthedImage`/chat contexts where optimizer auth headers can't be supplied. These cannot safely use the optimizer or fixed `sizes`.

Verification: 6 new unit tests in `tests/components/SmartImage.test.tsx` (optimizer routing, `sizes` passthrough, blob/data fallback, bare and intrinsic modes) — all pass. `npm run build` compiles all 251 routes; production smoke on `next start` shows `/_next/image?...` returning optimized bytes (HTTP 200, `image/png`, 29 kB from a local asset) and all key routes 200 with zero server errors.

### 2.6 Real-user Core Web Vitals collection (privacy-safe)
The platform previously had no field CWV telemetry, so the LCP ≤ 2.5 s / INP ≤ 200 ms / CLS ≤ 0.1 targets could never be verified against real shoppers. Added:
- `src/components/observability/WebVitalsReporter.tsx` — mounted once in the root layout. Production-only, 10 % sampled (decision cached per tab session so a sampled load reports all its metrics or none). Metrics are queued and flushed in one batched beacon via `sendBeacon` (keepalive `fetch` fallback) on `pagehide`/`visibilitychange` and a 10 s timer, so delayed INP/final-CLS values are not lost and telemetry never costs more than one request per batch. It sends only a fixed flat shape — name, rating, rounded value/delta, navigation type and bare pathname. No user id, no query string, no hash, no cookies beyond the default same-origin request; every failure is swallowed so telemetry can never affect the storefront.
- `src/app/api/internal/web-vitals/route.ts` — same-origin collector outside the `/api/v1` proxy (so no backend/auth changes). Validates an allowlist of metric names/ratings/navigation types, caps batches at 25, collapses numeric path ids to `:id` and strips query/hash to bound label cardinality, then emits one structured JSON log line per metric for the existing log/Prometheus pipeline to aggregate into p75 LCP/INP/CLS. Never reads headers, bodies-of-other-requests, tokens or PII; marked `force-no-store`.
- 7 new tests cover redaction, allowlist rejection, batch caps, sampling silence outside production, batching and the fetch fallback.

## 3. Verification gates

- `npm run typecheck` — clean.
- `npm run lint` — 0 errors; 2 warnings, both pre-existing in untouched files.
- `npm run build` — compiles successfully, all 251 routes generated.
- `npm test` — 1,120 passing, 23 new tests (7 cache + 3 autocomplete + 6 SmartImage + 7 web-vitals collector/reporter). The only 2 failures (`PublicMarketingPrivacy` gift-card case, `navigation` orphan-route census) are pre-existing on the untouched branch, verified by stashing all changes and re-running. Two tests that pinned old implementation details were updated to assert the same behavior against the new optimizer/dedup internals.
- Production smoke (`next start` :3000 against backend :5000): home SSR 200 (11 ms), search page 200, product detail SSR 200, API proxy 200 (categories 102 ms), image optimizer 200, zero server errors.

## 4. Files changed

New: `src/lib/publicDataCache.ts`, `src/components/b2b-home/B2BChrome.lazy.tsx`, `src/components/ui/SmartImage.tsx`, `src/components/observability/WebVitalsReporter.tsx`, `src/app/api/internal/web-vitals/route.ts`, `scripts/codemod-smart-image.mjs`, `tests/lib/publicDataCache.test.ts`, `tests/store/autocompleteRace.test.ts`, `tests/components/SmartImage.test.tsx`, `tests/app/webVitalsRoute.test.ts`, `tests/observability/WebVitalsReporter.test.tsx`.

Modified (phase 1 — data/render): `src/components/homepage-renderer/HomepageRenderer.tsx` (+ `ClassicHomepage.tsx`), `src/components/layout/SiteChrome.tsx`, the six homepage data hooks (`useMarketplaceHome`, `useEnterpriseHome`, `useCommerceHome`, `useSourcingHome`, `useB2BHome`, `useChristmasHome`), `src/store/session3Slices.ts`, `src/components/search/UnifiedSearchResults.tsx`, `src/components/marketplace-home/{MarketplaceHero,PromotionsAndVendors,ProductCategoriesShowcase}.tsx`, `src/components/marketplace/pages/CategoriesPage.client.tsx`, `src/components/storefront/pages/StorePage.client.tsx`, and the two updated tests.

Modified (phase 2 — image rollout): 40 component/route files across discovery, storefront, blog, services, affiliate, vendor, wishlist, cart, food, events, live, chat and admin now render via `SmartImage`; 16 files retain documented raw `<img>` (QR, blob/data, intrinsic CMS, auth-header cases).

## 5. Honest caveats / not yet covered

- No browser binary is installable in this sandbox (Playwright CDN host not allowlisted), so field-style LCP/INP/CLS and rendered request counts could not be captured directly. The 2.6 web-vitals pipeline now collects exactly these metrics from real sampled visitors; until enough field data accumulates, evidence remains production-build bundle metrics, jsdom unit tests of the dedup/race mechanisms, and HTTP smoke tests. A Lighthouse/WebPageTest run against staging is still recommended to pre-sign-off the LCP ≤ 2.5 s / INP ≤ 200 ms / CLS ≤ 0.1 targets.
- 18 raw `<img>` tags remain by design (QR codes, blob/data uploads, intrinsic CMS media, auth-header images); each carries a documented reason. Remote CDN optimizer output could not be smoke-tested in the sandbox because external CDN hosts are network-allowlisted out — the optimizer itself is verified with local assets, and production reaches the CDN normally.
- The mobile React Native app pass is complete — see `mobile/PERFORMANCE_REPORT.md` (expo-image migration, connection-aware polling, search/pagination/checkout guards, low-end list tuning, on-device telemetry). Device-level startup/frame numbers still require a Firebase Test Lab / Maestro run since no emulator exists in this sandbox.
- The web-vitals collector emits structured logs but the downstream aggregation (log pipeline → p75 dashboard) is an ops deployment task, not application code.
- No production deployment performed.

---

# Phase 3 — Loading speed pass (2026-12-16, branch `arena/7f0538cc-wmpc`)

Phase 2 made the pages small; Phase 3 makes them *arrive* fast: TTFB on every
route, instant navigation feedback, cached repeat visits, and a smaller startup
payload. All figures below are measured from production builds (`next build`)
and real HTTP against `next start`; no estimates.

## 3.1 What the measurements showed

| Observation | Evidence |
|---|---|
| Every one of the 358 routes blocked its first byte on a synchronous backend round trip | Root layout `await fetchServerLocalization()` with `cache: 'no-store'` + `headers()` — cold TTFB paid the full `/localization/context` RTT (up to 1.5 s ceiling) on every render, first *and* repeat |
| Exactly one route had a streaming fallback | `find src/app -name loading.tsx` → 1 (root). A client navigation to any dynamic route showed the previous page until the full RSC response arrived, and link prefetch had no shell to fetch |
| Repeat/back navigations always re-rendered on the server | `experimental.staleTimes` unset → dynamic RSC payloads cached 0 s client-side |
| Startup-optional surfaces rode the critical path | `Providers` statically imported MetaPixel, GoogleAds, TikTokPixel, GoogleAnalytics, VisitorTracker and RealtimeSync — their chunks were in First Load JS and fetched while the LCP image was still downloading (initial home HTML: 30 script tags) |
| Tabbed dashboards shipped charts and maps they do not show | `/dashboard/admin` 297 kB First Load (recharts inside `FraudDashboard`, one of five tabs); 11 visitor-intelligence routes 359 kB each (recharts **and** d3-geo + topojson + the 110 m world topology, on tabs most visitors never open) |

## 3.2 Changes and measured impact

### 3.2.1 Root-layout localization micro-cache (`src/lib/localization/serverContext.ts`)
The cache key is the exact set of header inputs the backend can vary on
(cookie, accept-language, client IP, geo headers), so a hit is byte-identical
to a fresh answer — correctness unchanged, TTFB drops to render-only. On top:
30 s fresh TTL (zero network), stale-while-revalidate out to 5 min (a blip can
never blank the storefront), 5 s negative cache (a dead API costs one probe per
window, not one per page), and single-flight so N concurrent renders share one
request. Verified end-to-end against a fake backend with a deliberate 250 ms
delay:

| | Before | After |
|---|---|---|
| Cold TTFB (first render per visitor key) | 250 ms + render | 270–320 ms (unchanged — one honest RTT) |
| Warm TTFB (every later render in the window) | 250 ms + render | **21–48 ms** |
| Backend calls across 10+ page requests, 4 visitor keys | 10+ | **4** (exactly one per key) |

10 new unit tests (`tests/lib/localizationServerContext.test.ts`): warm-hit
zero-network, concurrent single-flight, header-key isolation, TTL expiry,
stale-while-revalidate, stale-survives-outage, negative cache, ok-without-currency,
headers() failure soft-fail.

### 3.2.2 Streaming loading boundaries on all 358 route segments
- New `src/components/ui/RouteSkeleton.tsx` — server component, **zero client
  JS**, `role="status"`/`aria-busy`, fixed-height blocks (CLS-safe), four
  variants matching the shells the site has: `default`, `dashboard` (sidebar),
  `article`, `form`.
- New `scripts/generate-loading-fallbacks.mjs` (+ `npm run loading:generate` /
  `loading:check`): writes `loading.tsx` for every segment that has a page and
  no boundary (357 written, root already had one; hand-written boundaries are
  never overwritten). Variant derives from the top-level segment so nested
  routes inherit their shell.

Effect: a client navigation paints the skeleton in the first response chunk
instead of waiting for the full server render, and — because dynamic routes
prefetch only up to the nearest loading boundary — every in-viewport link now
has a cheap shell to prefetch. Server-rendered HTML is unchanged (the boundary
only shows while its segment streams).

### 3.2.3 Client router cache (`next.config.mjs`)
`experimental.staleTimes: { dynamic: 30, static: 300 }` — back/forward and
re-visits reuse the cached RSC payload for 30 s (static payloads 5 min).
`router.refresh()` and mutations still bypass it.

### 3.2.4 Startup-optional surfaces off the critical path (`Providers.tsx`)
MetaPixel, GoogleAds, TikTokPixel, GoogleAnalytics, VisitorTracker and
RealtimeSync are now `next/dynamic` (own chunks, absent from First Load JS)
behind a new `src/components/layout/DeferredMount.tsx`: renders only after the
window `load` event **and** an idle callback, so their download/evaluation can
never compete with the LCP image, fonts or route JS. All are inert until a
server-side switch + consent (pixels/analytics/tracker) or only need to beat
the *next* notification, not the first paint (realtime socket + reconcile);
`AuthSession` stays eager and already restores the signed-in UI. Measured:
initial home HTML 30 → 27 script tags; the six chunks fetch after load.

### 3.2.5 Heavy tabbed panels split out of First Load JS
- `src/app/dashboard/admin/page.tsx`: `FraudDashboard` (recharts) → `next/dynamic`
  with a same-size placeholder. **First Load 297 → 190 kB (−107 kB, −36%).**
- `VisitorIntelligenceWorkspace`: `VisitorAnalyticsDashboard` (recharts) and
  `WorldVisitorMap` (d3-geo + topojson-client + world-atlas topology) →
  `next/dynamic`. **All 11 visitor routes 359 → 305 kB (−54 kB, −15%)** —
  each route now downloads only the packages its default tab shows; the other
  panels arrive when their tab is opened.
- Home route JS 42.3 → 39.9 kB.

### 3.2.6 Test pins updated for the new file type
`googleAnalyticsSourcePins` route-prefix matchers (`isGoogleAds`,
`isVisitorIntelligence`) now count only `page`/`layout`/`template` entry files
under `app/` — a generated `loading.tsx` skeleton that merely lives in a route
directory is shared UI, not that integration's code. Behaviour pins unchanged.

## 3.3 Verification gates
- `npm run build` — clean, 373 routes (same count as baseline).
- `npm run typecheck` — clean. `npm run lint` — 0 errors, 0 warnings.
- `npm test` — the only failures are the six that already fail on the untouched
  base commit (site-catalog orphan `/email-verification-required`, pinned page
  counts 353 vs 357, GlobalFooter EN_UI_COPY labels, a11y exception budget) —
  verified by stashing all changes and re-running. One additionally-observed
  failure (`googleAnalyticsTracker` "no777 in the payload") is a clock flake:
  the assertion matches the current timestamp's milliseconds and passes on
  re-run.
- `npm run loading:check` / `tokens:check` / `ui:check` — pass. `routes:check`
  fails on the base commit too (stale `pageRoutes.json`, pre-existing).
- Production smoke on `next start` with a 250 ms-slow fake backend: cold/warm
  TTFB and per-key call counts as in §3.2.1; home HTML 97.6 kB, 4 stylesheets,
  27 script tags; zero server errors.

## 3.4 Files changed (Phase 3)
New: `src/components/ui/RouteSkeleton.tsx`, `src/components/layout/DeferredMount.tsx`,
`scripts/generate-loading-fallbacks.mjs`, `tests/lib/localizationServerContext.test.ts`,
357 × `src/app/**/loading.tsx`.

Modified: `src/lib/localization/serverContext.ts` (micro-cache), `src/app/Providers.tsx`
(deferred mounts), `next.config.mjs` (`staleTimes`), `src/app/dashboard/admin/page.tsx`
and `src/components/visitorIntelligence/VisitorIntelligenceWorkspace.tsx` (dynamic
panels), `tests/lib/googleAnalyticsSourcePins.test.ts` (entry-file matchers),
`package.json` (`loading:generate`/`loading:check`).

## 3.5 Honest caveats (Phase 3)
- The shared First Load chunk grew ~1 kB on ~100 routes (the `next/dynamic`
  runtime in `Providers`); it is paid back — and more — by the six chunks that
  no longer download during startup, and by the −54/−107 kB route wins. The
  build metric cannot express "fetched after window load"; the 27-vs-30 script
  tags in the initial HTML can.
- `staleTimes.dynamic: 30` means a back-navigation can show up to 30 s-old
  server-rendered content. Redux state (cart, orders, profile) stays fresh
  because it is client-owned; `router.refresh()` still forces a re-render.
- No browser binary in this sandbox, so navigation-paint and prefetch behaviour
  is evidenced by Next.js loading-boundary semantics + the HTTP smoke, not a
  recorded session. Field LCP/INP remains the Phase 2 web-vitals pipeline's job.
