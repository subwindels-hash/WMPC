# WMPC DR Restore Drill Transcript — 2026-08-13T00:43:06.138Z

Run id: `drill-2026-08-13T00-43-03-102Z`
Scope: critical commerce subset (15 tables) on real PostgreSQL 17.10 (embedded).

| Phase | Result |
|---|---|
| Backup (server-side COPY + sha256) | 15/15 captured |
| Restore (fresh `wmpc_drill` + Applied: 62) | ✅ |
| Load (COPY with deferred FK triggers) | 15/15 loaded |
| Verify (row counts + content checksums) | **15/15** (0 mismatched) |
| BackupRecord id | 2 |

Tables: roles, tenants, users, vendor_profiles, product_categories, products, orders, order_items, wallets, wallet_ledger, escrow_ledger, payment_intents, marketplace_rfqs, marketplace_rfq_quotes, notifications
Full-catalog dumps use pg_dump on staging; this drill proves the
backup → restore → verify procedure end-to-end.
