# Automatic Vendor Payouts — Operations & Integration Guide

**Status:** implemented and verified against a real PostgreSQL 17.10 database in **STAGING** mode.
Live (real bank) payouts remain **switched off** until the bank-settlement provider is
certified and `mode` is deliberately moved to `LIVE` by a Super Admin.

This guide covers what was built, how to run it, how the money moves, and the exact
evidence produced. It is the reference for the payout engine added in the Session 38
payout work — the engine lives inside the existing checkout, escrow, wallet, ledger and
bank-settlement services; there is **no second payment system**.

---

## 1. What it does

Every paid order gets exactly **one** settlement row. That row is a clock, a ledger
entry and an audit trail. A durable worker sweeps the rows, decides eligibility from
policy + verified evidence + risk holds, and only then asks the payment provider to pay.
The settlement becomes `COMPLETED` **only** when the provider's signed webhook says so.

```
order paid ──► settlement PENDING ──► verified trigger ──► due_at ──► sweep
                                                                      │
                        ┌─────────────────────────────────────────────┤
                        ▼                                             ▼
              holds (dispute/refund/                     provider initiation (SANDBOX /
              chargeback/cancel/fraud)                    PAYSTACK / FLUTTERWAVE /
                        │                                 BANK_TRANSFER)
                        ▼                                             │
                    ON_HOLD / DELAYED                                  ▼
                                                            PAID_SUBMITTED (PROCESSING)
                                                                      │
                                                    signed webhook (amount checked)
                                                                      ▼
                                                                 COMPLETED
                                                        ledger reconciled + vendor told
```

### Timing rules (defaults, Super-Admin editable)

| Category | Clock starts at | Default delay | Never paid when |
| --- | --- | --- | --- |
| Physical products | verified **delivery + completion** | **5 × 24 h** | dispute, missing/damaged report, cancellation, refund, chargeback |
| Digital products | verified **payment** | **2 × 24 h** | refund, chargeback, fraud alert, valid dispute |
| Food | verified **delivery + completion** | **0** (configurable) | accept/prepare only, failed delivery, cancellation, dispute |
| Professional services | verified **service completion** | **0** (configurable) | pre-settlement dispute, vendor self-completion |

Delays are **durations** (`triggerAt + N × 86 400 000 ms`), not calendar days. Changing
the display timezone changes rendering only; it can never move a due instant.

### Verified-evidence rules

A trigger only counts when the platform can attribute it to an authorised actor or an
integrated workflow (`vendorPayoutTriggers.ts`):

- **Delivery** — `shipment` / `kitchen_order` marked `DELIVERED` by the integrated
  workflow, an order-status change by `DELIVERY`/`ADMIN`/`SUPER_ADMIN`/`CONTROL_ADMIN`,
  or an authenticated **customer** delivery confirmation.
- **Completion** — order status `COMPLETED` by customer/admin, or an authenticated
  customer/admin completion confirmation. A **vendor's own** `DELIVERED`/`COMPLETED`
  claim is rejected.
- `orders.delivered_at` alone **never** proves delivery and never back-dates the clock;
  self-reported values are recorded as evidence but not trusted (`evidenceBase.order_delivered_at_used = false`).
- Physical and food use the **later** of the verified delivery and completion instants.

---

## 2. Money: how the net is computed

`computeSettlementAmounts()` derives the payable from the order and the ledger, never
from a wallet balance:

```
gross            = order total (verified payment)
− WMPC commission  (vendor rule → category rule → global rule, default 5 %)
− processing fee   (policy.processing_fee_pct, default 1.5 %)
− tax withholding  (policy.tax_withholding_pct, default 7.5 %)
− reserve          (policy.reserve_pct, default 0 %)
− affiliate commission (approved referrals)
− refund adjustments (completed refunds are netted here)
= net_amount  (floored at 0, rounded to 2 dp)
```

Worked example used throughout the tests: gross ₦10 000, 10 % vendor commission,
1.5 % processing, 7.5 % tax →

| Line | Amount |
| --- | --- |
| Gross | ₦10 000.00 |
| WMPC commission (10 %) | −₦1 000.00 |
| Processing (1.5 %) | −₦150.00 |
| Tax withholding (7.5 %) | −₦750.00 |
| **Vendor net** | **₦8 100.00** |

### Where the money actually sits

1. Payment lands → customer funds are held in **escrow** (`escrow_ledger`, status `HELD`).
2. Sweep decides `PAY` → funding is taken from escrow (`ESCFUND-S<settlementId>`) and
   credited to the vendor wallet, **net only**; the transfer instruction is created
   (`TRF-<settlement_ref>`) and submitted to the provider.
3. Provider's signed webhook → `completeTransfer()` debits the wallet
   (`PAY-<transfer_ref>`, `MERCHANT_SETTLEMENT`) and the remaining platform share is
   retained from escrow (`platform_fee_retained`). Escrow closes at `amount_held`.
4. **A wallet credit is not proof of a bank transfer.** The settlement only becomes
   `COMPLETED` on a verified provider confirmation.

---

## 3. Reliability and security invariants

| Invariant | How it is enforced |
| --- | --- |
| No duplicate settlement | `vendor_settlements.settlement_key = "order:<id>"` unique; `P2002` replays the existing row |
| No duplicate transfer | `bank_transfer_instructions` one per settlement, `TRF-<settlement_ref>`, unique idempotency key |
| No duplicate provider call | `vendor_payout_executions.idempotency_key = PAYEXEC-<ref>-<attempt>` |
| No double completion | `payout_provider_events @@unique(provider, provider_event_id)` → replay returns `DUPLICATE` (HTTP 200) |
| No lost work | durable sweep in the worker process (`vendorPayout.job.ts`), `FOR UPDATE SKIP LOCKED` claims, overlap guard, no browser dependency |
| No premature success | status only reaches `PAID_SUBMITTED`/`PROCESSING` on submit; `COMPLETED` only from the verified webhook |
| No silent failure | transient provider errors get exponential backoff (`retry.max_attempts`, default 3 × 60 min); permanent ones flip to `REQUIRES_REVIEW` + `PROVIDER_PERMANENT_FAILURE` and notify the vendor |
| No mixed-tenant work | every row is processed under its own tenant context; five new tables carry FORCE RLS + tenant policies |
| No vendor self-approval | `assertOperator` blocks a vendor approving/releasing/retrying its own settlement (`VENDOR_SELF_APPROVAL`), and `CONFIRMATION_ROLES` blocks self-confirmation |
| Immutable history | `settlement_audit_entries`, `vendor_payout_executions`, `payout_provider_events`, `vendor_delivery_confirmations`; triggers are write-once (`settlement_id` unique) |
| Amount tampering | webhook amount must equal the instruction, else `REQUIRES_REVIEW` / `PROVIDER_AMOUNT_MISMATCH` |
| Live is opt-in | policy default `mode = STAGING`; `PUT` to `LIVE` requires `confirmLivePayouts: true` → `LIVE_PAYOUTS_NOT_CONFIRMED` otherwise |

---

## 4. Migrations

Two additive, timestamped migrations (applied locally; nothing edited after apply):

```
backend/prisma/migrations/20261025120000_vendor_payout_automation/
backend/prisma/migrations/20261025120500_vendor_payout_confirmations/
```

They add:

- `vendor_settlements` — `settlement_key` (unique), `payout_category`, `trigger_type`,
  `triggered_at`, `hold_code`, `payout_provider`, `attempt_count`, `next_retry_at`,
  `last_evaluated_at`, `review_flag`, `gross_amount`, `net_amount`
- `vendor_settlement_triggers` — `settlement_id` (unique), `trigger_type`,
  `trigger_source`, `triggered_at`, `delay_days`, `due_at`, `evidence` (json)
- `vendor_payout_executions` — `idempotency_key` (unique)
- `payout_provider_events` — `@@unique(provider, provider_event_id)`
- `vendor_delivery_confirmations` — `@@unique(order_id, kind)`

Apply:

```bash
cd backend
node scripts/start-local-db.mjs                 # embedded PG 17.10 :55433 (local dev)
node scripts/generate-client.mjs
node --env-file=.env.local scripts/pg-evidence/apply-migrations.mjs
```

RLS: all five tables have `FORCE ROW LEVEL SECURITY` plus `tenant_isolation` policies.
`platform_settings` (which stores the policy) has RLS **off** — it is guarded in the
application layer; enabling RLS there is a tracked hardening item, not a regression.

---

## 5. Worker configuration

The sweep runs inside the existing worker process — no new deployment unit:

```bash
# backend/.env.local (or the deployment secret store)
NODE_ENV=production
PROCESS_ROLE=worker          # or `all` to run API + worker in one process
REDIS_URL=redis://…          # BullMQ queues (notifications, dead-letter replay)
PAYOUT_SANDBOX_ENABLED=true  # sandbox rail, safe by default
PAYOUT_SANDBOX_WEBHOOK_SECRET=<32+ random chars>
```

- Entry point: `src/worker.ts` → `startWorkers()` → `startVendorPayoutWorker()`
  (`src/queue/queue.ts`), which arms `src/jobs/vendorPayout.job.ts`.
- Cadence: boot tick after 15 s, then every `policy.sweep_interval_seconds` (default 60 s,
  clamped 15 s – 1 h). Policy-gated: `enabled=false` or `mode=OFF` makes the sweep a no-op.
- Overlap guard: a second tick while one is running is skipped (no piled-up scans).
- Manual/diagnostic runs: `POST /api/v1/super-admin/payout-policy/sweep` with
  `{ "dryRun": true }` (SUPER_ADMIN) reports what *would* happen without touching the rail.
- Health: `/live`, `/ready`, `/metrics` on the worker HTTP port.

Deployment note: run **exactly one** worker replica group; the SQL claim
(`FOR UPDATE SKIP LOCKED` + guarded status transitions) makes extra replicas safe but
unnecessary.

---

## 6. Payment-provider integration

Provider adapters implement one interface (`src/services/payouts/`):

```ts
initiatePayout(req: PayoutRequest): Promise<PayoutResult>
verifyWebhook(headers, rawBody): Promise<PayoutEvent | null>
```

`PayoutRequest` = `{ settlementRef, transferRef, idempotencyKey, amount, currency,
recipient { vendorId, accountName, accountNumber, bankName, bankCode, country,
currency }, narrative }`.

| Provider | Use | Notes |
| --- | --- | --- |
| `SANDBOX` | staging / demos | HMAC-SHA256 over the raw body, header `x-wmpc-payout-signature`; events `transfer.success`, `transfer.failed`, `transfer.reversed`; helper `buildSandboxPayoutEvent()` signs a realistic payload |
| `PAYSTACK` | NGN bank transfers | uses the recipient bank code from `vendor_settlement_accounts.provider_connection.bank_code` |
| `FLUTTERWAVE` | NGN bank transfers | same contract |
| `BANK_TRANSFER` | manual/offline | creates an instruction for finance; completion still requires an operator-confirmed provider reference |

`routePayout()` chooses the rail from the policy's `allowed_providers`, the currency, the
settlement currency and whether the bank account is `VERIFIED`; in `STAGING` it is
constrained to `SANDBOX`/`BANK_TRANSFER`. If no rail qualifies, the settlement is parked
with `PROVIDER_UNAVAILABLE` (not failed, no notification storm).

Webhook endpoint (public, signature-verified, before authentication):

```
POST /api/v1/vendor-payouts/webhooks/:provider
Header: x-wmpc-payout-signature: t=<ts>,v1=<hmac(rawBody)>
```

Responses: `200 {status:'PROCESSED'|'DUPLICATE'|'IGNORED'}`, `401` bad signature,
`422` verification failed. The raw body is captured by the global `express.json` `verify`
hook in `src/index.ts`, so signature checks run on the exact bytes.

**Certification status:** sandbox is proven end to end. Paystack/Flutterwave adapters
compile and are route-selected, but have **not** been exercised against live credentials —
that is the gate for `mode = LIVE`.

---

## 7. Super Admin configuration

Screen: **Dashboard → Super Admin → Configuration** → *Automatic vendor payouts*
(`PayoutPolicyPanel.tsx`). API: `GET/PUT /api/v1/super-admin/payout-policy`,
`POST /api/v1/super-admin/payout-policy/sweep` (all SUPER_ADMIN).

Editable: enable/disable auto payouts, mode (`OFF`/`STAGING`/`LIVE`), per-category
enable + extra delay (0–90 days) + per-category minimum, platform minimum/maximum,
manual-review threshold, processing fee %, tax %, reserve %, allowed providers,
verified-bank requirement, retry attempts/backoff, sweep interval, display timezone.

Fixed by policy (displayed, not editable): digital payouts are always clocked from the
verified payment; service payouts from verified completion; physical and food from
verified delivery + completion.

Storage: one `platform_settings` row keyed `vendor_payout_policy` (upsert, audited
`updated_at`/`updated_by`), 5 s in-process cache invalidated on write. Timestamps are
stored **UTC** and rendered in `policy.timezone` (default `Africa/Lagos`).

Vendor-facing: `/vendor-settlements` shows the *live* policy from
`GET /api/v1/vendor-payouts/policy` with a local mirror only as a fallback.

---

## 8. API surface

| Method | Path | Who |
| --- | --- | --- |
| POST | `/vendor-payouts/webhooks/:provider` | public, signature-verified |
| GET | `/vendor-payouts/dashboard` | vendor (self) / admin |
| GET | `/vendor-payouts/settlements` | vendor (own) / admin (tenant) |
| GET | `/vendor-payouts/settlements/:id` | owner or admin |
| GET | `/vendor-payouts/settlements/:id/ledger` | owner or admin |
| POST | `/vendor-payouts/orders/:orderId/confirm-delivery` | order customer, admin, delivery |
| POST | `/vendor-payouts/orders/:orderId/confirm-completion` | order customer, admin |
| POST | `/vendor-payouts/settlements/:id/approve` | ADMIN / SUPER_ADMIN |
| POST | `/vendor-payouts/settlements/:id/release` | ADMIN / SUPER_ADMIN |
| POST | `/vendor-payouts/settlements/:id/retry` | ADMIN / SUPER_ADMIN |
| POST | `/vendor-payouts/settlements/:id/cancel` | ADMIN / SUPER_ADMIN |
| POST | `/vendor-payouts/run-sweep` | SUPER_ADMIN |
| GET | `/vendor-payouts/policy` | ADMIN / SUPER_ADMIN / CONTROL_ADMIN |
| PUT | `/vendor-payouts/policy` | SUPER_ADMIN |
| GET/PUT | `/super-admin/payout-policy` | SUPER_ADMIN |
| POST | `/super-admin/payout-policy/sweep` | SUPER_ADMIN |

Statuses: `PENDING`, `ELIGIBLE`, `APPROVED`, `ON_HOLD`, `REQUIRES_REVIEW`, `FAILED`,
`PROCESSING`, `COMPLETED`, `REVERSED`, `CANCELLED`.

---

## 9. Vendor notifications (step 11)

Sent through the existing Communication Hub (`notify()`), after each financial
transaction commits and always best-effort — a notification can never roll back a payout.
Deduplicated per settlement + event by `eventKey`, so a retried sweep or a replayed
webhook never repeats a message.

| Event | Title | When |
| --- | --- | --- |
| `TRACKED` | Your earnings are being held | settlement created (money in escrow) |
| `SCHEDULED` | Your payout has been scheduled | verified trigger recorded → `due_at` set |
| `PROCESSING` | Your payout is on its way | provider accepted the transfer (**not** paid yet) |
| `COMPLETED` | Payout completed | signed provider confirmation |
| `DELAYED` | Your payout is on hold | dispute / refund / chargeback / cancellation / compliance hold |
| `RESUMED` | Your payout resumed | hold lifted |
| `FAILED` | Payout failed | permanent provider failure or reversal (funds stay on the vendor's account) |

---

## 10. Hooks into existing flows (no duplicated state)

| Flow | Hook |
| --- | --- |
| Gateway payment settlement | `ensureSettlementForPaidOrder()` |
| Wallet payment | `ensureSettlementForPaidOrder()` |
| Order status change | `onOrderStatusChanged()` (delivered / completed / cancelled) |
| Kitchen delivery | `evaluateOrderPayout()` |
| Dispute open/resolve | `onOrderRiskChanged()` |
| Refund approve/reject | `onOrderRiskChanged()` |
| Customer/admin confirmation | `confirmDelivery()` / `confirmCompletion()` |
| Legacy escrow release job | skips engine-owned escrows, returns `deferredToPayoutEngine` |

Hooks never throw into the caller: the durable sweep is the backstop.

---

## 11. Test evidence

Commands (from `backend/`):

```bash
WMPC_RUN_DB_TESTS=1 node --env-file=.env.local \
  ./node_modules/vitest/vitest.mjs run tests/vendorPayoutEngineDb.test.ts \
  tests/vendorPayoutPolicy.test.ts tests/vendorPayoutHttpApiRlsDb.test.ts \
  tests/vendorPayoutSandboxDemo.test.ts tests/session31Expanded.test.ts \
  tests/session31Deep.test.ts tests/vendorSettlementCreateEventRlsDb.test.ts \
  tests/financialEventSettlementConsumerRlsDb.test.ts \
  tests/paymentAndSettlementHttpApiRlsDb.test.ts \
  tests/superAdminConfigurationDb.test.ts tests/windelsPaymentLifecycleAuditRlsDb.test.ts
npm run typecheck
```

Result (2026-10-25): **11 files · 104 tests · 0 failures.**
Typecheck: clean except the pre-existing, unrelated
`src/services/auth.service.ts(358,27) country_code` baseline error.
Frontend: `npx tsc --noEmit` exit 0; ESLint clean on the three touched files.

| Suite | Tests | Covers |
| --- | --- | --- |
| `vendorPayoutPolicy.test.ts` | 29 | 5/2/0/0 defaults, exact 24 h arithmetic across DST, timezone edits never move an instant, net math, category resolution, PAY/WAIT/SKIP/REVIEW, retry backoff, trigger verification (vendor self-report rejected, no back-dating) |
| `vendorPayoutEngineDb.test.ts` | 19 | all four categories' exact eligibility timing, disputes/refunds/cancellations/chargebacks, duplicate jobs and webhooks, failed transfers without ledger drift, commission/net math, unique-sweep claim, dry run, one notification per event |
| `vendorPayoutHttpApiRlsDb.test.ts` | 9 | 401 unauthenticated, vendor sees only its own settlement, vendor cannot approve/confirm, admin can, SUPER_ADMIN-only policy, `LIVE_PAYOUTS_NOT_CONFIRMED`, unsigned webhook 401, replay `DUPLICATE` |
| `vendorPayoutSandboxDemo.test.ts` | 1 | the full 11-step sandbox journey below |
| existing suites | 46 | no regression in payments, settlements, financial consumers, Super Admin configuration |

### Sandbox evidence transcript (verbatim)

```
 1. Order + verified payment.............. order paid ₦10,000 (Paystack), escrow held
 2. Provider verification................. order.paid_at accepted as the verified payment instant
 3. Category + policy..................... PHYSICAL → PHYSICAL, delay 5 × 24h
 4. Ledger pending entry.................. VPAY-… PENDING net ₦8,100 of ₦10,000 (fee ₦1,000 + processing ₦150 + tax ₦750); no trigger yet
 5. Delivery + completion................. customer-confirmed (authenticated), vendor self-report not accepted
 6. Due instant........................... = trigger + 5 × 24h (DELIVERED_AND_COMPLETED via CUSTOMER_CONFIRMATION)
 7. Durable worker (too early)............ submitted 0 — no transfer created
 8. Eligibility + duplicate checks........ settlement APPROVED → transfer TRF-… → SANDBOX; one instruction only
 9. Provider submission................... status PROCESSING, wallet credited net ₦8,100 from escrow, NOT marked paid
10. Ledger reconciliation................. escrow closed ₦10,000 = vendor net ₦8,100 + platform ₦1,900 retained; wallet balance ₦0
11. Vendor notification................... held → scheduled → on its way → completed
12. Replay protection..................... same signed webhook replayed → DUPLICATE; transfers=1, debits=1
```

---

## 12. Go-live checklist (not yet satisfied)

1. Paystack/Flutterwave **sandbox credentials** exercised for `initiatePayout` +
   webhook verification, with recorded provider references.
2. Bank-settlement reconciliation signed off by finance (reserve %, tax withholding,
   refund rights, local financial-regulation review).
3. `platform_settings` RLS hardening decision (enable RLS on the policy row).
4. Professional-service completion hook wired to the service-order workflow
   (the engine already accepts `SERVICE_COMPLETED` evidence; the provider-facing
   completion action is the remaining integration).
5. Staging soak: one full week with `mode = STAGING`, then a deliberate
   `PUT /super-admin/payout-policy { mode: "LIVE", confirmLivePayouts: true }`.

Until 1–5 are done, `mode` stays `STAGING`: settlements are scheduled, evaluated and
transfer instructions are created against the sandbox rail, and **no real money moves**.
