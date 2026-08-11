-- ============================================================
-- Tenant RLS Rollback — Data Platform / Mesh / Content Intelligence (P2-7)
-- Reverses `20260811000007_tenant_rls_data_platform_mesh_content`.
-- Drops the tenant_isolation policy and disables RLS on all 18 tables.
-- Does NOT drop the tenant_id column (kept for data safety; drop in a
-- follow-up if fully abandoning isolation).
-- ============================================================

DROP POLICY IF EXISTS tenant_isolation ON "data_catalogs";
ALTER TABLE "data_catalogs" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "data_classifications";
ALTER TABLE "data_classifications" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "data_lineages";
ALTER TABLE "data_lineages" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "knowledge_graph_nodes";
ALTER TABLE "knowledge_graph_nodes" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "knowledge_graph_edges";
ALTER TABLE "knowledge_graph_edges" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "knowledge_graph_insights";
ALTER TABLE "knowledge_graph_insights" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "digital_twin_assets";
ALTER TABLE "digital_twin_assets" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "digital_twin_events";
ALTER TABLE "digital_twin_events" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "digital_twin_metrics";
ALTER TABLE "digital_twin_metrics" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "digital_twin_simulations";
ALTER TABLE "digital_twin_simulations" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "digital_twin_networks";
ALTER TABLE "digital_twin_networks" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "data_products";
ALTER TABLE "data_products" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "data_contracts";
ALTER TABLE "data_contracts" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "enterprise_reports";
ALTER TABLE "enterprise_reports" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "revenue_forecasts";
ALTER TABLE "revenue_forecasts" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "content_assets";
ALTER TABLE "content_assets" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "content_tags";
ALTER TABLE "content_tags" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "content_classifications";
ALTER TABLE "content_classifications" DISABLE ROW LEVEL SECURITY;

