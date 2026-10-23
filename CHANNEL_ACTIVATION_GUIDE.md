# Activating WhatsApp + Telegram on a WMPC Server

> Exact env vars, webhook URLs, API payloads and provider-console steps to turn on the
> **WhatsApp** and **Telegram** commerce channels — verified live against the running
> server (all endpoints below respond on this instance).

## ⚡ The most important finding first

**There are NO environment variables for these channels.** Unlike payments (`.env: PAYSTACK_SECRET_KEY…`),
WhatsApp and Telegram are configured **entirely through the database** using the platform's own
admin REST API:

- **Non-secret config** → `OmnichannelChannel` row (`name='whatsapp'` / `name='telegram'`)
- **Credentials** → `SecretEntry` (AES-256 encrypted at rest, never returned to clients/logs)

So "the exact env" is: **one env var — the public HTTPS host** (for the webhook URLs) — plus the
JWT used to call the admin API. Everything else is stored via API.

---

## 0. What you need on any server

| Item | Value | Where |
|---|---|---|
| Public HTTPS base | `https://wmpc.example.com` (your domain, or the sandbox preview host) | DNS / reverse proxy / e2b preview |
| Backend reachable at | `https://wmpc.example.com/api/v1/*` (single origin — the Next.js proxy already forwards `/api/v1/*` → backend :5000) | already works on this server |
| Admin JWT | `POST /api/v1/auth/login` with your Super Admin's own credentials (created via the first-run bootstrap) | proven working |

**This sandbox's live preview hosts** (so you can test immediately):

- Frontend origin (webhook base): `https://3000-i27l7o166sjge1cpsbuqf.e2b.app`
- Backend origin (webhook base): `https://5000-i27l7o166sjge1cpsbuqf.e2b.app`

Webhooks work through **either** origin (verified: `GET /api/v1/whatsapp/webhook` returns 403 on
wrong token through both). Use one consistent base for provider registration.

---

## 1. WhatsApp (Meta Cloud API)

### 1.1 Webhook URLs — exact strings

```
Callback URL: https://<PUBLIC_BASE>/api/v1/whatsapp/webhook
GET (verification): https://<PUBLIC_BASE>/api/v1/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=<VERIFY_TOKEN>&hub.challenge=<ECHO>
POST (inbound events): https://<PUBLIC_BASE>/api/v1/whatsapp/webhook
```

| Signature check | Value |
|---|---|
| Header | `X-Hub-Signature-256` |
| Algorithm | `sha256 = HMAC_SHA256(rawBody, appSecret)` — verified against the raw body, exact bytes preserved by the router |
| Verify-token check | GET `hub.mode === 'subscribe'` and `hub.verify_token === verifyToken` → echoes `hub.challenge` (else **403**) |

### 1.2 Meta developer-console steps (do once, ~15 min)

1. **Meta for Developers** → create an app (type: Business) → add **WhatsApp** product.
2. Note the **Phone Number ID** and **WhatsApp Business Account (WABA) ID** from *API Setup*.
3. **Permanent access token** — *Meta Business Suite → Business Settings → System Users → Generate token*,
   with scopes `whatsapp_business_messaging` + `whatsapp_business_management`. (App-scoped tokens expire; use a System User token.)
4. **App Secret** — *App Settings → Basic* (used only to verify webhook signatures).
5. **Pick your own verify token** — any long random string, e.g. `wmpc_wa_vt_9f2c1e7a4b8d`. You set it both in Meta's console and in the WMPC admin config below.
6. *API Setup → Configure webhooks*: paste the Callback URL + verify token; then **Manage → subscribe to the `messages` field** (plus `message_deliveries` / `message_reads` if you want delivery analytics).
7. Optional: *API Setup* lists a test number you can use to message the WABA — that's enough for sandbox.

### 1.3 Activate via WMPC admin API

```bash
BASE=https://<PUBLIC_BASE>
TOKEN="<JWT from /api/v1/auth/login>"

curl -s -X POST "$BASE/api/v1/whatsapp/admin/config" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{
    "businessAccountId": "<WABA_ID>",
    "phoneNumberId":     "<PHONE_NUMBER_ID>",
    "environment":       "sandbox",          // or "production" after UAT
    "webhookUrl":        "https://<PUBLIC_BASE>/api/v1/whatsapp/webhook",
    "enabled":           true,
    "accessToken":       "<SYSTEM_USER_PERMANENT_TOKEN>",   // secret → SecretEntry
    "appSecret":         "<META_APP_SECRET>",               // secret → SecretEntry
    "verifyToken":       "wmpc_wa_vt_9f2c1e7a4b8d",         // secret → SecretEntry
    "paymentProviders":  ["PAYSTACK","FLUTTERWAVE","STRIPE","BANK_TRANSFER","WALLET"],
    "supportedCountries":["NG"],
    "supportedCurrencies":["NGN"],
    "features":          { "aiShopping": true, "imageSearch": true, "voiceShopping": true },
    "paymentLinkTtlSeconds": 900
  }'
```

Optional keys (same body): `templates` (record of message templates). Secrets are accepted on
write, **never returned on read** — the read response only shows `enabled` etc.

### 1.4 Verify

```bash
# Health (webhook info + delivery stats)
curl -s "$BASE/api/v1/whatsapp/admin/health" -H "Authorization: Bearer $TOKEN"

# Simulate Meta's verification GET (expect 200 + challenge echo)
curl -s "https://<PUBLIC_BASE>/api/v1/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=wmpc_wa_vt_9f2c1e7a4b8d&hub.challenge=123456"
```

Then message the WABA test number — the bot replies via the AI shopping assistant
(intents: SEARCH, IMAGE_SEARCH, VOICE_SEARCH, ADD_TO_CART, CHECKOUT, PAY, TRACK_ORDER, CUSTOMER_SUPPORT, HUMAN…).
Payment links open the web landing page **`https://<FRONTEND_HOST>/checkout/wa`** (resume endpoint
`POST /api/v1/whatsapp/checkout/resume`).

---

## 2. Telegram (Bot API)

### 2.1 Webhook URLs — exact strings

```
Webhook URL: https://<PUBLIC_BASE>/api/v1/telegram/webhook
Parity alias: https://<PUBLIC_BASE>/api/v1/integrations/telegram/webhook   (same handler)
```

| Auth check | Value |
|---|---|
| Header | `X-Telegram-Bot-Api-Secret-Token` |
| Expected value | the `webhookSecret` you set (also passed to Telegram as `secret_token` when registering) |

### 2.2 Telegram steps (do once, ~10 min)

1. Chat **@BotFather** → `/newbot` → choose a username (e.g. `WMPCShopBot`). You get the **bot token**.
2. Optional branding: `/setdescription`, `/setcommands` (SEARCH / CART / CHECKOUT / SUPPORT…), `/setuserpic`.
3. Optional **Mini App**: `/newapp` → set Web App URL to **`https://<FRONTEND_HOST>/checkout/tg`** (the WMPC checkout landing page for bot-created orders). Skip this for chat-only mode.
4. **Pick your own webhook secret** — any long random string, e.g. `wmpc_tg_ws_7d4e9a21c3f5`. It protects the endpoint since Telegram URLs aren't secret.
5. Registration happens from WMPC (below) — it calls `https://api.telegram.org/bot<TOKEN>/setWebhook` with your URL + `secret_token` + `allowed_updates` (message, callback_query, inline_query, pre_checkout_query…). No need to touch BotFather for the webhook.

### 2.3 Activate via WMPC admin API

```bash
BASE=https://<PUBLIC_BASE>
TOKEN="<JWT from /api/v1/auth/login>"

# 1) Store config + secrets
curl -s -X POST "$BASE/api/v1/telegram/admin/config" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{
    "botUsername":    "WMPCShopBot",
    "botDisplayName": "WINDELS Marketplace Community",
    "environment":    "sandbox",             // or "production"
    "webhookUrl":     "https://<PUBLIC_BASE>/api/v1/telegram/webhook",
    "miniAppUrl":     "https://<FRONTEND_HOST>/checkout/tg",
    "deepLinkBase":   "https://t.me/WMPCShopBot",
    "enabled":        true,
    "botToken":       "<BOTFATHER_TOKEN>",   // secret → SecretEntry
    "webhookSecret":  "wmpc_tg_ws_7d4e9a21c3f5",  // secret → SecretEntry
    "paymentProviders": ["PAYSTACK","FLUTTERWAVE","STRIPE","BANK_TRANSFER","WALLET"],
    "supportedCountries": ["NG"], "supportedCurrencies": ["NGN"],
    "features": {
      "aiShopping": true, "imageSearch": true, "voiceShopping": true,
      "miniApp": true, "inlineSearch": true, "checkout": true,
      "notifications": true, "promotions": true, "vendorTools": true,
      "aiCustomerCare": true
    },
    "paymentLinkTtlSeconds": 900
  }'

# 2) Register the webhook with Telegram (uses webhookUrl + webhookSecret from config)
curl -s -X POST "$BASE/api/v1/telegram/admin/set-webhook" \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" -d '{}'

# 3) Test the bot connection (getMe — never exposes the token)
curl -s -X POST "$BASE/api/v1/telegram/admin/test-connection" \
  -H "Authorization: Bearer $TOKEN"
```

### 2.4 Verify

```bash
# Health = Telegram getWebhookInfo (url, pending_update_count, secret_token set?)
curl -s "$BASE/api/v1/telegram/admin/health" -H "Authorization: Bearer $TOKEN"

# Smoke-test the endpoint from outside (empty payload → 200 acknowledge)
curl -s -X POST -H "Content-Type: application/json" -d '{}' \
  "https://<PUBLIC_BASE>/api/v1/telegram/webhook"
```

Then open `https://t.me/WMPCShopBot` and chat: search products, image search, voice search,
add to cart, checkout → payment link opens `/checkout/tg`. `/start` with the deep link also works.
Disable anytime: `POST /api/v1/telegram/admin/disconnect`.

---

## 3. Reference — all endpoints used

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/v1/whatsapp/webhook` | none (token check) | Meta verification handshake |
| POST | `/api/v1/whatsapp/webhook` | none (HMAC) | Inbound WhatsApp events |
| GET/POST | `/api/v1/whatsapp/admin/config` | SUPER_ADMIN/ADMIN | Read/update channel config + secrets |
| GET | `/api/v1/whatsapp/admin/health` | SUPER_ADMIN/ADMIN | Health/analytics |
| POST | `/api/v1/whatsapp/checkout/resume` | Customer | Resume bot-created checkout (`/checkout/wa`) |
| POST | `/api/v1/telegram/webhook` (alias `/api/v1/integrations/telegram/webhook`) | none (secret token) | Inbound Telegram updates |
| POST | `/api/v1/telegram/admin/config` | SUPER_ADMIN/ADMIN | Store config + secrets |
| POST | `/api/v1/telegram/admin/set-webhook` | SUPER_ADMIN/ADMIN | Register webhook with Telegram |
| POST | `/api/v1/telegram/admin/test-connection` | SUPER_ADMIN/ADMIN | `getMe` connectivity test |
| GET | `/api/v1/telegram/admin/health` | SUPER_ADMIN/ADMIN | `getWebhookInfo` |
| POST | `/api/v1/telegram/admin/disconnect` | SUPER_ADMIN/ADMIN | Disable bot |
| POST | `/api/v1/telegram/checkout/resume` | Customer | Resume bot-created checkout (`/checkout/tg`) |

## 4. Security notes (baked into the code)

- **Secrets never leave the server**: stored encrypted in `SecretEntry`, masked in every response, never echoed into bot messages or logs.
- **Webhook integrity**: WhatsApp HMAC-SHA256 over the raw body (raw-body middleware preserves exact bytes); Telegram `secret_token` header comparison. Both endpoints run **before** auth middleware so providers can call them without a JWT, but forged events are rejected.
- **Idempotency**: every inbound event is deduped (`event_key`) and ingested through `WebhookInboundEvent` — replays from Meta/Telegram are safe.
- **No second ledger**: both channels only adapt; cart/pricing/orders/payments/settlement all run through the authoritative WMPC services.
- **Enable order**: set `enabled: false` until the health checks pass, then flip to `true` — that is the documented go-live posture for every channel.

## 5. What needs to be true for "production"

1. Public **HTTPS** (Meta requires valid TLS; Telegram accepts HTTPS only).
2. **Payments active** (Paystack/Flutterwave sandbox → live) so checkout links complete.
3. `environment: "production"` in the channel config once UAT passes.
4. Optional: `templates` (WhatsApp message templates need Meta approval before sending to users who haven't opted in; the bot replies within a 24-hour customer-service window by default).
