-- AI Agent Ecosystem (Phase 2, 2026-11-21) — SELECT-only legacy tenant-attribution audit.
-- The three tables were born tenant-bound: every writer stamps tenant_id via
-- withTenantId() inside the operator's tenant-scoped transaction, and the
-- migration (20261121000000_ai_agent_ecosystem) installs ENABLE RLS plus a
-- tenant_isolation policy from birth, so there is no legacy row to classify.
-- Kept as the audit-file counterpart of the coverage invariant
-- (tests/tenantRlsBackfillAuditCoverage.test.ts).
SELECT 'ai_agent_goals' AS table_name
UNION ALL
SELECT 'ai_agent_messages' AS table_name
UNION ALL
SELECT 'ai_agent_findings' AS table_name;
