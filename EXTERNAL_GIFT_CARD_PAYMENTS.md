# WMPC — External Gift Card Payment Integration & Settlement Platform (Session 26, v4.8 Step 290 expansion)

Allow external platforms, applications, websites, merchants and businesses to accept **WMPC Gift Cards** as a payment method — as an **extension of the existing** Gift Card, Wallet/Ledger, Payment, Fraud, Refund, Developer Platform, Compliance and Admin systems. **No duplicate payment/wallet/ledger/fraud/settlement stack.**

## Integration contract

```
EXTERNAL PLATFORM
   ↓  create payment request (idempotency key)
WMPC GIFT CARD PAYMENT API  (/api/v1/external-gift-card-payments)
   ↓  WMPC VERIFICATION  (card exists · active · balance · not expired · not frozen · within limits)
   ↓  FRAUD & RISK CHECKS (Fraud Engine Step 10: velocity, device/IP, geo, replay, API abuse)
   ↓  AUTHORIZE → CAPTURE (atomic balance debit + idempotency + auth records)
WMPC DOUBLE-ENTRY LEDGER  (WalletLedger: EXTERNAL_GIFT_CARD + MERCHANT_SETTLEMENT categories)
   ↓  SETTLEMENT ENGINE   (MerchantSettlement: gross − fees − adjustments = net; schedules; holds)
   ↓  MERCHANT / PLATFORM SETTLEMENT
```

The external platform **can never bypass** WMPC verification and settlement controls — it cannot directly modify gift-card balances, wallet balances, payment status, settlement status, or ledger records.

## Payment API (merchant-facing)

| Endpoint | Purpose |
|---|---|
| `POST /payments` | Create payment request (merchant_ref + **idempotency_key unique** + amount/currency + environment SANDBOX/PRODUCTION) → hosted page token |
| `POST /payments/:id/verify` | Verify gift card (exists/active/balance/expiry/frozen/limits) → PENDING |
| `POST /payments/:id/authorize` | Risk screening (≥70 declined) → AUTHORIZED + auth_code |
| `POST /payments/:id/capture` | Atomic balance debit + **ledger legs** → CAPTURED |
| `POST /payments/:id/cancel` | Cancel authorized payment (reason) |
| `POST /payments/:id/refunds` | Full/partial refund + balance restoration + ledger reversal + settlement adjustment (idempotent, auditable) |
| `GET /payments` / `GET /payments/:id` | Status + history |
| `GET /settlements` | Settlement status per merchant |
| `POST /settlements/:id/hold\|release\|settle` | Admin hold/release/settle |
| `POST /chargebacks` + `:id/resolve` | Chargeback lifecycle (OPEN→UNDER_REVIEW→WON/LOST/CLOSED, session → DISPUTED, settlement → ON_HOLD) |
| `GET /attempts` | Full audit trail (replay/fraud monitoring) |
| `PATCH /onboarding` | Admin: allowed domains/applications, rate limit, OAuth, settlement schedule/config, KYC status |

## State machines

**Payment (10 states):** CREATED → PENDING → AUTHORIZED → CAPTURED → {SETTLED, REFUNDED, PARTIALLY_REFUNDED, DISPUTED} — FAILED/CANCELLED terminal; `paymentSessionState` enforces every transition; transactions are never marked permanently complete until payment + risk checks finish.

**Settlement (7 states):** PENDING → PROCESSING → SCHEDULED → SETTLED (terminal REVERSED) — ON_HOLD from any of FRAUD / INVESTIGATION / REFUND_PENDING / CHARGEBACK / COMPLIANCE (`holdReasons`).

**Schedules:** INSTANT (where permitted) / DAILY / WEEKLY / CUSTOM per merchant via `SettlementScheduleConfig` (`nextSettlementDate`); rules may vary by merchant, country, currency, risk level, business type, transaction type (`merchantFeeFor`).

## Balance protection

- **Idempotency keys** unique per session + per authorization (`idempotencyGuard` rejects duplicates — 409)
- **Atomic balance operations** via `GiftCardRedemption` (balance_after recorded) + unique ledger references
- **Auth records** (`ExternalPaymentAuthorization` auth_code unique) — capture only after authorization
- **Attempt audit trail** (`ExternalPaymentAttempt`) with IP + device fingerprint — replay-attack monitoring
- **Sandbox/production separation** (`environmentSeparation`): production credentials only after onboarding approval; sandbox never moves real funds

## Ledger (double-entry, reuses WalletLedger)

`ledgerLegsFor` produces the 5 legs per capture: **gift card debit** (EXTERNAL_GIFT_CARD) · **payment receivable** (EXTERNAL_GIFT_CARD) · **WMPC processing fee** (MERCHANT_SETTLEMENT) · **platform fee** (MERCHANT_SETTLEMENT) · **merchant payable** (MERCHANT_SETTLEMENT) — each with unique reference + metadata correlation; refunds write reversal/restoration entries; settlement payout writes the merchant payable. No balance is manipulated without a corresponding ledger entry.

## Webhooks

Events: `payment.created/authorized/captured/failed/refunded/partially_refunded` · `chargeback.opened` · `settlement.scheduled/completed/failed` — payload includes event_id, event_type, transaction_reference, merchant_reference, status, timestamp + **HMAC-SHA256 signature** (`signWebhook`/`verifyWebhook`); retry logic via existing Notification Center + WebhookEndpoint (Developer Platform Step 141).

## Integration options (Developer Platform)

API integration (this API) · hosted payment page (hosted_page_token) · SDKs (Developer Platform Step 141 SDK registry) · embeddable checkout component — all route through WMPC's payment infrastructure.

## Sandbox

Sandbox merchants (onboarding status SANDBOX, `sb_…` keys) can test successful/failed/insufficient-balance/expired/frozen/refund/webhook/settlement flows; **no real funds move**.

## Admin/Super Admin control

Approve/suspend integrations, configure merchant fees + settlement schedules + transaction limits, view all transactions, hold/release settlements, investigate fraud (attempt trail + Fraud Engine), process disputes/chargebacks, manage API access, view integration health.
