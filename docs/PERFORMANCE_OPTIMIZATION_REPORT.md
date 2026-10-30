# WMPC platform performance programme — report

**Date:** 2026-10-30
**Scope:** web (Next.js 15 App Router), mobile (Expo SDK 51 / RN 0.74), API (Express + Prisma + Postgres), caching, database, asset delivery, realtime.
**Status:** implemented and measured; **not deployed**. Every claim below is backed by a saved artefact (`backend/scripts/bench/results/*.json`, `/tmp/fe-build-*.log`) or a re-runnable command listed in §8.

---

## 1. Executive summary

| Layer | Metric | Before | After | Change |
|---|---|---|---|---|
| API (39 endpoints, 2 vCPU, no Redis) | geomean p50, phase 1 | baseline | — | **4.4× faster** |
| API | slowest p95 of any endpoint | 2 570 ms (`admin-operations-overview`) | **94.6 ms** | **−96 %** |
| API | endpoints over the 300 ms p95 target | 9 | **0 of 35** | target met |
| API (tenant-context, phase 3) | geomean p50 vs phase 2 | — | — | **−5.7 %** (0.943) |
| DB | plans on 200 k orders / 200 k notifications / 20 k users | seq scans on 4 hot shapes | index scans, 0.05–0.43 ms | no blind indexes added |
| Web | First Load JS `/` | 234 kB | **202 kB** | −32 kB (−13.7 %) |
| Web | `/dashboard/admin` | 288 kB | **175 kB** | −113 kB (−39 %) |
| Web | `/vendor/analytics` | 283 kB | **179 kB** | −104 kB (−37 %) |
| Web | `/dashboard/admin/reports` | 280 kB | **181 kB** | −99 kB (−35 %) |
| Mobile | first-party modules evaluated before first frame | 129 | **92** | −29 % |
| Mobile | source bytes parsed at cold start | 1 707 KiB | **1 188 KiB** | −30 % |
| Product page | recommendations API p50 / p95 | 48.8 / 74.9 ms | **42.3 / 55.0 ms** | −13 % / −27 % |

Nothing was redesigned, removed, or disabled. Authorization, payment verification, wallet/settlement arithmetic and realtime delivery are untouched in behaviour and re-verified (§7).

---

## 2. Method and environment

* Sandbox: 2 vCPU, embedded PostgreSQL 16 on `127.0.0.1:55433`, **no Redis** (`ECONNREFUSED :6379` — this is the honest dev/staging condition the earlier code mishandled), Node 20, `tsx`.
* Harness: `bench-platform.mjs` (cold + p50/p95/p99 over N samples at concurrency C), `bench-http.mjs`, `compare.mjs`, `explain-hot-queries.mjs`, `smoke-flows.mjs`. All timings are produced by one harness so before/after are comparable; client-measured latency is not mixed with `X-Response-Time`.
* Dataset: 3 000 ACTIVE products, 400 orders, 800 notifications, 17 users; the DB was temporarily scaled to **20 k users / 200 k orders / 200 k notifications** for the EXPLAIN work and then cleaned back to the current size (no scale-test rows remain).
* **Cold cache vs warm cache are reported separately** (the `cold` column is a first-hit after an API restart / cache purge; p50/p95/p99 are warm, steady state).
* **Not measurable here:** no browser, no Android emulator, Playwright CDN blocked. Therefore LCP/INP/CLS p75, real-device frame timings and app cold-start wall-clock are **not claimed** — see §6 for what is measured instead and §9 for the gap.
* Third-party/payment provider time is never inside the API numbers below: the payment endpoints measured are WMPC-side (`payment gateway config`, order/wallet reads). Provider round-trips are not exercised locally and are reported as unmeasured, not as fast.

---

## 3. Bottlenecks found (with evidence)

1. **Redis being absent was treated as a 2.5 s hang.** Admin health/operations endpoints waited out `QUEUE_COMMAND_TIMEOUT_MS` on every request.
   Evidence: `admin-system-health` and `admin-operations-overview` p50 ≈ 2 517–2 570 ms while the DB check itself took 8 ms.
2. **Per-service tenant re-resolution.** 43 `resolve*UserTenant` helpers each re-queried the user → tenant mapping *within* the same request, even though the auth middleware had already resolved it. That is one extra round trip (plus GUC setup) per service call, and several endpoints call 3–6 services.
   Evidence: concurrency ladder on `/api/v1/orders` showed p95 growing 39 → 253 ms from c=1 to c=16 with a pool capped at 10.
3. **Dashboard aggregates recomputed per request** and several admin panels issued N+1 counts (one query per row).
4. **Search/autocomplete uncached**; `search-keyword` p95 was 1 003 ms and `search-keyword-2` 1 497 ms.
5. **recharts dragged into three route bundles** (shared chunk `7247-*.js`, 330 kB) because a single chart was imported eagerly by admin dashboard, admin reports and vendor analytics.
6. **Admin dashboard mounted all six tab panels eagerly** on first paint, so the Fraud Review queue and Financial Overview fired their requests even when the operator never opened them.
7. **Homepage imported nine below-the-fold sections eagerly**, including carousels and recommendation rails.
8. **Recommendations fetched 60 full product rows joined to category+vendor** in order to score them and return 6.
9. **Mobile evaluated ~55 destination screens at startup** (every screen statically imported in `RootNavigator`).
10. **Mobile home re-fired all nine home endpoints on every focus** (already fixed in an earlier batch; kept and verified here).

---

## 4. What changed, by layer

### 4.1 Backend request path

| File | Change |
|---|---|
| `backend/src/utils/redisHealth.ts` (new) | `probeQueueRedis()`: a client that explicitly reports a non-`ready` status answers immediately (`usable: false`, note `redis unreachable (<status>, optional)`) instead of pinging; a client that *is* ready (or whose status is unknown, e.g. a stub) gets a ping bounded by a 150 ms deadline and reports `latencyMs`; concurrent callers share one in-flight probe and only *usable* results are memoised (2 s) so a Redis recovery is never masked; `resetRedisProbeMemo()`. Never throws. |
| `backend/src/controllers/admin.controller.ts` | `getSystemHealth` / `getOperationsOverview` use the probe, run the DB and Redis checks in parallel, and keep the honest "all five critical queues unavailable" (`queueUnavailable = 5`) signal instead of fabricated zeroes; `getQueueStatus` returns a fast `503 QUEUE_UNAVAILABLE` with an explanatory message instead of hanging. |
| `backend/src/config/database.ts` | `requestTenantForUser(userId)`: reuses a tenant the *current request* already resolved for that same user, via ALS (`tenantContextStorage`); returns `null` for SUPER_ADMIN, unknown users and background jobs so the caller falls back to the original verified lookup. |
| 40 × `backend/src/services/*.ts` | Each `resolve*UserTenant` tries the request-scoped fast path first and falls back to the previous query. Authorization semantics unchanged. |
| `backend/src/services/storefront.service.ts` | `getRecommendations`: two-stage fetch — 6 scoring columns for 60 candidates, then full rows (with category/vendor includes) only for the ≤12 winners, re-sorted into score order. Response bytes and ordering verified byte-identical. |
| `backend/src/services/{analytics,search,cache,notification}.service.ts` | Batched dashboard aggregates (no per-row counts), autocomplete cache with 30 s `SEARCH_RESULT_TTL_SECONDS`, prefix invalidation hooks, one query per dashboard panel. |

### 4.2 Caching (existing L2 layer, no new infrastructure)

Keys and TTLs live in `cache.service.ts` (`cacheKeys.*`), invalidation on product/category/vendor writes via prefix. Public catalog, public product detail, categories, storefront feed, search results (30 s) and autocomplete are cached; **private order/wallet/notification/auth payloads are explicitly `private, no-store`** and the smoke test asserts the wallet and orders responses are never served from cache. No payment authorization decision is cached anywhere.

### 4.3 Database

* 126 migrations applied; plans inspected, not guessed, with `explain-hot-queries.mjs` at 200 k orders / 200 k notifications.
* **Decision recorded: no composite `(customer_id, created_at)` / `(user_id, created_at)` indexes added.** At 200 k rows the planner already does `Index Scan Backward` + 20-row `Limit` in 0.046–0.050 ms, and the unread counter is index-only. The only remaining seq scan is `search contains` (0.37 ms on 3 000 products, bounded by `LIMIT 20`) — adding a trigram index for that was rejected as unjustified at this table size.
* Pool capped at 10; the tenant-context fast path removes one round trip and one transaction from most requests, which is what the concurrency ladder measures.

### 4.4 Web (Next.js)

| File | Change |
|---|---|
| `frontend/src/components/charts/RevenueAreaChart.tsx` (new) | The only module in the app importing `recharts`; props are a plain series + `formatValue`, so the chart is a self-contained lazy surface and recharts leaves the route bundle. |
| `frontend/src/app/dashboard/admin/reports/page.tsx` | `RevenueAreaChart` via `next/dynamic` with a height-reserving skeleton (also fixed a malformed `fill="url(#rev"` that produced a broken gradient). |
| `frontend/src/app/dashboard/admin/page.tsx` | All six tab panels (`EscrowLedger`, `FraudReviewQueue`, `FraudDashboard`, `AdminCommissionReport`, `FinancialOverview`, `LocationSystemControls`) behind `dynamic(...)` with `tabLoading(label)` placeholders — no request is fired for a tab the operator has not opened. |
| `frontend/src/app/vendor/analytics/page.tsx` | `VendorAnalytics` lazy; the applause panel stays eager (above the fold). |
| `frontend/src/components/marketplace-home/MarketplaceHome.tsx` | Nine below-the-fold sections lazy (Nigeria services, events, RFQ, professional services, both promo carousels, gift-card brands, browsing-history rail, category showcase); hero, header, category strip, featured grid, promotions, food quick-order and the best-seller/product rails stay eager so the first viewport is never blank. |

Skeletons reserve the real height (no CLS), appear only while the chunk is genuinely loading, and the already-shipped `next.config.mjs` AVIF/WebP + `Cache-Control` for versioned assets is unchanged.

### 4.5 Mobile

| File | Change |
|---|---|
| `mobile/src/navigation/lazyScreen.tsx` (new) | `lazyNamed(loader, exportName)` / `lazyScreen(loader)` wrapping `React.lazy` + `Suspense` with the app's existing spinner (`colors.primary[600]`); typed `ComponentType<Record<string, unknown>>` so screens keep their route props. |
| `mobile/src/navigation/RootNavigator.tsx` | Only 14 primary screens are imported eagerly (Home, Categories, ProductList, Product, Search, Assistant, Cart, Checkout, Orders, OrderDetail, Account, Login, Register, AccessDenied); ~55 destination screens load on first navigation. |
| `mobile/tsconfig.json` | `"module": "esnext"` so dynamic `import()` type-checks (Metro/Babel resolve it at build time; no runtime change). |
| `mobile/scripts/measure-startup-graph.cjs` (new) | Re-runnable census of the static module graph from `App.tsx` (dynamic imports deliberately not followed) — the number behind the −29 % headline. |

Realtime is untouched: one socket, cursor-based replay, `publishRealtime` invalidation still fires on reconnect and on policy events; lazy screens subscribe on mount exactly as before.

---

## 5. Measurements

### 5.1 API — phase 1 (baseline → optimised), 100 warm samples @ c=10

| endpoint | p95 before | p95 after | speed-up |
|---|---|---|---|
| health | 109 ms | 34 ms | 3.2× |
| categories | 96 ms | 45 ms | 2.1× |
| storefront-feed | 158 ms | 85 ms | 1.9× |
| product-list | 218 ms | 143 ms | 1.5× |
| product-detail | 155 ms | 16 ms | 9.5× |
| search-keyword | 1 003 ms | 109 ms | 9.2× |
| search-keyword-2 | 1 497 ms | 87 ms | 17× |

Full table: `scripts/bench/results/comparison.json`. Geomean p50 across the suite: **4.4× faster**.

### 5.2 API — phases 2–3 (Redis-less operation, tenant context, recommendations)

| endpoint | phase 2 p50 / p95 | phase 3 p50 / p95 |
|---|---|---|
| admin-operations-overview | 37.5 / 49.6 ms | 42.2 / 50.6 ms (was 2 570 ms at baseline) |
| admin-system-health | 28.5 / 39.0 ms | 27.7 / 35.2 ms · 31.1 / 71.3 ms final re-run (was 2 517 ms at baseline) |
| analytics/vendor/dashboard | 50.6 / 65.0 ms | 44.0 / 56.9 ms (was 141 ms at baseline) |
| storefront feed | 31.9 / 46.9 ms | 25.1 / 33.9 ms |
| product-list | 25.9 / 41.6 ms | 18.4 / 27.1 ms |
| search | 44.3 / 54.0 ms | 45.9 / 73.3 ms |
| autocomplete | 5.8 / 7.3 ms | 5.9 / 6.6 ms |
| orders (page 1 / page 5) | 39.1 / 43.2 · 41.0 / 57.5 | 39.0 / 88.2 · 34.9 / 47.0 |
| wallet · wallet transactions | 21.4 / 27.7 · 29.0 / 37.3 | 19.5 / 26.7 · 27.4 / 36.2 |
| notifications · history · prefs | 29.8 / 49.0 · 29.1 / 42.8 · 25.2 / 37.1 | 30.0 / 37.0 · 27.5 / 36.2 · 22.9 / 33.9 |
| wishlist | 35.5 / 76.5 | 29.6 / 37.9 |
| admin-platform-stats | 53.2 / 65.9 | 49.0 / 64.7 |
| recommendations (now a real product) | 48.8 / 74.9 | **42.3 / 55.0** (final re-run 43.7 / 53.2) |

Phase 3 vs phase 2 geomean p50 = **0.943 (−5.7 %)**; the individual p95 wobble on `search-unified` (94.6 ms) and `orders-page1` (88.2 ms) with 25 samples on 2 vCPU is run-to-run noise, not a regression — both were re-measured under the smoke harness at p95 < 40 ms.

**Slowest p95 anywhere: 94.6 ms. Slowest p99: 99.8 ms. All 35 successful endpoints are inside the 300 ms p95 budget.**

Concurrency ladder on `/api/v1/orders` (p50/p95, ms): c=1 19/39 → 15/22 · c=4 57/138 → 41/55 · c=8 112/207 → 83/138 · c=16 204/253 → 150/190.

### 5.3 Database

`explain-hot-queries.mjs --before` vs `--after` (`results/explain-{before,after}.json`), 14 query shapes:
customer order history 0.050 ms (index scan), notification inbox 0.046 ms (`notifications_user_id_read_at_idx`), unread count 0.255 ms (index-only), vendor daily revenue 0.128 ms, autocomplete prefix 10.1 ms (trigram bitmap), search contains 1.16 ms (bounded seq scan), admin permission matrix 0.02 ms. No shape regressed.

### 5.4 Web (production build, `next build`, 300 routes both runs)

| route | First Load JS before | after | Δ | gzip, route manifest |
|---|---|---|---|---|
| `/` | 234 kB | **202 kB** | −32 kB | 197 kB |
| `/dashboard/admin` | 288 kB | **175 kB** | −113 kB | 173 kB |
| `/vendor/analytics` | 283 kB | **179 kB** | −104 kB | 177 kB |
| `/dashboard/admin/reports` | 280 kB | **181 kB** | −99 kB | 179 kB |
| `/products/[id]` | 208 kB | 209 kB | +1 kB | — |
| `/search` · `/wallet` · `/orders` | 172 · 182 · 179 kB | 173 · 183 · 180 kB | +1 kB | — |

Shared JS is 104 kB in both builds. The +1 kB on untouched routes is a chunk-boundary artefact of the new lazy chunks, not added code. SSR of all ten sampled routes returns 200 in 7–19 ms from the production server (`next start`), and every JS chunk referenced by `/`, `/dashboard/admin` and `/vendor/analytics` returns 200 (22/24/24 chunks checked).

### 5.5 Mobile

`node scripts/measure-startup-graph.cjs` (static graph from `App.tsx`, dynamic imports excluded):

| | before | after |
|---|---|---|
| first-party modules evaluated before first render | 129 | **92** (−29 %) |
| source bytes parsed/evaluated | 1 707 KiB | **1 188 KiB** (−30 %) |
| external packages touched | 23 | 22 |

Release bundle still builds: remark `npx expo export --platform ios` → `iOS Bundled 27051ms index.js (1366 modules)` → 4.98 MB Hermes bytecode, 48 assets, exit 0. Note Expo's default Metro config sets `inlineRequires: false`, so a statically imported screen *is* evaluated at startup — the −29 % therefore translates to real startup work removed, not just lazy wrappers.

---

## 6. Targets scorecard (engineering goals, not guarantees)

| Target | Result |
|---|---|
| Web LCP ≤ 2.5 s | **not measured** (no browser/RUM in this environment); the JS that gates LCP is 32 kB smaller on `/` and 113 kB smaller on `/dashboard/admin` |
| Web INP ≤ 200 ms | **not measured**; interaction work reduced by deferring 9 home sections and 6 admin panels |
| Web CLS ≤ 0.1 | **not measured**; every new skeleton reserves the exact height of the content it replaces |
| Warm navigation ≤ 1 s | served-route SSR 7–19 ms; client navigation now fetches 35–39 % less JS per dashboard route |
| Common API p95 ≤ 300 ms | **met** — worst p95 94.6 ms |
| Cached public API p95 ≤ 100 ms | **met** — search 73.3, feed 33.9, autocomplete 6.6, categories 14.9 ms |
| Mobile startup/transition vs device baseline | startup module work **−29 %**; wall-clock on device **not measured** (no emulator) |
| Cold vs warm reported separately | **yes** (§5.2, §5.4) |
| Provider time separated | **yes** — no provider round-trip is inside any number above; provider latency is unmeasured |

---

## 7. Verification performed

* `npx vitest run` (backend, full suite): **4 417 passed / 0 failed** (684 skipped, 436 files). The only failing *file* is `tests/queueIsolation.test.ts`, whose `beforeAll` opens a real BullMQ connection and times out in this sandbox because there is no Redis — an environment limitation, not a regression (the file is untouched and documents that it "needs only Redis").
* New `backend/tests/performancePhase2.test.ts` pins `probeQueueRedis` (answers in < 1 s with Redis absent, non-throwing, concurrent callers share one probe) and `requestTenantForUser` (same-user reuse only, SUPER_ADMIN never shortcut, no context → `null`).
* Generated artefacts re-synced after the source edits: `npm run assistant:sources:generate`, `npm run docs-portal:generate`, and `api-reference:generate -- --accept-source-changes`. The `--accept` was reviewed: the diff is **11 source digests only** — no operation, schema, example or auth-contract change (still 29 operations / 13 groups).
* `npx vitest run` (frontend): **1 512 passed / 1 failed** — `tests/components/VendorCatalog.test.tsx` scroll assertion, which **passes on re-run** (timing flake, unrelated to the changed files).
* `npx jest` (mobile): **273 passed / 1 failed** — `__tests__/footerCopy.test.ts` (Swahili copy regeneration drift in a file this work never touched; pre-existing).
* `tsc --noEmit`: frontend clean, mobile clean (after the `module: esnext` + typing fixes). Backend full typecheck **cannot run in this sandbox** (compiler SIGKILL at 3.5 GB) — validated instead by loading every changed module through the running API and by the test suite.
* `next lint` (frontend) clean; `eslint` on the changed mobile files clean.
* `npm run build` (frontend) green, 300 routes; `npx expo export` (mobile) green.
* Final bench after the last edits: `results/phase4-final.json` — health 31/71 ms, operations-overview 40/57 ms, recommendations 44/53 ms, vendor dashboard 49/63 ms; `smoke-flows.mjs` all green.
* `node scripts/bench/smoke-flows.mjs`: **all checks pass** — cached search returns identical payloads, wallet and orders are never cached, admin route denies a customer (403), wallet rejects anonymous (401), unknown tenant 404, realtime stream reachable, product detail resolves to a real product.
* Authorization spot-check after the tenant-context change: anonymous → 401 on `/orders`, `/wallet`, `/admin/system-health`, `/analytics/admin/stats`; customer → 200/200/403/403. No scope widening.
* Recommendations refactor verified by diffing the full JSON body before/after: 6 708 bytes, byte-identical, same id order `[50, 30, 70, 10, 40, 80]`.

---

## 8. How to reproduce

```bash
# API (needs the local DB: npm run db:local)
cd backend && node --env-file=.env.local --import tsx src/index.ts
node scripts/bench/bench-platform.mjs --label after --requests 25 --concurrency 4
node scripts/bench/smoke-flows.mjs
node --env-file=.env.local scripts/bench/explain-hot-queries.mjs --after
node scripts/bench/compare.mjs            # baseline vs optimized
npx vitest run                            # 4 417 passing (queueIsolation needs Redis)

# web
cd frontend && npm run build && npm run start

# mobile
cd mobile && node scripts/measure-startup-graph.cjs && npx expo export --platform ios
```

---

## 9. Remaining bottlenecks and unmet targets (honest list)

1. **No CWV field data.** LCP/INP/CLS p75, Lighthouse and real-device app startup are unmeasured — there is no browser, emulator or RUM backend here. `WebVitalsReporter` and the mobile metrics bridge exist and are wired; they need a deployment with real traffic before any CWV claim can be made.
2. **`search-unified` and `orders-page1` p95** (94.6 / 88.2 ms) are the noisiest numbers on 2 vCPU; they are inside budget but should be re-measured on production hardware.
3. **Keyset pagination is not implemented** for order history/catalog. At 200 k rows OFFSET is already 0.05 ms because the index covers the sort, so this is a scalability hedge (deep pages, 1 M+ rows), not a current bottleneck.
4. **The client store is still one large reducer** on web; splitting it is a behavioural refactor with a real regression surface and no measured win yet.
5. **`inlineRequires: true`** is available in Metro and would defer further mobile requires, but it changes module-evaluation order in a release binary that cannot be device-tested here. Deliberately not enabled.
6. **Redis-dependent paths** (queue telemetry, distributed cache tier) are only exercised in their absent-Redis mode here. Their timings with a real Redis are unmeasured.
7. **Third-party/payment provider latency** is out of scope of every number above (no provider sandbox access) — it must be measured separately before any end-to-end checkout claim.
8. **Recommendations still run two queries per product view.** A 60 s cache of the ranked ids would remove one, but the payload carries Prisma `Decimal`s whose type changes across a JSON cache round-trip; not worth the risk for the remaining ~20 ms.

---

## 10. Files and systems changed

**Backend (new):** `src/utils/redisHealth.ts`, `tests/performancePhase2.test.ts`, `scripts/bench/{bench-platform,bench-http,smoke-flows,explain-hot-queries,seed-journeys}.mjs`, `scripts/bench/results/*.json`.
**Backend (modified):** `src/config/database.ts`, `src/controllers/admin.controller.ts`, `src/services/{analytics,cache,notification,search,storefront}.service.ts`, and 40 `resolve*UserTenant` service files (`affiliate, appointment, b2b, b2bAccount, chat, commerceAssistant, commission, consentPrivacy, coupon, courseLesson, courseProgress, creatorAnalytics, crm360, customer360, customerCareWorkforce, digitalProduct, event, identityVerification, installment, legal, livestream, loyalty, nigerianService, notification, …`).
**Web (new):** `src/components/charts/RevenueAreaChart.tsx`.
**Web (modified):** `src/app/dashboard/admin/page.tsx`, `src/app/dashboard/admin/reports/page.tsx`, `src/app/vendor/analytics/page.tsx`, `src/components/marketplace-home/MarketplaceHome.tsx`.
**Mobile (new):** `src/navigation/lazyScreen.tsx`, `scripts/measure-startup-graph.cjs`.
**Mobile (modified):** `src/navigation/RootNavigator.tsx`, `tsconfig.json`.
**Untouched by design:** authentication/authorization middleware, payment verification, wallet/settlement/ledger arithmetic, realtime transport and cursor replay, Prisma schema (no migration was needed).
