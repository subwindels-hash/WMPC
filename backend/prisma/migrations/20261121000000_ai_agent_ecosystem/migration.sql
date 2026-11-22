-- ============================================================
-- AI Agent Ecosystem — Phase 2 (2026-11-21)
--
-- Three new tenant-scoped tables for the autonomous layer:
--
--   ai_agent_goals     business objective ledger (goal → decomposed,
--                      profile-bound tasks through the EXISTING
--                      ai_agent_tasks machinery; nothing here
--                      executes work outside the governed orchestrator)
--   ai_agent_messages  durable agent-to-agent communication
--                      (findings / requests / reports), the collaboration
--                      surface the command center reads
--   ai_agent_findings  autonomous monitor findings, deduped per tenant
--                      by dedupe_key so a sweep cannot flood the console
--
-- First-class columns are used exactly where filtering, uniqueness or
-- attribution is a security/query requirement (status, approval identity,
-- progress counters, dedupe key). Everything else lives in JSON.
--
-- Every table is tenant-scoped and carries the tenant_isolation RLS
-- policy, same pattern as 20260811000006 (ENABLE, not FORCE — the base
-- owner Prisma client keeps working while wmpc_runtime tenant
-- transactions are isolated). Depends on app_current_tenant_id() /
-- app_is_super_admin() and role wmpc_runtime from
-- 20260811000000_tenant_rls_foundation.
--
-- Idempotent throughout so it can be re-applied.
-- ============================================================

CREATE TABLE IF NOT EXISTS "ai_agent_goals" (
    "id"                   SERIAL PRIMARY KEY,
    "tenant_id"            INTEGER,
    "title"                TEXT NOT NULL,
    "objective"            TEXT NOT NULL,
    "status"               TEXT NOT NULL DEFAULT 'DRAFT',
    "priority"             TEXT NOT NULL DEFAULT 'MEDIUM',
    "source"               TEXT NOT NULL DEFAULT 'ADMIN',
    "playbook_key"         TEXT,
    "decomposition"        JSONB NOT NULL DEFAULT '[]',
    "plan_approval_status" TEXT NOT NULL DEFAULT 'NOT_REQUIRED',
    "approved_by"          INTEGER,
    "approved_at"          TIMESTAMP(3),
    "approval_note"        TEXT,
    "steps_total"          INTEGER NOT NULL DEFAULT 0,
    "steps_completed"      INTEGER NOT NULL DEFAULT 0,
    "steps_failed"         INTEGER NOT NULL DEFAULT 0,
    "steps_awaiting"       INTEGER NOT NULL DEFAULT 0,
    "report"               JSONB,
    "correlation_id"       TEXT NOT NULL,
    "error_code"           TEXT,
    "error_message"        TEXT,
    "requested_by"         INTEGER NOT NULL,
    "created_at"           TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "started_at"           TIMESTAMP(3),
    "completed_at"         TIMESTAMP(3),
    "cancelled_at"         TIMESTAMP(3)
);
CREATE UNIQUE INDEX IF NOT EXISTS "ai_agent_goals_correlation_id_key" ON "ai_agent_goals" ("correlation_id");
CREATE INDEX IF NOT EXISTS "ai_agent_goals_tenant_id_idx" ON "ai_agent_goals" ("tenant_id");
CREATE INDEX IF NOT EXISTS "ai_agent_goals_status_created_at_idx" ON "ai_agent_goals" ("status", "created_at");
CREATE INDEX IF NOT EXISTS "ai_agent_goals_playbook_key_idx" ON "ai_agent_goals" ("playbook_key");

CREATE TABLE IF NOT EXISTS "ai_agent_messages" (
    "id"              SERIAL PRIMARY KEY,
    "tenant_id"       INTEGER,
    "goal_id"         INTEGER,
    "task_id"         INTEGER,
    "from_agent_type" TEXT NOT NULL,
    "to_agent_type"   TEXT,
    "kind"            TEXT NOT NULL DEFAULT 'COORDINATION',
    "subject"         TEXT NOT NULL,
    "body"            TEXT NOT NULL,
    "payload"         JSONB NOT NULL DEFAULT '{}',
    "correlation_id"  TEXT NOT NULL,
    "created_at"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "ai_agent_messages_correlation_id_key" ON "ai_agent_messages" ("correlation_id");
CREATE INDEX IF NOT EXISTS "ai_agent_messages_tenant_id_idx" ON "ai_agent_messages" ("tenant_id");
CREATE INDEX IF NOT EXISTS "ai_agent_messages_goal_id_idx" ON "ai_agent_messages" ("goal_id");
CREATE INDEX IF NOT EXISTS "ai_agent_messages_to_agent_created_idx" ON "ai_agent_messages" ("to_agent_type", "created_at");
CREATE INDEX IF NOT EXISTS "ai_agent_messages_kind_created_idx" ON "ai_agent_messages" ("kind", "created_at");

CREATE TABLE IF NOT EXISTS "ai_agent_findings" (
    "id"              SERIAL PRIMARY KEY,
    "tenant_id"       INTEGER,
    "monitor_key"     TEXT NOT NULL,
    "domain"          TEXT NOT NULL DEFAULT 'marketplace',
    "severity"        TEXT NOT NULL DEFAULT 'MEDIUM',
    "title"           TEXT NOT NULL,
    "detail"          TEXT NOT NULL,
    "evidence"        JSONB NOT NULL DEFAULT '{}',
    "recommendation"  TEXT,
    "status"          TEXT NOT NULL DEFAULT 'OPEN',
    "dedupe_key"      TEXT NOT NULL,
    "goal_id"         INTEGER,
    "playbook_key"    TEXT,
    "detected_at"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acknowledged_by" INTEGER,
    "acknowledged_at" TIMESTAMP(3),
    "resolved_at"     TIMESTAMP(3),
    "created_at"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- One open finding per monitor subject per tenant: a sweep upserts on this
-- key instead of inserting a duplicate row every run.
CREATE UNIQUE INDEX IF NOT EXISTS "ai_agent_findings_tenant_dedupe_key" ON "ai_agent_findings" ("tenant_id", "dedupe_key");
CREATE INDEX IF NOT EXISTS "ai_agent_findings_tenant_id_idx" ON "ai_agent_findings" ("tenant_id");
CREATE INDEX IF NOT EXISTS "ai_agent_findings_status_severity_idx" ON "ai_agent_findings" ("status", "severity", "detected_at");
CREATE INDEX IF NOT EXISTS "ai_agent_findings_monitor_key_idx" ON "ai_agent_findings" ("monitor_key");

-- ---------- tenant isolation (identical pattern to prior P0/P1 modules) ----------
ALTER TABLE "ai_agent_goals" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "ai_agent_goals";
CREATE POLICY tenant_isolation ON "ai_agent_goals" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "ai_agent_messages" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "ai_agent_messages";
CREATE POLICY tenant_isolation ON "ai_agent_messages" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "ai_agent_findings" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "ai_agent_findings";
CREATE POLICY tenant_isolation ON "ai_agent_findings" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
