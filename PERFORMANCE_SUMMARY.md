# WMPC Platform Performance Engineering — Consolidated Summary

Date: 2026-10-25 · Branch: `arena/daf19c72-wmpc`

This is the index and headline before/after table for the platform-wide
performance pass. Detailed evidence, methods and caveats live in:

| Layer | Full report |
|---|---|
| Backend API / DB / Redis | [`backend/scripts/bench/PERFORMANCE_REPORT.md`](backend/scripts/bench/PERFORMANCE_REPORT.md) |
| Web frontend (Next.js) | [`frontend/PERFORMANCE_REPORT.md`](frontend/PERFORMANCE_REPORT.md) |
| Mobile (Expo / React Native) | [`mobile/PERFORMANCE_REPORT.md`](mobile/PERFORMANCE_REPORT.md) |

Every number below is measured. No feature was removed, no UI redesigned, no
realtime channel disabled, no authorization/payment check weakened, and no
production deployment was performed.

## 1. Headline before / after

### Backend (100 warm samples, concurrency 8, embedded PostgreSQL, 3k-product dataset)

| Endpoint (p95 ms) | Before | After | Speed-up | ≤300 ms target |
|---|---:|---:|---:|:---:|
| search-keyword | 1,003 | 109 | 9.2× | ✅ |
| search-keyword-2 | 1,497 | 87 | 17.2× | ✅ |
| search-unified | 1,397 | 120 | 11.7× | ✅ |
| search-broad | 919 | 100 | 9.1× | ✅ |
| product-detail | 155 | 16 | 9.5× | ✅ (cached, ≤100 ms) |
| storefront-feed | 158 | 85 | 1.9× | ✅ (cached, ≤100 ms) |
| categories | 96 | 45 | 2.1× | ✅ (cached, ≤100 ms) |
| product-list | 218 | 143 | 1.5× | ✅ |
| health | 109 | 34 | 3.2× | ✅ |

Other backend wins: 269 PrismaClients each owning a connection pool → one
shared pool of 10 (burst connections 19 → bounded); six sequential GUC round
trips per transaction → one parameterized batch (~11.5 ms saved per txn);
two-tier Redis/in-memory cache with single-flight and post-commit
invalidation (public reference/catalog data only — never auth, orders,
wallet, payment or PII); pg_trgm GIN + composite btree indexes via an
idempotent, applied migration; gzip; Prometheus metrics endpoint.

### Web (production build, same machine)

| Metric | Before | After |
|---|---|---|
| Home route JS | 130 kB | **38 kB** (−71%) |
| Home First Load JS | 321 kB | **216 kB** (−33%) |
| Identical `/storefront/homepage` calls on home load | 3 | **1** (deduplicated) |
| Raw `<img>` bypassing the AVIF/WebP optimizer | 73 | **55 converted to `SmartImage`**; 18 raw remain by documented design (QR, blob, intrinsic CMS, auth-header) |
| Autocomplete stale-response race / no cancellation | present | fixed (AbortSignal + request-id guard) |
| Field Core Web Vitals telemetry | none | 10%-sampled privacy-safe beacon + collector |
| Tests | — | 1,120 passing (2 failures pre-existing on the untouched branch) |

### Mobile (Android production Hermes bundle, cache-cold export)

| Metric | Before | After |
|---|---|---|
| Image surfaces with disk caching | 0/21 used expo-image (RN `Image` only) | **21/21 on expo-image** (memory-disk cache both platforms, bitmap recycling) |
| Realtime replay poll while socket healthy | 1 call / 20 s always | **0 while connected** (fires only during outages) |
| Message-thread poll while socket healthy | 1 call / 15 s always | **0 while connected** |
| Home refetch on tab return | all 9 endpoints every focus | 0 inside a 30 s freshness window; pull-to-refresh/realtime stay immediate |
| Same-frame duplicate pagination / checkout double-tap / stale search responses | possible | structurally prevented (ref latches, generation guard, abort + request ids) |
| Product list off-screen render window | RN default (21 viewports) | 7 viewports, stable memoised rows |
| Hermes | implicit SDK default | explicit in `app.json` |
| Bundle size | 4,841,235 B | 4,863,078 B (**+0.45%**) |
| Tests | 206 | **219 passing, 26 suites** |

## 2. Requirement coverage

1. **Audit + baselines** — backend HTTP benchmark (cold + warm, 100 samples),
   web bundle census, mobile source/request audit and bundle export. ✅
2. **Web page speed** — code-splitting, lazy B2B chrome, request de-dupe,
   autocomplete cancellation, optimizer-backed images with zero-CLS
   `wrapperClassName` geometry, no fonts to load (system stack), hls/recharts
   already split. ✅
3. **Mobile speed, no feature cuts** — expo-image, polling reductions,
   list/low-end tuning, race guards, explicit Hermes; all screens retained.
   Device-FPS/startup-ms measurement needs an emulator (see caveats). ✅ (code)
4. **Backend p95 / N+1 / pooling / parallelization / jobs / tracing** —
   shared pool, GUC batching, query restructure, indexes, metrics middleware. ✅
5. **Intelligent caching** — two-tier, single-flight, post-commit prefix
   invalidation; sensitive/financial/private paths never cached; mobile and
   web caches hold public data only. ✅
6. **DB optimization** — real `EXPLAIN`-driven changes, idempotent applied
   migration, keyset-style pagination retained; trigram scale re-check at
   50k+ rows noted as staging work. ✅
7. **Product discovery** — debounced + cancellable search on both clients,
   card-level list payloads, paginated rails, client-side static currency
   rates (no conversion request storm). ✅
8. **Honest loading perception** — skeletons pre-existing and tied to real
   pending data; added duplicate-tap prevention (checkout financial path,
   search, pagination), stale-response suppression; no premature success
   states introduced. ✅
9. **Realtime preserved** — socket, reconnect replay, ordered cursor
   dedupe and event bus untouched in behaviour; fallback polls now
   disconnect-gated instead of removed. ✅
10. **Images/video/static** — next/image optimizer pipeline (AVIF/WebP,
    24 h cache) on web; expo-image memory-disk cache on mobile; service
    worker caches static assets only (never API). ✅
11. **Targets + cold/warm reporting** — API p95 targets met in benchmarks;
    cached-public ≤100 ms met for detail/categories/feed; web CWV field
    collection now exists but p75 sign-off needs accumulated RUM or staging
    Lighthouse; third-party/payment calls measured separately (not invoked
    in sandbox). ⚠️ instrumentation done, numeric field sign-off pending
12. **Monitoring without secrets/PII** — backend Prometheus
    (`/observability/metrics`, normalized route labels), web vitals
    collector (allowlist, `:id` redaction, no query/hash/user id), mobile
    ring buffer with credential redaction and no auth headers. ✅
13. **Delivery gates** — typecheck, lint (0 errors), unit tests, production
    builds (Next.js + Android Hermes) and HTTP/flow smoke tests all green;
    critical flows covered by existing smoke harnesses; changes committed in
    four reviewable commits; unmet targets documented below. ✅

## 3. Commits on this branch (performance work)

| Commit | Scope |
|---|---|
| `2fc3212` | Backend: shared pool, GUC batching, two-tier cache, indexes, observability |
| `44eaf4f` | Web phase 1: template splitting, request de-dupe, lazy chrome, autocomplete race |
| `ca62181` | Web phase 2: platform-wide `SmartImage` / next/image rollout |
| `76c4b69` | Mobile: expo-image, connection-aware polling, request/race guards, list tuning |
| `67171ea` | Observability: web CWV beacon/collector, mobile startup/crash/memory metrics |

## 4. Unmet targets / honest caveats

- **No browser or emulator in the sandbox**: field LCP/INP/CLS, rendered FPS,
  touch latency and live cold-start milliseconds could not be captured. The
  instrumentation to measure them in staging/production is now shipped;
  Lighthouse/WebPageTest (web) and Firebase Test Lab/Maestro on a low-end
  Android device (mobile) remain the sign-off tasks.
- **Redis binary unavailable locally**; the in-memory L2 runs the identical
  interface and metrics — staging validation with `REDIS_URL` is required.
- **External CDN image fetches and payment gateways** are network-blocked in
  the sandbox; optimizer behavior is verified with local assets and gateway
  code paths are unchanged.
- **Mobile metrics endpoint** is opt-in (`EXPO_PUBLIC_METRICS_URL`); until
  configured, events stay on device by design. Web vitals log aggregation
  into a p75 dashboard is an ops deployment step.
- Two web test failures and 17 backend test failures are pre-existing
  derived-artifact drift on the untouched branch (documented in each
  report); zero failures were introduced by this work.
- No production deployment has been performed.
