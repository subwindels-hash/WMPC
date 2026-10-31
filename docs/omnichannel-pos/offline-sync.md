# Offline POS Queueing & Sync

The till keeps selling when the network drops. Nothing about that path is
allowed to fake a payment, oversell stock, or create duplicate sales on the way
back up. This document is the contract the code enforces (verified by
`backend/tests/retailOmnichannelDb.test.ts`, scenarios 7 and 12).

## What may go offline

Only **cash** and **wallet** tenders are permitted on an offline sale. A card or
other provider-verified tender cannot be started offline, because WMPC will not
represent a card payment as confirmed without provider verification. Payments
attached to an offline sale are stored as `PENDING` and are only confirmed after
a successful online reconciliation — never before.

Each terminal also carries an `offline_credit_limit`: the total value of that
till's still-unsynced `OFFLINE_PENDING` sales may not exceed it. This bounds the
cash exposure of an unconnected store. `is_offline_enabled` can disable offline
selling entirely for a till.

## The offline sale

`POST /api/v1/pos/checkout` with `offline: true`:

- Requires the terminal to be `OFFLINE_ENABLED`.
- Validates tender type and the per-terminal credit limit.
- Decrements branch `on_hand` **immediately** (the goods have physically left
  the shelf) and writes a `POS_SALE` ledger movement with before/after
  quantities, actor, reason and audit ref.
- Stores the sale as `OFFLINE_PENDING` and captures the caller-supplied
  `clientTxnId`.
- Records payments as `PENDING`, not confirmed.

While offline, availability checks use the already-decremented `on_hand`, so an
unconnected till cannot oversell the shelf it is standing on.

## Idempotent sync

`POST /api/v1/pos/sync` replays the terminal's queue. For each transaction:

- The server derives the idempotency key from
  `offlineIdempotencyKey(terminalId, clientTxnId)`.
- If that key already exists, the **original** transaction is returned and
  nothing is deducted again — re-submitting the same `clientTxnId`, even many
  times or from a retried request, can never double-sell.
- Otherwise the transaction is converted to `COMPLETED`, its `PENDING` cash
  payments are confirmed against the drawer, and the sync result lists it as
  synced.

A second, identical sync reports the transaction as already synced
(`synced` empty of it, `needsReview` empty of it) with the shelf still deducted
exactly once.

Transactions the server cannot safely auto-reconcile (tender mismatch, limit
breach, missing terminal, ambiguous state) are surfaced in `needsReview` for a
manager rather than being silently forced through.

## Voids

Only `OFFLINE_PENDING` sales can be voided, and only by the cashier who created
them or a manager (capability-gated). Voiding restores the stock through a
compensating ledger movement. A completed sale is never un-done at the till; it
is corrected through the audited returns/refunds workflow.

## Stale holds

An offline-online order reservation that expires before payment is released by
`reconcileRetailInventory()`, which writes a `RESERVATION_RELEASE` movement
tenant-stamped to the reservation, so the freed stock is visible to the owning
tenant's availability reads.

## Realtime and audit

Every sync, sale, void and release appends a transactional realtime event and a
ledger row inside the same database transaction. There is no client-side
"optimistic" stock mutation presented as final: what the shelf shows offline is
a local deduction that the ledger already accounts for, and what the server
shows after sync is the same single deduction, reconciled.

## How to test it

Scenario 7 (offline queue: sale, sync, replay) and scenario 12
(reconciliation) in `backend/tests/retailOmnichannelDb.test.ts` run these
guarantees against a real database. See `test-results.md`.
