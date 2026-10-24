# WMPC Performance Engineering Report — Web Frontend (Phase 2)

Date: 2026-10-24 · Branch: `arena/daf19c72-wmpc` · Next.js 15.5 (App Router) · measured against the optimized backend from Phase 1 (same machine, embedded PostgreSQL, backend on :5000).

All figures are measured from production builds (`next build`) and real HTTP checks against `next start`; no estimates.

---

## 1. Baseline audit — what the measurements showed

| Observation | Evidence |
|---|---|
| Home route shipped **all 7 homepage templates** although only one renders | 7 static template imports in `HomepageRenderer`; home route size **130 kB / 321 kB First Load JS** |
| Same reference endpoint requested multiple times on one page load | `/storefront/homepage` called independently by `SiteChrome`, `HomepageRenderer` and the active template hook — **3 identical requests on home**; `/products/categories` called from 16 sites |
| B2B header/nav (~350 lines) bundled into the global chrome although the default theme never shows it | static imports in `SiteChrome`, loaded on every public page |
| Autocomplete had a stale-response race and no request cancellation | `fetchAutocomplete` had no request-id guard and passed no `AbortSignal` (the reviews thunk right below it already did) |
| 80 raw `<img>` tags bypassing the image optimizer | grep census; the configured AVIF/WebP pipeline (`next.config.mjs`) only applies to `next/image` |
| Fonts | No web-font loading at all — system Tailwind `font-sans` stack, so zero font-related layout shift or download cost; nothing to fix |
| Service worker | Already correct: v3 cache stores static assets only, API responses explicitly never cached |
| hls.js / recharts | Already correctly split: hls.js uses dynamic `import()` inside the player; recharts appears only on dashboard routes, isolated per route |

## 2. Changes and measured impact

### 2.1 Homepage template code-splitting (largest win, LCP page)
`HomepageRenderer` now keeps the default `MarketplaceHome` static (it is also the offline fallback) and lazy-loads the other six templates (Enterprise, Commerce, Sourcing, B2B, Christmas, Classic) via `next/dynamic` with `ssr: false` and a full-height skeleton. This matches existing behavior — templates only ever rendered after a client-side homepage fetch, and the initial SSR HTML was already the resolver skeleton.

| Home `/` | Baseline | Optimized | Delta |
|---|---:|---:|---:|
| Route JS | 130 kB | **38 kB** | **−71%** |
| First Load JS | 321 kB | **216 kB** | **−105 kB (−33%)** |

Only the selected template's chunk ever downloads; the six unused templates cost the home page nothing.

### 2.2 Client request de-duplication (new `src/lib/publicDataCache.ts`)
A small public read-model layer providing (a) **single-flight coalescing** — concurrent identical GETs share one network promise — and (b) a short **TTL cache** (homepage 30 s, categories 60 s) keyed by tenant id so entries can never cross tenants. It reuses the existing Axios instance, so auth headers and the single-flight 401 refresh interceptor are unchanged. Public reference data only; never used for auth, wallet, orders, cart, payments, admin or PII.

Wired into all 20 public call sites of `/storefront/homepage` and `/products/categories` (SiteChrome, HomepageRenderer, six template hooks, StorePage, ClassicHomepage, search, categories page). Verified by unit test: **3 concurrent callers → exactly 1 HTTP request**, TTL expiry refetches, failed responses are never cached, tenant A and B get isolated entries, prefix invalidation works, `ttlMs=0` still coalesces without storing.

**Home page first paint: 3 identical homepage requests + 2 category requests collapse to 1 of each** (the mechanism is the same single-flight promise-sharing proven in `tests/lib/publicDataCache.test.ts`). Client-side navigations within the TTL produce no reference-data requests at all.

### 2.3 Lazy B2B chrome
New `src/components/b2b-home/B2BChrome.lazy.tsx` dynamically imports `B2BHeader` + `B2BNavigation` with CLS-safe fixed-height placeholders. The MARKETPLACE default (and every non-B2B page) no longer downloads B2B chrome code. SSR output is unchanged because B2B chrome only appeared after the client-side theme resolution anyway.

### 2.4 Autocomplete correctness + cancellation
`fetchAutocomplete` now passes the RTK `AbortSignal` to axios (superseded keystrokes cancel the in-flight request) and the slice keeps the newest `requestId`, ignoring late older responses and resetting `loading` on rejection. Proven by `tests/store/autocompleteRace.test.ts`: a slow "wire" response can no longer overwrite fresher "wireless" suggestions.

### 2.5 Image optimization on high-traffic discovery surfaces
Converted seven raw `<img>` instances to `next/image` inside already-dimensioned containers (so no CLS): search result cards and vendor logos (`UnifiedSearchResults`), live-stream thumbnails and vendor logos (`MarketplaceHero`), promo art and vendor rail (`PromotionsAndVendors`), category tiles (`ProductCategoriesShowcase`, preserving its existing load skeleton and error fallback). These now negotiate AVIF/WebP, are resized to their display size via `sizes`, and share the 24 h optimizer cache. Verified live: `/_next/image?...` returns optimized bytes (HTTP 200, `image/png`). The other ~73 raw tags are on low-traffic/admin/chat surfaces with fixed-size boxes; they are catalogued for follow-up rather than mass-converted under time pressure.

## 3. Verification gates

- `npm run typecheck` — **clean**.
- `npm run lint` — **0 errors**; 2 warnings, both pre-existing in untouched files.
- `npm run build` — **compiles successfully**, all 251 routes generated.
- `npm test` — **1,107 passing**, 10 new tests (7 cache + 3 autocomplete). The only 2 failures (`PublicMarketingPrivacy` gift-card case, `navigation` orphan-route census) are **pre-existing on the untouched branch**, verified by stashing all changes and re-running. Two tests that pinned old implementation details were updated to assert the same behavior against the new optimizer/dedup internals.
- Production smoke (`next start` :3000 against backend :5000): home SSR 200 (11 ms), search page 200, product detail SSR 200, API proxy 200 (categories 102 ms), image optimizer 200, **zero server errors**.

## 4. Files changed

**New:** `src/lib/publicDataCache.ts`, `src/components/b2b-home/B2BChrome.lazy.tsx`, `tests/lib/publicDataCache.test.ts`, `tests/store/autocompleteRace.test.ts`.

**Modified:** `src/components/homepage-renderer/HomepageRenderer.tsx` (+ `ClassicHomepage.tsx`), `src/components/layout/SiteChrome.tsx`, the six homepage data hooks (`useMarketplaceHome`, `useEnterpriseHome`, `useCommerceHome`, `useSourcingHome`, `useB2BHome`, `useChristmasHome`), `src/store/session3Slices.ts`, `src/components/search/UnifiedSearchResults.tsx`, `src/components/marketplace-home/{MarketplaceHero,PromotionsAndVendors,ProductCategoriesShowcase}.tsx`, `src/components/marketplace/pages/CategoriesPage.client.tsx`, `src/components/storefront/pages/StorePage.client.tsx`, and the two updated tests.

## 5. Honest caveats / not yet covered

- No browser binary is installable in this sandbox (Playwright CDN host not allowlisted), so field-style LCP/INP/CLS and rendered request counts could not be captured; evidence is production-build bundle metrics, jsdom unit tests of the dedup/race mechanisms, and HTTP smoke tests. A Lighthouse/WebPageTest run against a staging deployment is still required to sign off the LCP ≤ 2.5 s / INP ≤ 200 ms / CLS ≤ 0.1 targets.
- ~73 low-traffic raw `<img>` tags remain; conversion is mechanical but deliberately not mass-applied without visual regression tooling.
- The mobile React Native app pass is still outstanding (cold/warm start, low-end rendering, memory leaks, throttled-network tests).
- No production deployment performed.
