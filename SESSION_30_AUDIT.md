# SESSION 30 — AUDIT

**Session:** Session 30 — Multi-Provider Payment Gateways & Geo-Billing Engine
**Date:** 2026-08-09
**Method:** Verify the S30-era engine + Session 32.1/S32 wiring claims against the repo: 11 models (PaymentIntent, PaymentAttempt, ProviderAccount, ProviderHealthMetric, GeoBillingRule, RoutingDecision, ReconciliationRecord, ReconciliationCase, PaymentDispute, WebhookInboundEvent, CurrencyRule), the 5 Step 17 adapters, `paymentExecution.service.ts` (LIVE/SANDBOX execution, capability catalog, geo→score→failover picking), `paymentIntentEngine.service.ts`, the Financial Event Bus (Revenue Guardian ↔ Payment Intent ↔ Vendor Settlement) — with the money doctrine applied to every mutation.

---

## 1. Specification

From `ARCH_DECISION_LOG.md` (Session 30 entry) + `CLAUDE (1).md` (Step 17 gateway integrations + S32.1 provider execution): central financial transaction infrastructure — normalized Payment Intent (11-state machine), Geo-Billing & Routing (country/currency/method/product/risk/health/fees/settlement, auditable RoutingDecision reasons), provider selection with **failover that never retries SUCCEEDED/FAILED/PENDING attempts** (double-charge protection), Step 17 adapters (Paystack/Flutterwave/Stripe/PayPal/Blockonomics — common GatewayAdapter interface), webhook gateway (signature verification, replay protection, idempotency, normalization), reconciliation (investigation cases, never silent fixes), integer minor units (never floats), split payments with overflow guard, sandbox isolation (no production balance impact), tenant-scoped admin control center, and the S32.1 execution contract: **LIVE iff env keys configured, SANDBOX deterministic simulation otherwise, mode recorded on every synced ProviderAccount**. Every payment-enabled module uses this engine — no module implements its own payment processing.

## 2. Existing Implementation (verified from repo)

| Surface | Verified state |
|--------|----------------|
| State machine | ✅ 11-state `INTENT_STATES`/`INTENT_TRANSITIONS`; `intentState` pure; terminal states never resurrected (`ensureExecutable`) |
| Routing chain | ✅ `providerEligible` → `smartProviderScore` → `geoBillingDecide` → `failoverSelect` compose in `pickExecutionProvider`; `failoverSelect` **never retries SUCCEEDED/FAILED/PENDING** providers (tested) |
| Money landing (LIVE) | 🟡 money-in-the-air — see §4.1 |
| Settlement payout ledger | 🟡 fabricated `wallet_id: 0` DEBIT — see §4.2 |
| Provider webhooks | 🟡 PayPal shape-only; Blockonomics hash-as-reference — see §4.3/§4.4 |
| Health → routing | 🟡 dead seam — see §4.5 |
| Execution/retry + AuthZ | 🟡 PENDING self-transition + TOCTOU flips + ungated mutations — see §4.6 |
| Currency/splits | ✅ `toMinorUnits`/`fromMinorUnits` integer math; `splitAllocation` overflow guard (tested) |
| Idempotency | ✅ `attemptIdempotency` (unique key 409), `webhookIdempotency` (event id / content-hash dedupe), deterministic `pi:`/`wh:`/`settle:` event keys, unique `event_key` on the bus |
| Reconciliation/disputes | ✅ `reconciliationCompare` + mismatch financial event + investigation cases; `disputeDeadline`; never silent fixes |
| S32 wiring | ✅ `emitFinancialEvent` (dedupe by unique key, delivery audit JSON, replay); consumers `vendor-settlement` (intent/order dedupe) + `revenue-guardian` (alert/recommend/record only — `AI_MUST_NOT` unchanged) + `vendor-notifier` |
| Execution modes | ✅ `executionMode` = LIVE iff adapter `isConfigured()`, SANDBOX otherwise, UNAVAILABLE for unknown; recorded in ProviderAccount.config on sync |
| Sandbox isolation | ✅ deterministic `sandboxOutcome`, no external calls, no money; sandbox finalizes only via authenticated `/confirm` (webhooks require provider secrets — 503 otherwise) |
| Feature control | ✅ checkout/provider/method toggles asserted before execution (in-flight transactions not gated) |

## 3. Missing

None blocking after Deep Batch 2. Docketed (owned): legacy checkout still settles via the Step 17 rails (intent engine is money-complete now; wiring checkout through intents is a roadmap evolution, not a defect); gift-card/wallet payment methods don't execute through provider picking (certified rails handle them); periodic health-rollup job (the merge reads live metrics at routing time — no job required for correctness); the Session 31 audit owns the vendor wallet-withdrawal vs settlement double-payout design question.

## 4. Broken

Deep Batch 2 was **required** — six 🟡 findings, all repaired:

1. **🟡 LIVE money-in-the-air (Session 30's own surface).** `executePaymentIntent`/`confirmPaymentIntent`/`processEngineWebhook` flipped intents SUCCEEDED after real provider captures with **zero** PaymentTransaction/order/escrow/wallet effect — no PaymentTransaction row is ever created by the engine, so the S3 doctrine ("no payment rail may return success without its funds landing in escrow or wallet") was violated in LIVE mode. *Repaired:* `settleIntentMoney` (LIVE-only; sandbox stays money-free) creates the PaymentTransaction with deterministic `gateway_reference = intent_key` (unique (gateway, reference) → confirm/webhook replays are exact) and delegates to the **exported** canonical chain `settleGatewayPaymentSuccess` (tx SUCCESS → order PENDING→PAID conditional claim → escrow hold → stock/digital/loyalty hooks → wallet top-up). Settlement failure never reverts the intent (never retry may-have-succeeded); it emits `payment.settlement_failure` (new bus type → revenue-guardian HIGH human-review recommendation) for reconciliation.
2. **🟡 Fabricated settlement payout ledger.** `completeTransfer` posted a DEBIT ledger row to **`wallet_id: 0`** with `balance_before/after 0` inside a swallowed `.catch(() => undefined)` — the payout appeared in the books with no balance anywhere — and was **double-callable** (two concurrent completes → two payout rows). *Repaired:* one `$transaction` — guarded claims (transfer SUBMITTED→COMPLETED, settlement PROCESSING→COMPLETED; 409 `TRANSFER_STATE_CHANGED`/`SETTLEMENT_STATE_CHANGED` on losers) + canonical `debitWalletInTx` (conditional balance claim `balance gte amount` + immutable ledger row with real before/after, unique `PAY-{transfer_ref}`) + audit entry. Wallet missing/insufficient/frozen → 422/409/400, transfer stays SUBMITTED, no fabricated row.
3. **🟡 PayPal webhook accepted unsigned events.** `verifyWebhook` validated payload shape only — a forged event could flip intents. *Repaired:* real verification via PayPal `/v1/notifications/verify-webhook-signature` (auth_algo/cert_url/transmission_id/sig/time + `PAYPAL_WEBHOOK_ID`); missing `PAYPAL_WEBHOOK_ID` → 503, missing headers → 400, verification failure → 401 (per the S32.1 unsigned-webhook decision).
4. **🟡 Blockonomics callback carried only a reference hash.** `verifyWebhook` returned `reference: secret` where `secret = sha256(ref)[0..16]` — the engine could **never resolve the intent** (live crypto webhooks would record "unknown reference" forever). *Repaired:* callbacks now carry the actual deterministic `ref` bound to the secret (mismatch → 401); engine-executed intents route callbacks to the engine webhook gateway via metadata-driven `callbackPath` (Step 17 flow keeps its legacy route). Pure helpers `blockonomicsCallbackSecret`/`blockonomicsCallbackRef` + tests.
5. **🟡 Provider health was a dead seam.** `ProviderHealthMetric` rows were recorded (POST /health) but **nothing fed them into routing** — `smartProviderScore` always scored the 95/99 defaults. *Repaired:* `mergeHealthIntoAccounts` (pure, latest-period-wins) folds live health (success_rate/availability/latency) into the scored accounts at execution time.
6. **🟡 Retry self-transition + TOCTOU flips + ungated mutations.** (a) `executePaymentIntent` called `updateIntentStatus(PENDING)` when already PENDING → a retry after `EMAIL_REQUIRED` threw INVALID_STATE; now CREATED→PENDING only. (b) `updateIntentStatus` was read-check-then-plain-update — concurrent confirm/webhook flips could double-process; now a guarded conditional `updateMany` claim (409 `INTENT_STATE_CHANGED` on race; SUCCEEDED gates the money landing, so the claim is atomic). (c) `PATCH /intents/:id/status` (flips schedule real settlements via the bus), `POST /attempts` (failover poisoning), `POST /webhooks` ingest (forge VERIFIED rows), `POST /disputes` were open to any authenticated user with no ownership check — now ADMIN/SUPER_ADMIN-gated.

## 5. Mixed Up

- **"Executed" vs "landed"** — an orchestration engine that returns SUCCESS while real funds never enter the ledger is a tracking system, not a payment system. Execution and settlement are one contract: provider capture ⇒ canonical settle chain ⇒ books.
- **"Recorded health" vs "health that matters"** — telemetry is only real when a decision consumes it; a metric table with no reader is a dead seam.
- **"Callback secret" vs "callback reference"** — a hash binds a callback to an intent *only if the intent can be resolved*; the reference itself must travel with the callback.

## 6. Duplicate

**None created.** The engine remains the orchestration layer over the Step 17 adapters (one `gateways` registry, one GatewayAdapter contract); the LIVE money landing **reuses** the certified S3 settle chain (`settleGatewayPaymentSuccess` export — no second settle path); the payout repair uses the canonical `debitWalletInTx` primitive (same guarded-claim + ledger pattern as S14/S25/S26); the bus is the existing S32 Financial Event Bus (one new additive event type). No new gateway/payment/wallet/ledger/webhook system.

## 7. Deep Batch 2 — Pure-Helper Tests Added

`backend/tests/session30Deep.test.ts` (14 pure tests, DB-free): `payment.settlement_failure` registration + AI-safe guardian reaction + every event type keeps an AI-safe plan; Blockonomics secret/ref binding; PayPal signature-header presence; intent retry semantics (CREATED-only advance); failover never-retries regression; `mergeHealthIntoAccounts` latest-period-wins + default preservation + scoring effect; provider eligibility + webhook normalization regression.

## 8. Validation (all PIPESTATUS-verified)

backend `tsc` 0 errors · backend ESLint 0 errors · frontend `tsc` 0 errors · frontend ESLint 0 errors (1 pre-existing non-blocking font warning) · backend build ✅ · frontend build ✅ (**158 static pages**) · **988/988 tests in 91 files (+14)** · baseline migration drift-check ✅ (652 tables · 68 enums · 5,424 columns · 328 uniques · 644 indexes · 266 FKs — unchanged, no schema change) · **release gate 12/12 PASS** (`npm run gate`).

## 9. Certification

**Session 30 — Multi-Provider Payment Gateways & Geo-Billing Engine — CERTIFIED 🟢** (2026-08-09). Deep Batch 2 required and executed (6 repairs). Tracker row + `CLAUDE (1).md` addendum + `ARCH_DECISION_LOG.md` entry + `TEST_REPORT.md` lineage appended. Money doctrine held: every mutation that matters is a guarded conditional claim + immutable ledger row in one transaction; deterministic unique references; 409 = retry signal; no fabricated ledger rows remain (`wallet_id: 0` grep clean).
