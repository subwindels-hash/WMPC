# Delivery Service — operations runbook

Audience: platform operators (SUPER_ADMIN / ADMIN) and on-call engineering.
Read `docs/delivery/provider-integration.md` before enabling anything customer-facing.

---

## 1. Environment

| Variable | Purpose | Notes |
| --- | --- | --- |
| `DELIVERY_CREDENTIAL_KEY` | AES-256-GCM key that seals provider credentials and webhook secrets | 32-byte hex/base64. Rotating it requires re-entering every provider's credentials. Never logged; `scrubSecrets` redacts it from error payloads |
| `DELIVERY_SANDBOX_ENABLED` | Allows a sandbox provider to be enabled outside production | Refused automatically when `NODE_ENV=production` |
| `FRONTEND_URL` | Base of the customer tracking link sent in notifications | Links point at `/track/<tracking-number>`; the tracking number is the credential |

Deploy order: migration → API → frontend. The migration
`backend/prisma/migrations/20261029120000_delivery_service_engine/migration.sql` is additive
and idempotent.

## 2. First-run configuration (in this order)

1. **Provider** — `/api/v1/admin/delivery/providers`. Create with the adapter you will actually
   use (`manual` today; `generic_http` once a carrier's contracted documentation is in hand).
   Creating a provider does not enable it.
2. **Enable the provider** — PATCH with `isEnabled: true`. Refused unless a
   `commercialReference` is recorded and credentials exist (manual adapter excepted).
3. **Zones** — one row per destination region combination WMPC serves.
4. **Pricing rules** — the rate card. Every rule carries `isEstimate`, an ETA window and an
   effective date range. A destination with no rule and no live quote is **not sold**.
5. **Pickup locations** — create, then verify on site (lease, staffing, hours, contact). Only
   verified + active locations are offered. Then, and only then, set
   `pickupPointsEnabled: true` in the platform policy.
6. **Policy** — vendor accept/dispatch deadlines, reminder lead, escalation hours, escrow
   release window after delivery, OTP requirement, COD on/off and fee, quote validity.
7. **Smoke test** — place a low-value order, walk it through accept → packed → ready →
   handover → delivered, and confirm the tracking page and the settlement state.

## 3. Daily operations

- **Dashboard** (`/api/v1/admin/delivery/dashboard`) — shipments by status, delayed > 5 days,
  open exceptions, failed attempts, quotes in the last 24 h, webhook outcomes, open provider
  invoices, average delivery hours, shipping revenue vs provider cost.
- **Deadline sweep** (`POST /api/v1/admin/delivery/sweeps/deadlines`) — reminders, escalations
  and late-dispatch flags. Safe to run repeatedly; it only acts on groups that crossed a
  deadline.
- **Uncollected parcels** (`POST /api/v1/admin/delivery/sweeps/uncollected`) — parcels past
  their collection deadline move to return-to-vendor.
- **Exceptions** — resolve from the shipment list; resolution is audited and moves the
  shipment through the same state machine as any other event.

## 4. Failure playbook

| Symptom | Likely cause | Action |
| --- | --- | --- |
| Checkout says "we cannot deliver to this address yet" | No pricing rule and no live quote covers the destination | Add a zone + rule, or do not sell that destination. Do **not** "fix" it by letting the browser send a fee |
| Every quote is refused with `no_rate` | No enabled provider and no rule matching the route | Check providers (enabled?) and rule effective dates |
| `QUOTE_REQUEST_CHANGED` at checkout | Cart or address changed after the option was shown | Expected. The page re-quotes; the customer re-selects |
| Webhooks returning `INVALID_SIGNATURE` | Secret mismatch or a proxy altering the body | Verify the secret in the provider row; the route needs the raw body, so check that no middleware rewrites it |
| Webhooks returning `DUPLICATE` | The carrier retried an event already applied | No action — this is the deduplication working |
| Webhooks returning `IGNORED` | The adapter could not parse the event or the status map is missing that code | Add the mapping in `delivery_providers.config.statusMap`; the raw payload stays in `delivery_webhook_events` |
| Vendor complains they cannot dispatch | Dispatch requires a handover reference | Vendor records the carrier/waybill reference; support can cancel and re-book if the reference is wrong |
| Customer says "delivered but I never got it" | Confirmation evidence exists but is disputed | Open a delivery exception; do not edit the shipment history. Settlement follows the verified confirmation, and the dispute process decides the rest |
| Invoice variance flagged | Provider charged something other than the booked amount | Reconcile in the billing tab: `ISSUED` → `DISPUTED` with a note; nothing auto-settles |

## 5. Guarantees that must not be weakened

- A shipment status only moves through the graph in `backend/src/services/delivery/status.ts`.
- A quote is spent once; checkout charges the stored amount, not the browser's.
- Delivery confirmation requires evidence (OTP, pickup code, signature or photo). Vendors
  cannot self-confirm delivery.
- Escrow release and refunds reuse the existing settlement service; delivery never moves money
  on its own and never creates a parallel wallet.
- The public tracking page shows only recorded events, and shows no map without a fresh
  courier coordinate.

## 6. Known limitations (honest list)

- **No live carrier integration.** No API access has been granted to WMPC; delivery runs on
  WMPC-owned rules and manual handover recording.
- **No SMS provider is wired to delivery notifications here.** Copy and dedupe keys are
  produced; the existing notification queue delivers what it is configured to deliver.
- **Warehouse fulfilment is designed for but not offered.** The policy flag exists and the
  guard refuses to enable it without an active warehouse; no warehouse operation is claimed.
- **Address book geocoding is manual.** Latitude/longitude are stored only when supplied;
  nothing guesses coordinates, and the tracking map stays empty without them.
- **Provider invoice import is operator-entered**, not scraped from a carrier portal.
- **Load and failure behaviour of the sweeps** has been exercised on a small local database,
  not under production volume.
