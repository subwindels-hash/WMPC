# WMPC Nigerian Services

## Status

The catalog and transaction core plus VTPass, Twilio, Vonage, Airalo, 1GLOBAL Connect (Truphone), Reloadly (international top-up), GDS, and HeroSMS (OTP activations and virtual numbers) adapters are implemented. Production activation remains fail-closed until encrypted credentials are configured and each provider completes sandbox/UAT certification.

## Supported service contracts

The catalog now covers:

- Airtime, data and VTU
- Electricity, water and gas
- Cable TV and internet
- Education ePINs
- Flight booking
- NIN/BVN verification
- CAC and trademark services
- Bulk SMS and social-media (SMM) services — engagement actions only
- Withdraw-to-bank
- Virtual numbers and VoIP
- SMS, OTP, WhatsApp and email
- eSIM and usage monitoring

Electricity and water metadata includes all 36 Nigerian states plus the FCT. The sandbox catalog includes Nigerian mobile networks, electricity distribution companies, television services and the specified internet providers.

## API

| Method | Route | Auth | Purpose |
|---|---|---|---|
| `GET` | `/api/v1/ng/services` | Public | Enabled catalog entries |
| `POST` | `/api/v1/ng/services/quote` | Public | Authoritative face value, markup and final charge |
| `POST` | `/api/v1/ng/webhooks/:provider` | Provider | Authenticated Twilio/Vonage/1GLOBAL status callbacks |
| `POST` | `/api/v1/ng/services/purchase` | Customer | Idempotent wallet purchase; requires `Idempotency-Key` |
| `POST` | `/api/v1/ng/services/gateway-checkout` | Customer | PaymentIntent-driven Paystack/Flutterwave/Stripe/PayPal/crypto checkout |
| `POST` | `/api/v1/ng/services/vtpass/verify` | Customer | Verify meter/smartcard/profile with VTPass before payment |
| `GET` | `/api/v1/ng/services/phone-numbers/search` | Customer | Search Twilio or Vonage virtual-number inventory |
| `GET` | `/api/v1/ng/services/esim/packages` | Customer | Browse authoritative Airalo/1GLOBAL package pricing |
| `GET` | `/api/v1/ng/orders` | Customer | Customer service orders + decrypted owner-only fulfilment tokens/numbers/eSIM credentials |
| `POST` | `/api/v1/ng/orders/:id/poll` | Customer | Provider status refresh |
| `POST` | `/api/v1/ng/orders/:id/payment/confirm` | Customer | Server-side gateway verification; never a client “paid” flag |
| `POST` | `/api/v1/ng/orders/:id/payment/resume` | Customer | Replay-safe recovery after verified wallet credit |
| `POST` | `/api/v1/ng/orders/:id/verify-otp` | Customer | Complete Twilio Verify or Vonage Verify v2 challenge |
| `POST` | `/api/v1/ng/orders/:id/release-number` | Customer | Release an owned Twilio/Vonage number, replay-safe |
| `GET` | `/api/v1/ng/orders/:id/esim/usage` | Customer | Owner-only Airalo/1GLOBAL usage and balances |
| `GET` | `/api/v1/ng/orders/:id/esim/instructions` | Customer | Owner-only QR/LPA installation instructions |
| `GET` | `/api/v1/ng/orders/:id/logs` | Customer | Sanitized order timeline |
| `GET/PUT` | `/api/v1/ng/admin/services` | Admin | Catalog management |
| `GET` | `/api/v1/ng/admin/usage` | Admin | Usage and transaction dashboard |
| `GET/PUT` | `/api/v1/ng/admin/providers/vtpass` | Admin | Secret-free status / encrypted credential configuration |
| `POST` | `/api/v1/ng/admin/providers/vtpass/test` | Admin | Authenticated balance/connection test |
| `GET` | `/api/v1/ng/admin/providers/vtpass/variations` | Admin | Discover authoritative VTPass product variations |
| `GET/PUT` | `/api/v1/ng/admin/providers/twilio` | Admin | Twilio secret-free status / encrypted configuration |
| `POST` | `/api/v1/ng/admin/providers/twilio/test` | Admin | Test Twilio account authentication |
| `GET/PUT` | `/api/v1/ng/admin/providers/vonage` | Admin | Vonage secret-free status / encrypted configuration |
| `POST` | `/api/v1/ng/admin/providers/vonage/test` | Admin | Test Vonage account authentication |
| `GET/PUT/POST` | `/api/v1/ng/admin/providers/airalo[ /test]` | Admin | Airalo encrypted configuration and balance test |
| `GET/PUT/POST` | `/api/v1/ng/admin/providers/truphone[ /test]` | Admin | 1GLOBAL encrypted configuration and catalogue test |
| `GET/PUT/POST` | `/api/v1/ng/admin/providers/herosms[ /test]` | Admin | HeroSMS encrypted configuration and balance test |
| `GET/POST` | `/api/v1/ng/admin/reconciliation[ /run]` | Admin | Pending-order dashboard and immediate reconciliation sweep |

## Money-safety contract

1. WMPC resolves an enabled catalog entry.
2. The quote service computes the provider face value separately from the WMPC customer charge.
3. Fixed catalog prices override client values; Airalo/1GLOBAL package prices are fetched authoritatively and stale prices fail with `PRICE_CHANGED`.
4. Foreign provider prices retain provider amount/currency and an FX snapshot while the wallet is charged in configured billing currency—no silent 1:1 currency assumption.
5. The purchase request requires an idempotency key unique per customer.
6. The wallet uses deterministic reference `NGSVC-{orderId}`.
7. Provider-specific validation and required VTPass biller verification happen before wallet debit.
8. The provider receives only its original catalog amount/currency and deterministic request context.
9. Failed provider fulfilment claims one refund using `NGREFUND-{orderId}`.
10. Timeout, interrupted POST, duplicate and unclear provider responses remain `PROCESSING` for requery/reconciliation—never prematurely refunded.
11. Gateway checkout creates one normalized PaymentIntent and pins only an eligible existing gateway adapter—never a second payment implementation.
12. Only signed webhook/provider verification can mark the intent successful. Client “paid” claims are ignored.
13. Verified gateway funds land through the canonical PaymentTransaction and wallet-credit ledger, then the deterministic `NGSVC-{orderId}` service debit and provider fulfilment run.
14. A crash after wallet credit is recoverable through the resume endpoint without another gateway charge; encrypted provider inputs are retained for this asynchronous continuation.
15. Refund failure is reported as reconciliation-required; the API never falsely says money was refunded.
16. Successful/processing/failed/refunded states are replay-safe.

## Privacy and provider safety

- NIN/BVN, CAC, trademark and bank destinations are masked before persistence.
- Provider responses are recursively stripped of credentials and customer PII before reconciliation storage.
- Electricity tokens, education PINs, internet cards and provisioned numbers are stored separately with AES-256-GCM encryption and decrypted only in the owning customer's order response.
- Raw asynchronous fulfilment inputs are encrypted in `checkout_payload`; public order responses omit that ciphertext and internal request metadata.
- Adapter capabilities, service-specific configuration and provider inputs are checked before any wallet debit or gateway initialization.
- VTPass, Twilio, Vonage, Airalo and 1GLOBAL credentials use WMPC `SecretEntry`; secret-free settings live in `PlatformSetting`, and no admin read endpoint returns a key.
- Provider base/token URLs are code-owned official HTTPS endpoints. Admins cannot configure arbitrary API destinations.
- Voice answer URLs are admin-owned, public HTTPS URLs; customer input cannot make Twilio/Vonage fetch arbitrary endpoints.
- Twilio callbacks require exact-URL/form HMAC-SHA1 verification; Vonage callbacks require fresh HS256 JWT, API-key and payload-hash verification; 1GLOBAL callbacks require onboarding Basic authentication.
- Callback bodies are redacted before existing `WebhookInboundEvent` persistence and deduplicated before any order mutation.
- Airalo and VTPass remain polling-only because this integration has no published callback authenticity contract that can be safely verified.
- Interrupted provider create calls without a provider idempotency primitive remain `PROCESSING` for reconciliation and are never blindly retried or refunded.
- 1GLOBAL top-up is intentionally fail-closed until its separate order contract is certified; only documented activation is enabled.
- The sandbox adapter is deterministic and performs no external call. Credentials must never be stored in catalog JSON.

## Database migration

`20260811025000_nigerian_services_transaction_core` adds:

- missing service enum values;
- face value vs final charge fields;
- currency and payment method;
- payment-intent linkage seam;
- request idempotency;
- redacted provider response;
- fulfilment/refund timestamps.

`20260811030000_vtpass_provider_adapter` adds encrypted fulfilment storage for provider tokens/PINs/cards.

`20260811031500_communications_provider_lifecycle` adds provider-managed resource lifecycle state and release timestamps for Twilio/Vonage virtual numbers.

`20260811033000_esim_provider_pricing` records provider amount/currency and the provider-to-wallet FX snapshot for externally priced eSIMs.

`20260811034500_nigerian_service_gateway_checkout` adds payment state, PaymentIntent/PaymentTransaction linkage, authorization URL persistence and encrypted asynchronous checkout input.

`20260811040000_nigerian_service_reconciliation` adds persisted attempts, due times, last-check timestamps and reconciliation errors for restart-safe polling.

The imported batch RLS migrations were also repaired to use actual Prisma `@@map` table names. A migration integrity test now rejects nonexistent RLS targets and explicitly verifies all three Nigerian Services tables.

## VTPass implementation

- Official sandbox/live base URLs only.
- GET authentication uses `api-key` + `public-key`; POST uses `api-key` + `secret-key`.
- `/pay`, `/requery`, `/merchant-verify`, `/balance`, and `/service-variations` are implemented.
- Airtime/network, data-plan, electricity-disco, cable, internet and education service mapping is supported.
- Product syntax is `SERVICE:VARIATION`, for example `IKEDC:prepaid`, `mtn-data:plan-code`, or `DSTV:bouquet-code`.
- VTPass response codes and nested transaction statuses are normalized conservatively. Unknown outcomes remain pending as required by VTPass guidance.

Official references: [authentication](https://vtpass.com/documentation/authentication/), [base URLs](https://vtpass.com/documentation/integrating-api/), [response codes](https://vtpass.com/documentation/response-codes/), and [transaction requery](https://vtpass.com/documentation/re-query-services/).

## Twilio implementation

- Programmable Messaging for SMS and WhatsApp, Verify v2 OTP start/check, outbound Voice calls, and IncomingPhoneNumber search/purchase/status/release.
- Account SID/Auth Token are encrypted. SMS, Verify, WhatsApp and Voice settings are independently preflighted before charging.
- Twilio resource SIDs drive status polling; phone-number SIDs drive replay-safe release.
- Twilio create calls with uncertain transport outcomes are retained for reconciliation because those APIs do not expose a client idempotency key.

Official references: [Messages](https://www.twilio.com/docs/messaging/api/message-resource), [Verify](https://www.twilio.com/docs/verify/api/verification), [Voice calls](https://www.twilio.com/docs/voice/api/call-resource), and [IncomingPhoneNumber](https://www.twilio.com/docs/phone-numbers/api/incomingphonenumber-resource).

## Vonage implementation

- SMS API, Verify v2 OTP workflows/check, JWT-authenticated outbound Voice, and Numbers API search/buy/cancel.
- API key/secret and Voice private key are encrypted. Voice uses a five-minute RS256 application JWT generated server-side.
- Virtual-number ownership is represented by a provider reference containing country and MSISDN and can be released exactly once.

Official references: [SMS](https://developer.vonage.com/en/messaging/sms/code-snippets/send-an-sms), [Verify v2](https://developer.vonage.com/en/api/verify.v2), [Voice](https://developer.vonage.com/en/voice/voice-api/code-snippets/making-calls/make-an-outbound-call), and [Numbers](https://developer.vonage.com/en/api/numbers).

## Airalo implementation

- OAuth client-credentials token caching, package discovery, authoritative package pricing, synchronous eSIM order, ICCID top-up, order status, installation instructions, usage and balance health check.
- ICCID, matching ID, LPA/QR data, direct-install URL and sharing details are encrypted separately from redacted provider logs.
- Sandbox/production status is explicit; the official API host is fixed in code.

Official references: [Partner API](https://developers.partners.airalo.com/), [order](https://developers.partners.airalo.com/submit-order-11883024e0), [installation](https://developers.partners.airalo.com/get-installation-instructions-11883029e0), and [usage](https://developers.partners.airalo.com/get-usage-data-text-voice-11883030e0).

## 1GLOBAL Connect (Truphone) implementation

- Connect V3 OAuth client-credentials with token caching, product-offering catalogue/price retrieval, activation orders, order polling, QR/LPA credential extraction and subscription product-balance usage.
- Currency `unit_amount` is converted from documented minor units before the WMPC FX/billing calculation.
- Activation supports first-usage or immediate modes. Top-up is deliberately disabled until separately certified.

Official reference: [1GLOBAL Connect V3](https://docs.connect.1global.com/static/connect_v3.html).

## Gateway-funded service implementation

- Creates a normalized `PaymentIntent` with explicit `NIGERIAN_SERVICE` purpose metadata and an encrypted service-order payload.
- Executes through the existing geo/provider capability engine with an eligible customer-selected provider preference.
- Reuses existing gateway adapters, signed webhook verification, `PaymentAttempt`, `WebhookInboundEvent`, reconciliation, financial events, and `PaymentTransaction`.
- On confirmed live payment, the existing settlement chain credits the wallet once, resumes the service debit once, and invokes provider fulfilment once.
- Gateway verify/webhook races, wallet-credit retries, service-debit retries and customer resume calls converge on deterministic references.
- Sandbox intents never move production wallet balances and therefore remain explicitly marked `SANDBOX_SUCCEEDED` rather than falsely fulfilling a paid service.

## Provider callbacks and reconciliation

- Twilio Messaging/Voice status callbacks are requested during provider creation and verified against the exact configured public URL and all sorted form parameters.
- Vonage Voice callbacks are accepted only with an HS256 JWT signed by the encrypted signature secret; API key, token freshness and optional SHA-256 payload hash are checked.
- 1GLOBAL order callbacks use its currently documented onboarding Basic authentication. Future HMAC support can replace this boundary when 1GLOBAL publishes it.
- Callback events reuse `WebhookInboundEvent`, provider-prefixed event IDs and existing duplicate protection.
- Pending provider orders are checked every five minutes using persisted 1m → 5m → 15m → 1h → 6h → 24h backoff.
- Conditional terminal transitions prevent duplicate/out-of-order success and reversal callbacks from regressing a completed/refunded order.
- Admins can inspect due/error counts and trigger a bounded reconciliation run. Customer polling uses the same state-application function.

## Validation

- VTPass adapter contract tests: 15/15 pass.
- Twilio adapter contract tests: 16/16 pass.
- Vonage adapter contract tests: 14/14 pass.
- Airalo adapter contract tests: 7/7 pass.
- 1GLOBAL/Truphone adapter contract tests: 7/7 pass.
- Gateway-funded service contract tests: 8/8 pass.
- Provider webhook/reconciliation tests: 7/7 pass.
- Nigerian Services provider/core/RLS focused suite: 102/102 tests pass.
- Payment-engine regression selection: 118/118 tests pass.
- Frontend typecheck: pass.
- Baseline DDL drift check: pass (664 models, 71 enums, 6,241 columns).
- Changed-file ESLint: pass.

## Remaining go-live work

This module is not externally provider-certified until the next slices are completed:

1. Run all five external service providers and payment gateways through sandbox/UAT with real credentials and wallet/FX reconciliation; obtain required live provisioning, sender/brand approval and telecom compliance.
2. Certify and enable 1GLOBAL top-up plus Airalo refund; add Airalo/VTPass callbacks only if those providers supply a verifiable authentication contract.
3. Feed service-provider latency/failure measurements into the existing provider-health and alert dashboards.
4. Run PostgreSQL migration deployment and cross-tenant negative tests in staging.

These boundaries are intentional: no placeholder adapter is represented as production-ready.

---

## Update 2026-08-15 (session 35) — three gaps closed + international top-up adapter

The previous audit found three partially-built areas plus a provider note.
All are now shipped and machine-verified:

| Gap | Delivery |
|---|---|
| Flight search & multi-airline booking | `flightBooking.service.ts` — deterministic multi-airline inventory (31 partner airlines, 35 seeded routes incl. Nigerian + international hubs), `GET /ng/flights/search` (origin/destination/date/cabin/adults, byte-deterministic), `GET /ng/flights/airlines`, booking lifecycle (`PENDING_PAYMENT → PROCESSING → CONFIRMED` + CANCELLED) with client-price independence (offer refs recomputed server-side — tampered refs rejected), wallet payment through the existing Nigerian-services order flow, PNR + IATA-style ticket issuance, idempotent pay/confirm replays. UI: `/services/flights` (search → fare → passenger → pay → ticket), admin airlines catalog panel. Tables: `flight_airlines`, `flight_routes`, `flight_bookings` (RLS + FORCE). |
| Virtual number lifecycle | `assignVirtualNumber` (user + forwarding target), `renewVirtualNumber` (wallet-ledger fee per catalog `renewalMonthlyAmount`, extends `resource_expires_at`, `renewal_count`), `suspendVirtualNumber` / `resumeVirtualNumber` (`ACTIVE ↔ SUSPENDED` with `resource_suspended_at`) — all owner-scoped with guarded state claims, alongside the existing activate-on-purchase and release. Endpoints: `POST /ng/orders/:id/{assign,renew,suspend,resume}-number`. |
| Browser WebRTC dialer | Real peer-to-peer audio: socket signaling (`call:initiate/offer/answer/ice/accept/reject/end`, participation-validated relay in `src/socket/index.ts`), `webrtcCall.service.ts` records every call in the platform `voice_calls` model (`RINGING → ACTIVE → ENDED/MISSED/REJECTED`), REST `/voice/calls*` for initiation/logs. UI: `/services/voice` (dialpad, incoming/outgoing states, mute, hang-up, call history) with `RTCPeerConnection` + `getUserMedia`; mobile gets a `VoiceCallScreen` (call history + web-dialer deep link). |
| International top-up (170+ countries) | `reloadly.provider.ts` + `reloadly.config.ts` — Reloadly-style adapter (OAuth → `POST /topups` with `customIdentifier = WMPC request id`), sandbox-capable by default, transport failures → `PROCESSING/uncertain` for the reconciliation sweep, E.164 validation, redaction-safe. Registered in the provider registry (`RELOADLY`), catalog entry `INTERNATIONAL_AIRTIME` (170-country coverage), admin config + test endpoints (`/ng/admin/providers/reloadly*`), admin UI panel. |

FORCE-RLS architecture fix surfaced by this work: platform-global catalog
reads nested inside tenant-scoped writer transactions reused the tenant GUC
and saw zero rows under RLS. `withFreshTenantContext` (database.ts) now
provides a non-reusing transaction, and `resolveCatalog` uses it — the
catalog is always read under the platform context.

Verification: full backend suite under FORCE RLS on PostgreSQL 17.10 —
205 files · 2,628 tests · 0 failures (2 consecutive clean runs; offline
2,031 pass / 40 gated-skipped); baseline:check ✅ (686 tables · 667
tenant-bound), lint ✅, openapi:check ✅ (1,139 paths), events:check ✅;
frontend typecheck + build ✅ (new routes /services/flights, /services/voice,
extended ng-services admin); mobile typecheck ✅ · 12/12 tests ✅.
New suites: `flightBooking.test.ts` (10), `virtualNumberLifecycle.test.ts` (5),
`reloadlyProvider.test.ts` (4), `webrtcCall.test.ts` (5).

---

## Update 2026-08-15 (session 35, continued) — GDS adapter + native mobile dialer

| Item | Delivery |
|---|---|
| Live GDS flight adapter | `gds.config.ts` + `searchFlightsViaGds()` — Amadeus-style REST contract (OAuth token → flight-offers search) mapped to the same `FlightOffer[]` shape. Sandbox mode falls back to the deterministic WMPC inventory; the booking/payment lifecycle is unchanged either way (client prices always recomputed from the returned inventory). Admin config + test endpoints (`/ng/admin/providers/gds*`) + admin UI panel. Live credentials remain operational (config-driven). |
| Native mobile WebRTC dialing | `react-native-webrtc@118.0.7` + `NativeVoiceDialerScreen` — real peer-to-peer audio on mobile (dev build required; graceful fallback to the web dialer otherwise). Signaling rides REST relay endpoints added to `/voice/calls/:id/{offer,answer,ice}` (participation-validated, forwarded through the socket layer). |

Tests: GDS fallback test in `flightBooking.test.ts` (11 total) + REST
signal-relay test in `webrtcCall.test.ts` (6 total).

## Update 2026-08-15 (session 45) — SANDBOX eSIM journey made reachable

Continuation of the unfinished-module pass. The previous session closed the
`searchCommunicationNumbers` 501 by observing that SANDBOX advertises every
service type (`supportedServices: '*'`) and the catalog seeds SANDBOX rows, so
those paths are genuinely reachable. The same defect class was still open on
the eSIM leg, in two places.

### The defect

`sandboxProvider.purchase()` returned no `fulfillment` payload for any service
type. `processPaidServiceOrder` only encrypts a `fulfillment_data` blob when the
adapter supplies one, and `ownedEsimOrder` refuses to serve an eSIM whose
credentials are missing. So a SANDBOX ESIM order — purchasable, because
`defaultCatalog()` seeds `{ service_type: 'ESIM', provider: 'SANDBOX' }` —
completed as `SUCCESS`, took the customer's money path, and then failed every
read with `409 ESIM_CREDENTIALS_UNAVAILABLE`. The `getSandboxEsimUsage` branch
added earlier to fix the 501 was therefore dead code: nothing could ever
reach it, because the order it served never had credentials to decrypt.

Reproduced before the fix:

```
SANDBOX ESIM purchase result: { status: 'SUCCESS', externalRef: 'SBX-REQ-1', ... }
fulfillment present? false
=> ownedEsimOrder would throw 409 ESIM_CREDENTIALS_UNAVAILABLE: true
```

Second hole, identical in shape to the number-search bug: `listEsimPackages`
accepted only `AIRALO`/`TRUPHONE` and rejected SANDBOX with HTTP 400. Package
discovery is what supplies the `productCode` a purchase requires, so the sandbox
eSIM journey could not be walked end to end without live Airalo/1GLOBAL
credentials.

### The fix

| Concern | Behaviour |
|---|---|
| Fulfilment shapes | Mirror the real adapters exactly — Airalo (`iccid`/`lpa`/`matchingId`/`qrCode`), Twilio (`providerResourceId`/`phoneNumber`) — so sandbox exercises the same downstream code, not a parallel path |
| ICCID validity | 18–22 digits, satisfying the `/^\d{18,22}$/` guard the real Airalo usage/instructions calls enforce |
| Honest scope | Only resource-bearing types (`ESIM`, `VIRTUAL_NUMBER`) get credentials; airtime/data return none rather than fabricating a token in the encrypted blob |
| No premature credentials | A `PROCESSING` order (amount ≥ 5000) still returns none |
| Determinism | Derived from the WMPC request id, so retries are byte-identical — faithful to the adapter idempotency contract |
| Never real | Every payload is flagged `simulated: true`; numbers use the reserved `+1 555` range and the LPA host is `sandbox.wmpc.invalid` |
| Reachability | `listSandboxEsimPackages` (deterministic `ProviderQuote` catalogue) + service branch + controller enum widened to `['AIRALO','TRUPHONE','SANDBOX']` |

Full journey after the fix — discover → purchase → install → usage:

```
1. DISCOVER  : SBX-1GB-7D-NG, SBX-3GB-30D-NG
2. PURCHASE  : status=SUCCESS fulfillment=true
   iccid=8991102629352681718  (matches Airalo validator)
3. USAGE     : used=997 remaining=4003 total=5000  (previously UNREACHABLE)
4. DETERMIN. : identical on retry = true
5. NUMBER    : +15550262936 (reserved test range)
6. NON-RESRC : AIRTIME carries no fulfillment = true
```

Every provider that declares `OTP`, `VIRTUAL_NUMBER` or `ESIM` in the service
capability map now has a handled branch. These guards originally returned HTTP
501 for a provider with no operation adapter; the 2026-09-26 capability-routing
update below supersedes that behavior with an explicit 422 capability response.

Verification: 12 new regression tests in `tests/stubHardening.test.ts` —
8 of them fail against the pre-fix code (verified by reverting the fix, not
assumed). Full backend suite 178 files · 2,131 tests · 0 failures;
`typecheck`, `lint`, `baseline:check` and `openapi:check` (1,192 paths) green.

## Update 2026-08-16 (session 46) — sweep schedulers were half-dead

Not a Nigerian-services defect, but it disabled the Nigerian-service
reconciliation sweep's siblings and is recorded here because that sweep lives
in the same file.

`src/jobs/sweeps.job.ts` had a stray `}` that closed `startSweepSchedulers()`
early. The last five scheduler blocks therefore sat at module top level, with
two consequences, both measured before the fix:

1. Importing the module started 5 `setInterval` loops — on any import, and
   crucially *including under `NODE_ENV=test`*, defeating the
   `NODE_ENV !== 'test'` guard in `src/index.ts` that is supposed to keep
   background work out of the test process.
2. Those five sweeps never started through the intended entry point.
   `startSweepSchedulers()` registered 6 loops where it should have registered
   11.

Measured with `setInterval` stubbed:

```
BEFORE  timers-on-import: 5   timers-on-call: 6
AFTER   timers-on-import: 0   timers-on-call: 11
```

The five that had escaped the function: campaign activation, promotion
lifecycle, gift-card expiry reminders, gift-card merchant authorization expiry,
gift-card merchant webhook delivery, and the gift-card expiration sweep.

In production these still ran (the module is imported by `queue.ts`), so this
was not a total outage — but they ran *unconditionally on import* rather than
under the worker guard, and any process that touched the module for any reason
inherited six background loops it never asked for.

Verification: `tests/sweepSchedulerWiring.test.ts` (5 tests) asserts timer
registration *behaviour*, not the presence of a substring — the pre-existing
assertion in `nigerianServiceWebhook.test.ts` only grepped for
`runServiceReconciliationSweep`, which passes happily while the code is
orphaned at module scope. That is precisely how this survived. 4 of the 5 new
tests fail against the pre-fix code (verified by reverting). Suite
179 files · 2,136 tests · 0 failures; typecheck, lint, baseline:check,
openapi:check and docs-portal:check green.

### Follow-on findings in the same file (session 46)

Auditing the rest of the job layer with the same "does anything actually reach
this?" question surfaced two more:

| Finding | Detail |
|---|---|
| `campaignDispatcher.job.ts` was entirely dead | It exported `runCampaignDispatcher` + `startCampaignDispatcher`, but nothing in `src/`, `tests/` or `scripts/` ever called either. Its body duplicated the sweep block above, so the platform carried two definitions of "activate campaigns and promotions" with only one reachable. Fixed by having the sweep delegate to `runCampaignDispatcher()` — one definition, no drift. No functional gap existed (the sweep already did the work), so this is dead-code removal, not a restored feature. |
| `subscriptionRenewal.job.ts` never `unref()`d its timer | Its 24-hour `setInterval` was the only scheduler across `src/jobs` and `src/queue` missing `.unref()` (15 of 16 complied). A referenced timer keeps Node's event loop alive — verified: `hasRef()` is `true` before `unref()`, `false` after — so it blocked graceful shutdown. |

Both are pinned by the same suite, which now also enforces the `unref()`
convention across every file in `src/jobs` and `src/queue` so a future outlier
fails immediately. Suite 179 files · 2,138 tests · 0 failures.

## Update 2026-08-19 — SMM Service Management: `VERIFY` action removed

Defect. The `SMM` catalog entry shipped the product codes
`VERIFY, BOOST, LIKE, FOLLOW, COMMENT`. `VERIFY` is not a deliverable SMM
engagement service — selling "account verification / blue badge" is
platform-owned identity verification (which the panel already covers properly
through `NIN_BVN` and `CAC`), no SMM provider adapter can fulfil it, and every
order placed against it was destined to sit unfulfilled or be refunded. It was
also the only SMM action with no quantity semantics.

Fix (backend, `src/services/nigerianService.service.ts`):

| Change | Detail |
|---|---|
| Catalog | SMM now exposes `SMM_SERVICE_ACTIONS` — `FOLLOW`, `LIKE`, `VIEW`, `SUBSCRIBE`, `COMMENT`, `SHARE`, `BOOST` — each with a display label. `VERIFY` is gone. |
| Block list | `NigerianCatalogConfig.blockedProductCodes` is a new server-owned deny list. SMM carries `SMM_RETIRED_ACTIONS` (`VERIFY`, `VERIFICATION`, `VERIFIED_BADGE`, `BLUE_BADGE`, `BLUE_TICK`). |
| Quote guard | `quoteServicePurchase` rejects a blocked code with `400 PRODUCT_CODE_NOT_AVAILABLE` before pricing, and for `SMM` it applies `SMM_RETIRED_ACTIONS` unconditionally — so a legacy DB row that still advertises `VERIFY` fails closed rather than quoting. |
| Read path | `listCatalog` and the purchase quote path run `sanitizeCatalogConfig`, stripping blocked codes from `products` so the storefront and admin console can never render a retired action. |
| Admin path | `upsertCatalogEntry` normalizes SMM configs through `normalizeAdminCatalogConfig`: the block list is re-applied and retired products are dropped, so an admin cannot re-introduce `VERIFY` through the catalog console. Other service types (NIN/BVN, CAC) are untouched. |
| Migration | `prisma/migrations/20260819090000_smm_remove_verify_action` rewrites existing `nigerian_service_catalog` SMM rows: retired products removed from `config.products`, `config.blockedProductCodes` set. Existing orders are left alone — status flips that move money are never done in a data migration. |

Verification: `tests/nigerianService.test.ts` — four new cases cover the
catalog shape, a live `FOLLOW` quote plus rejection of every retired code, the
legacy-row fail-closed path, and the admin re-introduction guard.

## Update 2026-08-19 — SMM moved onto a real panel engine

The `SMM` catalog entry stays for simple one-shot purchases, but the actual
reseller engine — external SMM providers, a synced service catalog priced per
1,000 units, wallet-funded orders with drip-feed/refill/cancel and a background
status machine — now lives in its own module. It is a native
Prisma/Express/Next.js rebuild of the legacy SmartPanel PHP script (no PHP,
CodeIgniter or MySQL anywhere in it). See `SMM_PANEL.md`.

## Update 2026-08-19 — provider health feed, certification report, top-up & refund

Three of the four "remaining go-live work" items were code gaps rather than
credential gaps, and are now closed.

### 1. Provider health feed (was item 3 on the go-live list)

`ProviderHealthMetric` rows were already read by payment routing
(`smartProviderScore`) and the alert dashboard — but nothing ever wrote
them for the Nigerian service providers, so their health was permanently the
95/99 defaults. Now:

* every adapter call is timed, and the latency (plus a grouped failure code)
  is persisted with the redacted provider response;
* `runNigerianProviderHealthRollup()` turns recent order outcomes into one
  health row per provider per hour, on a 15-minute sweep;
* `GET /ng/admin/provider-health` exposes the snapshot, rendered in Admin →
  NG Services.

Three judgement calls worth knowing:

| Rule | Why |
|---|---|
| In-flight orders count in `total` but not in the rate denominators | Counting a pending order as a failure makes every busy hour look broken |
| A provider with no settled traffic reports 100%, not 0% | Absence of evidence must not look like total failure to the router |
| `availability` ≠ `successRate` | A declined top-up is a healthy provider answering clearly; a timeout is not. Only transport failures (TIMEOUT/NETWORK/UNCERTAIN) reduce availability |

### 2. Go-live certification report (was item 1)

The checklist above used to live only in this document, so "are we ready?"
could not be answered without reading prose and guessing.
`GET /ng/admin/certification` now derives it: per provider — credentials
stored, adapter enabled, environment (sandbox vs live), observed health, last
successful order; plus platform rows for the LLM key, stream ingest, object
storage, tenant backfill and staging migrations. Every non-READY row carries
the action a human must take. A check cannot be ticked by editing a file —
only by the system being in the required state.

### 3. 1GLOBAL top-up + Airalo refund (was item 2)

Both were missing from the `Provider` interface entirely. Added as optional
capabilities (`topUpResource`, `refundOrder`) so an adapter that cannot do
them omits the method. The capability router now rejects those requests with
422 before money movement instead of pretending the operation succeeded:

* 1GLOBAL top-up — `POST /esims/{iccid}/top-ups`. A transport failure
  returns PROCESSING with an `UNCERTAIN` ref, never FAILED: a top-up that may
  have landed must not be silently refunded.
* Airalo refund — `POST /v2/orders/refunds`. An explicit provider refusal
  is FAILED and no wallet credit is issued; the wallet moves only on a
  confirmed provider refund, otherwise it stays pending for reconciliation.
* Deterministic sandbox implementations of both, so buy → top up → refund is
  exercisable with no provider account.
* Customer route `POST /ng/orders/:id/top-up` (charges through the normal
  wallet path, creating its own order row so the ledger keeps one charge per
  fulfilment) and admin `POST /ng/admin/orders/:id/provider-refund`.

Still credential-blocked (unchanged, and not something code can close):
provider UAT with live credentials, telecom/sender-ID approvals, and enabling
the live environment for each provider. The certification report now names
exactly which of these remain.

Verification: `tests/nigerianProviderHealth.test.ts` — 15 tests over the
rollup arithmetic (including the pending-order and availability rules),
severity grading, error classification, the certification matrix and the
sandbox top-up/refund contract.

## Update 2026-09-26 — capability-routed lifecycle actions

Provider product support and post-purchase operation support are now separate,
explicit contracts. Customer order responses carry server-derived
`available_actions`; the services UI uses those actions instead of assuming
that every OTP, virtual number, or eSIM provider implements the same lifecycle.
Unsupported optional provider operations fail before money movement with
`422 PROVIDER_CAPABILITY_UNAVAILABLE`, not a misleading HTTP 501. Top-up is
restricted to fulfilled eSIM orders, and top-up/refund declarations are pinned
to real adapter methods. Operational guidance:
`docs/ops/nigerian-service-capability-runbook.md`.

## Update 2026-12-15 — HeroSMS provider (OTP activations and virtual numbers)

`herosms.provider.ts` + `herosms.config.ts` add a fail-closed HeroSMS adapter
registered as `HEROSMS` with declared capabilities `OTP_VERIFY`,
`NUMBER_SEARCH`, `NUMBER_RELEASE` (products: `VIRTUAL_NUMBER`, `OTP`).

- Purchase creates an activation through the v1 API (`POST /activations`,
  `Authorization: ApiKey`), pins the country through an embedded ISO-to-provider
  country-id table (202 entries; unsupported codes fail closed with
  `HEROSMS_COUNTRY_UNSUPPORTED`), and never guesses a service code — the
  catalog `productCode` must match `^[a-z]{2,4}$`.
- Transport failures during purchase return `PROCESSING` with
  `HEROSMS-UNCERTAIN-<orderId>` for the reconciliation sweep; definite provider
  rejections return `FAILED` with the payload retained so the wallet refund
  claim runs.
- Status polling uses the legacy text endpoint (`getStatus`), mapped by service
  type: a virtual-number activation settles on first allocation, an OTP
  activation stays `PROCESSING` until the customer confirms the code through
  `POST /ng/orders/:id/verify-otp` (`GET /activations/{id}/otp/last`).
- Number search and release call the v1 offers and DELETE endpoints; release
  refuses `OTP_RECEIVED` and fails closed with `HEROSMS_NUMBER_RELEASE_FAILED`.
- Admin endpoints `GET/PUT /api/v1/ng/admin/providers/herosms` and
  `POST /api/v1/ng/admin/providers/herosms/test`; the API key is sealed in the
  vault at `nigerian.provider.herosms.api_key` with the `HEROSMS_API_KEY`
  environment fallback. The super-admin configuration hub carries a matching
  `herosms` descriptor and the NG-services admin page a HeroSMS card.
- Certification is balance-only (`NG_CERT_HEROSMS_API_KEY`); the activation
  purchase is a permanent mutation-policy skip and evidence flows into a
  separate `nigeria-herosms` slice.

Verification: `tests/herosmsProvider.test.ts` — 16 tests over validation,
status normalisation, purchase/OTP/search/release/health paths, failure
mapping and service/controller/route wiring.
