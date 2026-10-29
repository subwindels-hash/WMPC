# WMPC Delivery Service — audit and delivered scope

Status: **implemented and exercised against real PostgreSQL, not production-certified.**
`docs/ops/production-status.json` still reports `NOT_PRODUCTION_CERTIFIED`; no real carrier
has been contracted or credentialed for WMPC yet, so no delivery capability is claimed as
live (see `docs/delivery/provider-integration.md`).

This document covers deliverable 1 (audit of what existed), what was built on top of it,
and the evidence that exists for each claim. The per-deliverable evidence table, the exact
test results and the explicit non-claims live in
`docs/delivery/verification-report.md`.

---

## 1. Audit — what WMPC already had

| Area | Pre-existing state | Consequence |
| --- | --- | --- |
| Shipments (`Shipment`, `shipment_status_history`) | Legacy courier flow: a shipment is created by an operator, statuses are free-form strings, `DELIVERY` role advances them by hand | No vendor-facing flow, no per-shipment state machine, no proof of delivery |
| Shipping zones (`shipping_zones`, `shipping_zone_rates` per vendor) | Vendor-configured flat rate per zone/state | Price depends on the vendor's own configuration; no parcel weight, no carrier quote, no ETA |
| Checkout (`createOrder`) | `shippingAddress` free-form JSON, shipping fee resolved by the legacy zone lookup, one order per vendor | No stored quote, nothing to validate a browser-supplied fee against, no delivery method choice |
| Vendor dashboard | `/vendor/fulfillment` managed warehouse stock only | Vendors had no accept/prepare/dispatch workflow and no deadline |
| Admin | Order and shipment lists; no carrier registry | No provider configuration, no encrypted credentials, no invoices, no reconciliation |
| Returns | `return_requests` existed without reverse logistics | No reverse shipment, no receipt/inspection, no settlement linkage |
| Notifications | Generic notification queue | No delivery-specific copy, no tracking link, no per-event deduplication |

The gaps that mattered most: **the customer could be shown a delivery price that no system
had calculated**, **a vendor could mark anything delivered**, and **nothing tied a delivery
event to a settlement**.

## 2. What the Delivery Service adds

### Data model (18 new tables, 17 enums)

`backend/prisma/schema.prisma`, migration `backend/prisma/migrations/20261029120000_delivery_service_engine/migration.sql`.

- `delivery_addresses` — customer address book (recipient, phone, line1/line2/landmark, city,
  state, postcode, country, notes, default flag, archive timestamp).
- `delivery_zones` + `delivery_pricing_rules` — destination coverage and the rate card
  (flat / weight-band / distance / parcel-size / per-vendor bases, min charge, subsidy,
  effective window, priority).
- `delivery_providers` — adapter key, declared capabilities, priority, encrypted credentials,
  encrypted webhook secret, `commercial_reference`, `is_enabled`, `is_sandbox`.
- `delivery_quotes` — the authoritative price: amount, provider amount, subsidy, COD fee,
  breakdown lines, ETA days, `is_estimate`, request hash, `expires_at`, `status`,
  `idempotency_key`, consumed order.
- `fulfilment_groups` — one per vendor per order (multi-vendor split), deadlines, item ids,
  quote id, delivery charge.
- `shipments`, `shipment_items`, `courier_assignments`, `shipment_status_history`,
  `tracking_events` — the delivery lifecycle *separate from* order and payment state.
- `delivery_exceptions`, `proof_of_delivery` (OTP hash, pickup code hash, signature, photo,
  evidence), `return_shipments`, `delivery_provider_billing`, `delivery_webhook_events`,
  `delivery_policy`, `delivery_audit_logs`, `pickup_locations`.

Every table is tenant-stamped and covered by the repository's FORCE-RLS pattern; the
delivery services read platform-owned configuration through
`withFreshTenantContext(deliveryPlatformContext(...))` so a tenant request can never read
another tenant's shipments.

### Pricing engine — `backend/src/services/delivery/pricing.ts`

Pure and unit-tested: rule matching (origin/destination state+city, method, service level,
parcel size, weight band, distance band, vendor, zone, priority, effective dates), volumetric
weight (`cm³ ÷ 5000`), parcel size classification (SMALL/MEDIUM/LARGE/OVERSIZE), COD fee,
platform minimum charge, free-delivery threshold, fixed/percent subsidy, and an itemised
breakdown that is stored on the quote and preserved on the order.

A destination with **no** applicable rule and **no** provider quote returns
`ok: false, reason: 'no_rate'` — never a zero or invented amount.

### Quote lifecycle — `backend/src/services/delivery/quote.service.ts`

`listDeliveryOptions` returns the methods a destination can actually be served with (live
provider quote first, configured rule second), each with an opaque `quoteRef`.
`validateQuoteForCheckout` re-derives the request hash from the *incoming order* and refuses
the order when the quote expired, was already consumed, belongs to another customer/vendor,
or when the browser's displayed fee differs from the stored amount. Consuming a quote is a
single guarded `updateMany`, so one quote can never pay for two orders.

### Vendor "Orders & Delivery" — `backend/src/services/delivery/fulfilment.service.ts`

Accept / reject (with reason), packed, ready-for-dispatch, dispatch with a mandatory handover
reference; SLA deadlines from platform policy; reminder + late-dispatch escalation sweep;
vendor performance (on-time rate, avg dispatch/delivery hours, shipping cost); strict
`vendor_id` isolation on every read and write. Vendors **cannot** mark a shipment delivered.

### Tracking — `backend/src/services/delivery/status.ts`, `tracking.service.ts`

One normalised vocabulary (`AWAITING_VENDOR_ACCEPTANCE` … `DELIVERED`, plus pickup and
exception paths), an explicit transition graph that refuses to skip the door (e.g.
`IN_TRANSIT → DELIVERED` is rejected; the parcel must go out for delivery first), provider
status mapping that only uses an operator-configured map, and a public tracking view built
only from recorded events. A coordinate is exposed only when the courier reported one within
the last 30 minutes; otherwise `map: null` and the page shows the verified timeline instead.

### Webhooks — `backend/src/services/delivery/webhook.service.ts`

Raw-body signature verification per adapter, a persisted event row per delivery
(`provider_id + event_ref`), replay detection that returns `DUPLICATE` without re-applying,
`IGNORED` for events the adapter could not parse, and every applied transition written
through the same state machine as manual updates (so a courier cannot rewrite `DELIVERED`).

### Delivery confirmation and settlement — `shipmentLifecycle.service.ts`, `settlement.service.ts`

Confirmation requires evidence: recipient OTP, pickup collection code, signature, or photo.
`markOrderDeliveredIfComplete` is the only path that moves escrow towards release, and it
requires **every** shipment on the order to be in a delivered status; the existing escrow
window (`escrow_release_after_delivery_days`) is reused — there is no second wallet and no
parallel payout system.

### Returns — `backend/src/services/delivery/returns.service.ts`

Eligibility from the published delivery-completed window and order state (never invented),
reason + evidence images, approval/rejection, pickup or drop-off, reverse tracking reference,
receipt, inspection outcome (accepted/rejected/damaged) and refund scheduling through the
existing refund service. A return cannot be completed before the parcel is received and
inspected.

### API surface

| Router | Mount | Audience |
| --- | --- | --- |
| `backend/src/routes/delivery.routes.ts` | `/api/v1/delivery` | public tracking + pickup points; customer quotes, address book, returns |
| `backend/src/routes/vendorDelivery.routes.ts` | `/api/v1/vendor/delivery` | vendor-only fulfilment, labels, waybills, exceptions |
| `backend/src/routes/adminDelivery.routes.ts` | `/api/v1/admin/delivery` | ADMIN read surfaces; SUPER_ADMIN for providers, credentials, policy, zones, rates, pickup creation |
| `backend/src/routes/deliveryWebhook.routes.ts` | `/api/v1/webhooks/delivery` | carrier callbacks (signature-verified, no session) |

### Customer and staff surfaces

- `frontend/src/app/checkout/page.tsx` — address book, per-vendor delivery method selection
  with the server's fee and ETA, delivery instructions, fee lines in the summary. Checkout is
  **blocked** until every vendor group has a stored quote; nothing is estimated in the browser.
- `frontend/src/app/track/[trackingNumber]/page.tsx` — public tracking: verified timeline,
  ETA only when known, pickup details, proof-of-delivery summary, and an explicit statement
  when no reliable location exists.
- `frontend/src/app/track-order/page.tsx` — entry point that resolves a tracking number or
  carrier waybill onto the tracking page.
- `frontend/src/app/vendor/delivery/page.tsx` — vendor Orders & Delivery: counts, SLA
  deadlines, accept/reject, packed, ready, record handover, label/waybill, customer tracking
  link, performance tiles.
- `frontend/src/app/admin/delivery/page.tsx` — delivery control centre: dashboard,
  shipments/exceptions, provider registry with credential mask + enable/disable, platform
  policy, pickup network with verification, provider invoices, audit trail, sweep triggers.

### Configuration gates (deliberate, not bugs)

- Enabling a provider requires a recorded `commercial_reference` and (except for the manual
  adapter) credentials; a sandbox provider cannot be enabled in production.
- Enabling `pickupPointsEnabled` is refused until at least one pickup point is verified and
  active; enabling `warehouseFulfilmentEnabled` is refused until an active warehouse exists.
- Pickup points are invisible to customers until verified.

## 3. Evidence

| Check | Command | Result |
| --- | --- | --- |
| Pure engine contract (27 assertions: pricing, statuses, timeline, credentials, adapters, webhooks) | `npm --prefix backend run test -- tests/deliveryEngine.test.ts` | pass |
| End-to-end DB workflow under FORCE RLS (18 scenarios: config → quote → checkout → fulfil → dispatch → webhook → confirm → return → pickup → reporting) | `npm --prefix backend run test -- tests/deliveryWorkflow.db.test.ts` | pass (18/18) |
| Delivery copy contract — no invented ETA, escaped tracking link, server error surfaced (9 assertions) | `npm --prefix frontend run test -- tests/lib/delivery.test.ts` | pass (9/9) |
| Frontend production build incl. every new delivery page | `npm --prefix frontend run build` | pass (308 static pages) |
| Migration applied to a real PostgreSQL instance | `npm --prefix backend run db:migrate:baseline` | applies cleanly (additive) |
| Frontend type safety | `npm --prefix frontend run typecheck` | pass |
| Backend type safety | `npm --prefix backend run typecheck` on a host with ≥ 4 GiB headroom (the pinned 5.x compiler OOMs on this sandbox; the TS 7 native compiler reports the same `src` tree clean — see `docs/delivery/verification-report.md` §2.1) | clean under `tsgo`, 5.x not runnable here |
| Lint | `npm --prefix backend run lint`, `npm --prefix frontend run lint` | pass |

What is **not** evidenced, and must not be claimed: a real carrier sandbox round trip, a live
shipment, carrier invoice reconciliation against real bills, SMS/email delivery of the
notification copy, and production load behaviour. Those are the conditions tracked in
`docs/ops/production-status.json` and described in `docs/delivery/provider-integration.md`.
