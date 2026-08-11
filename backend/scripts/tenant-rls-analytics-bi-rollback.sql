-- ============================================================
-- WMPC Operational SQL — Rollback for Tenant RLS Analytics/BI
-- Reverses 20260811000003_tenant_rls_analytics_bi
-- (disables RLS, drops policies — data untouched).
-- ============================================================

ALTER TABLE "analytics_events" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "analytics_events";

ALTER TABLE "product_analytics" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "product_analytics";

ALTER TABLE "bi_reports" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "bi_reports";

ALTER TABLE "api_analytics" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "api_analytics";
