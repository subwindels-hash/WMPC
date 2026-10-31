# Known Limitations

Honest list of what the Omnichannel POS does **not** do yet, and where its
current boundaries are. Nothing here is hidden behind a screenshot; each item is
either a deliberate scope decision or a known gap.

## Payments

- **No live payment provider is activated.** Card/online tenders are represented
  as provider references only after verification; the platform will not mark a
  payment confirmed without it. Enabling a real PSP is an operational step
  requiring explicit approval.
- **Offline card payments are impossible by design.** Only cash and wallet
  tenders may be queued offline; there is no "trust me, charge later" card path.

## Hardware

- No native OEM printer/scanner/cash-drawer drivers. ESC/POS output and the
  browser print stack are the integration points (see
  `hardware-compatibility.md`). Customer-facing pole displays are not driven by
  WMPC yet.
- Weighing scales, PIN pads and age-verification peripherals are out of scope.

## Inventory & fulfilment

- `product.stock` is a derived Σ of available across the vendor's branches. It is
  repaired by `reconcileRetailInventory()` from the ledger; a direct manual
  overwrite of the aggregate is not supported (by design — the ledger is
  authoritative).
- A hard-fail oversell policy means `createOrder` refuses the whole order when
  no single branch (or valid split) can cover it. There is no partial-accept or
  back-order queue in this release.
- Stock transfers, receiving and multi-branch splits are implemented, but
  inter-vendor transfers and drop-ship are not.
- Reservation expiry is enforced lazily by reconciliation, not by a background
  scheduler; a stale hold is released the next time reconcile runs.

## Offline POS

- The offline queue is per-terminal and bounded by `offline_credit_limit`; the
  till stops taking offline sales at the limit rather than risking unbounded
  drawer exposure.
- `needsReview` items require a human; there is no automatic dispute resolution
  for tender/limit mismatches discovered at sync time.
- Offline voids are limited to the cashier's own `OFFLINE_PENDING` sales;
  anything already synced is corrected via returns/refunds, not a till void.

## Returns & refunds

- Restock policy is binary (resalable → shelf, else damaged). There is no
  supplier-return-from-customer routing, no refurbishment grade, and no
  automatic restocking to a different branch than the one that sold.
- Refunds return to the original tender class where the platform supports it;
  partial/percentage refunds across mixed tenders follow the existing wallet
  logic and are not a full split-tender refund engine.

## Catalogue & pricing

- One catalogue serves both channels; per-channel price differentiation,
  regional pricing and time-of-day pricing are not modelled.
- Promotions are unified but basic; there is no coupon engine, bundle pricing,
  or loyalty-points accrual in this layer.

## Reporting & realtime

- Cross-channel analytics cover sales, stock, shifts and returns at
  store/branch/product grain. There is no demand forecasting, automatic
  reorder-point engine, or financial GL export.
- Realtime updates are transactional events on the existing channel; there is
  no offline push-notification replay for a till that was disconnected.

## Operations

- No multi-currency POS pricing in one till session (amounts are stored minor
  units in the platform currency).
- No fiscal-jurisdiction receipt numbering (e.g. tax-authority certified
  invoices) — receipts carry WMPC references only.
- The demo seed is a single coherent dataset per batch; there is no seeded
  multi-tenant "many vendors" fixture beyond what the seed creates.

## Testing boundary

- The 12 acceptance scenarios run against a real database and backend, but they
  exercise one representative tenant/store shape. They are not a substitute for
  a load test, a failover drill, or a payment-provider sandbox certification.
- The backend's full `tsc` build needs >3.5 GiB for the generated Prisma type
  graph and cannot run inside this development sandbox (the compiler is
  OOM-killed; identically at the base commit). CI/deployment hosts with a
  normal memory budget should run `npm run build` as part of the pipeline; in
  this workspace the module was verified by execution (vitest + tsx import
  sweep + ESLint 0 errors) instead.
