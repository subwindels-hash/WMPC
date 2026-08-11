# WMPC Nigerian Services

## Status

The **catalog and transaction core** and the **VTPass API adapter** are implemented. Production activation remains fail-closed until encrypted credentials are configured and VTPass sandbox/UAT certification is completed.

## Supported service contracts

The catalog now covers:

- Airtime, data and VTU
- Electricity, water and gas
- Cable TV and internet
- Education ePINs
- Flight booking
- NIN/BVN verification
- CAC and trademark services
- Bulk SMS and social-media services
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
| `POST` | `/api/v1/ng/services/purchase` | Customer | Idempotent wallet purchase; requires `Idempotency-Key` |
| `POST` | `/api/v1/ng/services/vtpass/verify` | Customer | Verify meter/smartcard/profile with VTPass before payment |
| `GET` | `/api/v1/ng/orders` | Customer | Customer service orders + decrypted owner-only fulfilment tokens |
| `POST` | `/api/v1/ng/orders/:id/poll` | Customer | Provider status refresh |
| `GET` | `/api/v1/ng/orders/:id/logs` | Customer | Sanitized order timeline |
| `GET/PUT` | `/api/v1/ng/admin/services` | Admin | Catalog management |
| `GET` | `/api/v1/ng/admin/usage` | Admin | Usage and transaction dashboard |
| `GET/PUT` | `/api/v1/ng/admin/providers/vtpass` | Admin | Secret-free status / encrypted credential configuration |
| `POST` | `/api/v1/ng/admin/providers/vtpass/test` | Admin | Authenticated balance/connection test |
| `GET` | `/api/v1/ng/admin/providers/vtpass/variations` | Admin | Discover authoritative VTPass product variations |

## Money-safety contract

1. WMPC resolves an enabled catalog entry.
2. The quote service computes the provider **face value** separately from the WMPC **customer charge**.
3. Fixed catalog prices override client values; stale prices fail with `PRICE_CHANGED`.
4. The purchase request requires an idempotency key unique per customer.
5. The wallet uses deterministic reference `NGSVC-{orderId}`.
6. Provider-specific validation and required VTPass biller verification happen before wallet debit.
7. The provider receives only the face value and deterministic, date-prefixed request id.
8. Failed provider fulfilment claims one refund using `NGREFUND-{orderId}`.
9. Timeout, interrupted POST, duplicate and unclear VTPass responses remain `PROCESSING` and are requeried—never prematurely refunded.
10. Refund failure is reported as reconciliation-required; the API never falsely says money was refunded.
11. Successful/processing/failed/refunded states are replay-safe.

## Privacy and provider safety

- NIN/BVN, CAC, trademark and bank destinations are masked before persistence.
- Provider responses are recursively stripped of credentials and customer PII before reconciliation storage.
- Electricity tokens, education PINs and internet cards are stored separately with AES-256-GCM encryption and decrypted only in the owning customer's order response.
- Adapter capabilities and provider-specific inputs are checked before any wallet debit.
- VTPass credentials use WMPC `SecretEntry`; only enabled/environment/timeout status lives in `PlatformSetting`, and no admin read endpoint returns a key.
- VTPass is constrained to its official sandbox/live base URLs, preventing administrator-configured SSRF destinations.
- Twilio, Vonage, Airalo and Truphone remain unconfigured and fail before charging. The sandbox adapter is deterministic and performs no external call.
- Credentials must never be stored in catalog JSON.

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

The imported batch RLS migrations were also repaired to use actual Prisma `@@map` table names. A migration integrity test now rejects nonexistent RLS targets and explicitly verifies all three Nigerian Services tables.

## VTPass implementation

- Official sandbox/live base URLs only.
- GET authentication uses `api-key` + `public-key`; POST uses `api-key` + `secret-key`.
- `/pay`, `/requery`, `/merchant-verify`, `/balance`, and `/service-variations` are implemented.
- Airtime/network, data-plan, electricity-disco, cable, internet and education service mapping is supported.
- Product syntax is `SERVICE:VARIATION`, for example `IKEDC:prepaid`, `mtn-data:plan-code`, or `DSTV:bouquet-code`.
- VTPass response codes and nested transaction statuses are normalized conservatively. Unknown outcomes remain pending as required by VTPass guidance.

Official references: [authentication](https://vtpass.com/documentation/authentication/), [base URLs](https://vtpass.com/documentation/integrating-api/), [response codes](https://vtpass.com/documentation/response-codes/), and [transaction requery](https://vtpass.com/documentation/re-query-services/).

## Validation

- VTPass adapter contract tests: **15/15 pass**.
- Nigerian Services + VTPass + Session 8 + RLS integrity: **43/43 tests pass**.
- Frontend typecheck: pass.
- Baseline DDL drift check: pass (664 models, 71 enums, 6,227 columns).
- Changed-file ESLint: pass.

## Remaining go-live work

This module is **not externally provider-certified** until the next slices are completed:

1. Run VTPass sandbox/UAT with real credentials, provider test numbers, timeout/requery scenarios and wallet reconciliation; then obtain live provisioning/IP whitelisting.
2. Implement Twilio/Vonage communication and number adapters.
3. Implement Airalo/Truphone eSIM adapters.
4. Connect gateway-funded service orders to the existing payment-intent webhook flow; the current purchase mutation deliberately accepts wallet only.
5. Add operational provider-health alerts and scheduled polling for orders that remain pending.
6. Run PostgreSQL migration deployment and cross-tenant negative tests in staging.

These boundaries are intentional: no placeholder adapter is represented as production-ready.
