# WMPC — Financial Event Bus (Session 32.2)

Durable, idempotent, auditable **domain-event layer** connecting the **AI Revenue Guardian (Session 29) ↔ Multi-Provider Payment & Geo-Billing Engine (Session 30) ↔ Automatic Vendor Settlement & Bank Transfer Engine (Session 31)** — and any future financial module — over the existing Notification Center (Step 152) and Redis/BullMQ infrastructure (spec §16). **Not** a second messaging/payment/settlement system: it is the connective tissue the three engines already anticipated (S30 doc §Revenue Guardian, S31 doc §Integrations).

## Architecture

```
EMITTERS                                          BUS                                              CONSUMERS (code-registered)
Payment Intent Engine (S30) ─┐         ┌──────────────────────────────┐
  succeeded/failed/disputed/ │ emit    │ FinancialDomainEvent (638th   │ dispatch   vendor-settlement … succeeded payment →
  refunded/recon.mismatch    ├────────▶│ model): event_key UNIQUE      ├──────────▶   schedule settlement (ledger-net, intent/order dedupe)
Settlement Engine (S31) ─────┤ (dedupe)│ type·aggregate·tenant·payload │            revenue-guardian … leakage alerts /
  created/eligible/approved/ │         │ emitted_by·status·deliveries  ├──────────▶   recommendations / recovery activity
  held/released/completed/   │         │ attempts·last_error           │            vendor-notifier … settlement lifecycle →
  failed/reversed/daily-job  │         └──────────────────────────────┘              Notification Center (Step 152)
Revenue Guardian (S29) ──────┘                  │ replay (ADMIN)
  leakage/escalation signals                    ▼
                                   DEAD/PARTIAL → human ops
```

## Guarantees

| Guarantee | Mechanism |
|---|---|
| **Idempotency** | deterministic `event_key` (e.g. `pi:<intent_key>:succeeded`, `stl:<settlement_ref>:held:<cycle>`, `dailyjob:<date>:<tenant>:<counts>`) — `findUnique` dedupe + P2002 race handling; replaying the same transition never double-fires consumers |
| **Never double-settle** | event dedupe **plus** consumer-side guards: the settlement consumer refuses when a settlement already exists for the same `intent_id`/`order_id` (the S31 engine also allow direct creation) |
| **Auditability** | every delivery attempt appended to `deliveries[]` (`{consumer, ok, detail, at}`); event row is the audit trail; `SettlementAuditEntry`/`WebhookInboundEvent` remain the per-engine high-fidelity trails |
| **AI never bypasses financial controls** | guardian plans come from the pure `guardianReaction` — its only actions are `leakage_alert` / `recommendation` / `recovery_activity` / `none` (unit-tested invariant across all 23 event types). Failed transfers become **recommendations for humans to retry** — AI never forces transfers, refunds, ledger or escrow changes (Session 29 `AI_MUST_NOT` unchanged) |
| **Availability** | emission failures never break the payment/settlement operation: hooks are never-throw wrappers (logged), because money movement must outlive the observability layer; events are re-derivable + replayable |
| **Tenant isolation** | `tenant_id` on every event; all reads filterable by tenant |
| **Replay / DLQ** | status `DEAD` (all consumers failed) or `PARTIAL` → ADMIN `POST /financial-events/:id/replay`; inline dispatch by default, opt-in async (`FINANCIAL_EVENTS_ASYNC=true`) via lazy BullMQ queue `wmpc:financial-events` + worker (3 attempts, exponential backoff) |

## Event catalog (23 types — `FINANCIAL_EVENT_TYPES`)

- **payment_intent.succeeded / failed / disputed / refunded** — emitted at `updateIntentStatus` transitions and `createDispute` (shared dedupe key `pi:<intent_key>:disputed` covers both paths)
- **payment.reconciliation_mismatch** — `createReconciliation` when `match=false` (never silent fixes)
- **payment.webhook_failure** — engine webhook gateway failure path
- **settlement.created / eligible / approved / held / released / completed / failed / reversed / batch_completed**
- **transfer.submitted / completed / failed**
- **guardian.leakage_alert / case_escalated / promise_broken** — observability/command-center feed

## Routing matrix (`FINANCIAL_EVENT_CONSUMERS` — static, unit-tested)

| Event | vendor-settlement | revenue-guardian | vendor-notifier |
|---|---|---|---|
| payment_intent.succeeded | ✅ schedule settlement | ✅ (recovery activity if case-linked) | — |
| payment_intent.failed / disputed / refunded · recon mismatch · webhook failure | — | ✅ alerts/thresholds | — |
| settlement.held / failed / reversed · transfer.failed | — | ✅ alerts + human recommendations | ✅ |
| settlement.created / approved / completed · transfer.submitted/completed · settlement.released | — | — | ✅ |

## API surface (`/financial-events`, `authenticate`)

`GET /` (type/status/tenant/page filters) · `GET /dashboard` (counts by type/status, DLQ, consumer registry, dispatch mode) · `GET /consumers` (registry + registered-state + routes) · `GET /:id` · `POST /:id/replay` (ADMIN/SUPER_ADMIN). Frontend monitor: `/financial-events` (flow diagram, tiles, filters, delivery audit drill-down, replay).

## Testing coverage (`session32.test.ts` — bus subset, 12 tests)

`eventKeyFor` determinism · routing matrix (Payment → Settlement + Guardian, risk → Guardian, lifecycle → notifier; matrix keys ⊆ declared types; consumer names known) · `guardianReaction` (first-failure monitor vs repeated-failure alert, dispute/refund/mismatch/webhook alerts, failed transfer/settlement → HIGH-priority human recommendation, case-linked recovery activity, **AI-safety invariant over all 23 types**) · `settlementReaction` (merchant → schedule from ledger, platform-only/zero never settle) · `deliveryStatus` aggregation.
