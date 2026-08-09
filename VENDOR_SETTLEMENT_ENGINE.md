# WMPC — Automatic Vendor Settlement & Bank Transfer Engine (Session 31)

WMPC automatically calculates, schedules, approves and executes vendor settlements based on the vendor's product/business category — through the existing Payment Engine (Session 30), Wallet, Double-Entry Ledger, Escrow, Settlement Engine (Session 26), Vendor Management, Bank/API integrations, Webhook infrastructure, Revenue Guardian (Session 29) and Notification Hub. **No separate financial system.**

## Default settlement rules (configurable without code)

| Vendor category | Default delay | Notes |
|---|---|---|
| **FOOD** | **T+1 (next day)** | Eligible funds from completed food orders settle next settlement day |
| **DIGITAL** | **T+1 (next day)** | After digital product delivered, no dispute/hold |
| **PHYSICAL** | **T+7 (7 days)** | Clock starts per configurable trigger (PAYMENT_CONFIRMED / SHIPPED / DELIVERED / ORDER_COMPLETED) |
| SERVICE / GENERAL | T+3 | Default |
| Product-type overrides | EVENT_TICKET T+3, COURSE/SUBSCRIPTION/STREAM T+1, BOOKING T+3 | `settlementDelayFor` |

`VendorSettlementRule` (vendor_category × product_type unique) — administrators change delay/trigger/min-max/frequency/holding period/risk-dispute-refund holds/manual review **without modifying application code**.

## 12-gate eligibility check

Before any payout enters the queue: payment succeeded · reconciled · order completed · escrow satisfied · no active refund · no dispute · no fraud hold · no compliance hold · vendor active · bank verified · payout valid · taxes/fees/commissions calculated · ledger balanced · amount positive. `eligibilityCheck` returns the failed-gate list; failed settlements → REQUIRES_REVIEW, never auto-paid.

## Settlement calculation (from the authoritative ledger)

```
Gross − WMPC Platform Fee − Payment Processing Fee − Affiliate Commission − Tax
      − Refund Adjustment − Other Authorized Fees = Net Vendor Settlement
```
`netSettlementFromLedger` — **never** computed by subtracting numbers from a wallet balance.

## Transfer pipeline (idempotent, never double-pay)

```
Settlement Due → Eligibility → Calculation → Settlement Record (unique settlement_ref)
  → Bank/API Instruction (unique transfer_ref + idempotency_key)
  → Submit via Banking API → Provider Transfer ID → Monitor → Confirmed
  → Mark Settlement Paid + Ledger Payout → Notify Vendor
```

`transferIdempotency`: COMPLETED/SUBMITTED/PROCESSING → refuse a second transfer; REVERSED → manual review; FAILED/CANCELLED → retry allowed. A delayed provider response/webhook **never** creates a duplicate transfer. A failed transfer never marks the vendor as paid.

## State machines

**Settlement:** PENDING → ELIGIBLE → APPROVED → TRANSFER_CREATED → PROCESSING → COMPLETED; failure states FAILED / REQUIRES_REVIEW / REVERSED / CANCELLED / ON_HOLD (`settlementState`).

**Transfer:** CREATED → SUBMITTED → PROCESSING → COMPLETED / FAILED / REVERSED / CANCELLED.

## Bank/API webhook reconciliation

Bank transfer events (created/processing/completed/failed/reversed) flow through the existing centralized webhook architecture — signature verification, duplicate/delayed/out-of-order handling, settlement reconciliation (`completeTransfer`/`failTransfer` post ledger entries).

## Settlement bank & funds checks

Designated settlement funding account config; `fundsSufficient` verifies available balance before submission — insufficient funds → controlled PENDING hold + admin alert + retry per policy (no unauthorized overdrafts).

## Batching & daily job

`SettlementBatch` (group by currency/provider/bank) with **individual settlement records + transfer references per vendor**; `runDailySettlementJob` finds due PENDING settlements, validates each via the 12-gate check, groups, creates transfer instructions, submits, monitors, reconciles, notifies vendors. Execution time configurable per provider operating windows.

## Risk & fraud holds

`riskHoldReasons` — FRAUD, CHARGEBACK, REVERSAL, REFUND_RISK, ACCOUNT_COMPROMISE, COMPLIANCE, BANK_UNVERIFIED, SUSPICIOUS_ACTIVITY, ACCOUNT_RESTRICTED — recorded with creator/timestamp/review date/release conditions; the default schedule never overrides security controls.

## Integrations

- **Revenue Guardian** — monitors pending settlements, failed/delayed/reversed transfers, vendor complaints, unusual patterns → AI investigation → retry/escalate/notify; AI never bypasses financial controls to force a transfer.
- **Vendor notifications** — scheduled / processing / completed / failed / on-hold via existing Communication Hub (email/SMS/WhatsApp/push/in-app).
- **Multi-currency** — `convertCurrency` explicit FX (rate + timestamp + conversion fee), original vs settlement currency, never silent.
- **Multi-provider bank routing** — `providerBankRouting` selects payout provider by vendor country / settlement currency / bank country / availability / fees / health / transfer method / regulatory.

## Security & audit

RBAC, MFA, encryption, tokenized bank credentials (never exposed in admin screens), secrets management, tenant isolation, `SettlementAuditEntry` (actor type SYSTEM/ADMIN/AI/REVENUE_GUARDIAN, action, detail) — every manual override (hold/release/retry/cancel/review) logged; no admin bypasses financial controls without permission.

## API surface (`/vendor-settlements`)

`dashboard` · `accounts` · `rules` · `settlements` (+ `:id/eligibility|approve|hold|release`) · `transfers` (+ `:id/submit|complete|fail`) · `batches` (+ `:id/submit`) · `funds-checks` · `audit` · `daily-job` — 22 routes; payout/approval/admin writes ADMIN/SUPER_ADMIN.

## Testing coverage (`session31Expanded.test.ts`, 11 tests)

Rules (default delays Food/Digital T+1 + Physical T+7, product-type overrides, custom rules, due-date math) · eligibility (12-gate pass/fail) · net-from-ledger math incl. refunds/fees · transfer idempotency (never double-pay, reversed → review) · settlement state machine · funds sufficiency + explicit FX · risk holds · retry policy · multi-provider bank routing.

---

## Session 32 addendum — Bus-Powered Settlement Triggering & Observability

- **Automatic scheduling from payments:** when the Session 30 engine settles a merchant payment it emits `payment_intent.succeeded` on the Financial Event Bus; the `vendor-settlement` consumer calls `createVendorSettlement` with the intent/order link (T+1/T+3/T+7 rules unchanged). Double-processing is impossible: event_key dedupe **and** intent/order-exists guard in the consumer.
- **Lifecycle emissions:** `settlement.created/eligible/approved/held/released/completed/failed/reversed/batch_completed` + `transfer.submitted/completed/failed` — deterministic keys (`stl:<ref>:<outcome>`, `trf:<ref>:<outcome>`, hold/release cycle-aware, daily-job outcome-keyed). Emission failures never block payouts (never-throw wrappers; `SettlementAuditEntry` stays the high-fidelity trail).
- **Vendor notifications** (`vendor-notifier` consumer) now fire on created/approved/held/released/completed/failed/reversed and transfer submitted/completed/failed via the existing Notification Center (Step 152) — completing the "Notify Vendor" pipeline stage.
- **Revenue Guardian** receives held/failed/reversed and failed transfers as leakage alerts + HIGH-priority human recommendations (retry remains a human action — AI never forces transfers).
- Ops: `/financial-events` admin monitor (bus dashboard, delivery audit, DLQ replay) — runbook in RELEASE_GATE.md.
