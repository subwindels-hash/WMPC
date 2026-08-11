-- ============================================================
-- Tenant RLS Backfill Audit — Customer Care / AI Workforce (P2-6)
-- Run BEFORE applying `20260811000006_tenant_rls_customer_care_ai`.
-- Purpose: enumerate rows whose tenant_id is NULL so operators can classify
-- them (default tenant vs manual queue vs orphan holding tenant) prior to
-- RLS enforcement.
-- ============================================================

-- Per-table NULL counts
SELECT 'conversation_reports' AS table_name, COUNT(*) AS null_tenant_rows FROM "conversation_reports" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'investigation_cases' AS table_name, COUNT(*) AS null_tenant_rows FROM "investigation_cases" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'support_tickets' AS table_name, COUNT(*) AS null_tenant_rows FROM "support_tickets" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'ai_agents' AS table_name, COUNT(*) AS null_tenant_rows FROM "ai_agents" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'ai_agent_tasks' AS table_name, COUNT(*) AS null_tenant_rows FROM "ai_agent_tasks" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'ai_agent_departments' AS table_name, COUNT(*) AS null_tenant_rows FROM "ai_agent_departments" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'ai_agent_memories' AS table_name, COUNT(*) AS null_tenant_rows FROM "ai_agent_memories" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'ai_agent_tools' AS table_name, COUNT(*) AS null_tenant_rows FROM "ai_agent_tools" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'ai_agent_sessions' AS table_name, COUNT(*) AS null_tenant_rows FROM "ai_agent_sessions" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'ai_agent_prompt_versions' AS table_name, COUNT(*) AS null_tenant_rows FROM "ai_agent_prompt_versions" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'ai_agent_permissions' AS table_name, COUNT(*) AS null_tenant_rows FROM "ai_agent_permissions" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'ai_agent_metrics' AS table_name, COUNT(*) AS null_tenant_rows FROM "ai_agent_metrics" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'ai_agent_profiles' AS table_name, COUNT(*) AS null_tenant_rows FROM "ai_agent_profiles" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'customer_care_conversations' AS table_name, COUNT(*) AS null_tenant_rows FROM "customer_care_conversations" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'escalation_cases' AS table_name, COUNT(*) AS null_tenant_rows FROM "escalation_cases" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'customer_care_analytics' AS table_name, COUNT(*) AS null_tenant_rows FROM "customer_care_analytics" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'agent_supervision_events' AS table_name, COUNT(*) AS null_tenant_rows FROM "agent_supervision_events" WHERE "tenant_id" IS;

-- Inheritance probes (recommended backfill joins):
--   conversation_reports: reporter_id -> users
--   investigation_cases: assigned_to/report_id joins — classify per product decision
--   support_tickets: user_id -> users
--   ai_agents: platform/tenant registry — shared agents default tenant, tenant-specific via product decision
--   ai_agent_tasks: agent_id -> ai_agents
--   ai_agent_departments: platform routing catalog — default tenant
--   ai_agent_memories: agent_id -> ai_agents
--   ai_agent_tools: agent_id -> ai_agents
--   ai_agent_sessions: agent_id -> ai_agents (or participants users)
--   ai_agent_prompt_versions: agent_id -> ai_agents
--   ai_agent_permissions: agent_id -> ai_agents
--   ai_agent_metrics: agent_id -> ai_agents (period rollup)
--   ai_agent_profiles: agent_id -> ai_agents
--   customer_care_conversations: customer_user_id -> users
--   escalation_cases: conversation_id -> customer_care_conversations
--   customer_care_analytics: agent_id -> ai_agents (period rollup)
--   agent_supervision_events: agent_id -> ai_agents

-- Platform-catalog tables (ai_agents, ai_agent_departments) that are shared
-- across tenants should be assigned to the platform default tenant per product
-- decision; tenant-scoped agents inherit from their tenant.
