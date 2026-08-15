# WMPC Telegram Commerce Channel (Session 35)

> Telegram is a **CHANNEL into the existing WINDELS MarketPlace Community (WMPC)** — it is NOT a second marketplace. One catalog, one cart, one checkout, one payment engine, one ledger, one wallet, one order system, one settlement engine, one customer profile, one AI customer-care system.

## 1. Architectural Non-Negotiable

```
┌──────────────────┐
│     Telegram     │
└────────┬─────────┘
         ▼
┌────────────────────────┐
│   Telegram Adapter     │   ← backend/src/services/telegram/*
└────────┬───────────────┘
         ▼
┌───────────────────────────────┐
│    WMPC Commerce / API        │   ← existing services (search, cart,
└───────────┬───────────────────┘      order, payment-intent, wallet,
            ▼                          settlement, notifications, AI care)
   existing authoritative WMPC commerce infrastructure (web/mobile/WhatsApp/Telegram)
```

Web, mobile, WhatsApp and Telegram all consume the **same** authoritative WMPC services. The Telegram module only (a) adapts inbound/outbound Telegram Bot API events, (b) hosts a Mini App that reuses WMPC frontend surfaces, and (c) formats results for Telegram. It never stores commerce state of its own.

## 2. What Was Reused (no duplication)

| Requirement | Reused WMPC system | Telegram integration surface |
|---|---|---|
| Product Catalog / Search | `search.service.searchProducts` | `telegram.shopping.service.searchWmpcProducts` |
| Image / Lookalike Search | `imageSearch.service.searchByImage` | `imageSearchWmpc` |
| Voice → STT → Search | `voiceSearch.service.transcribeAudio` | `voiceSearchWmpc` |
| Product details | `product.service.getProduct` | `getWmpcProduct` |
| Cart (ONE cart) | `CartSession` via `cartRecovery.service.upsertActiveCart` | `telegram.cart.getCartForUser` / `upsertActiveCart` |
| Order creation | `order.service.createOrder` (server-side pricing) | `checkoutWmpc` |
| Payment intent | `order.service.createPaymentIntentForOrder` + `paymentIntentEngine` | `checkoutWmpc` / `initiateTelegramPayment` |
| Payment verification | Existing provider webhook → `paymentIntentEngine.ingestWebhook` | Telegram never self-verifies payments |
| Vendor wallet / settlement | Existing `vendor_settlements` engine | untouched — Telegram orders flow through it |
| Notifications | `notification.service.notify` | `telegram.care.notifyVendor` / `sendTelegramNotification` |
| AI Customer Care | `customerCareWorkforce.service` + `CustomerCareConversation` | `telegram.care.*` |
| Webhook infra | `paymentIntentEngine.ingestWebhook` / `WebhookInboundEvent` | `telegram.webhook.service` (secret + idempotency) |
| Credentials (secrets) | `SecretEntry` via `secretsKeyManagement.service` (AES-256) | `telegram.config.service` |
| Channel config | `OmnichannelChannel` (name='telegram') | `telegram.config.service` |
| Telegram↔WMPC identity | `IdentityFederation` (provider='telegram') | `telegram.identity.service` (user id, never username alone) |
| Audit | `AuditLog` | `telegram.config.writeAuditLog` |
| Analytics | `AnalyticsEvent` via `analytics.service.trackEvent` | `telegram.analytics.service` (channel='telegram') |
| Feature toggles | Platform Feature Control catalog | `communication_hub.telegram.*` |

## 3. New Files

```
backend/src/services/telegram/
  telegram.constants.ts
  telegram.utils.ts
  telegram.config.service.ts
  telegram.gateway.service.ts
  telegram.identity.service.ts
  telegram.cart.ts
  telegram.shopping.service.ts
  telegram.assistant.service.ts
  telegram.care.service.ts
  telegram.webhook.service.ts
  telegram.analytics.service.ts
backend/src/controllers/telegram.controller.ts
backend/src/routes/telegram.routes.ts
backend/tests/telegram.utils.test.ts
backend/tests/telegram.webhook.test.ts
backend/tests/telegram.assistant.test.ts

frontend/src/app/dashboard/admin/telegram/page.tsx   # Super Admin control center
frontend/src/app/telegram-mini-app/page.tsx          # Mini App (reuses WMPC APIs)
frontend/src/app/account/link-telegram/page.tsx      # Secure account linking
```

## 4. API Surface

| Method | Route | Auth | Purpose |
|---|---|---|---|
| POST | `/api/v1/integrations/telegram/webhook` | public (secret header) | Inbound Telegram updates |
| POST | `/api/v1/telegram/webhook` | public (alias) | Same webhook |
| POST | `/api/v1/telegram/mini-app/session` | public (initData HMAC) | Mini App session |
| POST | `/api/v1/telegram/account/link` | authenticated user | Complete account link |
| GET | `/api/v1/telegram/vendor/config` | VENDOR+ | Vendor Telegram tools |
| GET | `/api/v1/telegram/admin/config` | SUPER_ADMIN/ADMIN | Secret-free config |
| POST | `/api/v1/telegram/admin/config` | SUPER_ADMIN/ADMIN | Update config (audited) |
| POST | `/api/v1/telegram/admin/disconnect` | SUPER_ADMIN/ADMIN | Disable channel |
| GET | `/api/v1/telegram/admin/health` | SUPER_ADMIN/ADMIN | Webhook health |
| POST | `/api/v1/telegram/admin/test-connection` | SUPER_ADMIN/ADMIN | getMe (no token leak) |
| POST | `/api/v1/telegram/admin/set-webhook` | SUPER_ADMIN/ADMIN | Register webhook with Telegram |
| GET | `/api/v1/telegram/admin/analytics` | SUPER_ADMIN/ADMIN | Channel metrics |
| GET | `/api/v1/telegram/admin/usage` | SUPER_ADMIN/ADMIN | Recent webhook events |

## 5. Security

- **Secrets never exposed**: bot token / webhook secret stored encrypted in `SecretEntry`. Admin config returns only `hasBotToken` / `hasWebhookSecret` booleans.
- **Webhook secret**: `X-Telegram-Bot-Api-Secret-Token` verified with constant-time compare. Invalid events are logged, never processed.
- **Idempotency**: `update_id` dedupe via `ingestWebhook` — retries return `DUPLICATE`, never re-create orders/payments.
- **Payment verification**: Telegram never trusts chat claims or screenshots. Payment confirmed only by existing provider webhook → intent verify → ledger → order paid.
- **No card data in chat**: payment messages explicitly forbid card/CVV/PIN/OTP; checkout uses short-lived WMPC payment links.
- **Identity**: Telegram **user id** (not username) mapped via `IdentityFederation`. Provisional accounts cannot checkout until OTP-linked to a real WMPC account.
- **Mini App**: `initData` validated with Telegram WebApp HMAC (`WebAppData` secret key derivation).
- **RBAC**: admin endpoints require SUPER_ADMIN/ADMIN; vendor tools scoped to VENDOR+.
- **No client-supplied prices**: cart totals and checkout amounts always come from WMPC services.
- **Tenant isolation**: identity/cart/order paths use existing `withTenantContext` + RLS posture.

## 6. Feature toggles (Platform Feature Control)

```
communication_hub.telegram                     ON/OFF
communication_hub.telegram.shopping            ON/OFF
communication_hub.telegram.mini_app            ON/OFF
communication_hub.telegram.image_search        ON/OFF
communication_hub.telegram.voice_search        ON/OFF
communication_hub.telegram.inline_search       ON/OFF
communication_hub.telegram.checkout            ON/OFF  (financial)
communication_hub.telegram.notifications      ON/OFF
communication_hub.telegram.promotions          ON/OFF
communication_hub.telegram.ai_customer_care    ON/OFF
communication_hub.telegram.vendor_tools        ON/OFF
communication_hub.announcements.telegram       ON/OFF
```

Also mirrored in OmnichannelChannel.config.features for runtime bot checks.

## 7. Customer experience (implemented)

```
CUSTOMER: /start
BOT:      Welcome to WINDELS Marketplace Community + main menu

CUSTOMER: "Show me phones under ₦500,000."
BOT:      [Product cards from WMPC search] + Add to Cart / Buy Now

CUSTOMER: [sends photo]
BOT:      Similar products via WMPC image search

CUSTOMER: [sends voice] "Find me a laptop under one million naira."
BOT:      STT → WMPC search → listings

CUSTOMER: Add to cart → same CartSession as web/mobile
CUSTOMER: Checkout → requires linked/verified WMPC account
BOT:      Secure short-lived payment link (never collect cards in chat)
Payment verified via provider webhook → order → vendor notified →
vendor wallet/ledger per settlement rules → fulfillment → Telegram track
```

## 8. Super Admin

Dashboard: `/dashboard/admin/telegram`

- Connect / disconnect bot
- Configure token + webhook secret (write-only)
- Set webhook URL / Mini App URL
- Test connection (getMe)
- Register webhook with Telegram
- Independent feature toggles
- Health (events, signature validity, failures)
- Analytics (searches, carts, checkouts, orders, revenue meta)

## 9. Definition of done checklist

- [x] Webhook with secret verification + idempotency
- [x] Account link / unlink / view (no passwords in chat)
- [x] Text / image / voice search → WMPC catalog only
- [x] Product details + action keyboards
- [x] Shared cart + checkout + payment link
- [x] Order tracking
- [x] AI care + human escalation
- [x] Inline mode
- [x] Deep links
- [x] Mini App shell (reuses WMPC APIs)
- [x] Super Admin control center
- [x] Platform feature toggles
- [x] Analytics channel=telegram
- [x] Unit tests (utils, webhook, assistant E2E)
- [x] No second catalog/cart/checkout/payment/wallet/ledger

## 10. Configure (ops)

1. Create bot with @BotFather → copy token
2. Super Admin → Telegram → paste token + generate webhook secret
3. Set webhook URL to `https://<api-host>/api/v1/integrations/telegram/webhook`
4. Click **Set Webhook** / **Test Connection**
5. Enable features; set Mini App URL to `https://<app-host>/telegram-mini-app`
6. Optional: enable inline mode with BotFather for `@YourBot query`

## 11. Session 36 Module 4 (spec §19) — payment landing page + AI assistant

- **`POST /api/v1/telegram/checkout/resume`** — completes bot-created PENDING orders from the web landing page `/checkout/tg` through the SAME wallet rail as web checkout (`payOrderWithWallet`), so the Module 2 unified entitlement dispatcher fires (verified: EVENT_TICKET → QR `TicketPurchase`). Enforces verified identity (401) + account ownership (403); replay finds nothing left to pay (404 — no double charge).
- **`/checkout/tg`** — new frontend payment landing page (amount + expiry from the bot's short-lived link; wallet payment; card follows the standard provider flow).
- **AI assistant intent** — `recommend …` / `suggest …` in chat now routes to the §18 `assistantSearch` engine (REAL products + match reasons), reusing the same engine as web `/search`.
- **Latent bugs fixed** — bot checkout used `paymentMethod: 'CARD'` which is not a `PaymentMethod` enum value (broken end-to-end; now `'PAYSTACK'`); `cart_sessions` creates were unstamped (FORCE-RLS reject); `payment_intents` creates were unstamped (any CARD checkout was broken under FORCE RLS).
- **13 DB-gated bridge tests** (`tests/whatsAppCommerceBridge.test.ts` + `tests/telegramCommerceBridge.test.ts`) + HTTP smoke (paid order → ticket issued, replay 404, wrong-account 403, provisional 401).
