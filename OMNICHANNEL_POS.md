# WMPC Omnichannel POS & Supermarket Integration

**Status:** Implemented (2026-10-31) — branch `arena/93b541b9-wmpc`
**Module prefix:** `retail` (POS & Omnichannel Retail Management)

One product catalogue. One authoritative inventory system. One connected order and
sales platform. Multiple physical and online sales channels.

---

## PART 1 — EXISTING ARCHITECTURE FINDINGS (Phase 1 inspection)

The WMPC repository is a large monorepo:

| Area | Location | Notes |
|---|---|---|
| Backend API | `backend/` (Express + TypeScript) | ~229 route modules, ~331 services, ~442 test files |
| Database | PostgreSQL via Prisma | ~837 models, 19k-line `schema.prisma`, RLS via `SET LOCAL` GUCs |
| Frontend | `frontend/` (Next.js App Router) | `app/vendor/*`, `app/admin/*`, marketplace pages |
| Realtime | Socket.IO + durable outbox | `socket/realtimeOutbox.ts`, `services/realtimeEvent.service.ts` |
| Jobs | `backend/src/jobs/`, BullMQ `queue/` | escrow release, payouts, fraud scan, sweeps |
| Auth | JWT access/refresh, `authenticate` + `requireRoles` RBAC | platform roles: SUPER_ADMIN, ADMIN, CONTROL_ADMIN, VENDOR, CUSTOMER, DELIVERY |
| Tenancy | `withTenantContext` / `withTenantId` + RLS | tenant stamp on every table |

### Existing functionality that was REUSED (not duplicated)

1. **Product management** — `products` (Product) with SKU, sale/cost price, tax class,
   variants (`product_variations`), `ProductMedia`, price history, pricing/discount rules.
2. **Categories** — `ProductCategory` + attribute definitions.
3. **Vendors** — `User` role VENDOR + `VendorProfile`, `VendorStoreSetting`,
   `VendorCommerceConfig`, `VendorDefaultLocation`.
4. **Customers / auth** — `User`, JWT sessions, RBAC middleware, tenant isolation.
5. **Cart & checkout** — `CartSession`, `order.service.createOrder` (server pricing,
   oversell guard, idempotency_key).
6. **Orders** — `Order` / `OrderItem` / `OrderStatusHistory` (order_number, payment refs).
7. **Payments** — `PaymentTransaction`, wallet + gateway settlement
   (`paymentGateway.service.ts`), payment intent engine; stock is decremented **inside
   the payment transaction** (`decrementOrderStock`, guarded conditional update).
8. **Inventory (central)** — `ProductInventory` (quantity/reserved/available/damaged),
   `ProductInventoryTransaction` ledger; `product.stock` is the marketplace-wide guard.
9. **Warehouses** — `Warehouse`, `WarehouseItem` (per-warehouse qty), `PickList`,
   `WarehouseTransfer`, bins, staff.
10. **Suppliers / PO (B2B)** — `Supplier`, `SupplierContract`, B2B `PurchaseOrder`
    (requires a B2BAccount — not vendor-owned supermarket restocking).
11. **Returns / refunds** — `ReturnRequest`/`ReturnItem`/`ReturnInspection` (order-based),
    `Refund` (linked to orders).
12. **Omnichannel channels** — `OmnichannelChannel`, `ChannelInventorySync`,
    `ChannelOrder` (channel catalog incl. `pos` type) — channel abstraction exists but
    **no physical store/branch/terminal model and no location-level stock**.
13. **Edge / offline** — `EdgeDevice`, `EdgeCache`, `OfflineQueue`, `SyncConflict`
    (generic device queue + conflict log; POS-specific sale flow did not exist).
14. **Pickup** — `PickupLocation` (delivery-provider network), `Shipment`,
    fulfilment groups.
15. **Realtime** — durable event outbox, `appendRealtimeEvent` in the same DB tx as
    business writes, Socket.IO rooms per user/role/tenant.
16. **Barcode** — `ProductBarcode` (EAN-13/EAN-8/UPC-A/UPC-E/GTIN-14/Code128/QR),
    barcode search migration `20261025090000_product_barcode_search`.

### Gaps that needed building (this work)

| # | Gap | Impact |
|---|---|---|
| 1 | **No location-level inventory** — stock is vendor-global (`products.stock` / one `ProductInventory` row). Warehouses have per-warehouse qty but stores/branches do not exist. | Cannot run multiple supermarkets with independent stock; online cannot know which branch fulfils. |
| 2 | **No store / branch model** | Vendors cannot register physical supermarkets. |
| 3 | **No POS terminal registry, cashier profiles, shifts, cash ledger** | No real checkout-floor operation; EdgeDevice is a generic stub without vendor/store binding. |
| 4 | **No POS transaction engine** (receipts, split payments, offline queue semantics, idempotent sync) | Physical sales would bypass the marketplace ledger. |
| 5 | **No online↔physical inventory bridge** — `decrementOrderStock` only touches `products.stock`; `ChannelInventorySync` is a stub. | Physical sales would not update online availability and vice versa. |
| 6 | **No vendor-owned supplier/PO/receiving flow** for supermarket restocking (existing PO is B2B-account scoped). | No goods-received → inventory path for stores. |
| 7 | **No branch transfers, POS returns, cashier permissions, retail analytics, POS UI, admin POS console, demo supermarket seed.** | Remaining Phase 3–20 scope. |

### New database models (logical → physical naming, all ADDITIVE)

`retail_stores`, `retail_branches`, `pos_terminals`, `cashier_profiles`, `pos_shifts`,
`location_inventory`, `location_inventory_movements`, `stock_reservations`,
`pos_transactions`, `pos_transaction_items`, `pos_payments`, `pos_cash_movements`,
`retail_suppliers`, `retail_purchase_orders`, `retail_purchase_order_items`,
`stock_transfers`, `stock_transfer_items`, `retail_returns`, `retail_return_items`,
`retail_refunds`, `hardware_integrations`.

Also: `RoleName` enum gains `CASHIER` (additive `ALTER TYPE … ADD VALUE`).

### Key integration seams (reuse points)

- `order.service.createOrder` → retail stock **reservation** at the fulfilment branch.
- `decrementOrderStock` / `restockOrder` (payment + cancel + refund paths) → retail
  location deduction / restock, conditional on the vendor having retail locations.
- `appendRealtimeEvent` → `inventory.stock_*`, `pos.transaction_completed`,
  `order.payment_confirmed`, `store.status_changed` events.
- `OfflineQueue` semantics mirrored by `pos_transactions.idempotency_key`
  (offline + sync = same unique-key claim).
- `ProductBarcode` / `products.sku` / `product_variations.barcode` for POS lookup.

---

## PART 2 — DESIGN

### One central product identity

Products stay in `products` (one row per product, `WMPC-PROD-########` public code).
POS and online both resolve SKUs/barcodes to the same `product_id`. No per-channel
product copies.

### Location inventory — the authoritative omnichannel layer

- Every **branch** (and optionally warehouse-backed stock) is a *stock location*.
- `location_inventory(branch_id, product_id)` — `on_hand`, `reserved`, `damaged`,
  `incoming` — is authoritative per location.
- `products.stock` stays the **aggregate marketplace guard** (existing checkout oversell
  logic untouched): the retail engine keeps it equal to the vendor's summed available
  location stock whenever a vendor operates retail locations.
- `product_inventory` / `product_inventory_transactions` remain in sync (existing
  Session-14 engine), and every location change also writes
  `location_inventory_movements` (quantity before/after, type, reference, actor, audit).

### Sale flows

**Physical POS sale** (single DB transaction):
terminal+cashier auth → price resolution (store/online-aware) → guarded per-branch
deduct (`on_hand >= qty`) → aggregate `products.stock` guarded deduct → transaction +
items + payments row → movement ledger → realtime `pos.transaction_completed` +
`inventory.stock_changed`.

**Online sale** — existing checkout; when the vendor has retail locations:
order creation **reserves** at the online-fulfilment branch (conditional update →
409 on oversell); payment success (`decrementOrderStock`) **commits** the reservation
and deducts branch + aggregate; payment failure / cancel / refund-restock
**releases** or **restocks** symmetrically. Cart additions never deduct stock.

**Simultaneous last-unit** (Test 3): both channels use conditional
`UPDATE … WHERE quantity >= $qty` inside their money-moving transaction — the loser
gets 409 and rolls back.

### Offline POS

- Terminal caches catalogue (`EdgeCache`-style pull into the POS web app).
- Offline cash sales get a client UUID idempotency key + `OFFLINE_PENDING` status.
- On reconnect: `POST /pos/sync` replays queued sales; the unique idempotency key makes
  replay a no-op returning the original transaction. Conflicts (branch oversold while
  offline) land in `NEEDS_REVIEW` + `SyncConflict`-style audit, never silently dropped.
- Offline card/bank payments are recorded as `PENDING` and never marked confirmed
  without a server-side confirmation call.

### Permissions

- Super Admin / Admin: platform POS console (all vendors), terminal suspension.
- Vendor owner: full retail module for their own stores only (tenant-scoped).
- Cashier (`RoleName.CASHIER` + `CashierProfile.permission_level`):
  `CASHIER` (sell, view own history), `SUPERVISOR` (+ refunds, voids),
  `MANAGER` (+ adjustments, transfers, approvals, shift variances).
- Cashiers cannot reach vendor/admin financial routes (RBAC + service-level checks).

---

## PART 3 — IMPLEMENTATION SEQUENCE (delivered)

1. **Migration** `20261031150000_omnichannel_pos_retail` — additive tables + CASHIER role.
2. **Central engine** `retailInventory.service.ts` — pure helpers (unit-tested) +
   transactional reserve/commit/release/deduct/restock/receive/transfer with ledger
   + aggregate sync + realtime events.
3. **Stores module** — stores, branches, terminals (registration + token revocation),
   cashiers, shifts, cash movements.
4. **POS engine** — checkout (idempotent), split payments, receipts, refunds/returns,
   offline queue replay.
5. **Suppliers & purchasing** — suppliers, purchase orders, goods-received (partial
   deliveries + discrepancies), supplier return.
6. **Transfers** — branch↔branch with approval + dispatch/receive states.
7. **Online integration hooks** — reservation in `createOrder`; commit in
   `decrementOrderStock`; release/restock in `restockOrder` (all payment paths).
8. **Analytics** — unified channel sales, by-branch/terminal/cashier/product,
   refunds, taxes, payment mix, stock valuation (cost-based profit only).
9. **Admin console APIs** — platform POS oversight + terminal suspension.
10. **Frontend** — `/pos` terminal app (+ hardware test page), `/vendor/retail/*`
    (overview, stores, terminals, cashiers, inventory, suppliers, POs, transfers,
    transactions, returns), `/admin/retail` console.
11. **Demo seed** — `scripts/seed-omnichannel-demo.ts` (explicit `is_demo` +
    `demo_batch_id`, simulated payments only, purge endpoint for Super Admin).
12. **Tests** — inventory engine, POS pricing/payments/permissions, reservation
    lifecycle, offline idempotency (vitest, pure-logic + schema level).

---

## PART 4 — DEPENDENCIES & RISKS

- **Risk: double-deduction** between `products.stock` and `location_inventory`.
  Mitigation: retail deduction happens once per sale path; aggregate sync uses the same
  guarded pattern as `decrementOrderStock`; tests cover both directions.
- **Risk: breaking existing marketplace checkout.** Retail hooks are conditional
  (no retail locations → pure no-op) and wrapped so legacy vendors are untouched.
- **Risk: offline oversell.** Offline mode is cash-eligible only by default, bounded by
  a per-terminal offline credit limit; conflicts go to NEEDS_REVIEW.
- **Hardware:** browser-first interfaces (Keyboard-wedge scanners, ESC/POS over
  network/WebUSB where available, `window.print` thermal layouts). A documented local
  bridge seam (`hardware_integrations` + test page) replaces brand-specific claims.
- **Payments:** demo uses simulated confirmation only; live capture stays behind the
  existing verified gateway integrations.

---

## PART 5 — API SURFACE (mounted under `/api/v1`)

| Prefix | Audience | Purpose |
|---|---|---|
| `/retail` | VENDOR / CASHIER / SUPER_ADMIN | stores, branches, terminals, cashiers, inventory, suppliers, POs, transfers, reporting, demo |
| `/pos` | CASHIER / VENDOR / terminal | lookup, checkout, transactions, shifts, cash, refunds, offline sync, hardware status |
| `/admin/retail` | SUPER_ADMIN / ADMIN | platform console |

(Full endpoint list: see `docs/omnichannel-pos/API.md`.)

---

## PART 6 — DELIVERABLE CHECKLIST

See `docs/omnichannel-pos/` (all delivered 2026-10-31):

- `hardware-compatibility.md` — printers, drawers, scanners, terminals
- `terminal-registration.md` — till registration, offline limits, activation
- `connecting-a-supermarket.md` — store/branches/catalogue/stock/cashiers go-live
- `offline-sync.md` — offline queue, idempotent sync, voids, stale holds
- `security.md` — RBAC, cashier capabilities, RLS tenancy, data handling
- `test-results.md` — the 12 live-database acceptance scenarios + latest runs
- `known-limitations.md` — explicit scope boundaries

All 7 acceptance documents are covered (branches, cashiers, barcode import and
the online inventory connect are addressed inside
`connecting-a-supermarket.md`; permissions details inside `security.md`).
