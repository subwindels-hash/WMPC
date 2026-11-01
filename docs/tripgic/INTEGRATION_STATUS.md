# TripGic integration status report

Date: **2026-11-01**
Branch: `arena/4860a165-wmpc`
Release status: **NOT PRODUCTION CERTIFIED**

## Executive summary

WMPC now has a dedicated, Super Admin-only TripGic control plane for all twelve
advertised travel products. Credentials are encrypted and write-only, optional
products are disabled by default, outbound calls are gated and redacted, and
booking/fulfilment paths fail closed where the supplier contract is incomplete.

**No TripGic booking workflow is live-certified.** Flight search transport is
implemented against the only fully exemplified public request, but no
credentialed supplier request has succeeded. Price verification, booking,
payment capture, confirmation, ticket/voucher issuance, cancellation/refund, and
status synchronization remain blocked for every product. The eleven optional
products must stay disabled.

## Product status

| Product | Default switch | Control plane | Supplier contract | Executable workflow | Booking/transactions |
| --- | --- | --- | --- | --- | --- |
| Flight aggregation | Enabled, pending credentials | Implemented | Partial public docs; full schema/auth/webhooks missing | Search request + connection probe only | Blocked |
| Hotel booking | Disabled | Implemented | Endpoint list only; schemas missing | None | Blocked |
| Transfer | Disabled | Implemented | Endpoint list only; schemas missing | None | Blocked |
| Car rental | Disabled | Implemented | No published endpoints | None | Blocked |
| Activities & tours | Disabled | Implemented | Endpoint list only; schemas missing | None | Blocked |
| Tour package | Disabled | Implemented | Endpoint list only; schemas missing | None | Blocked |
| Train | Disabled | Implemented | Endpoint list only; schemas missing | None | Blocked |
| Visa | Disabled | Implemented | Endpoint list only; schemas missing | None | Blocked |
| Business lounge | Disabled | Implemented | No published endpoints | None | Blocked |
| Meet & greet | Disabled | Implemented | No published endpoints | None | Blocked |
| Travel eSIM | Disabled | Implemented | Endpoint list only; schemas missing | None | Blocked |
| Fast track | Disabled | Implemented | No published endpoints | None | Blocked |

`GET /api/v1/tripgic/services` reports `bookingCertified:false` and
`available:false` for all twelve products.

## What was delivered

- Twelve-product registry with independent switches and an executable-operation
  allowlist limited to flight search/connection test.
- Active `SUPER_ADMIN` assertions on every management operation.
- Encrypted sandbox/live credential bundles in the existing flight secret store;
  no secret values returned to the frontend or logs.
- HTTPS/base-URL validation, environment selection, and explicit production
  acknowledgement.
- Sole outbound transport with switch re-check, 60-second timeout, 2 MiB
  response cap, no redirects, no automatic retry, and durable redacted logs.
- Manual retry for failed flight-search evidence only.
- Booking/transaction monitoring and recent-error views.
- Legacy flight admin guards and a pre-claim fulfilment block for historical
  paid TripGic bookings; payment remains held for reconciliation.
- Additive migration with FORCE RLS, tenant isolation policies, grants, and a
  rehearsed rollback script.
- Super Admin TripGic page, sidebar/configuration links, and `/flights` notice.
- Regenerated OpenAPI, SDKs, GraphQL SDL, route/assistant/site catalogs,
  capability matrix, and docs portal.

## What was not delivered / cannot be claimed

- No successful live or credentialed sandbox TripGic request.
- No certified flight itinerary/fare normalization.
- No price/fare verification, booking, ticketing, voucher/document issuance,
  cancellation/refund, or status synchronization for any product.
- No webhook receiver: the public documentation does not specify a signature,
  replay, or event contract.
- No automatic retry for booking/payment operations.
- No production activation of the eleven optional products.
- No claim that the historical `apikey`/`secretecode` and sandbox base-URL
  assumptions are correct for the user's account; they require supplier
  confirmation.

## Blockers

1. **Complete supplier contract.** Obtain official per-product request/response
   schemas, authentication, account base URL, tracking-ID lifecycle, validation
   expiry, booking/ticketing separation, cancellation/refund rules, settlement,
   webhook signature/replay, and idempotency/duplicate-charge guarantees.
2. **Credential location.** The user reports credentials are already configured,
   but no configuration location was provided and no secret values were present
   in the local environment. Do not request plaintext secrets in chat; identify
   the protected store/environment and verify access there.
3. **Credentialed sandbox certification.** Execute and retain transcripts for
   search → verify → book → verified payment → confirm → issue → cancel/refund →
   status sync, including timeout, duplicate, price-change, and partial-failure
   cases.
4. **Four undocumented products.** Car rental, Business Lounge, Meet & Greet,
   and Fast Track cannot be implemented beyond the control plane until TripGic
   supplies actual endpoints and schemas.

## Validation evidence

| Check | Result | Evidence |
| --- | --- | --- |
| TripGic unit tests | 25 passed | `backend/tests/tripgicServiceControl.test.ts` |
| TripGic DB/RLS tests | 8 passed | `backend/tests/tripgicServiceControlDb.test.ts`, local PostgreSQL |
| Targeted backend regression | 8 files / 123 tests passed | TripGic unit + DB/RLS, Super Admin registry, flight sandbox, tenant RLS, FORCE RLS, tenant stamp, session-32 |
| Frontend component/lib tests | 26 files / 351 tests passed | includes `TripGicManagement.test.tsx` |
| Frontend typecheck | Passed | `npm run typecheck` |
| Frontend production build | Passed | `npm run build` |
| Frontend lint | Passed, 0 errors | one pre-existing unrelated warning in vendor products |
| Backend lint | Passed | `npm run lint` after minimal pre-existing lint fixes |
| Changed-file ESLint | Clean | backend TripGic/flight files and frontend TripGic files |
| Migration apply / rollback / re-apply | Passed | total 135 migrations; rollback rehearsed then re-applied |
| Baseline drift | Passed | `db:migrate:baseline:check` |
| OpenAPI drift / duplicate operation IDs | Passed / 0 duplicates | 1,916 paths, 2,379 operations |
| SDK drift | Passed | 2,379 operations × 5 languages |
| GraphQL drift | Passed | 862 models, 114 enums, 1,059 queries, 1,320 mutations |
| Event catalog | Passed | 22 events, 3 consumers |
| Assistant sources / site catalog / routes | Passed | 35 help articles, 289 pages, 566 links |
| Docs portal / docs references / capability / inventory | Passed | regenerated and checked |
| Backend whole-project typecheck | **Not completed locally** | 4 GiB host OOM; CI 6 GB runner must confirm |
| OpenAPI Redocly lint | Passed with warnings | `npx @redocly/cli@1.34.3 lint`: valid, 43 pre-existing path-ambiguity warnings; 0 errors |
| Live supplier connectivity | **Not verified** | no successful credentialed request |

Local logs are outside the repository under `/home/user/wmpc-*.log`. They are
not release evidence; hosted CI and credentialed supplier transcripts are still
required.

## Required next actions before enabling bookings

1. Integration operations obtains the full TripGic contract and confirms the
   protected credential location.
2. Platform engineering implements only the documented, certified operations;
   no guessed endpoints or mock substitutes.
3. Security reviews webhook verification, replay protection, idempotency,
   duplicate-charge prevention, and secret rotation.
4. QA executes credentialed sandbox lifecycle tests for flight first, then each
   optional product individually.
5. Super Admin enables a product only after its own certification evidence is
   recorded. The other eleven remain disabled unless separately approved.
6. Hosted CI confirms backend typecheck/build and the full regression suite.
7. No merge or production deployment without explicit authorization.
