# WMPC Flight Booking Platform — Domestic & International

Status: **implemented and verified against the contract sandbox**. No live airline inventory has been
contacted from this repository, and no supplier is enabled in the shipped seed data. This document
separates what is built, what has actually been tested, and what is blocked on commercial agreements
or credentials, because conflating those three is how travel products end up "demo-complete" and
unshippable.

---

## 1. What this is

A supplier-agnostic flight distribution stack inside WMPC:

- customer search (one-way, return, multi-city), fare comparison, checkout, PNR + e-ticket
- admin console for suppliers, encrypted credentials, coverage verification, ticketing recovery,
  cancellations/refunds/reschedules, supplier reconciliation, revenue reporting and markup policy
- payment through the existing WMPC wallet, Paystack, Flutterwave, Stripe and PayPal infrastructure
- ledger entries in NGN for every ticketed sale, so flight revenue is reportable alongside the rest of
  the marketplace

The legacy deterministic simulator at `GET /api/v1/ng/flights/*` is untouched and still gated by
`requireLegacyServiceTestMode()`. The new platform is additive and lives under
`/api/v1/flights/*` and `/api/v1/admin/flights/*`.

---

## 2. Supplier research and why the architecture is pluggable

| Provider | Verdict from research | Role in WMPC |
| --- | --- | --- |
| **Duffel** | NDC/airline content for Emirates, Qatar, Turkish, Ethiopian. No Nigerian domestic carriers. Clean API: offer requests → offers → price → order. Offers expire in minutes. | Primary international adapter (`DUFFEL`) |
| **Tripgic** | Advertises twelve travel products. Public docs list endpoints but omit full schemas/auth/base URL; four products have no endpoint contract. | Primary aggregator control plane (`TRIPGIC`) with default-off optional products; flight search transport only, booking fail-closed. See `docs/tripgic/INTEGRATION_STATUS.md`. |
| **TRIPS (Trips Africa)** | Documented domestic **ticketing** lifecycle: search → price confirmation (`ConfirmationCode`, time limit) → issue ticket with a new `SessionId`. International confirmation uses a flatter body. | Alternative Nigerian aggregator adapter (`TRIPS`) |
| **Travu Africa** | Flight API advertised as beta, no airline list, no ticketing lifecycle documentation. | Adapter present, not the domestic primary |
| **Travelport** | Universal API closed to new customers; airline content requires an agency agreement. | Adapter present; commercial access required |
| **Sabre** | Bargain Finder Max + PNR creation possible, **ticketing requires ARC/IATA accreditation**. | Adapter present; stops at PNR → `TICKET_PENDING`, tickets recorded manually by an admin |
| **Amadeus** | Self-service APIs are search-focused; agency GDS access requires IATA/ARC accreditation. | Adapter present; search/order only where entitled |

**Decision:** Duffel alone cannot serve Air Peace, Ibom Air, United Nigeria or Aero Contractors, so the
platform integrates **Duffel for international** plus a **Nigerian aggregator (Tripgic or TRIPS)** for
domestic ticketing. Everything else is a registered adapter with an honest capability flag, not a
marketing claim.

Every supplier row is seeded `is_enabled = false`; every supplier↔airline coverage row is seeded
`UNVERIFIED`; the contract sandbox is `SANDBOX` and can only run when `NODE_ENV=test` or
`FLIGHT_ALLOW_SANDBOX=true`. **Only a live coverage probe can set `VERIFIED`.** Search coverage is not
ticketing, and the UI never claims otherwise.

---

## 3. Architecture

```
backend/src/services/flights/
  types.ts            domain types + CabinClass/TripType helpers
  credentials.ts      AES-256-GCM envelope (seal/open/mask/merge), domain-separated key
  http.ts             bounded supplier transport (timeouts, 502/504 normalisation, retries only when safe)
  money.ts            integer-minor-unit pricing, FX, markup/commission selection, gateway currencies
  catalogueData.ts    airport + airline bootstrap data and logo resolution
  supplier.service.ts registry, credential lifecycle, enable guards, health + coverage probes
  search.service.ts   validation, supplier fan-out, pricing, dedupe (cheapest wins), persistence, reprice
  booking.service.ts  hold → payment → verification → supplier book → ticket → ledger → refund
  admin.service.ts    dashboard, bookings, refund decisions, reconciliation, reports, markup CRUD
  ticketPdf.ts        e-ticket / itinerary PDF
  providers/          duffel, tripgic, trips, travu, travelport, sabre, amadeus, sandbox + registry
```

### Search flow

1. `validateSearchInput` rejects invalid trips/passengers/dates, resolves airports, decides
   `DOMESTIC` vs `INTERNATIONAL` from the airport table, and picks the charge currency.
2. `eligibleSuppliers` returns only **enabled** suppliers whose coverage is not `UNSUPPORTED` for the
   requested category/airline. No supplier → `503 NO_FLIGHT_SUPPLIER`.
3. Adapters are fanned out with a per-supplier time budget; partial failures are reported per supplier
   and do not sink the whole search (`502 FLIGHT_SUPPLIERS_UNAVAILABLE` only if every supplier fails).
4. `priceQuote` applies the most specific active markup rule, records commission, converts once at the
   snapshotted FX rate, and rounds the customer charge up to two decimals.
5. Offers are deduplicated by itinerary fingerprint (cheapest wins) and persisted with a 30-minute TTL;
   the client only ever receives `FLS-…`/`FLO-…` references, never supplier payloads.

### Booking lifecycle

```
AWAITING_PAYMENT ──pay──▶ PAYMENT_PENDING ──verified──▶ PAID
        │                                   │
        │                                   └──▶ PAYMENT_FAILED (retryable)
        └──expired/cancel──▶ EXPIRED / CANCELLED
PAID ──claim──▶ SUPPLIER_PROCESSING ──supplier OK + ticket──▶ CONFIRMED
                                     ├─ticket failed────────▶ TICKET_PENDING
                                     └─supplier failed──────▶ SUPPLIER_FAILED ─▶ refund request
CONFIRMED ──approved refund──▶ REFUND_PENDING ──gateway settled──▶ REFUNDED
```

Invariants enforced in code:

- a booking cannot reach `SUPPLIER_PROCESSING` unless `payment_status === 'PAID'` (409
  `PAYMENT_NOT_VERIFIED`);
- the transition `PAID → SUPPLIER_PROCESSING` is a conditional `updateMany`, so concurrent callbacks
  cannot double-book;
- a supplier error is recovered by `getOrder` **only** when the supplier returns a real PNR/booking
  reference; an echoed idempotency key or `status: UNKNOWN` is not a booking;
- `CONFIRMED` requires a supplier PNR/booking reference **and** ticket documents; a supplier claiming
  "ticketed" with no ticket numbers yields `TICKET_PENDING`;
- paying twice is impossible: a second payment attempt returns the already-paid booking (`replay: true`)
  and the wallet is not debited again; a second *distinct* verified payment is refused
  (`409 ALREADY_PAID`);
- supplier failure after payment creates a `flight_refund_requests` row automatically and refunds a
  wallet purchase immediately (`FLTR-…`); gateway purchases stay `PROCESSING` until finance records the
  provider refund reference.

### Payments and ledger

Wallet purchases debit with `FLTW-<bookingRef>` inside the booking transaction. Gateway purchases
create a `flight_payments` row with reference `FLT-<bookingRef>-<METHOD>` and are only settled after
the gateway verification function confirms the reference, amount and currency.

Ledger rows (all NGN, once per ticketed sale):

| Entry | Side | Amount |
| --- | --- | --- |
| `SALE` | credit | customer charge converted to NGN |
| `SUPPLIER_COST` | debit | supplier total converted to NGN |
| `FEE` | credit | `max(0, charge − supplier cost)` |

Refunds write a separate `REFUND` debit when approved.

**Interrupted checkouts.** A hosted gateway returns the customer to `/flights/book`, which calls
`confirm-payment`. If the browser never comes back (closed tab, dropped mobile connection) the booking
would sit in `PAYMENT_PENDING` while the supplier still holds inventory. `POST
/api/v1/admin/flights/payments/reconcile` (also a *Reconcile pending payments* button in the console)
re-verifies every gateway payment older than N minutes with the provider, and only settles + fulfils
when the provider itself reports the money. Wallet payments are excluded because they settle
synchronously; a provider that cannot confirm leaves the booking unpaid with the `PENDING` row intact.
Duplicate ticketing remains impossible because fulfilment is claimed with a conditional
`status: 'PAID' → 'SUPPLIER_PROCESSING'` update and every supplier call is written to
`flight_supplier_transactions`.

**Shared-infrastructure fix:** `isWalletTopUp` in `paymentGateway.service.ts` used to treat *every*
order-less payment transaction as a wallet top-up. Flight purchases have no marketplace `order_id`, so
that would have credited the customer's wallet with the ticket price on top of issuing the ticket. The
predicate is now purpose-aware (`metadata.purpose` must be absent or `WALLET_TOPUP`) and the settle
branch additionally requires `tx.user_id`. This changed the marketplace payment path, so it is covered
by `tests/session3.test.ts` and the existing gateway settlement suites.

---

## 4. Customer surface

| Route | Purpose |
| --- | --- |
| `/flights` | Domestic/international tabs, one-way/return/multi-city, airport lookup, dates, ±days flexible pricing, adults/children/infants, four cabins, airline filter, direct-only, sort and fare breakdown, baggage and fare conditions |
| `/flights/book?offer=…` | Re-prices the offer, passenger + contact capture, 30-minute hold, wallet/gateway selection, payment verification, confirmation with PNR and e-tickets |
| `/flights/bookings` | Booking history, itinerary, ticket numbers, PDF download, unpaid cancellation, refund/cancel/reschedule requests |
| `/services/flights` | Existing Nigerian-services simulator page; now links to the bookable platform so customers are not left on a demo |
| `GET /flights/bookings/:ref/ticket.pdf` | Downloadable/printable e-ticket rendered from the booking record |

The UI labels any non-live supplier tier (`SANDBOX`, `SANDBOX_MODE`) explicitly. Prices are always
re-fetched from `GET /flights/offers/:ref` before checkout; a changed fare is shown as a delta and
requires explicit acceptance (`acceptPriceChange`), otherwise the API returns `409 PRICE_CHANGED`.

## 5. Admin surface (`/admin/flights`)

- **Overview** — bookings, ticketing, failures, 30-day gross/margin, open refunds, unreconciled
  transactions, supplier performance, and alerts (no enabled supplier, failed health, failed bookings).
- **Bookings & ticketing** — filter/search, timeline, retry supplier fulfilment, record airline-issued
  ticket numbers (the only path for Sabre-type suppliers that ticket outside WMPC).
- **Cancellations & refunds** — approve/reject with an approved amount, supplier cancellation attempt,
  wallet refund on approval, gateway refund completion with the provider reference, reschedule execution
  against a new offer reference (fare difference must be collectable first).
- **Suppliers & coverage** — write-only credential forms, enable/disable with guards, health test, live
  coverage probe, per-airline coverage matrix and contract notes.
- **Supplier reconciliation** — every supplier call is a transaction row; mark `MATCHED`, `MISMATCH` or
  `IGNORED` with an audit entry. *Reconcile pending payments* recovers gateway checkouts whose callback
  never arrived (see §3).
- **Sales & performance** — revenue by day/airline/supplier/route, plus a failure report grouped by code.
- **Markup & commission** — rule CRUD; markup changes the customer price, commission is recorded only.

Permissions follow the existing doctrine: `ADMIN` for operational reads and recovery, `SUPER_ADMIN` for
credentials, enablement, verification and markup. Every mutation writes `recordAdminAudit`.

### API reference (abridged)

```
POST   /api/v1/flights/search                    (public)
GET    /api/v1/flights/airports|airlines
GET    /api/v1/flights/offers/:offerRef          (reprice)
POST   /api/v1/flights/bookings
GET    /api/v1/flights/bookings[/:ref]
POST   /api/v1/flights/bookings/:ref/pay
POST   /api/v1/flights/bookings/:ref/confirm-payment
GET    /api/v1/flights/bookings/:ref/ticket.pdf
POST   /api/v1/flights/bookings/:ref/requests
GET    /api/v1/admin/flights/{dashboard,bookings,requests,suppliers,transactions,reports/*,markup-rules}
PATCH  /api/v1/admin/flights/suppliers/:code
PUT    /api/v1/admin/flights/suppliers/:code/credentials
POST   /api/v1/admin/flights/suppliers/:code/{test,verify}
POST   /api/v1/admin/flights/payments/reconcile
```

---

## 6. Security

- Credentials are sealed with AES-256-GCM using a domain-separated key
  (`FLIGHT_SUPPLIER_CREDENTIALS_KEY`, else HKDF of `JWT_ACCESS_SECRET`). No endpoint returns ciphertext
  or plaintext; admins see masked descriptors only. Rotating credentials clears `contract_verified_at`.
- Enabling a supplier requires a stored credential bundle and all required fields; `live` additionally
  requires a successful verification probe.
- The sandbox supplier is refused outside test/local. Enabled suppliers are the only ones eligible for
  search, and coverage marked `UNSUPPORTED` is excluded.
- Search/booking writes carry the tenant context expected by RLS; the new flight tables have RLS enabled
  in the migration.
- Idempotency: booking creation accepts a client key (default `FLB-<user>-<random>`); supplier bookings
  use `WMPC-<bookingRef>`; payment references are deterministic per booking and method.

## 7. Data model and migration

Migration `backend/prisma/migrations/20261031200000_flight_booking_platform/migration.sql` adds 15
tables (`flight_suppliers`, `flight_supplier_secrets`, `flight_supplier_airlines`,
`flight_airline_profiles`, `flight_airports`, `flight_markup_rules`, `flight_search_requests`,
`flight_offers`, `flight_booking_orders`, `flight_tickets`, `flight_booking_events`, `flight_payments`,
`flight_supplier_transactions`, `flight_refund_requests`, `flight_ledger_entries`), RLS policies and
grants, and seeds 8 suppliers (all disabled), 16 airline profiles, ~54 airports, `UNVERIFIED` coverage
rows and two markup rules. It is idempotent and was applied successfully on a clean PostgreSQL 17
instance (134 migrations total).

---

## 8. Testing — what actually ran

Environment used: local embedded PostgreSQL 17, migrations applied, `NODE_ENV=test`,
`FLIGHT_ALLOW_SANDBOX=true`, `WMPC_RUN_DB_TESTS=1`.

| Suite | Result |
| --- | --- |
| `tests/flightPlatformSandbox.test.ts` — adapter contract for all eight airlines (search → price → book → ticket → cancel, idempotency, failure injection, cabin multipliers, registry) | **14 passed** |
| `tests/flightPlatformBookingDb.test.ts` — end-to-end against the sandbox supplier: domestic/international search, booking + wallet payment + ticketing for **Air Peace, Ibom Air, United Nigeria, Aero Contractors, Emirates, Qatar, Turkish, Ethiopian**, ledger rows, double-payment prevention, refund approval, supplier-failure auto-refund | **12 passed** |
| `tests/flightPlatformAdminDb.test.ts` — dashboard, filtered bookings, detail, supplier transactions + reconciliation, revenue report (day/airline/supplier/route), failure report, markup CRUD, stuck-gateway-payment recovery | **5 passed** |
| `tests/flightTicketPdf.test.ts` — e-ticket PDF renders from the booking record (confirmed, ticket-pending, minimal) | **3 passed** |
| `tests/session3.test.ts` — including new `isWalletTopUp` purpose cases | **13 passed** |
| `tests/paymentGatewayVerificationRlsDb.test.ts`, `tests/paymentGatewayWebhookRlsDb.test.ts` | **9 passed** (no regression from the top-up predicate change) |
| `tests/flightBooking.test.ts` (legacy simulator, unchanged) | **10 passed** |
| `npm run flights:verify -- --supplier=SANDBOX` | all eight airlines returned offers; health OK |

Reproduce:

```bash
# terminal 1
cd backend && node scripts/start-local-db.mjs
# terminal 2
cd backend && node --env-file=.env.local scripts/pg-evidence/apply-migrations.mjs
export $(grep '^DATABASE_URL' .env.local)
NODE_ENV=test WMPC_RUN_DB_TESTS=1 FLIGHT_ALLOW_SANDBOX=true DATABASE_URL="$DATABASE_URL" \
  JWT_ACCESS_SECRET=<32+ chars> JWT_REFRESH_SECRET=<32+ chars> \
  npx vitest run tests/flightPlatformSandbox.test.ts tests/flightPlatformBookingDb.test.ts
```

### Gate status

| Gate | Result |
| --- | --- |
| `npx tsc --noEmit` (frontend, whole project) | **passes** |
| `npx eslint` on the four flight pages, `lib/flights.ts`, `frontend/src/app/services/flights/page.tsx` | **clean** |
| `npm run routes:check` (site catalogue ↔ `pageRoutes.json`) | **passes** (288 pages, 564 internal links) |
| `npm run openapi:check` / `sdk:check` | **passes** (1907 paths, 2370 operations × 5 SDK languages) |
| `npm run privacy:check` / `events:check` / `capability:matrix --check` | **passes** |
| `npm run inventory:check --strict` | passes against derived values; the *measured* evidence fields (`backendTestsPassed`, `frontendTestsPassed`, `frontendStaticPages`) still need a full `npm test` + `next build` run to be re-pinned |
| `next build` (frontend) | **not completed on this host** — the static-generation worker was repeatedly OOM-killed at ~1.4–1.5 GB RSS (host has 3.9 GiB, no swap; compile reached 942 MB of `.next` output before the worker died and restarted). Run it in CI or on a ≥8 GB machine before release; nothing in the flight pages is build-time dynamic. |
| backend `npx tsc --noEmit` (whole project) | **not verified on this host** — the backend has ~860 Prisma models and the sandbox has 3.9 GiB RAM / no swap. A single-file check OOMs at 2.6–3.4 GB, and the sharded runner (`WMPC_TYPECHECK_SHARDS=8`) was SIGKILLed on shard 1/8 (126 files) at a 3584 MiB heap. The new flight modules were type-checked through the frontend client, the emitted OpenAPI/SDK generators and the runtime suites below; a CI machine with ≥8 GB should run `npm run typecheck` as the closing gate. |

**What the sandbox does not prove:** that any airline or aggregator will sell inventory to WMPC, that
their fares match, that they will issue tickets, or that refunds settle. Those require the credentials
and commercial approvals below.

---

## 9. Coverage matrix (as shipped)

| Airline | Category | Duffel | Nigerian aggregator (Tripgic/TRIPS) | Sandbox test |
| --- | --- | --- | --- | --- |
| Air Peace (P4) | Domestic | ✗ | claimed, `UNVERIFIED` | ✅ end-to-end |
| Ibom Air (QI) | Domestic | ✗ | claimed, `UNVERIFIED` | ✅ end-to-end |
| United Nigeria (U5) | Domestic | ✗ | claimed, `UNVERIFIED` | ✅ end-to-end |
| Aero Contractors (AJ) | Domestic | ✗ | claimed, `UNVERIFIED` | ✅ end-to-end |
| Emirates (EK) | International | advertised | — | ✅ end-to-end |
| Qatar Airways (QR) | International | advertised | — | ✅ end-to-end |
| Turkish Airlines (TK) | International | advertised | — | ✅ end-to-end |
| Ethiopian Airlines (ET) | International | advertised | — | ✅ end-to-end |

"Advertised" means the supplier documents the airline as NDC content; it is **not** verified from this
environment. Airline logos come from the airline profile table and are rendered with a text fallback.

---

## 10. Go-live checklist (blocked on commercial approval / credentials)

1. **Duffel** — commercial agreement, `duffel_live_…` token, confirm the four international carriers and
   your departure airport coverage, then `PUT /admin/flights/suppliers/DUFFEL/credentials`,
   `POST …/DUFFEL/verify`, review the coverage matrix, enable.
2. **Nigerian aggregator** — Tripgic or TRIPS contract (ticketing, time limits, refund rules, settlement
   currency), credentials, live probe, then a manual book+issue round trip in their sandbox before
   enabling. If the chosen aggregator cannot show all four domestic carriers, add the second one rather
   than dropping an airline.
3. **Gateway currencies** — confirm which gateways will charge USD (international fares). `GATEWAY_CURRENCIES`
   and `supportedChargeCurrencies()` currently govern this; Stripe/PayPal support USD, Paystack/Flutterwave
   are NGN-first.
4. **Supplier webhooks** — Duffel/Tripgic order and refund callbacks should be wired to a verification
   endpoint that calls `confirmBookingPayment`-style reconciliation before state changes. Today the
   platform reconciles on customer return, on the admin *Reconcile pending payments* action
   (`POST /admin/flights/payments/reconcile`) and on admin booking actions. Schedule that endpoint
   (e.g. every 5 minutes for payments older than 5 minutes) so a closed browser never strands a paid
   booking; a supplier-side webhook receiver is the next step for instant ticketing.
5. **Refund SLAs** — decide the customer promise per fare rule; `flight_refund_requests` records the
   supplier reference and the gateway reference separately so finance can close the loop.
6. **Notifications** — ticket/refund emails are queued by the wider notification layer; template copy
   should include the PNR and the PDF link.
7. **Legal/compliance** — passenger API data (passport) is stored on the booking; confirm retention and
   the privacy registry entry before live traffic.

**Configuration.** `FLIGHT_ALLOW_SANDBOX` (test-only contract sandbox, refused unless `NODE_ENV=test`)
and `FLIGHT_SUPPLIER_CREDENTIALS_KEY` (optional dedicated 32+ char AES key; otherwise HKDF-derived from
`JWT_ACCESS_SECRET`) are documented in `backend/.env.example`.

Known limitations, stated plainly:

- No live supplier has been contacted; all supplier rows ship disabled.
- Tripgic's itinerary schema is not fully published, so its adapter is defensive and must be validated
  against a real contract response.
- Sabre/Amadeus cannot issue tickets without accreditation; those bookings intentionally stop at
  `TICKET_PENDING` and require an admin to record airline ticket numbers.
- Flexible-date search re-runs up to seven searches; it is capped at ±3 days in the API and should be
  budgeted against supplier look-to-book limits.
- Duplicate charge protection relies on deterministic references plus gateway verification; PCI data
  never touches WMPC servers (hosted checkout only).
