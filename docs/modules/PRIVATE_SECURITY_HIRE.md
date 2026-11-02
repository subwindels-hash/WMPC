# Private Security Hire

Private Security Hire is a regulated service category inside the existing WMPC
Professional Services marketplace. It connects customers with **real, verified**
private security providers — licensed companies (and, only where a country's
policy explicitly allows it, individual licensed professionals). There are no
demo providers: nothing is displayed and nothing can be booked until a real
vendor has been verified for a launched country.

## Service types

| Slug | Service |
|---|---|
| `personal-protection` | Personal protection (licensed bodyguards / close protection) |
| `event-security` | Event security (weddings, parties, conferences, concerts) |
| `residential-security` | Residential security (homes, estates) |
| `commercial-security` | Commercial security (offices, shops, warehouses) |
| `executive-protection` | Corporate executive protection |
| `construction-site-security` | Construction site security |
| `retail-facility-security` | Retail and facility security |
| `security-patrol` | Security patrol services |
| `temporary-staffing` | Temporary security staffing |
| `security-consultancy` | Licensed security consultancy / risk assessment |

Category slug: `private-security-hire` (backend discovery, web and mobile use
the same slug; catalog slug `services-private-security`).

## Launch model — fail closed by country

Regulated security services are **not live anywhere by default**. A country
launches only when an administrator records a `SecurityServicePolicy` for it:

- No policy row (or `is_enabled = false`) ⇒ no providers are shown, no
  listings can be published, no hire requests can be created for that country.
- Enabling requires a recorded **regulatory basis** (e.g. for Nigeria: the
  NSCDC private guard company licensing regime) and at least one enabled
  service type — otherwise the API returns `POLICY_INCOMPLETE`.
- The policy controls: enabled service types, whether individual (non-company)
  providers are allowed (**default: no**), whether armed services may be
  offered at all (**default: no**), required credential document types,
  re-verification interval (default 365 days), free-cancellation window
  (default 48h before start), and the maximum personnel per assignment.

Platform feature keys (Admin → feature control): `commerce.private_security_hire`,
`commerce.private_security_hire.verification`, `commerce.private_security_hire.booking`.
These are kill switches; the per-country policy above is the launch gate.

## Vendor verification

A vendor applies with: legal business name, registration number, private
security operating licence (number, issuing authority, expiry), insurance
(provider, policy number, expiry), operating country, requested service types.

Credential documents are uploaded as evidence (`BUSINESS_REGISTRATION`,
`OPERATING_LICENCE`, `OWNER_ID`, `PERSONNEL_ID`, `GUARD_LICENCE`,
`TRAINING_CERTIFICATE`, `INSURANCE`, `FIREARMS_AUTHORISATION`, `OTHER`).
`OWNER_ID` evidence is always required in addition to the country policy's
required types. Documents are **never public** — only the vendor and reviewing
admins can see them.

Verification states: `NOT_APPLIED → PENDING → UNDER_REVIEW → APPROVED`, plus
`REJECTED`, `SUSPENDED`, `EXPIRED`, `REVOKED`. Rules enforced in code:

- Approval is refused unless every required document type has an **approved,
  unexpired** document (`SECURITY_APPROVAL_BLOCKED`).
- The verification method is recorded (`MANUAL_DOCUMENT_REVIEW` or
  `OFFICIAL_REGISTRY`) together with its limitations, and the limitations are
  shown to customers on the provider profile. Where no official registry check
  is integrated, review is manual and the record says so.
- Armed authorisation is an admin-only flag on top of country policy — a
  vendor can never self-declare it, and armed listings/assignments are refused
  unless both the country allows armed services and the vendor is authorised.
- Approval does **not** set the general Professional Services "verified"
  badge; security approval is a separate, stricter status.
- Licence/insurance expiry and the re-verification date are tracked; the
  idempotent expiry sweep (`POST /private-security/admin/verifications/expire-sweep`)
  moves lapsed verifications to `EXPIRED` and suspends their listings.
- (Re-)applying, suspension, revocation or expiry immediately suspends the
  vendor's security listings so they leave the marketplace.
- Unapproved vendors cannot create/activate a listing in this category
  (enforced in `professionalService.service`), cannot quote, and are never
  listed publicly as security providers.

## Booking flow (quotation-first)

1. Customer creates a **hire request**: service type, personnel count,
   start/end, recurrence (one-time/daily/weekly — stored as requested),
   city/state/country, exact address (sensitive, see privacy), assignment
   description, required qualifications, budget band. Requests may be open to
   all approved providers in the country or directed at one provider/listing.
2. Approved providers submit **quotations** (total price, deposit portion,
   personnel offered, terms, cancellation terms, validity). One quote per
   vendor per request.
3. Customer accepts a quote → exactly **one order** is created on the existing
   order rails (`createOrder` with a server-side price override re-read from
   the quote row inside the order transaction — the client never sets the
   price). Acceptance is idempotent; rival quotes are rejected atomically.
4. Customer pays the order with the existing checkout/wallet flow. Funds are
   held in **escrow** (`payOrderWithWallet` / payment gateway + `holdInEscrow`).
5. Provider can only **start** the assignment after payment is confirmed, and
   records the assigned personnel (names + licence numbers) on the assignment.
6. Provider may **claim completion** — this touches no money. The assignment
   completes only when the **customer (or an admin) confirms**, which calls
   the existing vendor-payout `confirmCompletion` (vendors cannot self-confirm;
   settlement uses the unique `order:<id>` key, so payout cannot duplicate).
7. If the customer rejects the claim, the assignment returns to in-progress.

### Money, cancellation, disputes

- V1 escrows the **full agreed price**; the quote's deposit amount is recorded
  and displayed but staged charging is not yet implemented.
- Cancellation before payment cancels the order and re-opens nothing.
- Paid cancellation inside the policy's free window refunds in full from
  escrow (`refundEscrow`); outside the window it must go through review —
  the API refuses an automatic refund (409) and the parties use disputes.
- Either party can open a **dispute** on the underlying order (existing
  dispute system); an open dispute blocks completion confirmation and payout.
- Cancellation/refund/complaint records stay attached to the order, assignment
  and audit log for investigation.

### Privacy of locations and schedules

- The exact service address lives only on the hire request. It is visible to
  the customer, admins, and — only after their quote is accepted and while the
  assignment is active/disputed — the assigned provider. Quoting providers
  see area/city/state/country only.
- The order's `shipping_address` stores only the coarse location
  (city/state/country/area), never the street address.
- Public provider summaries expose licence number/issuer/expiry and insurance
  provider/expiry (so customers can sanity-check credentials) but never
  document files, ID numbers or personnel details.
- Customers can file a **provider report** (`MISCONDUCT`, `UNLICENSED`,
  `SAFETY`, `FRAUD`, `OTHER`); admins resolve reports and can suspend the
  provider directly from the report.

## Admin governance

Admin → **Private Security** (`/dashboard/admin/private-security`):

- Country policies: create/edit, enable/disable, per-type enablement, armed
  and individual-provider switches, cancellation window, re-verification
  interval, required documents, regulatory note.
- Verification queue: review applications and each document, approve /
  request changes / reject / suspend / reinstate / revoke, run the expiry
  sweep. Every decision is written to the admin audit log.
- Reports queue with optional provider suspension on resolution.
- Assignment oversight list for complaints and payment-dispute investigation.

All admin endpoints require `ADMIN`/`SUPER_ADMIN` and are audited via
`recordAdminAudit`.

## API surface (`/api/v1/private-security`)

Public: `GET /catalog`, `GET /providers`, `GET /providers/:vendorId`,
`GET /listings` — all fail closed per country.

Vendor (authenticated): `GET/PUT /verification/me`, `POST /verification/apply`,
`POST|GET|DELETE /verification/documents`, `PUT /listings/:productId/detail`,
`GET /vendor/open-requests`, `POST /requests/:id/quotes`,
`POST /quotes/:id/withdraw`.

Customer (authenticated): `POST /requests`, `GET /requests/mine`,
`GET /requests/:id`, `POST /requests/:id/cancel`,
`POST /quotes/:id/accept|reject`, `GET /assignments/mine`,
`POST /assignments/:id/start|claim-completion|reject-claim|confirm-completion|cancel|dispute`,
`POST /reports`.

Admin: `GET /admin/analytics`, `GET|PUT /admin/policies`,
`GET /admin/verifications`, `POST /admin/verifications/:vendorId/review`,
`POST /admin/verifications/documents/:id/review`,
`POST /admin/verifications/expire-sweep`, `GET /admin/assignments`,
`GET /admin/reports`, `POST /admin/reports/:id/resolve`.

## Data model

Eight tables (migration `20261026000000_private_security_hire`, FORCE RLS):
`security_service_policies`, `security_provider_verifications`,
`security_provider_documents`, `security_listing_details` (1:1 with the
SERVICE `Product`), `security_hire_requests`, `security_hire_quotes`,
`security_assignments` (1:1 with request/quote/order), `security_provider_reports`.
Listings remain ordinary Professional Services listings tagged
`private-security-hire`; orders, escrow, disputes, settlements, wallets and
reviews are the existing marketplace systems — no parallel money rails.

## Web & mobile surfaces

- Web: `/services/private-security` (landing — honestly shows "not launched"
  until a country policy exists), `/services/private-security/request`
  (hire form), `/services/private-security/my` (customer hub),
  `/dashboard/vendor/security` (provider console),
  `/dashboard/admin/private-security` (governance). The category also appears
  in the services directory, catalog filters, listing pages and navigation.
- Mobile: `private-security-hire` added to the shared service category
  constants and home "Professional Services" groups, so the category is
  browsable in the app with the same taxonomy.

## Tests

- `backend/tests/privateSecurity.test.ts` — 27 unit tests over the pure
  eligibility/privacy/money gates.
- `backend/tests/privateSecurityDb.test.ts` — 11 tests against real PostgreSQL
  covering the complete workflow: fail-closed launch → application → document
  review → approval refusal without evidence → listing publication → address
  privacy → quote/accept into exactly one order at the quoted price (idempotent)
  → wallet payment + escrow → start → completion claim (no payout) → customer
  confirmation → full-refund cancellation → dispute holding completion →
  suspension and licence-lapse expiry. Run with `WMPC_RUN_DB_TESTS=1` against
  the local database (`npm run db:local:migrate` first).

## Known limitations (V1)

- Credential evidence is attached by **document URL** (existing media upload
  returns the URL); there is no dedicated in-form file picker yet.
- Deposit/staged charging is recorded and displayed but the full amount is
  escrowed up front.
- Recurring schedules are captured on the request; each accepted quote still
  produces a single order/assignment for the agreed period.
- Verification against official registries is not integrated — reviews are
  manual and recorded as `MANUAL_DOCUMENT_REVIEW` with limitations shown.
