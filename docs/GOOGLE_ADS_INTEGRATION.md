# Google Ads integration

Status: implementation and automated verification complete; **external Google account authorization, Tag Assistant verification and production activation remain separate, incomplete stages**. No real advertising statistics, conversion success or external verification are claimed in this repository.

## Architecture

The module is isolated under:

- `backend/src/services/googleAds/` — validated settings, server-derived conversions/outbox, OAuth/API client and retry worker.
- `backend/src/controllers/googleAds.controller.ts` — narrow HTTP boundary; no controller accepts a purchase value, currency or transaction ID from a browser.
- `frontend/src/lib/googleAds/` — defensive public configuration, official Google script loader, Consent Mode v2, allowlisted event/ecommerce payloads, enhanced-data hashing and backend-claim synchronization.
- `frontend/src/components/marketing/GoogleAds.tsx` — site-wide integration mounted beside, not inside, Meta Pixel.
- `frontend/src/app/dashboard/admin/marketing/google-ads/page.tsx` — Marketing & Advertising → Google Ads settings and reporting.

Google Ads has its own `google_ads` platform setting and is disabled by default. Meta Pixel behavior and the marketplace visual design are unchanged. The generic platform-settings write route rejects `google_ads`, preventing validation bypass.

### Conversion truth and deduplication

`buildOrderConversions` reuses the server-side paid-order evidence rules: an eligible paid status and non-null `paid_at`, not demo, not cancelled and no active/completed refund. Pending, failed and abandoned orders never qualify. Payment gateway, wallet and gift-card payment transitions register an after-commit enqueue hook only for the winner of the guarded `PENDING → PAID` transition. A periodic reconciliation sweep re-derives records from the same tables if a hook or process was unavailable.

The `google_ads_events` table has a UUID event ID and a database unique constraint on `(event_key, transaction_id)`. `createMany(..., skipDuplicates: true)` makes gateway verify/webhook races and reconciliation idempotent. A per-user PostgreSQL advisory lock makes browser claims exactly once across tabs/devices. A browser can enrich an existing outbox row with bounded `gclid`/`gbraid`/`wbraid`; it cannot create, revalue or mark a purchase paid.

Service and gift-card purchases are classified from paid order items. Digital purchases retain `purchase_type=digital`. Travel conversions require a `CONFIRMED` flight booking and an issued PNR. Sign-up and lead are consent-gated browser events emitted only after account creation or marketplace RFQ storage succeeds; they do not enter the monetary click-upload outbox. Contact is emitted after a supplier conversation is successfully opened. Add Payment Info includes only the method name, never payment details.

### Server delivery

The outbox states are `PENDING`, `PROCESSING`, `RETRY`, `DELIVERED`, `DEAD_LETTER` and `SUPPRESSED`. Processing leases recover crashed workers. Temporary failures use bounded exponential retry or Google's `Retry-After`; permanent rejection or eight attempts dead-letters. Stored errors use a fixed sanitized taxonomy, not provider response bodies or conversion payloads.

API upload uses the official `uploadClickConversions` endpoint, `order_id` for Google-side deduplication and partial-failure detection. It requires all of:

1. production mode (`testMode=false`);
2. a connected OAuth account;
3. a configured conversion-action resource for that event;
4. valid click attribution; and
5. a backend-verified value and ISO currency.

Otherwise the row is not reported as API-delivered. A gtag-only row can remain `PENDING`; the admin outbox view explicitly says this is internal delivery evidence, not campaign performance.

## Configuration

### Tag-only stage

A Super Admin opens **Admin Dashboard → Marketing & Advertising → Google Ads**, supplies the public `AW-` conversion ID, 10-digit customer ID, optional Google tag/GTM IDs, labels and event switches, then saves. Conversion labels are required for enabled conversion events other than Page View. Activation timestamps prevent backfill when a destination or event is enabled later.

Tag Manager and gtag modes share one loader and check for existing Google scripts to avoid duplication. Conversion linker is configured by the Google tag; optional cross-domain entries accept hostnames only. Query strings are not included in page-view events.

### Consent and remarketing

The module uses WMPC's existing `advertising_measurement` account record and per-device, per-subject opt-in. Default Consent Mode v2 signals are all denied before the tag configuration:

- `ad_storage`
- `analytics_storage`
- `ad_user_data`
- `ad_personalization`

Only the existing explicit grant updates eligible signals. Signed-in browsers require both device and account consent; an unavailable account check fails closed. Withdrawal updates signals to denied and clears WMPC-accessible Google click cookies. Consent Center changes remain available to the user. Server claims re-check account consent and only release activity on/after the later account/device grant.

Remarketing operates through consented page/ecommerce activity and is disabled when personalization is denied. Audiences are configured in the authorized Google Ads account, not fabricated in WMPC. Paths support homepage, product/category/search/cart/checkout/storefront and purchaser audience rules without placing sensitive profile attributes in the payload.

Enhanced conversions are independently switchable. Registration passes only explicitly supplied email/phone to the helper after consent; the helper normalizes and SHA-256 hashes them in memory and sends only `sha256_email_address`/`sha256_phone_number`. It does not scrape forms, persist identifiers or log them. Passwords, PINs, card details and credentials are never eligible.

### OAuth/API stage

Set these backend secrets in the deployment secret manager (see `backend/.env.example`):

- `GOOGLE_ADS_CLIENT_ID`, `GOOGLE_ADS_CLIENT_SECRET`
- `GOOGLE_ADS_DEVELOPER_TOKEN`
- `GOOGLE_ADS_OAUTH_REDIRECT_URI`
- `GOOGLE_ADS_TOKEN_ENCRYPTION_KEY` (required in production)
- optional `GOOGLE_ADS_LOGIN_CUSTOMER_ID`, `GOOGLE_ADS_OAUTH_STATE_SECRET`, `GOOGLE_ADS_API_VERSION`

Register the exact HTTPS callback in Google Cloud and authorize a Google user with access to the configured customer ID. OAuth uses a 10-minute HMAC state with nonce, offline access and the official Google scope. Google currently exposes the Ads scope rather than a granular read-only scope; WMPC code only issues GAQL `searchStream` reads and explicitly configured click-conversion uploads. It contains no campaign creation, budget or status mutation API. Any such future capability requires a separate authorization review.

Refresh/access tokens are sealed as AES-256-GCM envelopes with a domain-separated HKDF key. Only connection metadata is returned to the dashboard. Disconnect makes a best-effort Google revocation, deletes local credentials, audits the action and makes reports unavailable until reconnection. API 401 refreshes once; authorization failures use sanitized status reporting.

`GOOGLE_ADS_API_VERSION` defaults to `v23` in this implementation. Before production activation, pin a version currently supported for the target account and run staged contract tests. API verification performs a real customer GAQL query. It does **not** assert browser conversion health.

## Reporting truthfulness

Campaign reports execute a real GAQL query for campaign name/status, impressions, clicks, cost micros, conversions and conversion value. The API's customer currency is retained; no NGN/USD fallback conversion is applied. Daily rows can be aggregated locally into weekly/monthly rows. CTR, conversion rate, cost per conversion and ROAS are derived only from returned rows. Division by zero yields unavailable, not a fabricated number. Disconnected/error states show metrics as unavailable.

## Database migration

Apply `backend/prisma/migrations/20261110120000_google_ads_integration/migration.sql` through the normal Prisma deployment process. It adds:

- `google_ads_events` (outbox, unique dedupe, retry and browser-claim fields);
- `google_ads_oauth_credentials` (encrypted token envelope and non-secret metadata);
- RLS policies consistent with WMPC service/tenant contexts.

Run `npm --prefix backend run db:generate:offline` (or normal Prisma generation) after applying schema changes. No existing order/payment rows are rewritten and no advertising configuration is enabled by migration.

## Local validation evidence (2026-11-10)

- Focused backend Meta/Google suites: **308 passed** across settings, consent, payment evidence, outbox retry/deduplication, HTTP authorization, OAuth recovery and lowerCamelCase click-upload contracts.
- Affected frontend suites: **244 passed** across Google/Meta consent and runtime behavior, RFQ and registration. The broader full run reached **1,907 passed / 40 failed** before stale notice fixtures were fixed; those 22 integration-related failures were then resolved by the 244-test run. The remaining 18 failures are unrelated vendor, localization, layout, SMS and banner baselines.
- Frontend production build, frontend typecheck, monorepo ESLint, Prisma schema/baseline checks, OpenAPI, GraphQL, frontend API-contract, route/component inventory and backend security checks pass.
- Backend typecheck retains two unrelated baseline errors in `oauthFlow.service.ts` and `isoReference.ts`. The tenant census and personal-data registry checks also have pre-existing baseline discrepancies; `google_ads_events` itself is now registered for rights export/erasure.
- No real Google request, database migration application, Tag Assistant run, conversion diagnostic or production activation was performed.

## External verification checklist (not yet performed)

1. Apply the migration to an isolated staging database and configure a test Google Ads account.
2. Keep Test Mode on. Validate tag configuration in Google Tag Assistant with consent denied, granted and withdrawn.
3. In Google Ads conversion diagnostics, verify labels and transaction deduplication after real backend-verified staging payments. Do not infer success from script load.
4. Test NGN and at least one non-NGN transaction; inspect value/currency/items in Tag Assistant and account diagnostics.
5. Test service, gift-card, digital and confirmed travel transactions independently.
6. Complete OAuth against the staging customer, run API verification, and compare campaign metrics with Google Ads for the same account/date/currency.
7. Test API token refresh, disconnect and reconnect. Confirm no secret appears in browser bundles, network responses or logs.
8. Obtain privacy/security approval, set `testMode=false` only after conversion-action and click-attribution evidence is accepted, and schedule production activation separately.

## Security notes / residual considerations

- Google script and API traffic are third-party processing and must be covered by the deployed privacy notice and regional consent policy.
- Enhanced conversions require legal eligibility and consent in each activation region; the feature remains off independently.
- Click IDs are advertising identifiers. Protect outbox backups and apply the organization's approved retention/deletion policy.
- The repository sandbox has no authorized Google account, so external delivery and metrics were not exercised. Automated mocked contract tests are not external evidence.
