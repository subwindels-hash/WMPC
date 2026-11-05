# Pending: financial ledger immutability (Phase 1, NOT APPLIED)

Status: parked. Not in `prisma/migrations/`, so `prisma migrate deploy` and
`scripts/pg-evidence/apply-migrations.mjs` do not apply it. The test file is
suffixed `.pending`, so vitest does not run it.

## Contents

- `20261105090000_financial_ledger_immutability/migration.sql` — DB-level guards:
  - Append-only (row UPDATE/DELETE and statement TRUNCATE refused) on
    `wallet_ledger`, `marketplace_funding_entries`, `escrow_events`,
    `settlement_audit_entries`, `vendor_settlement_triggers`,
    `vendor_delivery_confirmations`, `audit_logs`.
  - Column-guarded (amounts/identity immutable once written, delete refused) on
    `commission_records`, `vendor_settlements` (amount and identity columns only),
    `payment_transactions`, `payout_provider_events`, `financial_domain_events`,
    `vendor_payout_executions`.
  - Deliberately NOT guarded: `vendor_settlements.net_amount` and `refund_adjustment`
    (rewritten by the refund flow; Phase 6), wallet balances (projection), `escrow_ledger`.
- `financialLedgerImmutabilityDb.test.ts.pending` — 17 tests; passed 17/17 on a fresh
  database with the migration applied.

## Verified behaviour

The triggers refuse the operations as designed. The Postgres log from the
failed-regression run shows refusals such as
`financial record in wallet_ledger is append-only: UPDATE is not permitted`.

## Why it is not applied

Applying it breaks 19 finance suites on the shared test database. Test fixtures
delete protected rows (`wallet_ledger`, `financial_domain_events`,
`marketplace_funding_entries`, `escrow_events`, and others), and cascading
deletes of users, tenants, wallets, and orders hit protected children. Fixing that
means removing cleanup and making fixtures isolated per test. Several finance
assertions depend on the ledger being reset between tests, so that is a refactor
of the payout test kit and its assertions, not a mechanical change.

A session-level GUC bypass for the triggers was rejected: any SQL session could
set it, which would defeat the guarantee.

## To apply

1. Agree the test-isolation approach (unique fixture IDs, no deletes of protected
   tables, fresh database for DB-gated suites).
2. Move the migration folder back to `prisma/migrations/` and the test back to
   `tests/` with the `.pending` suffix removed.
3. Run the full finance set serially (`--no-file-parallelism`, `WMPC_RUN_DB_TESTS=1`)
   on a fresh database and on a dirty one.
