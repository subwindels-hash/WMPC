# WMPC Gift Card Public API — integration & operator guide

Status: **implemented, tested against PostgreSQL, and verified over HTTP in the local
staging environment**. Production release remains gated by the deployment steps at the
end of this document (HTTPS origin, approved developer, enabled production issuance).

Audience: external developers integrating WMPC gift cards, and WMPC super-admin
operators who govern them.

Developer-facing pages: `/developer` (portal, key & webhook management) and
`/developer/api` (interactive reference). Machine-readable contract:
`/developer/api/openapi.json` (OpenAPI 3.1, importable in Postman / Swagger UI).

---

## 1. Audit of the pre-existing implementation (2026-10-24)

### What already existed and was reused (not replaced)

| Capability | Authoritative implementation |
| --- | --- |
| Gift card records | `gift_cards` (Prisma `GiftCard`), minted codes with `sha256` `code_hash`, public `card_number` |
| Redemption engine | `giftCardPlatform.service.redeemCard` — row lock (`SELECT … FOR UPDATE`), conditional claim `UPDATE`, PIN/ownership/expiry/balance guards, velocity suspension |
| Balance ledger | `gift_card_redemptions` (amount, `balance_after`, unique `reference`); balance = face − Σ redemptions |
| Wallet money | `wallet.service.debitWalletInTx` / `creditWalletInTx` (guarded atomic writes + `wallet_ledger`) |
| Idempotency | `api_idempotency_keys` + `apiIdempotency.service` (claim-before-execute) |
| API credentials | `api_keys` (sha256 hash, prefix, scopes, environment) and `developerApiAuth` middleware |
| Webhooks | `webhook_endpoints` / `webhook_deliveries`, HMAC-SHA256 signature with timestamp binding |
| Lifecycle & audit | `gift_card_lifecycle_events`, `audit_logs` |
| Expiry | `expireGiftCardsSweep` (5-minute scheduler) |

The public API (`/api/v1/gift-cards/*`, `/api/v1/developers/me`), the developer portal,
super-admin console and the reviewed OpenAPI reference were already present.

### Gaps found and closed in this change

| # | Severity | Gap | Resolution |
| --- | --- | --- | --- |
| 1 | **Critical** | Any developer credential could read the balance **and redeem** (spend) any card by guessing sequential ids in the same environment — holder access required no secret. | Per-application scoping: by id, only the **issuing** application can read/validate/redeem/cancel; anything else is a uniform `404`. Redemption by a third party now requires the secret `code` (+ PIN when set). |
| 2 | **High** | `POST /gift-cards` production issuance minted value from nothing. | Production issuance is **OFF by default**, requires an approved + issuance-enabled account, honours per-card and per-day caps and allowed currencies, and is **funded from the developer's WMPC wallet** in the same transaction (debit + ledger entry). |
| 3 | **High** | Cancellation revoked stored value with no refund path. | Cancelling a wallet-funded production card returns the unredeemed balance to the funding wallet in the same transaction (`WGC-X-…`). Assigned customer cards cannot be cancelled through the API. |
| 4 | **High** | The requirement listed refunds/reversals; no API existed. | `POST /gift-cards/redemptions/{reference}/reverse` — partial/full, bounded by the original amount and face value, 180-day window, only for redemptions the same developer performed, never on cancelled/expired/suspended cards, atomic against concurrent duplicates. |
| 5 | **High** | No API-level account kill switches; only per-key revocation. | `api_access_enabled`, `sandbox_access_enabled` and `production_issuance_enabled` on `developer_accounts`, enforced in the auth middleware with distinct error codes. |
| 6 | **Medium** | No deterministic sandbox cards; no way to exercise provider/service errors. | `POST /gift-cards/sandbox/test-cards` (8 scenarios) and `X-WMPC-Simulate: service_unavailable\|timeout\|rate_limited\|internal_error` (sandbox only). |
| 7 | **Medium** | Rate-limit headers were documented but not emitted. | `RateLimit-Limit/-Remaining/-Reset` and `Retry-After` on throttling. |
| 8 | **Medium** | No HTTPS enforcement for the credential API. | `403 HTTPS_REQUIRED` in production when `req.secure` is false (honours `TRUST_PROXY_HOPS`). |
| 9 | **Medium** | Webhook URLs unvalidated (SSRF: any developer could point deliveries at internal hosts) and subscribed event names unvalidated. | Registration validates public HTTPS destinations (private/loopback/link-local refused), delivery re-resolves DNS, follows no redirects, and only `gift_card.*` events (or `*`) may be subscribed. |
| 10 | **Medium** | Webhook secrets could not be rotated and endpoints not disabled; retry sweep was never scheduled. | `DELETE /developer/webhooks/{id}` (dead-letters pending), `POST …/rotate-secret`, and a 60-second retry scheduler. |
| 11 | **Medium** | Webhook dispatch could join a caller's transaction (`withTenantContext` reuses an open tx). | Dispatch/delivery use `withFreshTenantContext` — events are persisted after the business transaction commits. |
| 12 | **Medium** | Security evidence written inside failing transactions was rolled back. | Audit writes use their own committed transaction (`withFreshTenantContext`). |
| 13 | **Low** | Admin "read" role could grant production access. | Granting actions (approval, account governance, key scopes/limits) are `SUPER_ADMIN` only; `ADMIN` keeps read + credential revocation. |
| 14 | **Low** | Code guessing/enumeration was only rate-limited globally. | Per-credential code-failure shield (10 failures / 15 minutes → `429 CODE_ATTEMPTS_EXCEEDED`, audited). |
| 15 | **Low** | `gift_card.expired` / `gift_card.refunded` were declared but never emitted; usage counters aggregated the whole platform. | Expiry sweep and merchant refund path now emit them post-commit; developer usage is scoped to that developer's keys/endpoints. |
| 16 | **Low** | No async distribution for `recipient_email` on issuance; `Idempotency-Key` missing on cancellation. | Recipient delivery goes through the existing delivery service (production only); cancellation honours an optional key. |

---

## 2. Architecture

```
client ──HTTPS──► /api/v1/gift-cards/*        (API-key auth, scopes, rate limits)
                        │
                        ▼
              giftCardPublicApi.service  ── thin governance layer ──┐
                        │                                           │
        ┌───────────────┼────────────────┬───────────────────┐      │
        ▼               ▼                ▼                   ▼      │
  giftCardPlatform   wallet.service   apiIdempotency     webhooks ──┘
  (redemption,       (funds, ledger)  (duplicate-safe)   (signed)
   activation,
   lifecycle)
        │                                   │
        ▼                                   ▼
  gift_cards · gift_card_redemptions · wallet_ledger · audit_logs
        ▲
        └── the same rows used by WMPC web, mobile, checkout and admin
```

No second wallet, ledger, redemption engine or balance cache exists. API mutations land
in the same tables the marketplace reads; the mobile app and web checkout show the same
balance because they read the same rows.

---

## 3. Authentication & authorization

* `Authorization: Bearer wmck_…` or `X-API-Key: wmck_…` (server-to-server only).
* Keys are stored as SHA-256 hashes; the secret is returned **once** at creation or
  rotation. Keys are never in URLs, logs, responses or browser storage.
* Scopes: `gift_cards:read`, `gift_cards:write`, `gift_cards:redeem`,
  `gift_cards:refund`, `developers:read`.
* Environments are separate credentials: `SANDBOX` keys can never touch `PRODUCTION`
  records (and vice versa). `X-WMPC-Environment` may narrow, never widen.
* Production requires an approved application (`verified`) **and** working production
  issuance enablement for issuance.
* Per-key rate limit (default 60/min, admin-configurable) plus optional daily quota;
  `RateLimit-*` and `Retry-After` headers are emitted.
* Invalid credentials are throttled per IP (10/minute) and audited.
* Rotation (`POST /developer/api-keys/{id}/rotate`) invalidates the old secret
  immediately; revocation (`DELETE /developer/api-keys/{id}`) is instant.

### Card visibility model

| Operation | Issuer (card created by this account) | Holder (presents secret `code`) | Everyone else |
| --- | --- | --- | --- |
| `GET /gift-cards/{id}`, `/balance` | ✅ | ❌ | `404` |
| `POST /gift-cards/validate` | ✅ | ✅ | `404` (`valid:false`, `NOT_FOUND`) |
| `POST /gift-cards/redeem` | ✅ | ✅ unless assigned to a WMPC account | `404` |
| `POST /gift-cards/{id}/cancel` | ✅ unless assigned | ❌ | `404` |
| `GET /gift-cards/transactions` | ✅ (own cards) | ✅ (own redemptions only) | — |

Assigned cards (`owner_id` set) are redeemable only by that WMPC account inside WMPC:
possession of the code is not authorization, and only WMPC administrators can cancel
them (the owner is refunded by the existing admin path).

---

## 4. Endpoints

All paths are under `/api/v1`. `Idempotency-Key` is required on issuance, redemption
and reversal; optional on cancellation.

| Method | Path | Scope | Notes |
| --- | --- | --- | --- |
| POST | `/gift-cards` | `gift_cards:write` | Issue + activate; returns `transaction_reference` (`WGC-I-…`), funding and delivery |
| GET | `/gift-cards/{id}` | `gift_cards:read` | Permitted details; never the code |
| GET | `/gift-cards/{id}/balance` | `gift_cards:read` | Remaining balance |
| POST | `/gift-cards/validate` | `gift_cards:read` | Non-mutating eligibility verdict |
| POST | `/gift-cards/redeem` | `gift_cards:redeem` | `card_id` or holder `code` (+ `pin`) |
| GET | `/gift-cards/transactions` | `gift_cards:read` | Cursor pagination (`limit`, `before`) |
| POST | `/gift-cards/{id}/cancel` | `gift_cards:write` | Lifecycle rules + refund of unredeemed value |
| POST | `/gift-cards/redemptions/{reference}/reverse` | `gift_cards:refund` | Partial/full reversal (`WGC-V-…`) |
| POST | `/gift-cards/sandbox/test-cards` | `gift_cards:write` | Sandbox only; returns test codes/PIN |
| GET | `/developers/me` | `developers:read` | Account, access rules, credentials (masked), webhooks |

Transaction references: `WGC-I-…` issuance, `WGC-R-…` redemption, `WGC-V-…` reversal,
`WGC-X-…` cancellation — each unique and stable across idempotent replays.

Idempotency semantics: first request claims the key before executing; an identical
replay returns the stored response with `Idempotent-Replay: true`; the same key with a
different body returns `422`; a concurrent duplicate returns `409
IDEMPOTENCY_IN_PROGRESS`; a failed execution releases the claim so retries work.

---

## 5. Financial rules

* **Funding.** Sandbox cards are test value. Production cards are funded from the
  developer's WMPC wallet — the debit and the `wallet_ledger` row are in the same
  transaction as the card; a failed wallet debit rolls the card back. Intervals:
  per-card cap, per-day cap (evaluated under a per-developer row lock so it cannot be
  raced), allowed currencies, wallet currency must match.
* **Redemption.** Authoritative atomic path: card row locked, conditional claim, then a
  redemption row with `balance_after`; concurrent redemptions cannot overspend. Partial
  redemption leaves `PARTIAL`; exhausting the balance sets `COMPLETED`/`REDEEMED`.
* **Negative balances** are impossible: the claim requires `balance ≥ amount`, and
  reversals are bounded by both the original redemption and the face value.
* **Reversals/refunds** restore stored value to the card (not cash), at most the
  original redemption amount in total, within 180 days, and never onto cancelled,
  expired or suspended cards. Merchant-network refunds keep using their own path.
* **Cancellation** follows lifecycle rules; terminal cards cannot be cancelled;
  unredeemed value on wallet-funded cards returns to the funding wallet.
* **Expiry** is enforced per request and by the sweep; `gift_card.expired` is emitted
  after the expiry commits.
* **No cash conversion.** Face value is stored value for goods and services. No endpoint
  promises or performs cash payout.

---

## 6. Webhooks

Events: `gift_card.created`, `gift_card.activated`, `gift_card.redeemed`,
`gift_card.cancelled`, `gift_card.expired`, `gift_card.balance_changed`,
`gift_card.refunded` (`*` subscribes to all). Deliveries:

```
POST <endpoint.url>
X-WMPC-Event-Id    evt_…            stable across retries → dedupe key
X-WMPC-Event-Type  gift_card.redeemed
X-WMPC-Timestamp   ISO-8601          signed
X-WMPC-Delivery    attempt number
X-WMPC-Signature   v1=HMAC_SHA256(secret, `${timestamp}.${body}`)
```

Receivers must verify the signature in constant time and reject timestamps older than
5 minutes (replay protection). Retries: 8 attempts with exponential backoff
(1 m → 24 h) then `DEAD`; endpoint disable dead-letters pending deliveries; secrets can
be rotated without recreating the endpoint. Payloads carry card id, public card number,
environment, currency and the event’s amounts/references — never codes, PINs or secrets.

---

## 7. Sandbox

* Separate environment and credentials; sandbox cards never appear in production
  balances, ledgers or analytics.
* `POST /gift-cards/sandbox/test-cards` provisions: `ACTIVE`, `LOW_BALANCE`, `EXPIRED`,
  `CANCELLED`, `SUSPENDED`, `PIN_PROTECTED` (PIN `1234`), `USD_CURRENCY`,
  `ASSIGNED_TO_ACCOUNT`, each with the expected outcome documented in the response.
* Failure simulation: `X-WMPC-Simulate: service_unavailable|timeout|rate_limited|internal_error`
  (503/504/429/500) is honoured for sandbox credentials only and never reads or writes
  data.
* Sandbox quotas prevent abuse (2,000 sandbox cards per credential per 24 h).

---

## 8. Administrative controls (Super Admin → Gift Card API)

* Approve / revoke production access (`SUPER_ADMIN`).
* Per account: `api_access_enabled`, `sandbox_access_enabled`,
  `production_issuance_enabled`, per-card cap, per-day cap, allowed currencies —
  sandbox and production independently.
* Per credential: scopes, rate limit, daily quota, enable/disable, revoke.
* API health/usage from real records, security-event counts, and the audit trail.
* Secrets are never displayed to administrators (prefixes and metadata only).

---

## 9. Data added by this change

Migration `20261024090000_gift_card_api_hardening` (additive, idempotent):

* `developer_accounts`: `api_access_enabled`, `sandbox_access_enabled`,
  `production_issuance_enabled`, `max_issue_amount`, `daily_issue_limit`,
  `allowed_currencies`.
* `gift_cards`: `issuance_reference` (unique), `funding_source` + issuer/environment index.
* `gift_card_redemptions`: `api_key_id` (reversal authorization), `reversal_of_id`
  (refund rows point at the redemption they reverse) + indexes.

All new columns inherit the tables' existing `tenant_isolation` RLS policies.

---

## 10. Verification

```bash
# database-backed suites (real PostgreSQL; RLS on)
cd backend
DATABASE_URL=postgresql://… WMPC_RUN_DB_TESTS=1 npx vitest run \
  tests/giftCardPublicApi.test.ts tests/giftCardPublicApiHardening.test.ts \
  tests/giftCardApiAdmin.test.ts tests/giftCardRedemptionSafety.test.ts \
  tests/giftCardWalletRedemption.test.ts tests/giftCardCompletion.test.ts \
  tests/giftCardMerchantApi.test.ts tests/openapiSpec.test.ts

# contract + portal gates
npm run api-reference:check     # OpenAPI 3.1 + examples + source fingerprints
npm run docs-portal:check
```

Covered by automated tests: credential authentication and least privilege; environment
separation; instant revocation; brute-force and code-guessing shields; per-application
scoping (cross-developer reads/redemptions/cancellations are uniform 404s); holder-code
access incl. assigned cards; issuance funding with wallet debits and caps; concurrent
issuance (no overdraft) and concurrent redemption/reversal (no double spend); idempotent
replay and concurrent duplicates; cancellation refunds; signed webhooks, event ids,
replay rejection, retry sweep, subscription filtering, rotation and disable; audit
logging; tenant isolation; OpenAPI and example validity.

Manual (HTTP) verification performed in this environment confirmed: issuance with
idempotent replay, cross-application 404s, holder-code redemption with PIN enforcement,
assigned-card refusal, reversal and over-reversal refusal, cancellation (409 on repeat),
`RateLimit-*` headers, simulated 503, `401` for bad keys, webhook URL validation, portal
webhook disable, and `403` for non-admin access to the admin console API.

---

## 11. Release gates (not yet satisfied — production)

1. Serve the API over HTTPS and set `TRUST_PROXY_HOPS` correctly (HTTPS enforcement).
2. Approve the developer application and explicitly enable production issuance with caps
   and currencies (defaults are OFF).
3. Fund the developer's wallet; production cards cannot be issued without funds.
4. Point the deployment origin at the API and publish the reviewed OpenAPI artifact.
5. Run the staging sign-off checklist (above) against the staging database before the
   production deploy; keep sandbox and production credentials in separate stores.
