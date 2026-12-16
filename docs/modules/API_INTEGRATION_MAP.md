# WMPC — Complete API Integration Map

> Everything the WINDELS MarketPlace Community (WMPC) platform needs to *integrate with*
> (third-party provider APIs) and everything it *exposes for integration*
> (its own API surface), with the why for each.
>
> Grounded in the current codebase: `backend/src/services/**`, `backend/src/routes/**`,
> `backend/docs/*.yaml`, `.env.example`, and the module docs at the repo root.
> Source of truth for counts: generated OpenAPI (`docs/windels-platform.openapi.yaml` —
> 1,916 paths / 2,379 operations) and AsyncAPI (`docs/asyncapi.yaml`).

---

## Two directions of "integration"

| Direction | Meaning | Covered in |
|---|---|---|
| A — Outbound: third-party APIs WMPC calls | Payment gateways, SMS/email, Nigerian services, WhatsApp/Telegram, AI, search, storage, streaming | §1 below |
| B — Inbound: WMPC's own API surface | REST, M2M gateway, GraphQL, webhooks, events, SDKs — how other systems integrate *into* WMPC | §2 below |

---

# §1 — OUTBOUND: Third-party APIs WMPC needs to integrate with

## 1.1 Payments & Money Movement (critical — no commerce without these)

| # | API | Provider / Endpoint | Why it's needed | Repo status |
|---|---|---|---|---|
| 1 | Paystack API | `api.paystack.co` | Primary Nigerian card/bank payment gateway. Checkout, payment intents, webhook verification, refunds. | ✅ Adapter: `backend/src/services/gateways/paystack.gateway.ts` |
| 2 | Flutterwave API | `api.flutterwave.com` | Primary Nigerian gateway per README (cards, bank transfer, USSD, mobile money). Backend must verify payment server-side — client "paid" flags are ignored. | ✅ Adapter: `flutterwave.gateway.ts` |
| 3 | Stripe API | `api.stripe.com` | International card payments for non-Nigerian customers. | ✅ Adapter: `stripe.gateway.ts` |
| 4 | PayPal API | `api-m.paypal.com` (live) / `api-m.sandbox.paypal.com` | International wallet payments; requires `PAYPAL_WEBHOOK_ID` to verify webhook signatures (Session 30 DB2). | ✅ Adapter: `paypal.gateway.ts` |
| 5 | Blockonomics API | `www.blockonomics.co` | Crypto (Bitcoin) payments — gateway-checkout path for `ng/services` and standard checkout. | ✅ Adapter: `blockonomics.gateway.ts` |

Why (cross-cutting): the Payment Intent Engine (`paymentIntentEngine.service.ts`) normalizes every gateway into one intent lifecycle `Created → Pending → Authorized → Captured → Failed/Cancelled/Refunded/Disputed → Settled`; only signed provider webhooks can mark an intent successful. Every gateway needs its sandbox keys first, then production keys after approval.

## 1.2 Nigerian Services (VAS — value-added services, Step-driven module)

| # | API | Provider | Why it's needed | Repo status |
|---|---|---|---|---|
| 6 | VTPass API | `vtpass.com` / `sandbox.vtpass.com` | Airtime, data, electricity (all 36 states + FCT), water, gas, cable TV, internet, education ePINs, CAC/trademark. Meter/smartcard verification before payment. | ✅ Adapter: `services/nigeria-providers/vtpass.provider.ts` (+ admin test/config endpoints) |
| 7 | Twilio API | `api.twilio.com`, `verify.twilio.com` | Virtual numbers (phone-number search/purchase/release), OTP via Twilio Verify, SMS, WhatsApp-ish messaging, status webhooks. | ✅ Adapter: `twilio.provider.ts` |
| 8 | Vonage (Nexmo) API | `api.nexmo.com`, `rest.nexmo.com` | Alternative virtual numbers + SMS + Verify v2 OTP challenges. | ✅ Adapter: `vonage.provider.ts` |
| 9 | Airalo API | `partners-api.airalo.com` | eSIM package browse (authoritative pricing), purchase, usage/balance, QR/LPA install instructions. | ✅ Adapter: `airalo.provider.ts` |
| 10 | 1GLOBAL (Truphone) API | `api.1global.com` | Second eSIM provider + virtual numbers (VoIP). | ✅ Adapter: `truphone.provider.ts` |
| 11 | Reloadly API | `auth.reloadly.com`, `topups.reloadly.com`, `giftcards.reloadly.com` | Gift-card mall: browse brands/facets/products, quotes, purchase, catalog sync (external gift-card marketplace, Session 35). | ✅ Adapter + admin provider management (`EXTERNAL_GIFT_CARD_MARKETPLACE.md`) |
| 12 | HeroSMS API | `hero-sms.com` | OTP receipt activations and virtual numbers: buy an activation per service/country, confirm the received code, release unused numbers. Fail-closed country table and balance-only certification. | ✅ Adapter: `services/nigeria-providers/herosms.provider.ts` (+ admin config/test endpoints) |
| 13 | Amadeus API | `test.api.amadeus.com` | Flight booking (airlines/routes/flight search inside Nigerian services catalog). | ⚠️ Adapter present, needs live credentials |

Why: this turns WMPC from "just a marketplace" into the Nigerian services super-app. All purchases go through the wallet + idempotency-key + deterministic reference (`NGSVC-{orderId}`) money-safety contract, and provider webhooks at `POST /api/v1/ng/webhooks/:provider` are signature-verified. Each provider is fail-closed: until encrypted credentials are configured and sandbox/UAT certified, the catalog entry is disabled — the platform never half-runs a provider.

## 1.3 Commerce Channels (WhatsApp & Telegram)

| # | API | Provider | Why it's needed | Repo status |
|---|---|---|---|---|
| 14 | Meta WhatsApp Cloud API | `graph.facebook.com` | WhatsApp commerce channel: send text/media/template/button messages, fetch media, receive inbound messages + status callbacks. One catalog/cart/payment engine — WhatsApp is only an adapter. | ✅ Full adapter: `services/whatsapp/**` (gateway, identity, cart, shopping, assistant, care, webhook) — `WHATSAPP_COMMERCE.md` |
| 15 | Telegram Bot API | `api.telegram.org` | Telegram commerce channel: bot messages, inline queries, Mini App (reuses WMPC frontend), payment initiation. | ✅ Adapter: `services/telegram/**` — `TELEGRAM_COMMERCE.md` |

Why: meet customers in the apps they already live in. Both channels require Webhook URLs (HTTPS) registered with the provider, signature/idempotency handling on `webhook.service`, and identity federation (`IdentityFederation` provider='whatsapp'/'telegram') mapping channel users to WMPC accounts.

## 1.4 Communications (transactional)

| # | API | Provider | Why it's needed | Repo status |
|---|---|---|---|---|
| 16 | SMTP (email) | Any SMTP (`.env`: SMTP_HOST/PORT/USER/PASS, EMAIL_FROM) | Order confirmations, receipts, OTPs, subscription renewals, gift-card delivery, admin alerts. Swappable transport (SMTP/SES/SendGrid) via nodemailer. | ✅ `utils/email.ts` (Ethereal placeholder in dev) |
| 17 | SMS API | Any HTTP SMS provider (`.env`: SMS_API_URL/KEY/SENDER) | Delivery/fulfilment notifications, OTP fallback, service-fulfilment SMS (numbers, eSIM credentials). No-op with a log line in dev. | ✅ `utils` + notification worker (channel='SMS') |

Why: the notification engine fans out to IN_APP / EMAIL / SMS / PUSH / WHATSAPP; without at least email+SMS, order and wallet events are in-app only.

## 1.5 AI & Search

| # | API | Provider | Why it's needed | Repo status |
|---|---|---|---|---|
| 18 | WMPC Native AI inference | WMPC-private Ollama only (`WMPC_AI_BASE_URL`, `WMPC_AI_MODEL`) | Native AI Agent planning, grounded answers, tool use, RAG, workflows and delegation. Public inference hosts and external AI-provider keys are rejected. | ✅ Runtime: `aiInference.service.ts` + `aiAgentRuntime.service.ts` |
| 19 | Speech-to-Text | `.env`: AI_STT_API_URL / KEY (Whisper-compatible) | Voice search + WhatsApp/Telegram voice shopping: transcribe audio → product search. Fails closed to no transcription when unset. | ✅ Seam: `voiceSearch.service.ts` |
| 20 | Meilisearch API | `.env`: MEILISEARCH_URL / API_KEY / INDEX | Optional relevance-first search backend (typographic tolerance, faceting). PostgreSQL full-text is the default + authoritative filter layer; Meilisearch is an enhancement. | ✅ Seam: `searchBackends/` router |

Why: WMPC-native AI, voice/image search and the AI care workforce improve marketplace access and conversion. The core Agent stays inside WMPC and degrades explicitly when private Ollama is unavailable.

## 1.6 Travel (TripGic)

| # | API | Provider / Endpoint | Why it's needed | Repo status |
|---|---|---|---|---|
| 1 | TripGic Travel API | Base URL is account-issued; public docs withhold auth/base URL. Documented flight search path: `/flight/search`. | Primary flight aggregation plus eleven optional products: hotel, transfer, car rental, activities & tours, tour package, train, visa, business lounge, meet & greet, travel eSIM, fast track. | ⚠️ Control plane implemented; booking workflows contract-blocked. `backend/src/services/tripgic/` + `backend/src/services/flights/providers/tripgic.ts`. Flight search transport only; no credentialed supplier success. Optional products default disabled. See `docs/tripgic/INTEGRATION_STATUS.md`. |

Switch policy. Only an active `SUPER_ADMIN` may toggle a TripGic product.
Disabled/uncertified products cannot send supplier requests, accept bookings, or
process transactions. `GET /api/v1/tripgic/services` reports every product as
unavailable until a workflow is certified.

Outbound guard. `backend/src/services/tripgic/transport.ts` is the sole HTTP
path: switch re-check, executable-operation allowlist, HTTPS/base-URL validation,
60-second timeout, 2 MiB response cap, no redirects, no automatic retry, and
durable redacted logs. Booking/fulfilment paths fail closed with
`TRIPGIC_CONTRACT_BLOCKED` until the full supplier contract and sandbox
certification exist.

---

## 1.7 Infrastructure

| # | API | Provider | Why it's needed | Repo status |
|---|---|---|---|---|
| 21 | AWS S3 | `.env`: AWS_* / AWS_S3_BUCKET | Product images, chat attachments, delivery proofs, gift-card artwork. Local `FILE_STORAGE_DIR` is the dev fallback (`/uploads`). | ✅ S3 adapter; local default |
| 22 | Live-stream ingest/playback | `.env`: STREAM_INGEST_BASE_URL / STREAM_PLAYBACK_BASE_URL / STREAM_INGEST_SECRET (e.g. Mux, Cloudflare Stream) | Livestream commerce (Step 19): mint per-stream RTMP publish keys + playback URLs, HLS delivery. Placeholder URL used in dev with provider='placeholder'. | ✅ Seam: `livestream.service.ts` |
| 23 | Redis | `.env`: REDIS_URL | BullMQ queues (notifications, subscriptions, events, escrow, fraud scans, sweeps, financial event bus), rate limiting, socket adapter. Optional in dev (queue layer degrades with warnings), required for production background jobs. | ✅ `queue/queue.ts` + 8 workers |
| 24 | WINDELS AI OS (M2M) | `app.windels.com` gateway / docs `windels.openapi.yaml` | The sister AI OS consumes WMPC for commerce/financial execution — WMPC is the authoritative side; see §2.2. | ✅ Gateway + SDK |

---

# §2 — INBOUND: WMPC's own API surface (what you integrate *into* WMPC)

## 2.1 REST API — the full platform (`/api/v1`)

1,916 paths · 2,379 operations — generated OpenAPI: `backend/docs/windels-platform.openapi.yaml` (verified 2026-11-01). Every feature is here: auth/RBAC, catalog, cart, checkout, orders, escrow, wallet, gift cards (native + external merchant network), payments (5 gateways), subscriptions, affiliate, loyalty, events/tickets, livestream, community, AI (copilot/assistant/SOC/recommendation), Nigerian services, WhatsApp/Telegram, admin console, analytics, fraud, AML, KYC, enterprise modules (ERP/CRM/POS), and more.

Why: this is the primary integration surface for the web storefront, mobile app, dashboards, and third parties.

## 2.2 WINDELS AI OS Integration Gateway (`/api/v1/integrations/windels`)

Machine-to-machine gateway (spec in `backend/docs/windels.openapi.yaml`): `client_credentials` → short-lived service token, then scoped operations: catalog search, single authoritative cart, checkout with WMPC-computed totals, payment methods/initiate/status, gift-card validate/apply, orders, refunds, customer context.

Why: lets an external intelligence layer (WINDELS AI OS) drive commerce without ever touching the database, ledger, wallet, payment providers, or settlement — WMPC stays authoritative for money and prices.

## 2.3 GraphQL API

864 models · 114 enums · 1,067 queries · 1,325 mutations (`backend/scripts/generate-graphql.mjs`, drift-guarded; verified 2026-11-01).

Why: flexible, typed reads/writes for clients that prefer GraphQL over REST; mirrors the Prisma schema exactly.

## 2.4 Webhooks (inbound — providers call WMPC)

| Webhook surface | Route / service | Why |
|---|---|---|
| Payment gateway webhooks | `paymentIntentEngine.ingestWebhook` (Paystack/Flutterwave/Stripe/PayPal/Blockonomics) | Only verified webhooks can mark a payment captured/settled. Signature + idempotency enforced; raw-body preserved for HMAC. |
| Nigerian-services provider callbacks | `POST /api/v1/ng/webhooks/:provider` (Twilio/Vonage/1GLOBAL/VTPass) | Fulfilment status, OTP challenges, number-release confirmations. |
| External gift-card marketplace | `POST /webhooks/:provider` (gift-card module) | Merchant purchase/redemption events, signature-verified. |
| WhatsApp | `whatsapp.webhook.service` (Meta webhook) | Inbound messages/media/status → shopping assistant + care. |
| Telegram | `telegram.webhook.service` | Bot updates (messages, callbacks, mini-app auth). |

## 2.5 Outbound events — AsyncAPI bus (`wmpc-financial-events`)

22 domain events (`docs/asyncapi.yaml`; e.g. `payment_intent_succeeded/failed/disputed/refunded`, `payment_reconciliation_mismatch`, `settlement_created/eligible/approved`, `vendor settlement`, fraud signals) persisted to `financial_domain_events` and deduped on a deterministic `event_key`. Consumers: Revenue Guardian, Payment Intent Engine, Vendor Settlement, WINDELS events worker.

Why: durable, replayable, idempotent integration between financial subsystems — and the seam for external observability/ERP reconciliation.

## 2.6 SDKs & Developer Platform

Generated SDKs ×5 languages — TypeScript, Python, Java, PHP, .NET (`sdk/`), each exposing the full 2,379-operation surface. Plus a docs portal (166 docs), OpenAPI + GraphQL + AsyncAPI artifacts, and the headless commerce/developer platform (Step 141: API keys, usage dashboards, sandbox vs production).

Why: one generated contract drives every client; drift guards (`openapi:check`, `graphql:check`, `sdk:check`, `events:check`, `docs-portal:check`) fail CI on any mismatch.

---

# §3 — Integration priority for going live

| Phase | APIs to activate | Why first |
|---|---|---|
| 1. Core commerce | Paystack + Flutterwave (sandbox → live), SMTP email, Redis | Nothing sells, emails receipts, or runs background jobs without these |
| 2. Money safety | PayPal + Stripe + Blockonomics, webhook IDs, payout/settlement config | Multi-currency + refund/chargeback paths |
| 3. Nigeria services | VTPass, Twilio (or Vonage), Airalo, 1GLOBAL, Reloadly, HeroSMS, Amadeus | Revenue-diversifying VAS module; each is individually fail-closed |
| 4. Channels | WhatsApp Cloud API, Telegram Bot API + webhook URLs (public HTTPS) | Reach customers where they chat |
| 5. Differentiation | WMPC-private Ollama AI, STT (voice search), Meilisearch, live-stream ingest | AI + search conversion uplift; all degrade gracefully |
| 6. Infra | S3 (uploads/CDN), Redis HA, event-bus consumers | Scale + durability |

Every integration follows the same contract: sandbox credentials → automated balance/auth test endpoints (`/admin/providers/*/test`) → UAT certification → encrypted production credentials stored via `SecretEntry`/secretsKeyManagement (AES-256) → provider enabled. Never store keys in `.env` in production; use the secrets manager (SSM SecureString in the Terraform layout).

---

*Generated from the live repo — see `.env.example`, `backend/docs/*.yaml`, `backend/src/services/**`, and `NIGERIAN_SERVICES.md` / `WHATSAPP_COMMERCE.md` / `TELEGRAM_COMMERCE.md` / `EXTERNAL_GIFT_CARD_MARKETPLACE.md` for per-provider details.*
