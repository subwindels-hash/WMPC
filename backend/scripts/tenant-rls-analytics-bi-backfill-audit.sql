-- ============================================================
-- WMPC Operational SQL — P1 Analytics/BI Backfill Audit
-- Classifies legacy rows (tenant_id IS NULL) on the 4 analytics/BI
-- tables bound by 20260811000003_tenant_rls_analytics_bi.
-- Run on a COPY of production data before tenant onboarding.
-- Does NOT mutate data — reports the classification decision needed.
-- ============================================================

SELECT 'analytics_events'  AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM analytics_events
UNION ALL SELECT 'product_analytics', count(*) FILTER (WHERE tenant_id IS NULL), count(*) FROM product_analytics
UNION ALL SELECT 'bi_reports',        count(*) FILTER (WHERE tenant_id IS NULL), count(*) FROM bi_reports
UNION ALL SELECT 'api_analytics',     count(*) FILTER (WHERE tenant_id IS NULL), count(*) FROM api_analytics
ORDER BY tbl;

-- Suggested backfill probes (read-only):
--   analytics_events  → follow user_id → users.tenant_id (when user is set);
--                       fall back to vendor_id → users.tenant_id.
--   product_analytics → follow product_id → products.tenant_id.
--   bi_reports        → follow created_by → users.tenant_id (platform-
--                       scoped reports may remain NULL = super admin only).
--   api_analytics     → follow api_id → api_gateways.tenant_id (FK exists
--                       but tenant_id on ApiGateway is also pending P1/P2;
--                       until then leave NULL = platform-scoped).

-- Rollback hint: scripts/tenant-rls-analytics-bi-rollback.sql
-- (drops RLS, keeps data). tenant_id columns remain until baseline
-- intentionally regenerated again.
