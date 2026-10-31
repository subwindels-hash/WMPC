# Retail Security & Access Control

The POS/Omnichannel layer reuses the platform's existing security model; it does
not add a parallel one. This page is the retail-specific summary.

## Authentication

Unchanged platform auth (existing user login/session and API bearer tokens). No
separate POS credentials, no hardcoded secrets, no API keys in the frontend.

## Role model

- **Platform roles** gate the retail API surfaces at the router
  (`requireRoles(...)`): vendor-manager and super-admin capabilities for
  configuration, suppliers, transfers, reporting and reconciliation.
- **CASHIER** is a platform role created idempotently (`ensureCashierRole`) for
  till staff. Cashier *permissions within* the till are a capability matrix
  (`cashierCan(...)`) — coarse platform roles are never used to represent
  cashier levels.
- A **CashierProfile** binds a user to one branch and holds the concrete
  capabilities (sell, discount, void-own, approve-return, …). Missing profile ⇒
  no POS actions.

## Capability enforcement

All POS mutations resolve the acting user's profile + capabilities server-side.
Examples:

- A cashier can void only their own `OFFLINE_PENDING` sale; voiding another
  cashier's or a completed sale is refused (404/409).
- Refund/return approval and inspection (resalable vs damaged) are separate
  capabilities from selling.
- Vendors can only read/write records whose `store`/`branch` chain resolves to
  their own vendor id; cross-vendor reads are filtered out by the service
  layer, not just by the UI.

Cashiers cannot reach vendor settings, financial configuration, other vendors'
data, or edit history.

## Tenancy & row-level security

Retail tables carry `tenant_id` and sit under the platform's FORCE-RLS
enforcement. Services run inside `withTenantContext(...)`; vendor-scoped retail
services additionally bind the vendor's tenant
(`retailUserContext(await resolveRetailUserTenant(vendorId))`). Cross-tenant
rows are invisible at the database, not merely hidden by application filters.

Reconciliation (`reconcileRetailInventory`) runs as a system context and stamps
expiry ledger movements with the reservation's own tenant, so releases remain
readable by the owning tenant (fixed and covered by scenario 12).

## Data handling

- **No raw card details** are stored or transmitted by WMPC POS; card tenders
  are represented only as provider references after verification. Offline mode
  refuses card tenders entirely (see `offline-sync.md`).
- **No fake confirmations**: a payment is only marked confirmed after provider
  verification, or after a legitimate offline cash/wallet reconciliation.
- **Customer/vendor privacy**: cashier endpoints return only what the till
  needs; private vendor and customer records are not exposed on POS surfaces.
- **Auditability**: every stock change is a ledger movement with before/after,
  actor, reason and audit reference; voids/returns are audited workflows, not
  silent edits. Corrections require their own actor and reason.

## Realtime events

Transactional realtime events are appended in the same DB transaction as the
business change and carry an audience (tenant and/or vendor). Consumers only
receive events for their audience; the event stream is not a side channel that
bypasses the read filters above.

## Demo data

Demo datasets created by `seed-omnichannel-demo` are explicitly flagged
(`is_demo`, `demo_batch_id`), use simulated payments only, and can be purged as
a unit by Super Admin. Demo rows are never mixed into live reconciliation or
settlement paths as if they were real.
