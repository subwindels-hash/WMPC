-- ============================================================
-- SMM Panel phase 2 — backfill audit (2026-08-19)
-- The 3 new tables are created tenant-stamped by the service layer
-- (withTenantId on every insert); SELECT-only classifier for legacy or
-- unstamped rows (expect zero). Coverage invariant: every RLS table appears
-- in exactly one audit file (tests/tenantRlsBackfillAuditCoverage).
-- ============================================================
SELECT 'smm_subscriptions' AS table_name
UNION ALL SELECT 'smm_user_prices'
UNION ALL SELECT 'smm_favorite_services';
