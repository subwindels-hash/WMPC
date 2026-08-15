# WMPC WhatsApp Commerce Channel (Session 33)

> WhatsApp is a **CHANNEL into the existing WINDELS MarketPlace Community (WMPC)** — it is NOT a second marketplace. One catalog, one cart, one checkout, one payment engine, one ledger, one wallet, one order system, one settlement engine, one customer profile, one AI customer-care system.

## 1. Architectural Non-Negotiable

```
┌──────────────────┐
│     WhatsApp     │
└────────┬─────────┘
         ▼
┌────────────────────────┐
│   WhatsApp Adapter     │   ← backend/src/services/whatsapp/*
└────────┬───────────────┘
         ▼
┌───────────────────────────────┐
│    WMPC Commerce / API        │   ← existing services (search, cart,
└───────────┬───────────────────┘      order, payment-intent, wallet,
            ▼                          settlement, notifications, AI care)
   existing authoritative WMPC commerce infrastructure (web/mobile/WhatsApp)
```

Web, mobile and WhatsApp all consume the **same** authoritative WMPC services. The WhatsApp module only (a) adapts inbound/outbound WhatsApp events, and (b) formats results for WhatsApp. It never stores commerce state of its own.

## 2. What Was Reused (no duplication)

| Requirement | Reused WMPC system | WhatsApp integration surface |
|---|---|---|
| Product Catalog / Search | `search.service.searchProducts` | `whatsApp.shopping.service.searchWmpcProducts` |
| Image / Lookalike Search | `imageSearch.service.searchByImage` (perceptual hashing) | `imageSearchWmpc` |
| Voice → STT → Search | `voiceSearch.service.transcribeAudio` | `voiceSearchWmpc` |
| Product details | `product.service.getProduct` | `getWmpcProduct` |
| Cart (ONE cart) | `CartSession` via `cartRecovery.service.upsertActiveCart` | `whatsApp.cart.getCartForUser` / `upsertActiveCart` |
| Order creation | `order.service.createOrder` (server-side pricing) | `checkoutWmpc` |
| Payment intent | `order.service.createPaymentIntentForOrder` + `paymentIntentEngine.createPaymentIntent` | `checkoutWmpc` / `initiateWhatsAppPayment` |
| Payment verification | Existing provider webhook → `paymentIntentEngine.ingestWebhook` + financial event consumers | WhatsApp never self-verifies payments |
| Vendor wallet / settlement | Existing `vendor_settlements` engine (Food/Digital T+1, Physical T+7) | untouched — WhatsApp orders flow through it |
| Notifications | `notification.service.notify` | `whatsApp.care.notifyVendor` |
| AI Customer Care | `customerCareWorkforce.service` + `CustomerCareConversation` | `whatsApp.care.*` (full history for human agents) |
| Webhook infra | `paymentIntentEngine.ingestWebhook` / `WebhookInboundEvent` | `whatsApp.webhook.service` (signature + idempotency) |
| Credentials (secrets) | `SecretEntry` via `secretsKeyManagement.service` (AES-256) | `whatsApp.config.service` (store/decrypt) |
| Channel config | `OmnichannelChannel` (name='whatsapp') | `whatsApp.config.service` |
| WhatsApp↔WMPC identity | `IdentityFederation` (provider='whatsapp') | `whatsApp.identity.service` |
| Audit | `AuditLog` | `whatsApp.config.writeAuditLog` |
| Analytics | `AnalyticsEvent` via `analytics.service.trackEvent` | `whatsApp.analytics.service` (channel='whatsapp') |

## 3. New Files (backend)

```
src/services/whatsapp/
  whatsApp.constants.ts        # channel/secret keys, intents, event types, analytics tags
  whatsApp.utils.ts            # pure helpers: formatting, intent, signature, idempotency keys
  whatsApp.config.service.ts   # central config (OmnichannelChannel + SecretEntry) + health + audit
  whatsApp.gateway.service.ts  # Meta WhatsApp Cloud API client (send text/media/template/button, media fetch)
  whatsApp.identity.service.ts # WhatsApp ↔ WMPC account mapping (provisional + verified)
  whatsApp.cart.ts             # adapter to the ONE authoritative CartSession
  whatsApp.shopping.service.ts # commerce actions (search/image/voice/product/cart/checkout/payment/order)
  whatsApp.assistant.service.ts# AI assistant orchestration (injectable deps, testable end-to-end)
  whatsApp.care.service.ts     # AI customer care + vendor notification (existing systems)
  whatsApp.webhook.service.ts  # inbound webhook engine (signature, idempotency, dispatch)
  whatsApp.analytics.service.ts# WhatsApp commerce metrics via existing AnalyticsEvent
src/controllers/whatsApp.controller.ts
src/routes/whatsApp.routes.ts
tests/whatsApp.utils.test.ts / whatsApp.webhook.test.ts / whatsApp.assistant.test.ts
```

## 4. API Surface

| Method | Route | Auth | Purpose |
|---|---|---|---|
| GET | `/api/v1/whatsapp/webhook` | public | Meta `hub.challenge` verification |
| POST | `/api/v1/whatsapp/webhook` | public (raw body) | Inbound WhatsApp events (text/image/audio/interactive/status) |
| GET | `/api/v1/whatsapp/admin/config` | SUPER_ADMIN/ADMIN | Secret-free config |
| POST | `/api/v1/whatsapp/admin/config` | SUPER_ADMIN/ADMIN | Update config (audited) |
| GET | `/api/v1/whatsapp/admin/health` | SUPER_ADMIN/ADMIN | Webhook health + delivery stats |
| GET | `/api/v1/whatsapp/admin/analytics` | SUPER_ADMIN/ADMIN | WhatsApp commerce metrics |
| GET | `/api/v1/whatsapp/admin/usage` | SUPER_ADMIN/ADMIN | Recent WhatsApp webhook events |

## 5. Security

- **Secrets never exposed**: access token / app secret / verify token are stored encrypted in `SecretEntry` and only ever read server-side. `/admin/config` returns a secret-free view.
- **Webhook signature**: every inbound event is verified with `X-Hub-Signature-256` HMAC against the stored app secret (constant-time compare). Invalid-signature events are logged but never processed.
- **Idempotency**: reuse of `ingestWebhook`'s `event_id` dedupe means a retried WhatsApp event returns `DUPLICATE` and never re-creates an order/payment/ledger entry. Checkout order keys are also idempotent (`createOrder` replays the original order on the same key).
- **Payment verification**: WhatsApp never trusts "I paid" / screenshots / client claims. Payment is confirmed only by the existing provider webhook → signature verify → intent verify → ledger → order paid state.
- **Identity**: a WhatsApp number is mapped to a WMPC customer via `IdentityFederation`. First contact creates a *provisional* account. Sensitive ops (checkout/payment/order) call `requireVerifiedIdentity`, which demands the existing WMPC OTP verification of a real account — never a bare number.
- **RBAC**: admin endpoints require SUPER_ADMIN/ADMIN.
- **No client-supplied prices**: cart totals and checkout amounts always come from WMPC services.

## 6. Customer Experience (implemented)

```
CUSTOMER: "Hi, I need a black shoe under ₦50,000."
WMPC AI:  "I found these options on WMPC."  [Product image] Black Sneaker ₦45,000 Available Vendor: XYZ Store
CUSTOMER: "Add it."             → added to the SAME WMPC cart (CartSession)
CUSTOMER: "Checkout"            → WMPC checkout computes ₦48,000 (server-side)
[Pay Now] button                → secure short-lived WMPC payment link
Payment verified via provider webhook → order created → vendor notified →
vendor wallet/ledger receivable per settlement rules → fulfillment → tracking
```

## 7. Definition of Done (test coverage)

`tests/whatsApp.assistant.test.ts` exercises the end-to-end flow with injected adapters:
WhatsApp message → product search → product returned from WMPC → image search (where supported) → voice (where supported) → add to the existing WMPC cart → checkout computes the final amount → payment intent + secure link → order → vendor notified → order tracked → all stages recorded via the existing analytics system.

`tests/whatsApp.webhook.test.ts` proves signature verification, invalid-signature rejection, and event idempotency (no double-processing).

## 8. Configuration

Enable via `/api/v1/whatsapp/admin/config` (Super Admin):

```jsonc
{
  "enabled": true,
  "businessAccountId": "WABA_ID",
  "phoneNumberId": "PHONE_NUMBER_ID",
  "environment": "sandbox",
  "webhookUrl": "https://<host>/api/v1/whatsapp/webhook",
  "features": { "aiShopping": true, "imageSearch": true, "voiceShopping": true },
  "paymentProviders": ["PAYSTACK", "FLUTTERWAVE", "STRIPE", "BANK_TRANSFER", "WALLET"],
  "supportedCountries": ["NG"],
  "supportedCurrencies": ["NGN"],
  "accessToken": "EAAG...",   // stored encrypted in SecretEntry, never returned
  "appSecret": "...",         // webhook HMAC secret
  "verifyToken": "..."        // hub.challenge verify token
}
```

Set `SECRETS_MASTER_KEY` in the backend env (falls back to `JWT_ACCESS_SECRET`); it is the AES-256 master key of the existing secrets-management service. Point Meta's webhook at `POST /api/v1/whatsapp/webhook` with the app secret for signature verification.

## 9. Status

**Backend integration complete and verified**: full `tsc` build, ESLint clean, 1055 backend tests passing (97 files, +3 WhatsApp test files / 33 tests). Requires the standard WMPC Postgres + Redis runtime and Meta credentials to go live (not present in this sandbox).

## 10. Session 36 Module 4 (spec §19) — payment landing page + AI assistant

- **`POST /api/v1/whatsapp/checkout/resume`** — completes bot-created PENDING orders from the web landing page `/checkout/wa` through the SAME wallet rail as web checkout (`payOrderWithWallet`), so the Module 2 unified entitlement dispatcher fires (verified: EVENT_TICKET → QR `TicketPurchase`). Enforces verified identity (401) + account ownership (403); replay finds nothing left to pay (404 — no double charge).
- **`/checkout/wa`** — new frontend payment landing page (amount + expiry from the bot's short-lived link; wallet payment; card follows the standard provider flow).
- **AI assistant intent** — `recommend …` / `suggest …` in chat now routes to the §18 `assistantSearch` engine (REAL products + match reasons), reusing the same engine as web `/search`.
- **Latent bugs fixed** — bot checkout used `paymentMethod: 'CARD'` which is not a `PaymentMethod` enum value (broken end-to-end; now `'PAYSTACK'`); `cart_sessions` creates were unstamped (FORCE-RLS reject); `payment_intents` creates were unstamped (any CARD checkout was broken under FORCE RLS).
- **13 DB-gated bridge tests** (`tests/whatsAppCommerceBridge.test.ts`) + HTTP smoke (paid order → ticket issued, replay 404, wrong-account 403, provisional 401).
