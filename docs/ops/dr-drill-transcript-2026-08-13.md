# WMPC DR Restore Drill Transcript — 2026-08-14T21:05:31.781Z

Run id: `drill-2026-08-14T21-05-28-617Z`
Scope: critical commerce subset (15 tables) on real PostgreSQL 17.10 (embedded).

| Phase | Result |
|---|---|
| Backup (server-side COPY + sha256) | 15/15 captured |
| Restore (fresh `wmpc_drill` + Applied: 66) | ✅ |
| Load (COPY with deferred FK triggers) | 15/15 loaded |
| Verify (row counts + content checksums) | **15/15** (0 mismatched) |
| BackupRecord id | 1 |

Tables: roles, tenants, users, vendor_profiles, product_categories, products, orders, order_items, wallets, wallet_ledger, escrow_ledger, payment_intents, marketplace_rfqs, marketplace_rfq_quotes, notifications
Full-catalog dumps use pg_dump on staging; this drill proves the
backup → restore → verify procedure end-to-end.
