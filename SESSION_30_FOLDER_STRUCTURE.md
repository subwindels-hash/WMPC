# Session 30 — Multi-Provider Payment Gateways & Geo-Billing Engine — Folder/File Structure

**Global Rule Compliance:** structure shown before code. This is the central financial transaction infrastructure — extends the existing Step 17 gateway adapters, PaymentTransaction, Wallet/Ledger, Escrow, Currency/FxRate, Session 26 gift-card engine, Session 29 Revenue Guardian, settlement engine. **No duplicate payment/wallet/ledger/settlement/gift-card/webhook/API systems.**

## 1. Backend — Prisma schema (additive, 619 → 630 models)

| Model | Purpose |
|---|---|
| `PaymentIntent` | intent_key unique, 11-state machine, customer/merchant/order/product/amount/currency/method/countries/risk, selected_provider + routing_reasons, tenant |
| `PaymentAttempt` | per-intent attempt history (intent+attempt_number unique), provider, provider_transaction_id, idempotency_key unique, status — never overwritten |
| `ProviderAccount` | provider (PAYSTACK/FLUTTERWAVE/STRIPE/PAYPAL/BLOCKONOMICS/BANK_TRANSFER/LOCAL/REGIONAL), countries/currencies/methods, fees, settlement_supported, config |
| `ProviderHealthMetric` | success/failure rate, latency, error types, availability per provider/period |
| `GeoBillingRule` | country/currency/method/product/transaction → preferred provider + priority |
| `RoutingDecision` | intent → provider + auditable reasons + score |
| `ReconciliationRecord` | WMPC vs provider amount, match, discrepancy, status |
| `ReconciliationCase` | 6 exception types, OPEN/INVESTIGATING/RESOLVED |
| `PaymentDispute` | freeze/evidence/submit lifecycle, deadline, evidence JSON |
| `WebhookInboundEvent` | provider, event_id, signature_valid, RECEIVED/VERIFIED/PROCESSED/FAILED/DUPLICATE/DLQ, payload |
| `CurrencyRule` | currency unique, minor_units, decimals, is_supported |

All tenant-scoped. Schema valid via WASM parser ✅ (stub-engine), client generated.

## 2. Backend — service + controller + routes

| File | Action | Key functions |
|---|---|---|
| `backend/src/services/paymentIntentEngine.service.ts` | NEW | Pure: `INTENT_STATES`/`INTENT_TRANSITIONS` + `intentState`, `toMinorUnits`/`fromMinorUnits` (integer minor units), `providerEligible` (geo/currency/method/settlement), `smartProviderScore` (health/fees/latency with reasons), `geoBillingDecide` (priority rules), `failoverSelect` (excludes failed/pending/**succeeded** — double-charge protection), `attemptIdempotency`, `splitAllocation` (sums to gross, overflow guard), `webhookIdempotency` (duplicate/retry), `reconciliationCompare`, `disputeDeadline`, `healthScore`, `feeEstimate`, `sandboxIsolation`, `webhookEventNormalize`, `paymentMethodEligible`. Prisma: createPaymentIntent (idempotency-guarded), updateIntentStatus (state machine), selectProvider (RoutingDecision), recordAttempt, upsertProviderAccount, recordHealth, createGeoRule, createReconciliation + createReconciliationCase, createDispute, ingestWebhook (idempotency + signature), upsertCurrencyRule. |
| `backend/src/controllers/paymentIntentEngine.controller.ts` + `routes/paymentIntentEngine.routes.ts` + mount | NEW | `/payment-intent-engine` — 25 routes; provider/geo/recon/dispute/webhook-processing writes ADMIN/SUPER_ADMIN |

## 3. Frontend

| File | Action | Why |
|---|---|---|
| `frontend/src/components/paymentIntents/PaymentIntentEngine.tsx` + `app/payment-intent-engine/page.tsx` | NEW | Intent lifecycle simulator (create → PENDING → AUTHORIZED → SUCCEEDED → dispute), geo-billing + smart routing panel with auditable reasons, split payments, provider health scoring, webhook gateway, reconciliation + disputes, admin control center |

## 4. Tests + Docs

| File | Action | Why |
|---|---|---|
| `backend/tests/session30Expanded.test.ts` | NEW | 13 tests per §36: intent state machine, minor-unit currency, provider eligibility (geo/currency/method/settlement), smart scoring + auditable reasons, geo-billing priority, failover (excludes exhausted incl. succeeded), attempt/webhook idempotency, reconciliation compare + deadline, webhook normalization, split allocation + overflow, health/fee/sandbox, method eligibility |
| `PAYMENT_INTENT_ENGINE.md` | NEW | Engine spec: architecture, capabilities, state machine, routing, failover, currency, splits, webhooks, reconciliation, disputes, security, sandbox, admin, integrations (Revenue Guardian + Customer Care) |
| `SESSION_30_FOLDER_STRUCTURE.md` | NEW | This file |
| `SESSION_TRACKER.md` / `ARCH_DECISION_LOG.md` / `TEST_REPORT.md` | EDIT | Session 30 entries |

## Verification (final)

- `cd backend && npm run build` — tsc ✅
- `cd backend && npm test` — **643 passing (58 files)**, +13 new
- `cd frontend && npm run build` — Next build ✅ (**154 static pages** incl. `/payment-intent-engine`)
- `npm run typecheck` + `npm run lint` (root) ✅
