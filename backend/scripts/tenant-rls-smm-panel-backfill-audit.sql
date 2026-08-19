-- ============================================================
-- SMM Panel engine — backfill audit (2026-08-19)
-- The 4 new tables are created tenant-stamped by the service layer
-- (withTenantId on every insert), so this audit is the SELECT-only
-- classifier for any legacy or unstamped rows (expect zero). Coverage
-- invariant: every RLS table appears in exactly one audit file
-- (see tests/tenantRlsBackfillAuditCoverage.test.ts).
-- ============================================================
SELECT 'smm_providers' AS table_name
UNION ALL SELECT 'smm_services'
UNION ALL SELECT 'smm_orders'
UNION ALL SELECT 'smm_order_events';
