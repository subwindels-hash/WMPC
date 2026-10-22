# Real-time web ⇄ mobile synchronization

Status: **implemented, tested and documented** on `arena/f15fdbde-wmpc`
(commit `eaacc0a`, extended by the Session-40 search/AI work). This is the
architecture record for section 1 of the sync/search/AI specification.

## 1. What existed before, and what was reused

The platform already had one backend, one PostgreSQL database, one JWT/tenant auth
model, one RBAC permission graph, one Socket.IO server (`backend/src/socket/index.ts`)
and row-level security on every tenant-bound table. The delivery therefore **adds a
sync layer** instead of a second data path:

| Reused as-is | Why it matters |
| --- | --- |
| `withTenantContext()` + GUCs | every event row and every replay read is tenant-scoped by the database, not by application filters |
| JWT auth (`authenticate`) + `X-Tenant-ID` | Socket.IO handshakes use the *same* access token and tenant header as REST |
| `requirePermission` / role model | room subscription is authorised server-side against the caller's role |
| existing REST services | clients never merge event payloads into state; they re-read the API that owns the data |
| wallet ledger + order transactions | money and orders stay server-authoritative; no balance or status is ever taken from an event |

New infrastructure (only what did not exist): a transactional outbox table, a
catalogue of event names/audiences, a dispatcher with retries and a dead-letter
state, a room-authorising socket layer, and one sync client per app.

## 2. Architecture

```
business transaction (product / order / wallet / notification / announcement / feature)
        │  same DB transaction
        ▼
realtime_events  (id, type, audience, tenant_id, aggregate, payload, event_key UNIQUE, attempts…)
        │  post-commit wake-up (onPostCommit) + 1s poll safety net
        ▼
dispatcher  ── sanitise → roomsForAudience() → hub.broadcast()
        │                                   ├── Socket.IO rooms
        │                                   └── replay cursor (monotonic id)
        ▼
clients (web + mobile)
   socket → SSE (web) → polling fallback
   de-duplicate on envelope.id, persist cursor, catch up with GET /realtime/events?since=
   never trust payload: re-read the owning API
```

Key files:

| File | Role |
| --- | --- |
| `backend/src/realtime/eventCatalog.ts` | pure catalogue: names, aliases, audiences, rooms, sanitisation |
| `backend/src/realtime/outbox.service.ts` | `publishRealtime` / `publishRealtimeInTx`, `markDispatched`, cursor helpers |
| `backend/src/realtime/dispatcher.ts` | claim → broadcast → mark, exponential backoff, dead-letter after 8 attempts |
| `backend/src/realtime/retryPolicy.ts` | `MAX_ATTEMPTS`, `backoffMs(n) = min(2000·2ⁿ⁻¹, 300000)` |
| `backend/src/routes/realtime.routes.ts` | `/realtime/health`, `/realtime/events?since=&limit=` (authorised replay) |
| `backend/src/socket/index.ts` | authenticated handshake, room join, `realtime:subscribe` authorisation |
| `backend/prisma/migrations/20261022120000_realtime_platform_sync/` | table, enum, indexes, RLS + FORCE |
| `frontend/src/lib/realtime.ts` | one client: socket → SSE → polling, dedupe, cursor, resync |
| `frontend/src/store/{realtimeSlice,realtimeMiddleware}.ts` | domain revisions + coalesced refetch |
| `mobile/src/services/realtime.service.ts` | same contract, AppState-aware (background ↔ foreground) |
| `backend/scripts/realtime-e2e.mjs` | four-device acceptance run against PostgreSQL |

## 3. Event catalogue (audience and rooms)

| Event | Default audience | Rooms |
| --- | --- | --- |
| `product.created` / `.updated` / `.deleted` | public catalogue | `topic:catalog` |
| `inventory.updated` | public catalogue + vendor | `topic:catalog`, `vendor:<id>` |
| `promotion.updated` | public | `topic:promotions` |
| `order.created` / `.status_changed` / `.cancelled` | customer + vendor + **back office** | `user:<id>` (both parties), `role:ADMIN`, `role:SUPER_ADMIN` |
| `payment.confirmed` / `payment.refunded` | owner + admins | `user:<id>`, `role:ADMIN` |
| `wallet.balance_updated` / `wallet.transaction_created` | owner only | `user:<id>` |
| `notification.created` / `notification.read` | owner only | `user:<id>` |
| `message.created` | conversation members | `user:<id>` |
| `announcement.published` | public | `topic:content` |
| `feature.updated` / `settings.updated` | public | `topic:platform` |
| `service.listing_created` / `_updated` / `_paused`, `service.profile_updated` | public catalogue | `topic:services`, `topic:catalog` |
| `booking.created` / `booking.updated` | customer + provider | `user:<id>` (both parties) |

Rules enforced in `eventCatalog.ts`:

- **USER-scope events never fan out to a tenant room.** Only explicitly tenant-scoped
  events reach `tenant:<id>`; a super admin may inspect a tenant feed explicitly.
- Order/payment/booking events carry `backOffice: true`, which adds the admin rooms —
  the back office sees operational events without receiving customer wallet traffic.
- Payloads are allow-listed per event and sanitised again before broadcast
  (`password`, `token`, `secret`, `card`, `cvv`, `kyc`, `authorization` never leave the
  backend; the E2E run asserts this on the wire).

## 4. Client contract (identical on web and mobile)

1. **Connect** with the access token and tenant header; the server joins the caller's
   own rooms. Extra rooms go through `realtime:subscribe`, which the server validates
   (`canJoinRoom`) and rejects unauthorised rooms.
2. **Receive** an envelope `{ id, type, at, aggregateType, aggregateId, payload }`.
3. **De-duplicate** on `id` (at-least-once delivery: reconnect, replay and retry can
   all repeat an envelope).
4. **Persist the cursor** (`localStorage` on web, `AsyncStorage` on mobile) and, on
   reconnect or app foreground, call `GET /realtime/events?since=<cursor>` to replay
   everything missed. Replay is authorised per event with the same audience rules.
5. **Invalidate, never merge**: bump a domain revision, let the existing loader re-hit
   the authoritative API. `sync.required` (cursor too old / gap) triggers a full
   refresh of every domain.
6. **Fallback**: if sockets are blocked, the client polls the replay endpoint; if the
   API itself is unreachable, screens keep their last data and show their normal error
   state (no fake state is fabricated offline).

Background handling on mobile uses `AppState` (disconnect while backgrounded, immediate
catch-up on resume). Order/payment/bookings always carry an **idempotency key**; the
E2E run proves a retried order returns the original order and creates exactly one row.

## 5. Security model

- Authentication on connect; an invalid token closes the connection.
- Room authorisation server-side (`canJoinRoom`), including role rooms and tenant rooms.
- Replay authorisation per event (`canReceiveEvent`) — `GET /realtime/events` never
  returns another user's private events (verified: the stranger device receives
  113 public events and zero private ones).
- Tenant isolation in the database: `realtime_events` is `FORCE ROW LEVEL SECURITY`
  with the standard `tenant_isolation` policy; platform-global rows are written under
  the platform identity (`SUPER_ADMIN`), never with a NULL GUC.
- Payload sanitisation (allow-list + secret scrubbing) and no PII in logs.
- Clients never trust payloads for authorisation or money: wallet balances come from
  the ledger, order status from the order API, permissions from the server on every
  request.

## 6. Conflict handling

- Records are **versioned** (`updated_at`, `revision` in event payloads); the client
  discards stale envelopes (`id` ≤ cursor) and re-reads the record.
- **Catalogue writes are last-write-wins** with optimistic concurrency on the record's
  `updated_at` (E2E: two edits → final price ₦3,600, and a client-supplied wallet
  balance is ignored — the ledger stays at ₦30,000).
- **Money and bookings are never last-write-wins**: they run in DB transactions with
  idempotency keys and ledger rows; a conflict surfaces as a normal API error, never as
  a silent overwrite.

## 7. Testing and evidence

| Layer | Command | Result |
| --- | --- | --- |
| Backend unit/integration (catalogue, rooms, sanitisation, dispatcher) | `npx vitest run tests/realtimeSync.test.ts` | **21 passed** |
| Web client (dedupe, cursor, domains, middleware coercion) | `npx vitest run tests/store/realtimeSync.test.ts` | **13 passed** |
| Mobile client (same contract, AppState, catch-up) | `npx jest __tests__/realtimeSync.test.ts` | **12 passed** |
| End-to-end, real PostgreSQL + real sockets | `npm run test:e2e:realtime` | **33 / 33 checks** |

Full transcript: [`docs/ops/realtime-acceptance-2026-10-22.md`](../ops/realtime-acceptance-2026-10-22.md).

Acceptance criteria → evidence:

| # | Criterion | Evidence |
| --- | --- | --- |
| 1 | Product added on web → appears on mobile | E2E 1 (`product.created` on `topic:catalog`, no reload) |
| 2 | Price changed on mobile → web updates | E2E 2–3 (`product.updated` + `inventory.updated`, stock 7) |
| 3 | Service availability edited on both | Session 40: `service.listing_updated` / `booking.*` events + DB suite |
| 4 | Order visible identically on web/mobile | E2E 4 + 11 (same order id on both, one row per idempotency key) |
| 5 | Wallet balance ledger-derived on both | E2E 5 (balance 30,000 from `wallet.transaction_created`, API re-read) |
| 6 | Disconnect/reconnect catch-up | E2E 8 (2 missed updates replayed from cursor, no duplicates) |
| 7 | Simultaneous edits: deterministic outcome | E2E 9 (last write cost ₦3,600; wallet value rejected) |
| 8 | Duplicate/reconnect/delayed message: no duplicates | E2E 8 + 11 (dedupe on `id`, idempotency key) |
| 9 | No cross-user access | E2E 4, 5, 10 (stranger: 0 private events; unauthorised room denied) |
| 10 | Authorisation on every subscription | `canJoinRoom` unit tests + E2E 10 |
| 11 | Private events never leak | `canReceiveEvent` replay tests + E2E 10 |
| 12 | No secrets/PII in events | 6 sanitisation unit tests + E2E 1 assertion |

## 8. Deployment

1. Apply migration `20261022120000_realtime_platform_sync` (creates the table, indexes,
   RLS policy and FORCE). It is additive; no existing table changes.
2. Deploy the backend. The dispatcher starts with the process
   (`[realtime] dispatcher started (every 1000ms)`); a single instance is sufficient,
   and `claimPending` uses `FOR UPDATE SKIP LOCKED` so multiple instances are safe.
3. Deploy web and mobile clients. They degrade gracefully when the socket layer is
   unavailable (SSE → polling → last-known data plus the normal error state).
4. Optional: a Redis adapter for multi-node fan-out; the outbox and cursor remain the
   source of truth either way.
5. Verify on staging: `npm run test:e2e:realtime` plus the monitoring queries in the
   runbook.

## 9. Monitoring, retries and rollback

See [`docs/ops/realtime-runbook.md`](../ops/realtime-runbook.md): outbox pending/dead
counts, dispatcher duration, delivery failures, reconnect rate, replay volume, plus the
exact SQL to inspect or re-drive a stuck event.

Rollback: stop the dispatcher (feature flag or process), drop the `realtime_events`
table and the clients fall back to normal request/response. No business table was
modified, so commerce, wallet and bookings are unaffected.

## 10. Known limitations

- Web uses SSE as the second transport and **polling** as the third; there is no
  service-worker push. Mobile uses socket + polling on foreground resume.
- No multi-node Redis adapter is installed by default (single-node fan-out is
  verified; the outbox is already safe for horizontal scaling).
- Presence/typing indicators are out of scope.
- Replay is capped (`limit` ≤ 500 envelopes); a client far behind receives
  `sync.required` and performs a full refresh instead of replaying thousands of rows.
