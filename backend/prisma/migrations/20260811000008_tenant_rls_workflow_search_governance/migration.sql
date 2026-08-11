-- ============================================================
-- WMPC Additive Migration — Tenant RLS: Workflow / Search Intelligence / Governance (P2-8)
-- Session: P2 Enterprise Governance · Workflow/Search/Governance Tenant Binding
--
-- Follows: baseline regeneration (tenant_id columns added to the
-- Prisma schema and regenerated into 000000000000_baseline — 5,519 cols)
-- THEN this additive migration applies RLS infrastructure to the 16
-- workflow / search / governance-policy / audit tables WITHOUT further
-- baseline change.
--
-- Tables covered (17): workflows, workflow_runs, workflow_versions,
--   workflow_audit_logs, search_history, search_indexes, search_synonyms,
--   search_suggestions, search_analytics, governance_policies,
--   compliance_checklists, policy_versions, policy_approvals,
--   policy_enforcements, governance_bodies, compliance_dashboards, audit_logs.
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

-- ---------- workflows ----------
ALTER TABLE "workflows" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "workflows";
CREATE POLICY tenant_isolation ON "workflows" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- workflow_runs ----------
ALTER TABLE "workflow_runs" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "workflow_runs";
CREATE POLICY tenant_isolation ON "workflow_runs" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- workflow_versions ----------
ALTER TABLE "workflow_versions" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "workflow_versions";
CREATE POLICY tenant_isolation ON "workflow_versions" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- workflow_audit_logs ----------
ALTER TABLE "workflow_audit_logs" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "workflow_audit_logs";
CREATE POLICY tenant_isolation ON "workflow_audit_logs" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- search_history ----------
ALTER TABLE "search_history" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "search_history";
CREATE POLICY tenant_isolation ON "search_history" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- search_indexes ----------
ALTER TABLE "search_indexes" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "search_indexes";
CREATE POLICY tenant_isolation ON "search_indexes" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- search_synonyms ----------
ALTER TABLE "search_synonyms" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "search_synonyms";
CREATE POLICY tenant_isolation ON "search_synonyms" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- search_suggestions ----------
ALTER TABLE "search_suggestions" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "search_suggestions";
CREATE POLICY tenant_isolation ON "search_suggestions" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- search_analytics ----------
ALTER TABLE "search_analytics" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "search_analytics";
CREATE POLICY tenant_isolation ON "search_analytics" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- governance_policies ----------
ALTER TABLE "governance_policies" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "governance_policies";
CREATE POLICY tenant_isolation ON "governance_policies" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- compliance_checklists ----------
ALTER TABLE "compliance_checklists" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "compliance_checklists";
CREATE POLICY tenant_isolation ON "compliance_checklists" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- policy_versions ----------
ALTER TABLE "policy_versions" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "policy_versions";
CREATE POLICY tenant_isolation ON "policy_versions" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- policy_approvals ----------
ALTER TABLE "policy_approvals" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "policy_approvals";
CREATE POLICY tenant_isolation ON "policy_approvals" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- policy_enforcements ----------
ALTER TABLE "policy_enforcements" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "policy_enforcements";
CREATE POLICY tenant_isolation ON "policy_enforcements" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- governance_bodies ----------
ALTER TABLE "governance_bodies" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "governance_bodies";
CREATE POLICY tenant_isolation ON "governance_bodies" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- compliance_dashboards ----------
ALTER TABLE "compliance_dashboards" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "compliance_dashboards";
CREATE POLICY tenant_isolation ON "compliance_dashboards" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- audit_logs ----------
ALTER TABLE "audit_logs" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "audit_logs";
CREATE POLICY tenant_isolation ON "audit_logs" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
