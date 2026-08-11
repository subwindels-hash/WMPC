-- ============================================================
-- Tenant RLS Rollback — Customer Care / AI Workforce (P2-6)
-- Reverses `20260811000006_tenant_rls_customer_care_ai`.
-- Drops the tenant_isolation policy and disables RLS on all 17 tables.
-- Does NOT drop the tenant_id column (kept for data safety; drop in a
-- follow-up if fully abandoning isolation).
-- ============================================================

DROP POLICY IF EXISTS tenant_isolation ON "conversation_reports";
ALTER TABLE "conversation_reports" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "investigation_cases";
ALTER TABLE "investigation_cases" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "support_tickets";
ALTER TABLE "support_tickets" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "ai_agents";
ALTER TABLE "ai_agents" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "ai_agent_tasks";
ALTER TABLE "ai_agent_tasks" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "ai_agent_departments";
ALTER TABLE "ai_agent_departments" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "ai_agent_memories";
ALTER TABLE "ai_agent_memories" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "ai_agent_tools";
ALTER TABLE "ai_agent_tools" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "ai_agent_sessions";
ALTER TABLE "ai_agent_sessions" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "ai_agent_prompt_versions";
ALTER TABLE "ai_agent_prompt_versions" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "ai_agent_permissions";
ALTER TABLE "ai_agent_permissions" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "ai_agent_metrics";
ALTER TABLE "ai_agent_metrics" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "ai_agent_profiles";
ALTER TABLE "ai_agent_profiles" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "customer_care_conversations";
ALTER TABLE "customer_care_conversations" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "escalation_cases";
ALTER TABLE "escalation_cases" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "customer_care_analytics";
ALTER TABLE "customer_care_analytics" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "agent_supervision_events";
ALTER TABLE "agent_supervision_events" DISABLE ROW LEVEL SECURITY;

