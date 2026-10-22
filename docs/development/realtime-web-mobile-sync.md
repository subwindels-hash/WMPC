# Real-time web ⇄ mobile synchronization

**Status:** implemented and verified against PostgreSQL + two live Socket.IO clients
**Scope:** one backend, one database, one event bus for the web app, the mobile app and any other client (Telegram/WhatsApp bots, partner API).
**Owner:** platform (backend) / web + mobile clients.

---

## 1. What problem this solves

Web and mobile already talked to the same API and the same PostgreSQL database,
so data was consistent *after a reload*. The gap was **notification** and
**convergence**:

* an admin/vendor change on the web did not reach a phone that was already open;
* a stock or order-status change on the phone did not reach an open dashboard;
* a dropped connection silently left a screen stale;
* there was no durable record of "what changed", so nothing could catch up.

The fix is a transactional outbox + Socket.IO fan-out, with every client
implementing the same contract. No screen was redesigned, no endpoint was
replaced, and no business data was duplicated into the client stores.

---

## 2. Code audit (what existed, what was reused, what was added)

### Reused as-is

| Concern | Existing implementation | Reuse decision |
| --- | --- | --- |
| Auth | `src/middleware/auth.middleware.ts` (`authenticate`, `optionalAuthenticate`) | Same JWT, same roles. Sockets verify the same access token. |
| Tenant / RLS | `src/config/database.ts` (`withTenantContext`, `getServiceContext`), 718 tables with `tenant_isolation` | Every outbox read/write obeys the same GUC contract as the rest of the app. |
| Socket server | `src/socket/index.ts` (chat, WebRTC, streams, auctions, `realtime:subscribe`) | The platform bus mounts **into** the existing server; no second listener, no second port. |
| DB schema | `backend/prisma/schema.prisma` (737 models) | One new table (`realtime_events`); no existing table changed. |
| Web data layer | `frontend/src/store/*` (Redux Toolkit slices + thunks) | Events re-run the existing thunks; no second cache. |
| Mobile data layer | `mobile/src/store/*` + `src/services/*` | Same; screens opt in with `useRealtimeRevision`. |
| Idempotency | `Idempotency-Key` on `POST /orders`, checkout keys on mobile | Unchanged; the acceptance run proves a replayed checkout creates one order. |

### Added

| File | Purpose |
| --- | --- |
| `backend/src/realtime/eventCatalog.ts` | Event names, aliases, audience rules, room names, payload sanitisation (pure, no I/O). |
| `backend/src/realtime/outbox.service.ts` | `publishRealtimeInTx` / `publishRealtime`, claim/ack/fail, replay query, health. |
| `backend/src/realtime/dispatcher.ts` | One dispatch tick: claim → resolve rooms → broadcast → ack, with dead-lettering. |
| `backend/src/realtime/retryPolicy.ts` | Attempt ceiling + exponential backoff (pure, unit-tested). |
| `backend/src/realtime/index.ts` | Dispatcher loop lifecycle, stats, hub wiring. |
| `backend/src/routes/realtime.routes.ts` | `GET /realtime/events` (catch-up), `GET /realtime/stream` (SSE), `GET /realtime/health`. |
| `backend/prisma/migrations/20261022120000_realtime_platform_sync/` | `realtime_events` + enum + indexes + FORCE RLS + grants. |
| `frontend/src/lib/realtime.ts` | Web transport: socket → SSE → polling, cursor, de-duplication, lifecycle resume. |
| `frontend/src/store/realtimeSlice.ts` | Connection state + per-domain revisions. |
| `frontend/src/store/realtimeMiddleware.ts` | Turns an event into one coalesced re-read of the existing thunks. |
| `frontend/src/hooks/useRealtime*.ts`, `components/realtime/RealtimeSync.tsx` | Store wiring + page opt-in (`useRealtimeRevision`). |
| `mobile/src/services/realtime.service.ts` | The same contract with `AppState` resume and `AsyncStorage` cursor. |
| `mobile/src/store/realtime*.ts`, `hooks/useRealtime*.ts`, `components/RealtimeBridge.tsx` | Mobile wiring. |
| `backend/tests/realtimeSync.test.ts` | 21 pure tests: catalogue, authorization, replay ACL, sanitisation, dispatcher, two-client sync. |
| `frontend/tests/store/realtimeSync.test.ts` | 13 tests: routing, reducer, rooms, coalescing. |
| `mobile/__tests__/realtimeSync.test.ts` | 12 tests: routing, reducer, rooms, cursor monotonicity. |
| `backend/scripts/realtime-e2e.mjs` | 33–34-check acceptance run against the real API + DB + sockets. |

### Modified (producers only add a publish call after commit)

`services/product.service.ts`, `order.service.ts`, `wallet.service.ts`,
`notification.service.ts`, `announcement.service.ts`,
`platformFeatureControl.service.ts`, `routes/index.ts`, `index.ts`,
`socket/index.ts`, `prisma/schema.prisma`, `package.json`.

Nothing in those services changed its business logic: each hook publishes
*after* the transaction commits (or inside it, for wallet, so the event and the
ledger row cannot disagree).

---

## 3. Shared models, APIs and features

### 3.1 The one new model

```prisma
enum RealtimeEventStatus { PENDING FAILED DISPATCHED DEAD }

model RealtimeEvent {
  id              BigInt   @id @default(autoincrement())   // cursor
  event_key       String   @unique                          // idempotent publish
  type            String
  tenant_id       Int?
  aggregate_type  String?
  aggregate_id    String?
  audience        Json                                      // who may see it
  payload         Json                                      // sanitised, data-free hints
  status          RealtimeEventStatus @default(PENDING)
  attempts        Int      @default(0)
  next_attempt_at DateTime @default(now())
  dispatched_at   DateTime?
  last_error      String?
  created_at      DateTime @default(now())
}
```

`id` is the synchronization cursor. `event_key` makes a retried producer
idempotent instead of duplicated; when an aggregate can change more than once,
the producer passes a `discriminator` (product `updated_at`, wallet ledger id,
order `from->to` status) so each state gets its own key.

### 3.2 Event catalogue

| Event | Default audience | Rooms |
| --- | --- | --- |
| `product.created` / `.updated` / `.deleted` | public catalogue | `topic:catalog` |
| `inventory.updated` | public catalogue | `topic:catalog` |
| `order.created` / `.status_changed` / `.cancelled` | customer + vendor + back office | `user:<id>`, `role:ADMIN`, `role:SUPER_ADMIN` |
| `payment.confirmed` / `payment.refunded` | owner + admins | `user:<id>`, `role:ADMIN` |
| `wallet.balance_updated` / `wallet.transaction_created` | owner only | `user:<id>` |
| `notification.created`, `message.created`, `cart.updated` | owner only | `user:<id>` |
| `vendor.profile_updated` | public vendors | `topic:vendors` |
| `announcement.published` | public content | `topic:content` |
| `settings.updated`, `feature.updated` | public platform | `topic:platform` |
| `user.role_updated`, `user.suspended` | super admins | `role:SUPER_ADMIN` |
| `service.listing_created`, `promotion.updated`, `support.updated`, `subscription.updated`, `booking.updated` | as above | topic / role / owner |

Aliases are accepted for producers that used different names
(`product.price_changed`, `payment.succeeded`, `order.updated`, …) and are
normalised to the canonical type before storage.

### 3.3 APIs (mounted at `/api/v1/realtime`, additive)

| Endpoint | Auth | Purpose |
| --- | --- | --- |
| `GET /realtime/events?since=<id>&limit=<n>` | optional | Catch-up replay. The caller only ever sees rows `canReceiveEvent` allows. `meta.latest` is the new cursor, `meta.fullSyncRequired` asks for a full re-read. |
| `GET /realtime/stream?since=<id>` | optional | Server-Sent Events fallback (one-way) with heartbeat and `retry: 3000`. |
| `GET /realtime/health` | admin | Outbox depth (`pending`, `failed`, `dead`, `latestEventId`) + dispatcher counters. |

Live delivery uses the existing Socket.IO server:

* server → client event `realtime:event` with
  `{ id, type, at, aggregateType, aggregateId, payload }`;
* client → server `realtime:subscribe` / `realtime:unsubscribe` (max 50 rooms
  per request, every room authorised server-side).

### 3.4 Feature coverage

Catalogue, vendors, carts/orders, payments/wallet, accounts, messages and
notifications, promotions/announcements, settings/permissions and the
service/booking/subscription/ticket families all publish. Media changes ride on
`product.updated` with a `revision` (the updated-at epoch) that clients append
to image URLs — the file itself is stored by the existing object storage, and
the event only says "re-fetch this row".

---

## 4. Architecture

```
write (HTTP)                                   read (HTTP)
   │                                                ▲
   ├─ BEGIN                                        │  authoritative data
   │   business row  ────────────────────────────► │
   │   realtime_events row  (same tx, sanitised)   │
   └─ COMMIT                                       │
        │                                          │
        ▼                                          │
  dispatcher (1s tick) ── claim PENDING ──► rooms ──┴─► Socket.IO ─► web / mobile
        │                                    │              └─► replay + dedupe
        └─ ack (DISPATCHED) / retry (FAILED) / dead-letter (DEAD)
```

* **Atomic publish.** The event row commits or rolls back with the business
  write, so a UI never announces a change the server refused.
* **At-least-once.** A crash between broadcast and ack re-delivers the same
  `id`; clients de-duplicate, and money is always re-read from the API.
* **Ordered.** `id` ascending; the cursor doubles as the resume point.
* **Bounded fan-out.** Only rooms are used, never a global broadcast; a
  tenant-scoped event never lands in another tenant's room.

### 4.1 Client contract (identical on web and mobile)

1. Connect (socket) and subscribe to `topic:catalog|content|platform` plus your
   own `user:<id>`, `role:<ROLE>`, `vendor:<id>`, `tenant:<id>`.
2. On every `realtime:event`: ignore an `id` already seen; advance the cursor;
   emit an invalidation, never a business value.
3. On connect/reconnect, tab focus or `AppState` resume: `GET /realtime/events?since=<cursor>`.
4. If sockets fail, fall back to SSE (web) or polling (mobile); if the replay
   says `fullSyncRequired`, re-read the bounded lists instead of replaying
   forever.
5. Never write money from an event. `wallet.balance_updated` is a hint;
   `GET /wallet` is the answer.

### 4.2 Why the client stores stay small

An event bumps `state.realtime.revisions[domain]`. The middleware then re-runs
the thunk the page already uses (`fetchProducts`, `fetchOrders`, `fetchWallet`,
`fetchNotifications`, `fetchProfile`, …), coalesced per domain (≈1.2–2 s). Pages
with bespoke loaders call `useRealtimeRevision('vendors', load)`.

---

## 5. Migration

```bash
cd backend
npx prisma migrate deploy                 # or: npm run db:local:migrate for the embedded dev DB
npx prisma generate                       # offline sandbox: node scripts/prisma-generate-offline.cjs
```

`20261022120000_realtime_platform_sync/migration.sql` creates `realtime_events`
(BIGSERIAL, unique `event_key`, indexes on `status+next_attempt_at`,
`tenant_id`, `created_at`), enables **and forces** RLS with the standard
`tenant_isolation` policy, and grants to `wmpc_runtime`.

Rollback is a single, additive `DROP TABLE realtime_events;` — no existing table
is touched, and the clients degrade to "no live updates" without erroring.

---

## 6. Security

| Risk | Control |
| --- | --- |
| Reading another account's events | Rooms are authorised on every `realtime:subscribe`; `canReceiveEvent` applies the *same* rules to replay, so guessing a cursor or room yields nothing. |
| Cross-tenant leakage | `tenant:<id>` is used only for tenant-scoped events; user-scoped events never fan into a tenant room. Super admins may inspect a tenant explicitly. |
| Role change / suspension | The socket re-resolves the user on connect; the REST layer revalidates permissions per request, and `user.role_updated` makes clients re-read the profile, so a demoted admin loses the UI immediately. |
| Secrets in payloads | `sanitizeRealtimePayload` deep-strips passwords, tokens, card data, KYC/bank identifiers at every level before the row is written. |
| Admin actions | `feature.updated` / `settings.updated` are published without admin notes, IPs or actor PII; the existing audit tables remain the record of who did what. |
| Financial tampering | Events are hints only; no balance, price or status is ever accepted from a payload. Wallet writes stay in the ledger transaction with idempotency keys. |

Verified in the acceptance run: a stranger account receives zero
`order.*`/`wallet.*` events, and its replay contains only public rows; a
subscription attempt to `user:<other>` and `role:SUPER_ADMIN` is denied by the
server.

---

## 7. Conflict and idempotency rules

* **Catalogue / inventory** — last write wins at the row level, and each write
  produces its own event (keyed by revision), so the latest value is the one
  every device converges on. Two devices editing the same product end at the
  same price; the run asserts the final value is the last accepted write.
* **Orders** — a retried checkout with the same `Idempotency-Key` returns the
  same order and emits no second `order.created` (asserted).
* **Payments / wallet** — append-only ledger, atomic increments, per-transaction
  idempotency; an event can never overwrite a balance. A conflicting client
  value is ignored because the client never sends one.
* **Order status** — transitions are keyed `${from}->${to}`; a repeated
  transition is deduplicated, two different transitions both notify.

---

## 8. Tests and evidence

```bash
cd backend  && npx vitest run tests/realtimeSync.test.ts     # 21 passed
cd frontend && npx vitest run tests/store/realtimeSync.test.ts # 13 passed
cd mobile   && npx jest __tests__/realtimeSync.test.ts        # 12 passed

# full suites
cd backend  && npx vitest run            # 2997 passed, 2 pre-existing census failures
cd frontend && npx vitest run            # 782 passed / 98 files
cd mobile   && npx jest                  # 135 passed

# end-to-end: real API, real PostgreSQL, four live devices
cd backend && npm run db:local && npm run db:local:migrate \
           && npm run db:local:reference && npm run db:seed:demo
npm run dev:local                        # terminal 2
node --env-file=.env.local --import tsx scripts/realtime-e2e.mjs
```

The acceptance script drives the running server over HTTP and Socket.IO and
prints one line per check. Latest run: **33/33 checks passed**
(transcript: [`docs/ops/realtime-acceptance-2026-10-22.md`](../ops/realtime-acceptance-2026-10-22.md)), including
product create/update reaching the phone, vendor stock reaching the web, order
notification to vendor **and** admin but not to an unrelated customer, wallet
credit + ledger entry, announcement publication, a Super-Admin feature toggle
still blocking the feature, offline replay without duplicates, deterministic
conflict resolution, a retried checkout producing one order, and a drained
outbox.

### Acceptance criteria → evidence

| # | Criterion | Where it is proven |
| --- | --- | --- |
| 1 | Product created by the back office appears on mobile | e2e check 1 (`product.created` on the mobile socket; RBAC note below) |
| 2 | Price change appears live | e2e check 2 (`product.updated` with the new price + `inventory.updated`) |
| 3 | Mobile vendor stock change appears on web | e2e check 3 |
| 4 | New order notifies vendor + admin | e2e check 4 (and negative check for a stranger) |
| 5 | Payment updates order + wallet everywhere | e2e check 5 (balance event + ledger event + API agreement) |
| 6 | Announcement on web → mobile notification | e2e check 6 |
| 7 | Super Admin toggle respected, feature still blocked | e2e check 7 (event on mobile + `state DISABLED` from the API) |
| 8 | Disconnect/reconnect without duplicates | e2e check 8 + unit dedupe tests (web/mobile/backend) |
| 9 | Conflicting edits resolved | e2e check 9 + `wallet` conflict assertions |
| 10 | Unauthorized users get no private events | e2e check 10 (live + replay + room denial) + 9 unit authorization tests |
| 11 | Changes persist across restarts | e2e check 12 (durable cursor replayed by a fresh client) |
| 12 | Existing designs intact | No component style, layout or copy changed; the web bridge and the mobile bridge render `null` |

---

## 9. Known limitations and exclusions

* **RBAC reality check.** The seeded `ADMIN` role has `products:read/update/delete`
  but **not** `products:create`, and `product.service.updateProduct` enforces
  `product.vendor_id === actor`. The acceptance run therefore exercises the
  catalogue write through the owning vendor account (the same event path the
  admin console uses once the permission is granted). Granting
  `products:create` to `ADMIN` is a policy decision, not a code change — the
  sync path is identical either way.
* **Excluded by design.** Presence/typing indicators, voice/video signalling
  (already handled by the existing chat/WebRTC layer), granular field-level
  sync (the wire format is row-level invalidation), and offline *write* queues
  for commerce actions — writes still require the server; only the notification
  path is queued. Deliberate: a queued order without a round-trip would break
  the price/stock/idempotency guarantees.
* **Retention.** `realtime_events` is append-only today. A retention job
  (drop `DISPATCHED` rows older than N days, keep the max id as the floor) is
  specified in the runbook but not implemented, because the replay endpoint is
  already capped (500 rows) and clients fall back to a full re-read.
* **SSE token handling.** The web fallback uses `fetch` + `ReadableStream`
  rather than `EventSource` so the bearer token never appears in a URL.
* **Pre-existing issues found, not introduced:** two census pins in
  `tests/tenantIsolationTenantContextAdoption.test.ts` are stale at `HEAD`
  (1046 vs 1045 spans; 5 vs 6 `authUserWriteContext` hits) — verified against
  `git archive HEAD`, left untouched rather than silently re-pinned. `GET /wallet`
  returns 500/P2002 when a wallet row exists with a different tenant than the
  request (demo fixture only) — logged for the wallet owner.

---

## 10. Deployment, monitoring, rollback

See [`docs/ops/realtime-runbook.md`](../ops/realtime-runbook.md) for the
step-by-step procedure, dashboards, alert thresholds, rollback and recovery.

Short version:

1. Deploy the backend first (migration is additive; the dispatcher starts only
   when `NODE_ENV !== 'test'`).
2. Deploy web and mobile (both tolerate a missing backend: they simply show
   static data and retry).
3. Watch `GET /realtime/health`: `outbox.pending` should stay near zero,
   `outbox.dead` must stay zero, `dispatcher.failed` flat.
4. Rollback = disable the client bridge (feature flag / redeploy previous
   bundle), then drop the table; nothing else depends on it.

**Staging verification is required before production**, per the project rule;
the acceptance script above is the staging gate.
