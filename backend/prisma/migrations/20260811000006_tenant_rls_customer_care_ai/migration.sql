-- ============================================================
-- WMPC Additive Migration — Tenant RLS: Customer Care / AI Workforce (P2-6)
-- Session: P2 Enterprise Governance · Customer Care / AI Workforce Binding
--
-- Follows: baseline regeneration (tenant_id columns added to the
-- Prisma schema and regenerated into 000000000000_baseline — 5,485 cols)
-- THEN this additive migration applies RLS infrastructure to the 17
-- customer care / AI workforce tables WITHOUT further baseline change.
--
-- Tables covered (17): conversation_reports, investigation_cases, support_tickets,
--   ai_agents, ai_agent_tasks, ai_agent_departments, ai_agent_memories,
--   ai_agent_tools, ai_agent_sessions, ai_agent_prompt_versions,
--   ai_agent_permissions, ai_agent_metrics, ai_agent_profiles,
--   customer_care_conversations, escalation_cases, customer_care_analytics,
--   agent_supervision_events.
--
-- Depends on helpers app_current_tenant_id() / app_is_super_admin()
-- and role wmpc_runtime created by 20260811000000_tenant_rls_foundation.
--
-- Pattern (identical to prior P0/P1 modules):
--   ENABLE RLS (not FORCE) so the base owner Prisma client keeps working
--   while wmpc_runtime tenant transactions are isolated. FORCE +
--   withTenantContext adoption is the documented final hardening step.
-- ============================================================

GRANT USAGE ON SCHEMA public TO wmpc_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO wmpc_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO wmpc_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO wmpc_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO wmpc_runtime;

-- ---------- conversation_reports ----------
ALTER TABLE "conversation_reports" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "conversation_reports";
CREATE POLICY tenant_isolation ON "conversation_reports" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- investigation_cases ----------
ALTER TABLE "investigation_cases" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "investigation_cases";
CREATE POLICY tenant_isolation ON "investigation_cases" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- support_tickets ----------
ALTER TABLE "support_tickets" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "support_tickets";
CREATE POLICY tenant_isolation ON "support_tickets" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- ai_agents ----------
ALTER TABLE "ai_agents" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "ai_agents";
CREATE POLICY tenant_isolation ON "ai_agents" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- ai_agent_tasks ----------
ALTER TABLE "ai_agent_tasks" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "ai_agent_tasks";
CREATE POLICY tenant_isolation ON "ai_agent_tasks" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- ai_agent_departments ----------
ALTER TABLE "ai_agent_departments" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "ai_agent_departments";
CREATE POLICY tenant_isolation ON "ai_agent_departments" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- ai_agent_memories ----------
ALTER TABLE "ai_agent_memories" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "ai_agent_memories";
CREATE POLICY tenant_isolation ON "ai_agent_memories" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- ai_agent_tools ----------
ALTER TABLE "ai_agent_tools" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "ai_agent_tools";
CREATE POLICY tenant_isolation ON "ai_agent_tools" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- ai_agent_sessions ----------
ALTER TABLE "ai_agent_sessions" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "ai_agent_sessions";
CREATE POLICY tenant_isolation ON "ai_agent_sessions" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- ai_agent_prompt_versions ----------
ALTER TABLE "ai_agent_prompt_versions" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "ai_agent_prompt_versions";
CREATE POLICY tenant_isolation ON "ai_agent_prompt_versions" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- ai_agent_permissions ----------
ALTER TABLE "ai_agent_permissions" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "ai_agent_permissions";
CREATE POLICY tenant_isolation ON "ai_agent_permissions" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- ai_agent_metrics ----------
ALTER TABLE "ai_agent_metrics" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "ai_agent_metrics";
CREATE POLICY tenant_isolation ON "ai_agent_metrics" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- ai_agent_profiles ----------
ALTER TABLE "ai_agent_profiles" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "ai_agent_profiles";
CREATE POLICY tenant_isolation ON "ai_agent_profiles" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- customer_care_conversations ----------
ALTER TABLE "customer_care_conversations" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "customer_care_conversations";
CREATE POLICY tenant_isolation ON "customer_care_conversations" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- escalation_cases ----------
ALTER TABLE "escalation_cases" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "escalation_cases";
CREATE POLICY tenant_isolation ON "escalation_cases" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- customer_care_analytics ----------
ALTER TABLE "customer_care_analytics" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "customer_care_analytics";
CREATE POLICY tenant_isolation ON "customer_care_analytics" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- agent_supervision_events ----------
ALTER TABLE "agent_supervision_events" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "agent_supervision_events";
CREATE POLICY tenant_isolation ON "agent_supervision_events" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

