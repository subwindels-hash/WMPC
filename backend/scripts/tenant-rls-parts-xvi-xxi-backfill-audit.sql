-- ============================================================
-- Parts XVI & XXI commerce — backfill audit (Session 42)
-- The 4 new tables are created tenant-stamped by the service layer,
-- so this audit is the SELECT-only classifier for any legacy or
-- unstamped rows (expect zero). Coverage invariant: every RLS table
-- appears in exactly one audit file (see tests/tenantRlsBackfillAuditCoverage.test.ts).
-- ============================================================
SELECT 'commerce_assistant_sessions' AS table_name
UNION ALL SELECT 'commerce_assistant_messages'
UNION ALL SELECT 'similar_products'
UNION ALL SELECT 'frequently_purchased_withs';
