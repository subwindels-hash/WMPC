# WMPC Nigerian Services

## Status

The **catalog and transaction core** is implemented. Production provider activation remains a deployment integration task and intentionally fails closed until secret-backed adapters are configured and certified.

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
| `GET` | `/api/v1/ng/orders` | Customer | Customer service orders |
| `POST` | `/api/v1/ng/orders/:id/poll` | Customer | Provider status refresh |
| `GET` | `/api/v1/ng/orders/:id/logs` | Customer | Sanitized order timeline |
| `GET/PUT` | `/api/v1/ng/admin/services` | Admin | Catalog management |
| `GET` | `/api/v1/ng/admin/usage` | Admin | Usage and transaction dashboard |

## Money-safety contract

1. WMPC resolves an enabled catalog entry.
2. The quote service computes the provider **face value** separately from the WMPC **customer charge**.
3. Fixed catalog prices override client values; stale prices fail with `PRICE_CHANGED`.
4. The purchase request requires an idempotency key unique per customer.
5. The wallet uses deterministic reference `NGSVC-{orderId}`.
6. The provider receives only the face value and deterministic request id.
7. Failed provider fulfilment claims one refund using `NGREFUND-{orderId}`.
8. Refund failure is reported as reconciliation-required; the API never falsely says money was refunded.
9. Successful/processing/failed/refunded states are replay-safe.

## Privacy and provider safety

- NIN/BVN, CAC, trademark and bank destinations are masked before persistence.
- Provider responses are recursively stripped of tokens, secrets, account identifiers and destinations before storage.
- Adapter capabilities are checked before any wallet debit.
- VTPass, Twilio, Vonage, Airalo and Truphone entries remain unconfigured and fail before charging. The sandbox adapter is deterministic and performs no external call.
- Credentials must use WMPC `SecretEntry`; they must never be stored in catalog JSON.

## Database migration

`20260811025000_nigerian_services_transaction_core` adds:

- missing service enum values;
- face value vs final charge fields;
- currency and payment method;
- payment-intent linkage seam;
- request idempotency;
- redacted provider response;
- fulfilment/refund timestamps.

The imported batch RLS migrations were also repaired to use actual Prisma `@@map` table names. A migration integrity test now rejects nonexistent RLS targets and explicitly verifies all three Nigerian Services tables.

## Validation

- Nigerian Services, Session 8 and RLS integrity: **28/28 tests pass**.
- WhatsApp + Nigerian focused regression: **58/58 tests pass**.
- Frontend typecheck: pass.
- Frontend production build: pass (165 static/dynamic routes generated).
- Baseline DDL drift check: pass (664 models, 71 enums, 6,226 columns).
- Changed-file ESLint: pass.

## Remaining go-live work

This module is **not externally provider-certified** until the next slices are completed:

1. Implement and contract-test the VTPass adapter for airtime/data/VTU/bills.
2. Implement Twilio/Vonage communication and number adapters.
3. Implement Airalo/Truphone eSIM adapters.
4. Connect gateway-funded service orders to the existing payment-intent webhook flow; the current purchase mutation deliberately accepts wallet only.
5. Run provider sandbox/UAT suites with real credentials, timeout/retry tests, webhook reconciliation and operational alerts.
6. Run PostgreSQL migration deployment and cross-tenant negative tests in staging.

These boundaries are intentional: no placeholder adapter is represented as production-ready.
