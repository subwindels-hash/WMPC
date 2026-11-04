# Enterprise Event Catalog

<!-- GENERATED FILE -- DO NOT EDIT BY HAND. -->
<!-- Regenerate: node scripts/generate-event-catalog.mjs -->
<!-- Verify:     node scripts/generate-event-catalog.mjs --check -->

Satisfies Enterprise Specification **STEP 202** (Enterprise Event Catalog) and
**STEP 224** (Enterprise Event Repository).

Every entry below is derived from source at generation time:

| Property | Derived from |
|---|---|
| Event names | `FINANCIAL_EVENT_TYPES` in `src/services/financialEvents.service.ts` |
| Producers | `FINANCIAL_EVENT_EMITTERS` + event-name domain prefix |
| Consumers | `FINANCIAL_EVENT_CONSUMERS` routing matrix (same file) |
| Retry / backoff / DLQ | `defaultJobOptions` in `src/queue/queueProducers.ts` and `src/queue/notificationQueue.ts` |
| Envelope + retention | `FinancialDomainEvent` model in `prisma/schema.prisma` |

---

## 1. Event envelope

Every event is persisted to `financial_domain_events` before dispatch, so the
bus is durable and replayable rather than fire-and-forget.

| Field | Type | Notes |
|---|---|---|
| `id` | `Int` | — |
| `event_key` | `String` | deterministic dedupe key, e.g. pi:WMPC-123:succeeded |
| `event_type` | `String` | see FINANCIAL_EVENT_TYPES in financialEvents.service.ts |
| `aggregate_type` | `String?` | payment_intent\|vendor_settlement\|bank_transfer\|reconciliation\|recovery_case |
| `aggregate_id` | `String?` | — |
| `tenant_id` | `Int?` | — |
| `payload` | `Json` | — |
| `emitted_by` | `String` | PAYMENT_ENGINE\|SETTLEMENT_ENGINE\|REVENUE_GUARDIAN\|GIFT_CARD\|WEBHOOK_GATEWAY\|SYSTEM |
| `status` | `String` | RECEIVED\|DELIVERED\|PARTIAL\|DEAD |
| `deliveries` | `Json` | [{consumer, ok, detail?, at}] — full audit trail |
| `attempts` | `Int` | — |
| `last_error` | `String?` | — |
| `occurred_at` | `DateTime` | — |
| `delivered_at` | `DateTime?` | — |
| `created_at` | `DateTime` | — |

**Idempotency.** Emission is deduped on `event_key`, which is `@unique` and
built deterministically by `eventKeyFor({prefix, aggregate, outcome})` — never
time- or random-seeded. Re-emitting the same logical event is therefore a no-op,
which is what makes at-least-once delivery safe.

**Delivery status.** `status` ∈ `RECEIVED` | `DELIVERED` | `PARTIAL` | `DEAD`.
Each attempt appends `{consumer, ok, detail?, at}` to the `deliveries` JSON array,
giving a per-consumer audit trail on the event row itself.

## 2. Transport & delivery policy

Dispatch is **inline by default**; the BullMQ queue below is the opt-in async path.

| Queue | Redis key | Attempts | Backoff | Keep completed | Keep failed |
|---|---|---|---|---|---|
| `notifications` | `wmpc-notifications` | 5 | exponential, 2000ms | 500 | 200 |
| `knowledgeSync` | `wmpc-knowledge-sync` | 3 | exponential, 5000ms | 200 | 100 |
| `subscriptions` | `wmpc-subscriptions` | 3 | exponential, 5000ms | 500 | 500 |
| `events` | `wmpc-events` | 3 | exponential, 5000ms | 500 | 500 |
| `windelsEvents` | `wmpc-windels-events` | 5 | exponential, 5000ms | 1000 | 1000 |
| `aiWorkforce` | `wmpc-ai-workforce` | 1 | — | 1000 | 500 |
| `financialEvents` | `wmpc-financial-events` | 3 | exponential, 3000ms | 1000 | 500 |

**Dead-letter behaviour.** A financial event whose consumers do not all succeed
within its attempt budget is persisted with `status = DEAD` and the failure text
in `last_error`. Dead events are not discarded: they remain queryable and can be
re-driven through `replayFinancialEvent`, which re-runs the routing matrix.

## 3. Event catalogue

**22 event types** across 3 domains.

### Payment Intent Engine

| Event | Producer | Consumers | Retry | DLQ |
|---|---|---|---|---|
| `payment_intent.succeeded` | `PAYMENT_ENGINE` | `vendor-settlement`, `revenue-guardian` | 3× exponential (3s) | `status=DEAD` + replay |
| `payment_intent.failed` | `PAYMENT_ENGINE` | `revenue-guardian` | 3× exponential (3s) | `status=DEAD` + replay |
| `payment_intent.disputed` | `PAYMENT_ENGINE` | `revenue-guardian` | 3× exponential (3s) | `status=DEAD` + replay |
| `payment_intent.refunded` | `PAYMENT_ENGINE` | `revenue-guardian` | 3× exponential (3s) | `status=DEAD` + replay |
| `payment.reconciliation_mismatch` | `PAYMENT_ENGINE` | `revenue-guardian` | 3× exponential (3s) | `status=DEAD` + replay |
| `payment.webhook_failure` | `PAYMENT_ENGINE` | `revenue-guardian` | 3× exponential (3s) | `status=DEAD` + replay |
| `payment.settlement_failure` | `PAYMENT_ENGINE` | `revenue-guardian` | 3× exponential (3s) | `status=DEAD` + replay |

### Vendor Settlement Engine

| Event | Producer | Consumers | Retry | DLQ |
|---|---|---|---|---|
| `settlement.created` | `SETTLEMENT_ENGINE` | `vendor-notifier` | 3× exponential (3s) | `status=DEAD` + replay |
| `settlement.eligible` | `SETTLEMENT_ENGINE` | _none (observability only)_ | 3× exponential (3s) | `status=DEAD` + replay |
| `settlement.approved` | `SETTLEMENT_ENGINE` | `vendor-notifier` | 3× exponential (3s) | `status=DEAD` + replay |
| `settlement.held` | `SETTLEMENT_ENGINE` | `revenue-guardian`, `vendor-notifier` | 3× exponential (3s) | `status=DEAD` + replay |
| `settlement.released` | `SETTLEMENT_ENGINE` | `vendor-notifier` | 3× exponential (3s) | `status=DEAD` + replay |
| `settlement.completed` | `SETTLEMENT_ENGINE` | `vendor-notifier` | 3× exponential (3s) | `status=DEAD` + replay |
| `settlement.failed` | `SETTLEMENT_ENGINE` | `revenue-guardian`, `vendor-notifier` | 3× exponential (3s) | `status=DEAD` + replay |
| `settlement.reversed` | `SETTLEMENT_ENGINE` | `revenue-guardian`, `vendor-notifier` | 3× exponential (3s) | `status=DEAD` + replay |
| `settlement.batch_completed` | `SETTLEMENT_ENGINE` | _none (observability only)_ | 3× exponential (3s) | `status=DEAD` + replay |
| `transfer.submitted` | `SETTLEMENT_ENGINE` | `vendor-notifier` | 3× exponential (3s) | `status=DEAD` + replay |
| `transfer.completed` | `SETTLEMENT_ENGINE` | `vendor-notifier` | 3× exponential (3s) | `status=DEAD` + replay |
| `transfer.failed` | `SETTLEMENT_ENGINE` | `revenue-guardian`, `vendor-notifier` | 3× exponential (3s) | `status=DEAD` + replay |

### Revenue Guardian

| Event | Producer | Consumers | Retry | DLQ |
|---|---|---|---|---|
| `guardian.leakage_alert` | `REVENUE_GUARDIAN` | _none (observability only)_ | 3× exponential (3s) | `status=DEAD` + replay |
| `guardian.case_escalated` | `REVENUE_GUARDIAN` | _none (observability only)_ | 3× exponential (3s) | `status=DEAD` + replay |
| `guardian.promise_broken` | `REVENUE_GUARDIAN` | _none (observability only)_ | 3× exponential (3s) | `status=DEAD` + replay |

## 4. Registered consumers

Consumers are named handlers registered in code, not dynamic subscribers, so the
routing contract is static and unit-testable without loading side effects.

| Consumer | Registered in | Subscribes to |
|---|---|---|
| `vendor-settlement` | `financialEventConsumers.ts` | 1 event |
| `revenue-guardian` | `financialEventConsumers.ts` | 11 events |
| `vendor-notifier` | `financialEventConsumers.ts` | 10 events |

## 5. Governance invariants

- **AI consumers may not move money.** `revenue-guardian` may raise alerts, cases
  and recommendations only. The `AI_MUST_NOT` rule forbids it from mutating the
  ledger, payments, escrow, refunds, credit limits or settlements; the reaction
  planner has no mutating branch and that invariant is unit-tested.
- **Tenant scoping.** Events carry `tenant_id`; the bus itself spans tenants and
  runs under an explicit platform context rather than ambient tenant state.
- **Replay is auditable.** Replays append to `deliveries` rather than overwriting,
  so the original failure remains visible after recovery.

## 6. Coverage & known gaps

This catalogue currently covers the **durable financial event bus**, which is the
only bus in the platform with persistence, idempotency and replay.

Not yet catalogued, and deliberately not fabricated here:

- **Socket.IO channels** (`message:new`, `message:read`, `typing`) — ephemeral
  transport with no persistence or delivery guarantee, so the STEP 202 fields
  (retry, DLQ, idempotency) do not meaningfully apply.
- **Domain lifecycle notifications** routed through the notification queue
  (`order.created`, `refund.completed`, `giftcard.applied`, …). These are
  notification triggers rather than first-class domain events; promoting them
  onto the durable bus is tracked as follow-up work.

