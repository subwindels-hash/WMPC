# Connecting a Supermarket

This is the onboarding path for a multi-branch supermarket going live on WMPC
Omnichannel POS. Every step is an API/dashboard action against the existing
platform — no separate POS install.

## 0. Prerequisites

- A vendor account on WMPC (vendor role).
- At least one store, its branches, staff users with CASHIER profiles.
- Products in the shared catalogue (single catalogue, single source of truth).

## 1. Create the store

```
POST /api/v1/retail/stores
{ "store_name": "Main Supermarket", "address": "…", "pos_enabled": true }
```

The store is the legal/branding unit. `pos_enabled` gates POS features for the
whole chain; `online_fulfilment` (on branches) gates online pickup/delivery.

## 2. Add branches

```
POST /api/v1/retail/branches
{ "store_id": 1, "branch_name": "Branch A", "address": "…",
  "pos_enabled": true, "online_fulfilment": true }
```

Each branch is an inventory location. Stock is per-branch
(`location_inventory`: `on_hand`, `reserved`, `damaged`); the product's
`stock` field is a derived Σ of available across that vendor's branches and is
never edited by hand — `reconcileRetailInventory()` repairs drift from the
ledger.

## 3. Load the catalogue once

Create products once in the vendor catalogue (`POST /api/v1/vendors/products`).
They appear for POS lookup and for the online store simultaneously — one
catalogue, both channels. Assign barcodes where you have them
(`barcode`, `barcode_format`); the POS resolves scans via
`GET /pos/products/barcode`.

## 4. Seed opening stock per branch

```
POST /api/v1/retail/inventory/receive
{ "branch_id": 1, "product_id": N, "quantity": Q, "reason": "opening stock" }
```

Receiving always writes a ledger movement (`PURCHASE_RECEIVED` /
`ADJUSTMENT`) with before/after quantities, actor and reason. Direct overwrites
of `on_hand` are not exposed.

## 5. Register terminals

One per till (see `terminal-registration.md`). Give each an
`offline_credit_limit` matching the cash you are willing to hold offline.

## 6. Create cashier accounts

Cashiers are ordinary platform users with the `CASHIER` role (created through
`ensureCashierRole`), further constrained by a `CashierProfile` bound to a
branch and a capability list (`cashierCan(...)` matrix in
`retailPos.service.ts`). They cannot reach vendor settings, financial config, or
history edits.

## 7. Go online for both channels

- **Physical**: open `/pos` on each till, pick the terminal, start a shift, sell.
- **Online**: the same catalogue/inventory serves the marketplace; online orders
  reserve branch stock at checkout and convert to a sale on payment confirmation
  (see `docs/modules/OMNICHANNEL_POS.md`).

## 8. Multi-branch fulfilment

For pickup/delivery, enable `online_fulfilment` on the branches that serve it.
`createOrder` hard-fails (never oversells) when no single branch has enough
available, or when a reservation cannot be placed; the buyer is told the order
was not created rather than being promised phantom stock.

## 9. Reconciliation & reports

- `POST /api/v1/admin/retail/reconcile-inventory` (admin) expires stale holds
  and repairs aggregate drift from the ledger.
- Vendor dashboards under **Vendor → Retail** cover suppliers, POs, transfers,
  returns, shifts, cash and cross-channel reporting.

## Demo mode

A supermarket can be seeded for evaluation with
`npm run db:seed:omnichannel` (backend). The seed is explicit, flagged
(`is_demo`, `demo_batch_id`) and removable as a unit with
`--purge --batch <id>`. Never point demo data at production.
