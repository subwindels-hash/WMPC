# Omnichannel POS & Retail — API Surface

All endpoints are mounted under `/api/v1` (see `backend/src/routes/index.ts`).
Roles shown are the router-level gate (`requireRoles`); finer scoping (cashier
capabilities, vendor tenancy) is enforced in the services. `admin/retail`
endpoints are additionally wrapped in a SUPER_ADMIN/ADMIN-capable tenant
context.

## `/retail` — vendor & platform configuration (backend/src/routes/retail.routes.ts)

| Method | Path | Roles |
|---|---|---|
| POST | `/retail/stores` | VENDOR, SUPER_ADMIN |
| GET | `/retail/stores` | VENDOR, SUPER_ADMIN, ADMIN |
| PUT | `/retail/stores/:id` | VENDOR, SUPER_ADMIN |
| POST | `/retail/branches` | VENDOR, SUPER_ADMIN |
| GET | `/retail/branches` | VENDOR, SUPER_ADMIN, ADMIN |
| PUT | `/retail/branches/:id` | VENDOR, SUPER_ADMIN |
| POST | `/retail/terminals` | VENDOR, SUPER_ADMIN |
| GET | `/retail/terminals` | VENDOR, SUPER_ADMIN, ADMIN |
| PATCH | `/retail/terminals/:id/status` | VENDOR, SUPER_ADMIN |
| POST | `/retail/cashiers` | VENDOR, SUPER_ADMIN |
| GET | `/retail/cashiers` | VENDOR, SUPER_ADMIN, ADMIN |
| PATCH | `/retail/cashiers/:id/status` | VENDOR, SUPER_ADMIN |
| PUT | `/retail/inventory/stock` | VENDOR, SUPER_ADMIN |
| GET | `/retail/inventory` | VENDOR, SUPER_ADMIN, ADMIN, CASHIER |
| GET | `/retail/inventory/movements` | VENDOR, SUPER_ADMIN, ADMIN |
| GET | `/retail/inventory/availability` | VENDOR, SUPER_ADMIN, ADMIN, CASHIER |
| POST | `/retail/suppliers` | VENDOR, SUPER_ADMIN |
| GET | `/retail/suppliers` | VENDOR, SUPER_ADMIN, ADMIN |
| PUT | `/retail/suppliers/:id` | VENDOR, SUPER_ADMIN |
| POST | `/retail/purchase-orders` | VENDOR, SUPER_ADMIN |
| GET | `/retail/purchase-orders` | VENDOR, SUPER_ADMIN, ADMIN |
| POST | `/retail/purchase-orders/:id/advance` | VENDOR, SUPER_ADMIN |
| POST | `/retail/purchase-orders/:id/receive` | VENDOR, SUPER_ADMIN |
| GET | `/retail/goods-receipts` | VENDOR, SUPER_ADMIN, ADMIN |
| POST | `/retail/supplier-returns` | VENDOR, SUPER_ADMIN |
| POST | `/retail/transfers` | VENDOR, SUPER_ADMIN |
| GET | `/retail/transfers` | VENDOR, SUPER_ADMIN, ADMIN |
| POST | `/retail/transfers/:id/advance` | VENDOR, SUPER_ADMIN |
| GET | `/retail/transactions` | VENDOR, SUPER_ADMIN, ADMIN |
| GET | `/retail/returns` | VENDOR, SUPER_ADMIN, ADMIN |
| GET | `/retail/reports/sales` | VENDOR, SUPER_ADMIN, ADMIN |
| GET | `/retail/reports/products` | VENDOR, SUPER_ADMIN, ADMIN |
| GET | `/retail/reports/valuation` | VENDOR, SUPER_ADMIN, ADMIN |
| GET | `/retail/reports/discrepancies` | VENDOR, SUPER_ADMIN, ADMIN |
| GET | `/retail/shifts` | VENDOR, SUPER_ADMIN, ADMIN |
| POST | `/retail/demo/seed` | VENDOR |
| GET | `/retail/pos-session` | CASHIER, VENDOR, SUPER_ADMIN |

## `/pos` — till runtime (backend/src/routes/pos.routes.ts)

| Method | Path | Roles |
|---|---|---|
| GET | `/pos/ping` | CASHIER, VENDOR, SUPER_ADMIN, ADMIN |
| GET | `/pos/me` | CASHIER, VENDOR, SUPER_ADMIN |
| GET | `/pos/lookup` | CASHIER, VENDOR, SUPER_ADMIN |
| GET | `/pos/availability` | CASHIER, VENDOR, SUPER_ADMIN |
| POST | `/pos/checkout` | CASHIER, VENDOR, SUPER_ADMIN |
| POST | `/pos/sync` | CASHIER, VENDOR, SUPER_ADMIN |
| POST | `/pos/transactions/:id/cancel` | CASHIER, VENDOR, SUPER_ADMIN |
| POST | `/pos/shifts/open` | CASHIER, VENDOR, SUPER_ADMIN |
| POST | `/pos/shifts/close` | CASHIER, VENDOR, SUPER_ADMIN |
| GET | `/pos/shifts` | CASHIER, VENDOR, SUPER_ADMIN |
| POST | `/pos/cash-movements` | CASHIER, VENDOR, SUPER_ADMIN |
| GET | `/pos/transactions` | CASHIER, VENDOR, SUPER_ADMIN |
| POST | `/pos/returns` | CASHIER, VENDOR, SUPER_ADMIN |
| POST | `/pos/returns/:id/approve` | CASHIER, VENDOR, SUPER_ADMIN |
| POST | `/pos/returns/:id/inspect` | CASHIER, VENDOR, SUPER_ADMIN |
| POST | `/pos/returns/:id/refund` | CASHIER, VENDOR, SUPER_ADMIN |
| GET | `/pos/receipts` | CASHIER, VENDOR, SUPER_ADMIN |
| GET | `/pos/hardware/kinds` | CASHIER, VENDOR, SUPER_ADMIN |
| GET | `/pos/hardware/:kind/guidance` | CASHIER, VENDOR, SUPER_ADMIN |
| POST | `/pos/hardware/test` | CASHIER, VENDOR, SUPER_ADMIN |
| GET | `/pos/hardware` | CASHIER, VENDOR, SUPER_ADMIN |
| POST | `/pos/heartbeat` | CASHIER, VENDOR, SUPER_ADMIN |

Notes:

- `POST /pos/checkout` accepts `offline: true` (cash/wallet only, payments stay
  `PENDING`, per-terminal credit limit, `clientTxnId` idempotency).
- `POST /pos/sync` replays the terminal's offline queue idempotently; the same
  `clientTxnId` always maps to the original transaction.
- `/pos/lookup` covers product search and barcode resolution used by the
  hardware scan flow.

## `/admin/retail` — platform console (backend/src/routes/adminRetail.routes.ts)

All endpoints run under a SUPER_ADMIN/ADMIN-capable tenant context
(`retailAdminContext()`); the purge endpoint additionally requires the
SUPER_ADMIN platform role at the router.

| Method | Path | Purpose |
|---|---|---|
| GET | `/admin/retail/overview` | cross-vendor retail overview |
| GET | `/admin/retail/terminals` | every terminal, platform-wide |
| POST | `/admin/retail/terminals/:id/status` | suspend/restore a terminal |
| GET | `/admin/retail/transactions` | cross-vendor POS transactions |
| GET | `/admin/retail/refunds` | refund review |
| GET | `/admin/retail/audit-movements` | platform stock-ledger audit |
| POST | `/admin/retail/reconcile` | run inventory reconciliation |
| GET | `/admin/retail/demo-batches` | list demo dataset batches |
| POST | `/admin/retail/demo/purge` | delete a demo batch (SUPER_ADMIN) |

## Realtime

Business transactions append `RealtimeEvent` rows with tenant/vendor audiences
in the same database transaction; consumers receive only events for their
audience. There is no separate unauthenticated event endpoint.

## Conventions

- Errors: `{ statusCode, code, message }` via `createError` and the shared
  error handler middleware.
- Idempotency: POS checkout keys are `offlineIdempotencyKey(terminalId,
  clientTxnId)` for offline sales and `onlineIdempotencyKey(terminalId,
  clientTxnId)` otherwise.
- Stock writes are always ledger movements (`location_inventory_movements`);
  no endpoint silently overwrites `on_hand`, `reserved` or `damaged`.
