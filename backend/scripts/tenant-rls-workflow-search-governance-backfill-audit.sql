-- ============================================================
-- Tenant RLS Backfill Audit — Workflow / Search Intelligence / Governance (P2-8)
-- Run BEFORE applying `20260811000008_tenant_rls_workflow_search_governance`.
-- Purpose: enumerate rows whose tenant_id is NULL so operators can classify
-- them (default tenant vs manual queue vs orphan holding tenant) prior to
-- RLS enforcement.
-- ============================================================

-- Per-table NULL counts
SELECT 'workflows'            AS table_name, COUNT(*) AS null_tenant_rows FROM "workflows"            WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'workflow_runs'        AS table_name, COUNT(*) AS null_tenant_rows FROM "workflow_runs"        WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'workflow_versions'    AS table_name, COUNT(*) AS null_tenant_rows FROM "workflow_versions"    WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'workflow_audit_logs'  AS table_name, COUNT(*) AS null_tenant_rows FROM "workflow_audit_logs"  WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'search_history'       AS table_name, COUNT(*) AS null_tenant_rows FROM "search_history"       WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'search_indexes'       AS table_name, COUNT(*) AS null_tenant_rows FROM "search_indexes"       WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'search_synonyms'      AS table_name, COUNT(*) AS null_tenant_rows FROM "search_synonyms"      WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'search_suggestions'   AS table_name, COUNT(*) AS null_tenant_rows FROM "search_suggestions"   WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'search_analytics'     AS table_name, COUNT(*) AS null_tenant_rows FROM "search_analytics"     WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'governance_policies'  AS table_name, COUNT(*) AS null_tenant_rows FROM "governance_policies"  WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'compliance_checklists' AS table_name, COUNT(*) AS null_tenant_rows FROM "compliance_checklists" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'policy_versions'      AS table_name, COUNT(*) AS null_tenant_rows FROM "policy_versions"      WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'policy_approvals'     AS table_name, COUNT(*) AS null_tenant_rows FROM "policy_approvals"     WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'policy_enforcements'  AS table_name, COUNT(*) AS null_tenant_rows FROM "policy_enforcements"  WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'governance_bodies'    AS table_name, COUNT(*) AS null_tenant_rows FROM "governance_bodies"    WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'compliance_dashboards' AS table_name, COUNT(*) AS null_tenant_rows FROM "compliance_dashboards" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'audit_logs'           AS table_name, COUNT(*) AS null_tenant_rows FROM "audit_logs"           WHERE "tenant_id" IS NULL;

-- Inheritance probes (recommended backfill joins)
--   workflows: created_by -> users (tenant-scoped) for author attribution;
--              platform-defined workflows live at default tenant.
--   workflow_runs: workflow_id -> workflows (inherit from parent workflow).
--   workflow_versions: workflow_id -> workflows (inherit).
--   workflow_audit_logs: workflow_id / run_id -> workflows/workflow_runs (inherit).
--   search_history: user_id -> users (direct tenant attribution).
--   search_analytics: user_id -> users (direct tenant attribution);
--                     anonymous session rows inherit from request tenant.
--   search_indexes: (entity_type, entity_id) joins are polymorphic;
--                   derive tenant from the referenced entity when possible,
--                   otherwise default tenant for platform-wide catalog entries.
--   search_synonyms / search_suggestions: typically platform-catalog tables
--                   managed by admins — assign to default tenant per product decision.
--   governance_policies: created_by -> users; platform-wide policies default tenant.
--   compliance_checklists: platform-wide catalog — default tenant.
--   policy_versions: policy_id -> governance_policies (inherit).
--   policy_approvals: policy_id -> governance_policies (inherit); approver_id -> users.
--   policy_enforcements: policy_id -> governance_policies (inherit); entity
--                   polymorphic — best-effort inheritance per entity_type.
--   governance_bodies: platform-wide — default tenant per product decision.
--   audit_logs: user_id -> users (direct tenant attribution); unauthenticated
--                   system actions may be assigned to default tenant or left
--                   NULL (NULL rows visible only with empty tenant GUC).
--
-- Platform-catalog tables (search_synonyms, search_suggestions, search_indexes,
-- governance_policies, compliance_checklists, governance_bodies) may be
-- assigned to the platform default tenant per product decision; child rows
-- inherit from their parents. Operators should confirm the classification
-- strategy before running bulk updates.
