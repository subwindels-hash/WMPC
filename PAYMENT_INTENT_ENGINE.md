# WMPC — Multi-Provider Payment Gateways & Geo-Billing Engine (Session 30)

The **central financial transaction infrastructure** of WMPC. Every payment-enabled module routes through this engine; every supported provider connects through it; every payment has a normalized lifecycle; every financial movement reconciles through the WMPC double-entry ledger; every settlement is traceable; every refund/dispute is auditable; every geographic decision goes through the Geo-Billing & Routing Engine. **Extends** the existing Step 17 gateway adapters (Paystack/Flutterwave/Stripe/PayPal/Blockonomics), `PaymentTransaction`, `Wallet`/`WalletLedger`, `Escrow`, `Currency`/`FxRate`, the Session 26 gift-card engine, Session 29 Revenue Guardian, and the settlement engine — **no duplicate payment/wallet/ledger/settlement/gift-card/webhook/API systems**.

## Architecture

```
Customer / Merchant / External Platform
  → WMPC Payment API (this engine)
  → Payment Intent (11-state machine, idempotency key)
  → Geo-Billing & Routing (country/currency/method/product/amount/risk/health/fees/settlement/regulatory)
  → Provider Selection (availability/geography/currency/method/cost/reliability/risk/settlement — auditable reasons)
  → Provider A | B | C (existing Step 17 adapters — pluggable)
  → Webhook Gateway (signature verify → idempotency → normalize → state machine → ledger)
  → Reconciliation (missing/duplicate/incorrect/mismatch → investigation cases, never silent fixes)
  → Double-Entry Ledger → Wallet / Escrow / Revenue Guardian → Settlement → Merchant/Vendor/Platform
```

## Key capabilities

| Capability | Implementation |
|---|---|
| **Payment intent** | `PaymentIntent` — intent_key unique, 11-state explicit machine (`intentState`), customer/merchant/order/product/amount/currency/method/countries/risk/metadata |
| **Provider abstraction** | Existing `GatewayAdapter` interface (Step 17) — create/authorize/capture/verify/refund/void/status/webhook; provider-specific logic stays in the adapter; new providers plug in without rewriting the marketplace |
| **Geo-billing** | `GeoBillingRule` priority rules + `geoBillingDecide` — country/currency/method/product/transaction → preferred provider |
| **Smart routing** | `smartProviderScore` — availability, geography, currency, method, cost (fee % + fixed), reliability (success rate), latency; `providerEligible` gates; **auditable reasons** recorded in `RoutingDecision` |
| **Failover** | `failoverSelect` — never retries a provider with FAILED/PENDING/**SUCCEEDED** attempts (double-charge protection); idempotency keys + provider tx IDs + attempt IDs + webhook reconciliation prevent duplicates |
| **Payment attempts** | `PaymentAttempt` — full history per intent, never overwritten (attempt 1 → A failed, attempt 2 → B succeeded) |
| **Idempotency** | Every financial op (create/capture/refund/transfer/settlement/wallet credit/debit) — `attemptIdempotency`/`webhookIdempotency` reject duplicates |
| **Currency** | `CurrencyRule` (minor_units/decimals) + `toMinorUnits`/`fromMinorUnits` — **integer minor units, never floats**; existing `Currency`/`FxRate` for conversion |
| **Split payments** | `splitAllocation` — vendor/platform/affiliate/tax/shipping per configurable percentages; every allocation ledgered |
| **Escrow** | The engine communicates with the existing Escrow Engine — never independently releases escrow |
| **Settlement** | Reuses the Session 26 `MerchantSettlement` engine (gross − provider/WMPC/vendor fees − affiliate − tax − refund/chargeback adjustments − escrow deductions = net) |
| **Webhooks** | `WebhookInboundEvent` — signature verification, replay protection, event IDs, idempotency, retry/DLQ, normalization (`webhookEventNormalize`), provider event mapping |
| **Reconciliation** | `ReconciliationRecord` (match/discrepancy) + `ReconciliationCase` (MISSING_PAYMENT/DUPLICATE_PAYMENT/INCORRECT_AMOUNT/FAILED_RECONCILIATION/SETTLEMENT_MISMATCH/WEBHOOK_FAILURE) — never silently alters records |
| **Disputes** | `PaymentDispute` — freeze/reserve → notify merchant → evidence → submit → provider decision → ledger reconciliation → close; `disputeDeadline` |
| **External API** | Approved external platforms create intents through this engine; they **cannot** modify wallet/gift-card balances, ledger entries, or settlement records (Session 26 contract) |
| **Gift cards** | Gift-card payments route through the existing Session 26 gift-card engine — no second balance system |
| **Revenue Guardian** | Engine emits normalized billing events (invoice due/overdue, payment failed/reversed, subscription failed, promise created/broken, refund/dispute created, settlement delayed) → Revenue Guardian triggers its AI recovery workflows |
| **AI Customer Care** | Agents answer "why did my payment fail?", "can I pay with my gift card?", "where is my refund?" via authorized Payment API data — never exposes credentials |
| **Security** | PCI-conscious, tokenized payments, encryption, secrets via existing vault, RBAC, MFA, API auth, rate limiting, fraud controls, audit logging, tenant isolation — no raw card storage |
| **Provider health** | `ProviderHealthMetric` (success/failure/latency/error types/availability) + `healthScore` — used in routing |
| **Sandbox** | `sandboxIsolation` — test intents/refunds/failures/webhooks/disputes/subscriptions/gift-cards/settlements; never touches production balances |
| **Admin control center** | Providers, health, transactions, attempts, failed payments, refunds, disputes, settlements, reconciliation, routing decisions, fees, volume, currencies — no credentials exposed |

## API surface (`/payment-intent-engine`)

`intents` (+ `:id/status`, `:id/provider`) · `attempts` · `providers` · `health` · `geo-rules` · `reconciliation` (+ `-cases` + `:id/resolve`) · `disputes` (+ `:id/resolve`) · `webhooks` (+ `:id/processed`) · `currencies` — 25 routes, `authenticate`, sensitive writes ADMIN/SUPER_ADMIN.

## Testing coverage (`session30Expanded.test.ts`, 13 tests)

Payment (11-state machine, minor-unit currency round-trip) · routing (geo/currency/method/settlement eligibility, smart scoring with auditable reasons, geo-billing priority, failover excluding failed/pending/**succeeded**) · webhooks (idempotency, duplicate/retry, normalization) · financial (reconciliation compare, split allocation sum + overflow, fee estimate, dispute deadline) · security (sandbox isolation, method eligibility).

---

## Session 32 addendum — Real Provider Execution & Event Emissions

The engine now **executes**: routing decisions flow into the real Step 17 adapters instead of stopping at records.

- **`paymentExecution.service.ts`** — execution layer: `PROVIDER_CAPABILITIES` catalog · `executionMode` (**LIVE** = adapter env keys configured / **SANDBOX** = deterministic simulation, `sandboxIsolation` contract — no real funds / **UNAVAILABLE**) · `pickExecutionProvider` (geo-billing rule → `smartProviderScore` ranking → engine `failoverSelect` semantics: FAILED/PENDING/**SUCCEEDED** attempts never retried — double-charge protection) · `syncProviderAccounts` (idempotent ProviderAccount sync from catalog+env, mode recorded in `config`) · `executePaymentIntent` (state-guarded: never re-charge `SUCCEEDED`, never resurrect `FAILED`/`CANCELLED`; CREATED→PENDING→REQUIRES_ACTION live / →PROCESSING sandbox; attempt recorded with deterministic idempotency key `<intent_key>:a<n>`; live initialize returns the provider `authorizationUrl`) · `confirmPaymentIntent` (post-redirect finalize via adapter verify / sandbox outcome) · `processEngineWebhook` (adapter signature verification → idempotent `ingestWebhook` (provider event id or content-hash dedupe) → `webhookEventNormalize` → settle → mark processed → events; unsigned/unconfigured webhooks rejected 503 — sandbox finalizes via `/confirm`).
- **New routes** on the same mount (`/payment-intent-engine`): `POST /intents/:id/execute`, `POST /intents/:id/confirm`, `POST /providers/sync` (ADMIN), `GET /providers/execution`, and the public engine webhook gateway `POST /webhooks/:provider` (raw body, signature-verified; mounted before the Session 30 router so it bypasses blanket auth, matching the Step 17 webhook pattern).
- **Raw-body fix:** global `express.json` now stashes exact bytes (`verify`) for every webhook — previously JSON parsing consumed the stream before route-level `express.raw`, so HMAC verification could never succeed for JSON webhooks (latent Step 17 defect, repaired without behavior change elsewhere).
- **Financial events:** `updateIntentStatus` publishes succeeded/failed/disputed/refunded; `createDispute` and reconciliation mismatches publish their signals — all with deterministic dedupe keys onto the Session 32 Financial Event Bus (see FINANCIAL_EVENT_BUS.md). Succeeded intents auto-schedule vendor settlements in the Session 31 engine (intent/order-level dedupe), and failures/disputes feed the Session 29 Revenue Guardian — AI never moves money.
- Payment attempts remain the execution history (`provider_transaction_id` recorded at settle); `PaymentTransaction` stays the record of the legacy Step 17 direct flow — no dual recording.
