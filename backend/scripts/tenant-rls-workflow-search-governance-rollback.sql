-- ============================================================
-- Tenant RLS Rollback — Workflow / Search Intelligence / Governance (P2-8)
-- Reverses `20260811000008_tenant_rls_workflow_search_governance`.
-- Drops the tenant_isolation policy and disables RLS on all 16 tables.
-- Does NOT drop the tenant_id column (kept for data safety; drop in a
-- follow-up if fully abandoning isolation).
-- ============================================================

DROP POLICY IF EXISTS tenant_isolation ON "workflows";
ALTER TABLE "workflows" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "workflow_runs";
ALTER TABLE "workflow_runs" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "workflow_versions";
ALTER TABLE "workflow_versions" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "workflow_audit_logs";
ALTER TABLE "workflow_audit_logs" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "search_history";
ALTER TABLE "search_history" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "search_indexes";
ALTER TABLE "search_indexes" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "search_synonyms";
ALTER TABLE "search_synonyms" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "search_suggestions";
ALTER TABLE "search_suggestions" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "search_analytics";
ALTER TABLE "search_analytics" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "governance_policies";
ALTER TABLE "governance_policies" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "compliance_checklists";
ALTER TABLE "compliance_checklists" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "policy_versions";
ALTER TABLE "policy_versions" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "policy_approvals";
ALTER TABLE "policy_approvals" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "policy_enforcements";
ALTER TABLE "policy_enforcements" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "governance_bodies";
ALTER TABLE "governance_bodies" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "compliance_dashboards";
ALTER TABLE "compliance_dashboards" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "audit_logs";
ALTER TABLE "audit_logs" DISABLE ROW LEVEL SECURITY;
