-- ============================================================
-- AI Workforce Orchestration (2026-10-17)
--
-- Extends the EXISTING ai_agent_tasks ledger rather than adding a
-- second task table. Every column below is nullable or has a
-- constant default, so the change is additive and safe on a live
-- table.
--
--   correlation_id   stable id handed back to the caller, unique
--   idempotency_key  SHA-256(tenant|actor|client key) — the unique
--                    index is what makes duplicate suppression
--                    race-proof (a JSON column cannot)
--   approval_status  NOT_REQUIRED|PENDING|APPROVED|REJECTED —
--                    approval is a security decision, so it must
--                    be attributable and filterable, not JSON
--   attempt_count    retry accounting, incremented with an atomic
--   max_attempts     updateMany guard so two workers cannot race
--   error_*          actionable failure surface for the admin UI
--   started_at /     latency and cancellation audit
--   cancelled_at
--   session_key      joins ai_agent_sessions for handoff state
--   parent_task_id   delegation lineage
--
-- ai_agent_tasks is already tenant-scoped and already carries the
-- tenant_isolation RLS policy, so the platform policy census is
-- unchanged by this migration.
--
-- Idempotent throughout so it can be re-applied.
-- ============================================================

ALTER TABLE "ai_agent_tasks"
  ADD COLUMN IF NOT EXISTS "correlation_id"  TEXT,
  ADD COLUMN IF NOT EXISTS "idempotency_key" TEXT,
  ADD COLUMN IF NOT EXISTS "parent_task_id"  INTEGER,
  ADD COLUMN IF NOT EXISTS "session_key"     TEXT,
  ADD COLUMN IF NOT EXISTS "attempt_count"   INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "max_attempts"    INTEGER NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS "approval_status" TEXT NOT NULL DEFAULT 'NOT_REQUIRED',
  ADD COLUMN IF NOT EXISTS "approved_by"     INTEGER,
  ADD COLUMN IF NOT EXISTS "approved_at"     TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "approval_note"   TEXT,
  ADD COLUMN IF NOT EXISTS "error_code"      TEXT,
  ADD COLUMN IF NOT EXISTS "error_message"   TEXT,
  ADD COLUMN IF NOT EXISTS "started_at"      TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "cancelled_at"    TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "ai_agent_tasks_correlation_id_key" ON "ai_agent_tasks" ("correlation_id");
CREATE UNIQUE INDEX IF NOT EXISTS "ai_agent_tasks_idempotency_key_key" ON "ai_agent_tasks" ("idempotency_key");
CREATE INDEX IF NOT EXISTS "ai_agent_tasks_status_created_at_idx" ON "ai_agent_tasks" ("status", "created_at");
CREATE INDEX IF NOT EXISTS "ai_agent_tasks_session_key_idx" ON "ai_agent_tasks" ("session_key");
