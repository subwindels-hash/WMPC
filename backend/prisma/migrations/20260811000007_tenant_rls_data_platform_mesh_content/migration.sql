-- ============================================================
-- WMPC Additive Migration — Tenant RLS: Data Platform / Mesh / Content Intelligence (P2-7)
-- Session: P2 Enterprise Governance · Data Platform/Mesh/Content Intelligence Binding
--
-- Follows: baseline regeneration (tenant_id columns added to the
-- Prisma schema and regenerated into 000000000000_baseline — 5,503 cols)
-- THEN this additive migration applies RLS infrastructure to the 18
-- data-platform / mesh / knowledge-graph / digital-twin / BI-reports /
-- content-intelligence tables WITHOUT further baseline change.
--
-- Tables covered (18): data_catalogs, data_classifications, data_lineages,
--   knowledge_graph_nodes, knowledge_graph_edges, knowledge_graph_insights,
--   digital_twin_assets, digital_twin_events, digital_twin_metrics,
--   digital_twin_simulations, digital_twin_networks,
--   data_products, data_contracts,
--   enterprise_reports, revenue_forecasts,
--   content_assets, content_tags, content_classifications.
--
-- Depends on helpers app_current_tenant_id() / app_is_super_admin()
-- and role wmpc_runtime created by 20260811000000_tenant_rls_foundation.
--
-- Pattern (identical to prior P0/P1/P2 modules):
--   ENABLE RLS (not FORCE) so the base owner Prisma client keeps working
--   while wmpc_runtime tenant transactions are isolated. FORCE +
--   withTenantContext adoption is the documented final hardening step.
-- ============================================================

GRANT USAGE ON SCHEMA public TO wmpc_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO wmpc_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO wmpc_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO wmpc_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO wmpc_runtime;

-- ---------- data_catalogs ----------
ALTER TABLE "data_catalogs" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "data_catalogs";
CREATE POLICY tenant_isolation ON "data_catalogs" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- data_classifications ----------
ALTER TABLE "data_classifications" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "data_classifications";
CREATE POLICY tenant_isolation ON "data_classifications" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- data_lineages ----------
ALTER TABLE "data_lineages" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "data_lineages";
CREATE POLICY tenant_isolation ON "data_lineages" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- knowledge_graph_nodes ----------
ALTER TABLE "knowledge_graph_nodes" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "knowledge_graph_nodes";
CREATE POLICY tenant_isolation ON "knowledge_graph_nodes" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- knowledge_graph_edges ----------
ALTER TABLE "knowledge_graph_edges" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "knowledge_graph_edges";
CREATE POLICY tenant_isolation ON "knowledge_graph_edges" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- knowledge_graph_insights ----------
ALTER TABLE "knowledge_graph_insights" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "knowledge_graph_insights";
CREATE POLICY tenant_isolation ON "knowledge_graph_insights" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- digital_twin_assets ----------
ALTER TABLE "digital_twin_assets" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "digital_twin_assets";
CREATE POLICY tenant_isolation ON "digital_twin_assets" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- digital_twin_events ----------
ALTER TABLE "digital_twin_events" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "digital_twin_events";
CREATE POLICY tenant_isolation ON "digital_twin_events" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- digital_twin_metrics ----------
ALTER TABLE "digital_twin_metrics" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "digital_twin_metrics";
CREATE POLICY tenant_isolation ON "digital_twin_metrics" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- digital_twin_simulations ----------
ALTER TABLE "digital_twin_simulations" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "digital_twin_simulations";
CREATE POLICY tenant_isolation ON "digital_twin_simulations" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- digital_twin_networks ----------
ALTER TABLE "digital_twin_networks" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "digital_twin_networks";
CREATE POLICY tenant_isolation ON "digital_twin_networks" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- data_products ----------
ALTER TABLE "data_products" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "data_products";
CREATE POLICY tenant_isolation ON "data_products" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- data_contracts ----------
ALTER TABLE "data_contracts" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "data_contracts";
CREATE POLICY tenant_isolation ON "data_contracts" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- enterprise_reports ----------
ALTER TABLE "enterprise_reports" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "enterprise_reports";
CREATE POLICY tenant_isolation ON "enterprise_reports" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- revenue_forecasts ----------
ALTER TABLE "revenue_forecasts" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "revenue_forecasts";
CREATE POLICY tenant_isolation ON "revenue_forecasts" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- content_assets ----------
ALTER TABLE "content_assets" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "content_assets";
CREATE POLICY tenant_isolation ON "content_assets" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- content_tags ----------
ALTER TABLE "content_tags" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "content_tags";
CREATE POLICY tenant_isolation ON "content_tags" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- content_classifications ----------
ALTER TABLE "content_classifications" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "content_classifications";
CREATE POLICY tenant_isolation ON "content_classifications" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

