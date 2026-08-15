# WMPC Gift Card — External Merchant Payment API

**Version:** v1 · **Base URL:** `https://api.windels.com/api/v1/gift-cards/payments`

The WMPC Gift Card is a **native WINDELS Marketplace Community store-value
product**. Approved external websites, apps, marketplaces and merchants can
accept WMPC Gift Cards as a payment method through this API. WMPC remains the
**central authority and source of truth** for every gift card, balance,
authorization, redemption, payment transaction and audit trail.

- External platforms do **not** own the gift card, do **not** maintain its
  balance, and do **not** validate or redeem it independently.
- This API is a WMPC-native product. There is **no Apple Gift Card or Google
  Gift Card functionality** anywhere in it, and none may be added.

---

## 1. Environments

| Environment | Base URL | Behaviour |
|---|---|---|
| Sandbox | `https://api.windels.com/api/v1/gift-cards/payments` + header `X-WMPC-Environment: sandbox` | Simulated cards and balances. **Never** touches real gift-card balances or records. |
| Production | same URL + header `X-WMPC-Environment: production` | Real WMPC Gift Cards, real ledger entries. |

Sandbox and production credentials are issued separately at onboarding.
Production requests are rejected for merchants not approved for production.

## 2. Authentication

Every request must carry (over TLS only):

```
X-WMPC-Client-Id:     wmpc_mct_…
X-WMPC-Client-Secret: wmpc_sec_…
X-WMPC-Environment:   sandbox | production
```

**Optional request signing** (recommended for high-value flows) — add:

```
X-WMPC-Timestamp: ISO-8601 UTC (max 5 minutes skew)
X-WMPC-Signature: hex HMAC-SHA256(client_secret, "{timestamp}.{METHOD}.{path}")
```

`path` is the request path without the query string. Signed requests with a
stale timestamp or invalid signature are rejected with `401`.

**Rate limit:** per-merchant sliding window, default 60 requests/minute
(configurable per merchant). `429 MERCHANT_RATE_LIMIT` when exceeded.

## 3. Idempotency

Every mutating operation accepts an `idempotency_key` (8–128 chars). Retrying
the **same key** returns the **original result** — the gift card is never
charged twice. Reusing a key for a *different* request returns
`409 IDEMPOTENCY_CONFLICT`.

## 4. Payment lifecycle

```
intent CREATED → authorize AUTHORIZED → capture CAPTURED → (settle SETTLED)
                    │                      │
                    ▼                      ▼
               DECLINED / EXPIRED     PARTIALLY_REFUNDED / REFUNDED / REVERSED
                    VOIDED
```

Authorizations hold the amount for **10 minutes**; uncaptured authorizations
expire automatically and the hold is released. Illegal transitions (e.g.
`DECLINED → CAPTURED`) are impossible.

## 5. Endpoints

### 5.1 Create payment intent
```
POST /intents
{ "amount": 25000, "currency": "NGN", "merchant_reference": "ORDER-123",
  "order_id": "123", "customer_reference": "cust-9", "description": "…",
  "metadata": {}, "idempotency_key": "…" }
→ 201 { intent_id, status: "CREATED", amount, currency, expires_at }
```

### 5.2 Authorize
```
POST /authorize
{ "intent_id": 123, "code": "WMPC-XXXXXXXXXXXX", "amount": 25000,
  "currency": "NGN", "idempotency_key": "…", "customer_reference": "…" }
→ 200 { result: "AUTHORIZED", authorization_id, intent_id, expires_at }
→ 200 { result: "DECLINED", decline_reason, … }
```

Decline reasons: `INVALID_CARD`, `EXPIRED`, `CARD_LOCKED`, `CARD_CANCELLED`,
`INSUFFICIENT_BALANCE`, `RISK_REVIEW`, `MERCHANT_NOT_ALLOWED`,
`CURRENCY_NOT_SUPPORTED`, `MERCHANT_LIMIT_EXCEEDED`, `AMOUNT_MISMATCH`.
Unknown codes and invalid hashes return the same generic `INVALID_CARD` —
the API never discloses whether a card exists (anti-enumeration).

### 5.3 Capture
```
POST /{intent_id}/capture
{ "amount": 25000, "idempotency_key": "…" }   // amount optional (≤ authorized)
→ 200 { id, status: "CAPTURED", amount, wmpc_reference, captured_at }
```

### 5.4 Void
```
POST /{intent_id}/void
{ "idempotency_key": "…" } → 200 { result: "VOIDED", intent_id }
```

### 5.5 Payment status (server-to-server verification)
```
GET /{intent_id}
→ 200 { intent_id, merchant_reference, status, amount, currency, expires_at,
        authorization: {…}, payment: { id, status, amount, refunded_amount, … } }
```
**Never** trust only the browser result — mark orders paid from this
endpoint or the signed webhook.

### 5.6 Refund
```
POST /payments/{payment_id}/refund
{ "amount": 5000, "reason": "…", "idempotency_key": "…" }  // amount optional (≤ refundable)
→ 200 { id, status: "COMPLETED", amount }
```
Refunds restore value to the gift card **per WMPC policy** through the
immutable ledger; they can never exceed the payment or the card face value.

### 5.7 Lists (merchant-scoped)
```
GET /intents          GET /payments          GET /webhook-events
```

## 6. Webhooks

Configure the webhook URL + secret at onboarding. Events:

`payment.authorized` · `payment.declined` · `payment.captured` ·
`payment.failed` · `payment.expired` · `payment.voided` ·
`payment.refunded` · `gift_card.payment.completed`

Every payload contains a unique `event_id` — **process each event exactly
once** by persisting the event id. Delivery: up to 8 attempts with
exponential backoff (1m → 24h), then the event is marked dead (replayable
from `GET /webhook-events`).

Verification: the header `X-WMPC-Signature` is
`hex HMAC-SHA256(webhook_secret, raw_JSON_body)`.

## 7. Ledger, settlement & reconciliation

Every transaction writes an **immutable ledger row** (`AUTHORIZE` /
`CAPTURE` / `VOID` / `EXPIRED` / `REFUND`) with previous/new available
balance, idempotency key and references. Settlement is a **separate record**
(gross, WMPC fee, net, batch, destination, reconciliation reference) —
a captured payment does not mean the merchant is settled.

Administrators run `GET /api/v1/gift-cards/admin/merchant-network/reconcile`
which checks gift-card ledger ↔ payment transactions ↔ redemptions ↔
settlements end-to-end.

## 8. Error codes

`MERCHANT_AUTH_REQUIRED` · `MERCHANT_AUTH_FAILED` · `SIGNATURE_INVALID` ·
`SIGNATURE_EXPIRED` · `MERCHANT_NOT_APPROVED` · `MERCHANT_NOT_ALLOWED` ·
`MERCHANT_RATE_LIMIT` · `INVALID_PAYMENT_INTENT` · `PAYMENT_INTENT_EXPIRED` ·
`INVALID_AUTHORIZATION` · `AUTHORIZATION_EXPIRED` ·
`CAPTURE_EXCEEDS_AUTHORIZATION` · `INSUFFICIENT_BALANCE` ·
`REFUND_NOT_ALLOWED` · `REFUND_EXCEEDS_PAYMENT` ·
`REFUND_EXCEEDS_FACE_VALUE` · `IDEMPOTENCY_CONFLICT` · `CURRENCY_NOT_SUPPORTED`

## 9. Security notes

- HTTPS/TLS only. Never place codes or secrets in URLs, query strings,
  browser logs, analytics, or client-side code — operate server-to-server.
- Authorization holds prevent the same balance being spent on two sites
  simultaneously; the conditional capture claim prevents double-spend.
- Fraud/risk checks, velocity limits, rate limits and audit logs apply to
  every merchant operation.
