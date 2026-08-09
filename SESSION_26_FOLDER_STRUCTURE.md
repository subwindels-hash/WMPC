# Session 26 — External Gift Card Payment Integration & Settlement Platform (v4.8 Step 290 expansion) — Folder/File Structure

**Global Rule Compliance:** structure shown before code. This feature extends the existing Gift Card / Wallet-Ledger / Payment / Fraud / Refund / Developer Platform / Compliance / Admin systems — **no duplicate payment, wallet, ledger, fraud, or settlement systems**.

## 1. Backend — Prisma schema (additive, 593 → 600 models; +2 ledger enum values)

| Model / enum | Purpose |
|---|---|
| `ExternalPaymentSession` | Core payment request: merchant ref, **idempotency_key unique**, gift card, amount/currency, **10-state machine**, risk_score, SANDBOX/PRODUCTION, hosted_page_token |
| `ExternalPaymentAuthorization` | auth_code unique, authorized/captured amounts, idempotency, reversal |
| `ExternalPaymentAttempt` | Per-event audit trail (VERIFY/BALANCE/RISK/AUTHORIZE/CAPTURE/FAIL/REFUND/CHARGEBACK) with IP + device fingerprint — replay/fraud monitoring |
| `MerchantSettlement` | gross → wmpc_fee → platform_fee → refund/chargeback adjustments → **net**, currency, 7-state status, schedule_type, settlement_date, reference unique |
| `SettlementScheduleConfig` | INSTANT/DAILY/WEEKLY/CUSTOM per merchant (day_of_week, time_of_day, min_amount) |
| `SettlementHold` | FRAUD/INVESTIGATION/REFUND_PENDING/CHARGEBACK/COMPLIANCE with open/release trail |
| `ExternalChargeback` | OPEN/UNDER_REVIEW/WON/LOST/CLOSED, evidence JSON, resolution trail |
| `GiftCardMerchantOnboarding` (EXTENDED) | +kyc_status, business_registration, settlement_config JSON, allowed_domains/applications JSON, rate_limit, oauth_enabled, settlement_schedule |
| `WalletTransactionCategory` (EXTENDED) | +`EXTERNAL_GIFT_CARD`, `MERCHANT_SETTLEMENT` |

Schema valid via WASM parser ✅ (stub-engine), client generated.

## 2. Backend — service + controller + routes

| File | Action | Key functions |
|---|---|---|
| `backend/src/services/externalGiftCardPayment.service.ts` | NEW | Pure: `paymentSessionState` (10-state), `settlementState` (7-state), `netSettlement`, `merchantFeeFor` (risk/country/currency/business/tx uplift), `idempotencyGuard`, `holdReasons`, `refundEligibility` (FULL/PARTIAL), `environmentSeparation`, `currencyConversion`, `ledgerLegsFor` (5 double-entry legs), `webhookEventPayload`/`signWebhook`/`verifyWebhook`, `nextSettlementDate`. Prisma: createPaymentSession (idempotency-guarded), verifyGiftCardForPayment (reuses card balance/lifecycle), authorizePayment (risk gate), capturePayment (**atomic balance debit + ledger legs**), cancelPayment, requestRefund (balance restoration + ledger reversal), createSettlement, hold/release/settleBatch, upsertScheduleConfig, openChargeback, logAttempt, updateOnboardingConfig. |
| `backend/src/controllers/externalGiftCardPayment.controller.ts` + `routes/externalGiftCardPayment.routes.ts` + mount | NEW | `/external-gift-card-payments` — 21 routes (payments CRUD/verify/auth/capture/cancel/refund, settlements hold/release/settle, schedules, chargebacks, attempts, onboarding config); settlement/admin writes ADMIN/SUPER_ADMIN |

## 3. Frontend

| File | Action | Why |
|---|---|---|
| `frontend/src/components/externalGiftCardPayments/ExternalGiftCardPayments.tsx` + `app/external-gift-card-payments/page.tsx` | NEW | Payment-flow simulator (create → verify → authorize → capture → settle → refund/dispute) with live API wiring; settlement ledger table (net math + status + hold); chargebacks; webhook/ledger info; attempt audit trail; client-side pure-helper mirrors |

## 4. Tests + Docs

| File | Action | Why |
|---|---|---|
| `backend/tests/session26Expanded.test.ts` | NEW | 13 pure tests: 10-state + 7-state machines (valid + invalid), netSettlement math incl. adjustments, merchantFeeFor uplifts, nextSettlementDate schedules, idempotencyGuard, holdReasons, refundEligibility full/partial, environmentSeparation, currencyConversion, ledgerLegsFor 5 legs, webhook sign/verify incl. tamper |
| `EXTERNAL_GIFT_CARD_PAYMENTS.md` | NEW | Integration contract, API surface, state machines, balance protection, ledger, webhooks, sandbox, admin controls |
| `SESSION_26_FOLDER_STRUCTURE.md` | NEW | This file |
| `SESSION_TRACKER.md` / `ARCH_DECISION_LOG.md` / `TEST_REPORT.md` | EDIT | Session 26 entries |

## Verification (final)

- `cd backend && npm run build` — tsc ✅
- `cd backend && npm test` — **597 passing (54 files)**, +13 new
- `cd frontend && npm run build` — Next build ✅ (**150 static pages** incl. `/external-gift-card-payments`)
- `npm run typecheck` + `npm run lint` (root) ✅
