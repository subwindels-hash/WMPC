# TripGic travel integration — technical design

Status: **control plane implemented; supplier booking workflows not certified**.
This document describes what WMPC now enforces in code. The companion
[INTEGRATION_STATUS.md](./INTEGRATION_STATUS.md) records what has actually been
verified against TripGic and what remains blocked.

## 1. Scope and non-negotiable rules

TripGic advertises twelve travel products. WMPC registers all twelve, but only
the flight-search transport is executable today. Flight aggregation is the
primary product; the other eleven are **disabled by default** and can only be
enabled individually by an active `SUPER_ADMIN`.

A disabled or uncertified product must not:

- send a supplier HTTP request;
- accept a booking or checkout claim;
- capture, hold, refund, or settle money for that product;
- be reported as available to customers.

The implementation reuses WMPC's existing flight supplier, credential, search,
booking, payment, ledger, refund, and audit rails. It does **not** create a
parallel travel commerce system and does not change the homepage.

## 2. Public supplier contract evidence

Sources reviewed on 2026-11-01:

- `https://www.tripgic.com/#products`
- `https://www.tripgic.com/docs.html`
- product pages for flights, hotels, transfers, cars, lounges, meet-and-greet,
  and fast track;
- `https://github.com/api-evangelist/tripgic` (independent third-party profile,
  not a supplier-owned specification).

The public documentation lists 73 POST endpoints across eight families:
Flight 15, Hotel 11, Activity 7, Tour Package 9, Train 8, Transfer 6, eSIM 11,
Visa 6. It does **not** publish complete request/response schemas, the account
base URL, the authentication contract, webhook signatures, idempotency
guarantees, or settlement/refund semantics. Cars, Business Lounge, Meet & Greet,
and Fast Track have no published endpoint contract; their marketing samples are
explicitly illustrative.

The only request body used by this implementation is the documented one-way
flight search shape. WMPC does not guess REST paths, rename unusual documented
paths, or treat an HTTP 200 as booking success. TripGic's business envelope
`status` must be checked separately from HTTP transport success.

## 3. Backend architecture

```text
backend/src/services/tripgic/
  registry.ts       12-product registry, executable-operation allowlist,
                    availability states, documented endpoint inventory
  store.ts          active SUPER_ADMIN assertion, default-off seeding,
                    encrypted environment bundles, audited switches
  transport.ts      sole outbound path: switch re-check, HTTPS/base-URL guard,
                    bounded response, redacted durable log, no automatic retry
  admin.service.ts  overview, credentials, environment selection, connection
                    test, logs, manual retry, booking/transaction monitoring

backend/src/controllers/tripgic.controller.ts
backend/src/routes/tripgic.routes.ts
backend/src/routes/superAdminConfiguration.routes.ts
backend/src/services/flights/providers/tripgic.ts
```

### 3.1 Service registry

`TRIPGIC_SERVICES` contains:

| Key | Product | Default | Executable today |
| --- | --- | --- | --- |
| `FLIGHTS` | Flight aggregation | enabled, pending credentials/certification | `FLIGHT_SEARCH`, `CONNECTION_TEST` |
| `HOTELS` | Hotel booking | disabled | none |
| `TRANSFERS` | Transfer | disabled | none |
| `CAR_RENTALS` | Car rental | disabled | none |
| `ACTIVITIES` | Activities & tours | disabled | none |
| `TOUR_PACKAGES` | Tour package | disabled | none |
| `TRAINS` | Train | disabled | none |
| `VISAS` | Visa | disabled | none |
| `LOUNGES` | Business lounge | disabled | none |
| `MEET_GREET` | Meet & greet | disabled | none |
| `ESIMS` | Travel eSIM | disabled | none |
| `FAST_TRACK` | Fast track | disabled | none |

`serviceAvailability()` returns one of:

- `DISABLED` — switch is off;
- `NOT_CONFIGURED` — active environment lacks a complete credential bundle;
- `CONTRACT_BLOCKED` — configured, but no certified booking workflow exists;
- `AVAILABLE` — reserved for a future certified workflow. It is not returned
  by the current implementation.

The public endpoint `GET /api/v1/tripgic/services` returns
`bookingCertified: false` and `available: false` for every product.

### 3.2 Credentials and environment selection

Credentials are stored in the existing `flight_supplier_secrets` table, one
encrypted bundle per environment (`sandbox`, `live`). The bundle fields are
`baseUrl`, `partnerId`, `apikey`, and `secretecode`, matching the historical
TripGic adapter assumptions that still require supplier confirmation.

- AES-256-GCM envelope encryption is reused from the flight credential module.
- The UI accepts write-only values and never receives stored secret values.
- Base URLs must be HTTPS and host `tripgic.com` or a subdomain.
- Selecting an environment requires a complete bundle for that environment.
- Selecting `live` requires an explicit acknowledgement in the Super Admin UI
  and API payload.
- Saving an inactive environment does not activate it.
- Default seeding uses `update: {}` so a restart cannot re-enable a disabled
  optional service.

### 3.3 Outbound transport

`tripgicRequest()` is the only TripGic HTTP path. Before sending it:

1. asserts the service switch is enabled;
2. asserts the operation is in the executable allowlist;
3. asserts the endpoint is the documented `/flight/search` path;
4. requires an audit actor or an explicit retry attribution;
5. validates the active environment and HTTPS base URL;
6. opens the encrypted credential bundle.

The request uses `redirect: 'error'`, a 60-second budget, and
`maxAttempts: 1`. There are no automatic retries because duplicate-booking and
duplicate-charge semantics are not yet certified.

Responses are bounded to 2 MiB. The durable `tripgic_api_logs` row stores only:

- service, operation, environment, endpoint, HTTP status, latency;
- request field names and path-segment count;
- response envelope status, top-level data keys, tracking-ID presence;
- SHA-256 hashes of request/response bodies;
- sanitized error code/message and retry linkage.

It does not store credentials, passenger data, raw request bodies, raw response
bodies, tokens, or supplier document URLs.

### 3.4 Flight adapter and booking guards

`backend/src/services/flights/providers/tripgic.ts` implements only the documented one-way search request.
It validates that a tracking ID is present, then throws
`TRIPGIC_CONTRACT_BLOCKED` because the full itinerary/fare schema is not
available for safe normalization. Price verification and booking are explicitly
blocked. The health check is a real LOS→ABV search 14 days ahead; it is a
connectivity probe, **not** supplier certification.

Legacy flight admin paths are guarded:

- TripGic supplier updates other than the enable switch return
  `409 USE_TRIPGIC_ADMIN`;
- credential saves and connection tests route through the TripGic control plane;
- coverage probing returns `503 TRIPGIC_CONTRACT_BLOCKED`;
- historical paid TripGic bookings are blocked **before** fulfilment claim with
  `503 TRIPGIC_CONTRACT_BLOCKED`. Payment remains held for reconciliation; the
  system does not auto-refund an ambiguous historical supplier reservation.

## 4. HTTP surface

Public:

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/v1/tripgic/services` | Non-secret availability notice; always `available:false` today |

Super Admin only (`/api/v1/super-admin/tripgic`):

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/` | Overview: services, environments, credential field status |
| PATCH | `/services/:service` | Enable/disable one product |
| PUT | `/credentials/:environment` | Write encrypted sandbox/live bundle |
| PATCH | `/environment` | Select active environment; live requires acknowledgement |
| POST | `/services/:service/test` | Audited connection test (flight search only) |
| GET | `/logs` | Redacted request evidence |
| POST | `/logs/:logId/retry` | Manual retry of a failed flight-search log |
| GET | `/monitoring` | Booking/transaction counts and recent redacted errors |

Every admin route is behind `authenticate` + `requireRoles('SUPER_ADMIN')`.
Service functions repeat an active-account database role assertion so a stale
JWT or internal caller cannot bypass the control plane.

## 5. Database and migration

Migration: `backend/prisma/migrations/20261101130000_tripgic_service_control/migration.sql`

Additive artifacts:

- `flight_supplier_secrets`: environment-scoped encrypted bundles and rotation
  timestamps;
- `flight_suppliers`: active environment/base URL columns;
- `tripgic_service_configs`: eleven optional default-off switches;
- `tripgic_api_logs`: redacted evidence and retry linkage;
- TripGic supplier seed: priority 1, capabilities false, currencies empty;
- `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY`, tenant isolation
  policies, and platform-role grants for the two new tables.

The migration sets transaction-scoped `app.platform_role='SUPER_ADMIN'` and
`app.tenant_id=''` so it can seed/alter platform rows under FORCE RLS without
weakening policies. The rollback script
`backend/scripts/tripgic-service-control-rollback.sql` was rehearsed: it drops
only the new TripGic artifacts and retains financial rows. After rehearsal the
migration was re-applied successfully.

The baseline generator now emits `DEFAULT CURRENT_TIMESTAMP` for Prisma
`@updatedAt` fields. This fixed a fresh-bootstrap replay failure where a later
flight migration inserted `flight_suppliers` without `updated_at`. The full
baseline was regenerated and applied from scratch; `db:migrate:baseline:check`
and the session-32 migration guard pass.

## 6. Frontend

- `/dashboard/super-admin/tripgic` — dedicated management section with all
  twelve switches, write-only environment credentials, production
  acknowledgement, connection tests, redacted logs/retry, monitoring, and a
  certification warning.
- Super Admin sidebar and Configuration page link to the section.
- `/flights` shows an amber `role="status"` notice that TripGic is the primary
  supplier but booking is contract-blocked.
- No homepage design change.

## 7. Integration with existing commerce rails

The intended production path remains the existing flight platform:

```text
search → offer TTL → reprice/verify → hold → verified payment
       → supplier book → confirm → ticket/voucher → ledger/commission
       → cancellation/refund/status synchronization
```

Only the search transport boundary exists for TripGic today. Reprice, booking,
ticketing, cancellation/refund, and status synchronization are deliberately
blocked until the supplier contract is complete and credentialed sandbox
certification passes. Existing wallet, gateway verification, order, ledger,
commission, refund, customer-history, and vendor/admin dashboard models are
reused; no duplicate travel ledger was introduced.

## 8. Operations

1. Confirm the location of the already-configured TripGic credentials without
   pasting secrets into chat or logs.
2. Obtain the supplier-issued full contract for each product, including auth,
   base URL, schemas, webhooks, idempotency, cancellation/refund, and settlement.
3. In Super Admin → TripGic API, write the sandbox bundle, run the flight
   connection test, and retain the redacted log reference.
4. Certify the full flight lifecycle in sandbox before removing any booking
   guard. Optional products remain disabled until each has its own certified
   workflow.
5. Use manual retry only for failed flight-search evidence. Never retry a
   booking/payment operation until duplicate semantics are certified.
6. Roll back with the rehearsed SQL script only after confirming no financial
   rows depend on the new artifacts.

## 9. Validation performed

See [INTEGRATION_STATUS.md](./INTEGRATION_STATUS.md) for the exact pass/fail
matrix. In summary: TripGic unit and DB/RLS suites pass, targeted backend
regression passes, frontend component/lib suites pass, frontend typecheck and
production build pass, changed-file ESLint is clean, and OpenAPI/SDK/GraphQL/
event/site-catalog/assistant/docs drift guards are synchronized. Backend
whole-project typecheck was memory-blocked on the 4 GiB local host and must be
confirmed by CI. No live supplier request has succeeded.
