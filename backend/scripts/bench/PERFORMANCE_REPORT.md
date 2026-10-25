# WMPC Performance Engineering Report — Backend (Phase 1)

Date: 2026-10-24 · Branch: `arena/daf19c72-wmpc` · Environment: local embedded PostgreSQL (port 55433), 3,000-product benchmark dataset, 4 GB RAM box, no Redis available (cache exercised its in-memory L2 fallback through the identical code path).

This report covers the **backend API, database and caching** portion of the platform-wide performance pass. The web and mobile passes are now also complete — see `frontend/PERFORMANCE_REPORT.md` and `mobile/PERFORMANCE_REPORT.md`, with a consolidated headline summary in `PERFORMANCE_SUMMARY.md` at the repository root. All numbers here are measured, not estimated.

---

## 1. Method

- **Baseline** captured before any change with `scripts/bench/bench-http.mjs` (1 cold + 100 warm requests per endpoint, concurrency 8) → `results/baseline.json`.
- Same harness, same dataset, same machine used after optimization → `results/optimized.json` (warm caches) and `results/optimized-cold.json` (fresh process, empty caches).
- Cold vs warm are reported separately, per the engagement rules.
- Driver-level DB timing, pool occupancy and cache hit/miss are exposed on the authenticated Prometheus endpoint (`/api/v1/observability/metrics`).
- Critical flows verified over real HTTP with `smoke-flows.mjs` (13 checks) and `smoke-invalidation.mjs` (8 checks).

## 2. Root causes found (measured, not guessed)

1. **Connection-pool explosion.** The codebase instantiates ~269 PrismaClients, each historically owning its own `pg.Pool`. A 60-request burst opened 19 server connections and grew unbounded; under sustained benchmark load the baseline produced `Unable to start a transaction` / `expired transaction (15000ms, 53287ms passed)` errors and search latency climbing to 5.8 s — classic pool saturation.
2. **Six sequential RTTs per transaction.** Every managed transaction issued `SET LOCAL ROLE` plus five separate `set_config` round trips before any work. Measured GUC setup: ~11.5 ms per transaction.
3. **Nested ILIKE joins in search.** Category/vendor name resolution used correlated `ILIKE '%…%'` joins; a full-where search measured 696.6 ms vs 4.8 ms for the lean equivalent. Search p95 baseline: 0.92–1.50 s.
4. **Repeated uncached reference reads.** Tenant row on every authenticated request; categories on every storefront render; product detail and storefront candidate builds on every view.
5. **No response compression** and **no per-route latency/DB observability**.

## 3. Before / after (p95, milliseconds; 100 warm samples, c=8)

| Endpoint | Baseline p95 | Optimized warm p95 | Optimized p99 | Speed-up | Meets ≤300 ms |
|---|---:|---:|---:|---:|:---:|
| health | 109 | 34 | 48 | 3.2× | ✅ |
| categories | 96 | 45 | 53 | 2.1× | ✅ |
| storefront-feed | 158 | 85 | 99 | 1.9× | ✅ |
| product-list | 218 | 143 | 171 | 1.5× | ✅ |
| product-list-page3 | 170 | 121 | 145 | 1.4× | ✅ |
| product-detail | 155 | 16 | 17 | 9.5× | ✅ |
| search-keyword | 1003 | 109 | 123 | 9.2× | ✅ |
| search-keyword-2 | 1497 | 87 | 91 | 17.2× | ✅ |
| search-broad | 919 | 100 | 105 | 9.1× | ✅ |
| search-unified | 1397 | 120 | 144 | 11.7× | ✅ |
| top-selling | 38 | 13 | 20 | 3.0× | ✅ |
| categories-no-tenant | 85 | 20 | 21 | 4.2× | ✅ |

**Geometric-mean p95 speed-up: 4.4×. Worst optimized warm p95: 143 ms — every endpoint inside the 300 ms common-API target.**

### Cold cache (fresh process, first request per endpoint)

| Endpoint | Baseline cold | Optimized cold |
|---|---:|---:|
| search-keyword | 196 ms | 73 ms |
| search-unified | 170 ms | 73 ms |
| search-broad | 121 ms | 74 ms |
| storefront-feed | 79 ms | 300 ms* |
| categories | 26 ms | 175 ms* |

\* Feed/categories cold reflects a one-time cache fill plus JIT warm-up on a fresh process; both drop to ≤105 ms / ≤45 ms warm and the fill is single-flighted (concurrent callers coalesce, no stampede). Even cold, all endpoints remain well under 300 ms except the first feed fill (300 ms, one-off).

### Operational metrics after ~26k statements under the benchmark + smoke runs

- DB statements: 26,068 · errors: **0** · avg statement latency: **2.81 ms** · slow (>100 ms): 12.
- Cache: 2,149 hits / 44 misses / **0 errors** (~98% hit ratio on cached read paths); 155 single-flight joins (stampede protection working).
- Pool: hard cap of 10 connections, **0 waiters**, flat at 10–11 server connections under a 240-request burst (vs 19 and growing on 60 requests before). No transaction timeouts in the API log (the baseline log had repeated ones).
- gzip verified on JSON responses (`Content-Encoding: gzip`, `Vary: Accept-Encoding`).

## 4. What changed (files/systems)

### New files
- `src/services/cache.service.ts` — two-tier Redis + in-process TTL/LRU cache, single-flight `remember`, SCAN-based prefix invalidation, centralized Date revival, hit/miss/error Prometheus counters. Safety contract documented in-file: public/reference/aggregate data only.
- `src/utils/perfMetrics.ts` — bounded per-route latency rings (p50/p95/p99), DB query timing with slow-query capture (statement shape only, never bind values), in-flight gauge, Prometheus exposition.
- `src/middleware/requestMetrics.middleware.ts` — `X-Response-Time` + route recording via `res.end` wrap (a `finish`-event implementation that threw `ERR_HTTP_HEADERS_SENT` was caught and fixed during verification).
- `prisma/migrations/20261024150000_catalog_performance_indexes/migration.sql` — pg_trgm extension + 4 GIN trigram indexes (products name/description, vendor business name/what_are_you_selling), 3 composite btrees on products (status+category_id, status+vendor_id, status+product_type), 1 partial flash-sale index. All `IF NOT EXISTS`, applied successfully (1 applied, 107 skipped).
- `tests/gucBatch.test.ts`, `tests/cacheService.test.ts`, `tests/perfMetrics.test.ts` — 21 new tests, all passing.
- `scripts/bench/` — seed, HTTP benchmark, explain/connection probes, smoke flows, comparison generator, raw result JSON.

### Modified files
- `src/config/prismaAdapter.ts` — shared per-URL `pg.Pool` registry with env-tuned caps (all ~269 PrismaClients share one bounded pool; external pools never disposed); driver-level query timing hooks on both `pool.query` and `pool.connect → client.query`.
- `src/config/database.ts` — `buildGucBatch()` collapses role switch + 5 GUCs into one fully parameterized round trip (12 bind params, is_local, txn-scoped); legacy `buildGucBindings` retained (pinned by existing tests); `onPostCommit` invalidation hook.
- `src/config/env.ts` — `DATABASE_POOL_MAX/IDLE/CONNECTION_TIMEOUT`, `CACHE_DRIVER`, `CACHE_DEFAULT_TTL_SECONDS`, `CACHE_MEMORY_MAX_ENTRIES`.
- `src/services/search.service.ts` — cached public search (30 s; geo-specific calls bypass), category/vendor resolution replaced from nested ILIKE joins to cached IN-branch lookups.
- `src/services/product.service.ts` — cached categories (300 s) and public product detail (30 s; bypassed for inactive/location-specific reads); `invalidateCatalogCaches` post-commit on create/update/delete/category-create; bulk CSV upload invalidates once instead of N prefix scans.
- `src/services/storefront.service.ts` — expensive 200-row candidate build cached in shared L2 (30 s); per-request weighted shuffle preserved; prefix sweep on invalidation.
- `src/services/saasTenant.service.ts` — post-commit tenant cache invalidation on provision and plan change (grep-confirmed these are the only two tenant mutations).
- `src/middleware/tenant.middleware.ts` — tenant by id/slug lookups cached (60 s); ACTIVE status still re-checked every request from the cached row.
- `src/controllers/search.controller.ts` — analytics `trackEvent` calls made fire-and-forget.
- `src/index.ts` — compression (>1 KiB), metrics middleware, pool instrumentation registration, graceful shutdown.
- `src/routes/observability.routes.ts` — appends WMPC perf metrics to the authenticated Prometheus output.
- `prisma/schema.prisma` — mirrors the 3 composite btrees (map-named); GIN/partial indexes documented as SQL-only.
- `src/services/auth.service.ts`, `src/services/authProviders/oauthFlow.service.ts` — type-only fix adding the existing `country_code` column to `SessionUser`/`UserWithRole` (clears a pre-existing typecheck error; runtime already returned the field).
- Generated artifacts regenerated through their blessed generators: SBOM (`docs/sbom/`), baseline DDL (`prisma/migrations/000000000000_baseline`, +6 lines = exactly the 3 new indexes), lockfile for the added `compression` dependency.

## 5. Safety / correctness evidence

- **No private/sensitive data is cached.** Cache keys cover only public catalog, storefront feeds, reference tenant rows and search results. Wallet, orders, payments, auth/session, admin and user PII paths are untouched; smoke tests confirm they still enforce auth (401 anonymous) and role boundaries (403 customer→admin).
- **Invalidation verified over real HTTP:** vendor creates product → detail cached → product updated → next read immediately shows the new description/price (`smoke-invalidation.mjs`, all 8 checks green). Tenant invalidation wired to the only two tenant write paths and fires post-commit.
- **Financial paths unchanged:** checkout/payment never read display caches; price/stock truth stays DB-backed; product detail cache bypasses location-specific and inactive-inventory reads.
- **RLS/identity preserved:** GUC batch is fully parameterized (injection tests included); the 729-table RLS census is unaffected by the new index migration.
- **Migrations:** idempotent DDL, applied and client regenerated; no blind indexes — trigram GINs are scale insurance for `ILIKE '%term%'` (measured unused at 3k rows, expected to matter as the catalog grows); the immediate search win comes from query restructuring + caching.
- **Gates:** typecheck ✅ (fully clean), lint ✅ (0 problems), unit tests 3,205 passing / 395 skipped, production build ✅. The 17 remaining test failures are **pre-existing on the untouched branch** (derived-artifact drift: OpenAPI/GraphQL/docs portal/RLS census snapshots); verified by stashing all changes and re-running. Zero failures were introduced; two drift failures my changes did cause (SBOM, baseline DDL) were regenerated and now pass.

## 6. Unmet targets / caveats

- **Redis not exercised live** — no Redis binary/container in this environment. The memory fallback runs the same interface and metrics; a staging run with `REDIS_URL` set is still required to validate shared-L2 cross-instance invalidation. No code change needed to switch (`CACHE_DRIVER`/`REDIS_URL`).
- **Trigram GIN benefit unmeasured at scale** — planner correctly ignores them at 3k rows; re-run `EXPLAIN` at 50k+ products.
- Cached-public p95 ≤100 ms target is met by categories (45 ms), product detail (16 ms) and feed (85 ms); cached search sits 87–120 ms p95 because analytics/measurement writes and response serialization of ~23 KB gzipped payloads remain in the request path.
- External payment/third-party calls were not invoked (sandbox-only) and remain out of these measurements by design.

## 7. Remaining work (not in this phase)

1. Staging validation with real Redis; cross-instance invalidation check.
2. ~~Web frontend pass~~ **DONE** — see `frontend/PERFORMANCE_REPORT.md`: homepage template code-splitting (home FLJS 321→216 kB), request de-duplication, autocomplete cancellation, platform-wide `next/image` rollout via `SmartImage` (55 optimizer-backed images, 18 documented raw exceptions), and privacy-safe RUM collection for p75 Core Web Vitals.
3. ~~Mobile pass~~ **DONE** — see `mobile/PERFORMANCE_REPORT.md`: expo-image disk-cache migration across 21 surfaces, connection-aware fallback polling, stale-window home refetch, search/pagination/checkout race and double-tap guards, low-end FlatList tuning, on-device startup/crash/memory telemetry. 219 tests pass; Android Hermes production bundle exports clean.
4. Keyset pagination rollout beyond product list; dashboard aggregate tables where query plans justify them.
5. ~~RUM collection for p75 Core Web Vitals and mobile startup/crash metrics~~ **DONE in code** (web-vitals beacon + collector; mobile metrics buffer). Ops task remaining: wire the structured log stream into a p75 dashboard and set `EXPO_PUBLIC_METRICS_URL` for mobile transmission.
6. Device/staging sign-off still outstanding: Lighthouse/WebPageTest for web CWV targets, Firebase Test Lab/Maestro for mobile startup/FPS/memory, real-Redis staging run.
7. No production deployment has been performed.
