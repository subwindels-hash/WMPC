# Marketplace Applause — Live Clap-to-Engage

**Status:** ✅ Implemented and verified against the running application (2026-10-16)
**Feature key:** `streaming.applause` (+ `streaming.applause.realtime`) in the platform feature registry
**Visual reference:** 1688-style live-commerce floating reaction controls — layout inspiration only. No 1688 branding, marks or assets are used, and no behaviour was inferred from the reference that this document does not state.

---

## 1. What it is

Viewers tap a floating applause button on eligible WMPC content — live streams, product showcase sessions and product pages. Taps are counted, animated locally, and folded into a server-authoritative total that everyone watching converges on.

Applause is **engagement, not money**. Nothing in this feature reads or writes a wallet, wallet transaction, escrow record, commission record or payment transaction, and no applause value is consumed by any settlement or payout path.

---

## 2. Architecture

```
ApplauseButton (frontend)
  └─ useApplause  ── batches taps, owns the optimistic count
       └─ applauseClient (pure)  ── flush timing, idempotency refs, retry policy
       └─ applauseParticles (pure) ── bounded reaction pool
  └─ POST /api/v1/applause/:targetType/:targetId   { count, clientRef }
       └─ applause.controller → applause.service
            └─ ONE transaction in the CONTENT's tenant scope
                 ├─ applause_counters   (authoritative total + kill switch)
                 └─ content_applause    (per-viewer row: claps, ref, budget)
       └─ Socket.io  applause:update → room stream:<id>
```

### Server-authoritative counts

A client submits a **delta** ("N more taps") plus an idempotency ref — never a total. There is no code path that lets a caller set a count. Deltas are clamped twice: the transport rejects an absurd payload outright, and the service clamps anything that reaches it to `maxPerRequest`.

### Idempotency

Every accepted submission stores its `clientRef` on the viewer's row. The increment is a **conditional UPDATE guarded on the previous ref**, so:

- a retry that replays the same ref matches zero rows and adds nothing;
- six concurrent submissions carrying one ref produce exactly one accepted batch.

The client deliberately reuses the same ref when retrying a failed request, because a 5xx or a lost response may mean the server *did* apply the batch. That is the case the ref exists for.

### Persistence model

Two tables, and no per-tap row:

| Table | Grain | Purpose |
|---|---|---|
| `applause_counters` | one row per applaudable piece of content | authoritative total, unique viewers, peak rate, vendor/admin kill switch |
| `content_applause` | one row per (content, viewer) | lifetime claps, last accepted ref, sliding rate window, abuse flag |

A viewer who applauds 200 times writes one row and N accepted batches folded into it — engagement is aggregated at write time, which is what keeps the counter consistent after a failed request instead of losing or double-counting taps.

### Tenant posture

Applause is a cross-tenant mall surface, so it splits three ways, following the doctrine already used by the other engagement surfaces:

- **public reads** run under a platform (`SUPER_ADMIN`) context, because the counter row may belong to any tenant;
- **writes are attributed to the content's own tenant** (record-derived), exactly like `recordProductView`. Attributing them to the *viewer's* tenant would split one stream's counter across every tenant whose viewers watched it, and a viewer from a different tenant would silently fail the RLS `WITH CHECK` and drop the engagement — the failure mode that module 13 already fixed for product views;
- **admin/moderation reads** span all tenants, so they use the platform context.

Every scoped call uses `withFreshTenantContext`, not `withTenantContext`: the latter reuses an enclosing transaction and therefore the *caller's* tenant GUC, which would run these reads and writes under the wrong `app.tenant_id`.

### Real-time

Accepted applause on a live stream is broadcast to the Socket.io room `stream:<id>` as the **confirmed server total**, never as a client-supplied delta. A malicious client can trigger a broadcast; it cannot inject a number into another viewer's UI. Without a socket, the client falls back to a 30-second poll, so the total stays honest either way.

---

## 3. Abuse prevention

| Layer | Control |
|---|---|
| Transport | `applauseLimiter` — 60 requests/min, keyed by user id then IP |
| Service | per-(content, viewer) clap budget persisted on the row (default 120 claps / 60 s) |
| Service | per-submission clamp (`APPLAUSE_MAX_PER_REQUEST`, default 20) |
| Service | idempotency ref, so retries and replays cannot inflate the total |
| Service | budget-saturation heuristic flags a viewer who spends their whole per-window clap budget |
| Eligibility | applause is refused (409) unless the content is live/published |
| Kill switch | vendor or admin can turn applause off per content (403 thereafter) |
| Feature control | `streaming.applause` disabled ⇒ 423 on every write |

The clap budget lives on the **row**, not in process memory. An in-memory limiter would reset on every deploy, on every scale-out and for every reconnecting client — precisely when a bot retries.

Rate limits are configurable without a deploy: `APPLAUSE_MAX_PER_REQUEST`, `APPLAUSE_MAX_PER_WINDOW`, `APPLAUSE_WINDOW_MS`, and `APPLAUSE_ENABLED_TARGETS` (which content types accept applause at all). They are clamped to sane ranges at parse time, so a zero or negative value cannot silently switch the control off.

Applause is **not** an input to recommendations, popularity ranking or seller ranking anywhere in this change. If it is later used that way, the ranking rules need their own review — the burst flag and the per-viewer cap exist to make that possible, but nothing consumes them today.

---

## 4. Roles

| Role | Can |
|---|---|
| Guest | Read the public total. Cannot applaud (401) — engagement is attributable or it is not counted. |
| Customer | Applaud eligible content; see their own clap total. Cannot manage anyone's applause. |
| Vendor | Applause totals for **their own** content (`GET /applause/vendor/stats`); enable/disable applause on their own content. |
| Admin / Control Admin / Super Admin | Everything a vendor can do, on any content; review flagged engagement (`GET /applause/admin/suspicious`). |

Feature-level enable/disable uses the **existing** platform feature control system — no second admin surface was built. `streaming.applause` and `streaming.applause.realtime` are catalog entries like any other, with the same scheduling, audit trail and environment scoping. See `FEATURE_CONTROL_SYSTEM.md`.

---

## 5. API

| Method | Path | Auth | Notes |
|---|---|---|---|
| `GET` | `/api/v1/applause/:targetType/:targetId` | optional | total, unique viewers, `enabled`, `eligible`, `blockReason`, my total, limits |
| `POST` | `/api/v1/applause/:targetType/:targetId` | required | `{ count, clientRef }` → accepted, duplicate, total, myTotal |
| `PUT` | `/api/v1/applause/:targetType/:targetId/enabled` | vendor (own) / admin | `{ enabled }` |
| `GET` | `/api/v1/applause/vendor/stats` | vendor | totals + per-content breakdown |
| `GET` | `/api/v1/applause/admin/suspicious` | admin+ | flagged engagement, paginated |

`targetType` is `LIVE_STREAM`, `STREAM_SESSION` or `PRODUCT`.

Error codes: `400 INVALID_COUNT` / `INVALID_CLIENT_REF` / `INVALID_TARGET_TYPE` / `INVALID_TARGET_ID` · `401 UNAUTHORIZED` · `403 FORBIDDEN` / `APPLAUSE_DISABLED` · `404 *_NOT_FOUND` · `409 STREAM_NOT_LIVE` / `SESSION_NOT_LIVE` / `PRODUCT_NOT_AVAILABLE` · `423 FEATURE_DISABLED` · `429 APPLAUSE_RATE_LIMITED` (carries `retryAfterSec`).

---

## 6. Frontend

- `ApplauseButton` — floating control, bottom-right of the interaction area, inset clear of the video transport controls, the LIVE badge and page navigation. Renders **nothing** when the content is not applaudable, rather than a button that can only fail.
- Reactions come from a **fixed pool of 24 nodes** created lazily and reused; when the pool is exhausted a reaction is dropped rather than allocated. Only `transform`/`opacity` are animated, so a burst does not force layout on a phone that is decoding video.
- `prefers-reduced-motion` disables the burst and the press animation; the count still updates.
- Accessible name is stable (`Applaud`); the total is reachable via `aria-describedby` rather than a live region, because a label that changed on every tap would flood a screen reader.
- Taps never block on the network: the count moves optimistically and every response or broadcast overwrites it with the server's number.

Integrated into `frontend/src/components/live/LiveStreamPlayer.tsx` (live streams only) and the product detail page. Vendor and admin panels: `VendorApplausePanel` on the vendor analytics page, `SuspiciousApplausePanel` on admin content moderation.

---

## 7. Database

Migration `20261016000000_marketplace_applause` adds the `ApplauseTargetType` enum and the two tables, both with the standard `tenant_isolation` RLS policy. RLS table census moves 699 → 701.

`content_applause` carries `user_id`, so it is registered in the personal-data registry (`backend/src/services/dataSubjectRights.service.ts`) as **ERASE** — ordinary personal data with no retention duty. `applause_counters` holds no personal data.

A backfill audit file `backend/scripts/tenant-rls-marketplace-applause-backfill-audit.sql` keeps the one-audit-file-per-RLS-table invariant satisfied.

---

## 8. Verification

All of the following were run against this checkout.

**Unit + integration (backend).** `npm --prefix backend run test` — 210 files, 2494 tests passed offline. With a real PostgreSQL 17 and `WMPC_RUN_DB_TESTS=1`: **258 files, 3227 tests passed, 0 failed** on a freshly migrated database. `backend/tests/applause.test.ts` contributes 53 tests: 37 pure (clamping, budget, idempotency predicate, eligibility, the per-minute rate ceiling, budget-saturation flagging) and 16 DB-gated covering persistence, retry/replay safety, 6-way concurrency on one ref, `unique_users`, the budget 429, the clamp, vendor and admin kill switches, the customer-forbidden path, vendor scoping, the moderation flag, the feature toggle and cross-tenant attribution.

**Frontend.** `npm --prefix frontend run test` — 11 files, 179 tests passed. `frontend/tests/components/ApplauseButton.test.tsx` covers the accessible name, optimistic counting, burst coalescing (8 taps → 1 request), pool reuse under 60 taps, reduced motion, the cooldown state and the socket room join/leave.

**End-to-end over HTTP.** `node scripts/pg-evidence/applause-e2e.mjs` against the running API (Express + Prisma + PostgreSQL under RLS, test users supplied via E2E_* environment variables) — **28 checks passed, 0 failed**: stream create/start, public state, applaud, persistence across a fresh read, clientRef replay, second viewer, guest 401, over-cap clamp, absurd-delta 400, budget 429 with retry-after, vendor console, kill switch, customer-forbidden, validation, end-of-stream 409, unknown content 404, unknown target type 400, product applause.

**Gates.** `typecheck`, `lint` (backend and frontend), `db:migrate:baseline:check`, `openapi:check`, `events:check`, `graphql:check`, `inventory:check`, `privacy:check`, `sdk:check`, `docs-portal:check`, `diagrams:check`, `security:check`, `capability:check`, `docs:check` — all pass.

---

## 9. Limitations

Stated plainly rather than papered over.

1. **No daily time series.** `content_applause` aggregates per (content, viewer); there is no per-day rollup, so vendor analytics show totals, unique viewers and peak rate — not a trend curve. A "last 30 days" chart would have to be invented from data that does not exist. Adding one needs a daily rollup table.
2. **Taps lost on hard navigation.** If a viewer navigates away with taps still buffered and no request in flight, those few taps are lost. They were never confirmed, so the persisted counter stays correct — it simply excludes them. A `navigator.sendBeacon` tail-flush was considered and rejected: it cannot carry the `Authorization` header this endpoint requires, so it would always be rejected while looking like a guarantee.
3. **No replay applause.** A recorded stream is `ENDED`, and applause is refused. Replays could be made applaudable by widening `contentAcceptsApplause`, which is a product decision, not a technical gap.
4. **Single-instance rate limiter at the transport layer.** `applauseLimiter` uses `express-rate-limit`'s in-memory store, matching every other limiter in this codebase. The service-level clap budget is persisted and therefore correct across instances; only the coarse requests-per-minute cap is per-process.
5. **The abuse heuristic is a budget-saturation threshold, not a bot classifier.** It flags a viewer who spends their entire per-window clap budget — the machine-like signal — for human review, and is keyed on the accumulated window tally rather than an extrapolated per-minute rate (a fresh window has near-zero elapsed time, so extrapolating even a couple of claps across a full minute would flag every ordinary first tap). It does not attempt device fingerprinting or behavioural analysis, and it does not act automatically.
6. **Applause is not wired into ranking.** Nothing consumes the totals for recommendations or seller ranking today. Doing so would need its own manipulation review.

---

## 10. Files

**Backend**
`backend/prisma/schema.prisma` · `backend/prisma/migrations/20261016000000_marketplace_applause/migration.sql` · `backend/src/services/applause.service.ts` · `backend/src/controllers/applause.controller.ts` · `backend/src/routes/applause.routes.ts` · `backend/src/routes/index.ts` · `backend/src/socket/index.ts` · `backend/src/config/env.ts` · `backend/src/middleware/rateLimit.middleware.ts` · `backend/src/middleware/errorHandler.ts` · `backend/src/services/platformFeatureControl.catalog.ts` · `backend/src/services/dataSubjectRights.service.ts` · `backend/scripts/tenant-rls-marketplace-applause-backfill-audit.sql`

**Frontend**
`frontend/src/components/applause/ApplauseButton.tsx` · `frontend/src/components/applause/VendorApplausePanel.tsx` · `frontend/src/components/applause/SuspiciousApplausePanel.tsx` · `frontend/src/hooks/useApplause.ts` · `frontend/src/lib/applauseClient.ts` · `frontend/src/lib/applauseParticles.ts` · `frontend/src/app/globals.css` · `frontend/src/components/live/LiveStreamPlayer.tsx` · `frontend/src/app/products/[id]/page.tsx` · `frontend/src/app/vendor/analytics/page.tsx` · `frontend/src/app/dashboard/admin/content-moderation/page.tsx`

**Tests**
`backend/tests/applause.test.ts` · `backend/scripts/pg-evidence/applause-e2e.mjs` · `frontend/tests/components/ApplauseButton.test.tsx` · `frontend/tests/lib/applauseClient.test.ts` · `frontend/tests/lib/applauseParticles.test.ts`
