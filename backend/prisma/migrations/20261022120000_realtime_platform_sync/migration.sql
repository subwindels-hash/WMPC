-- ============================================================
-- WMPC Real-time platform synchronization — transactional outbox
-- Session 39
--
-- Scope (additive only):
--   • realtime_events — one row per committed domain change, written in the
--     same transaction as the business write (no lost events).
--   • Dispatcher delivery state: status / attempts / next_attempt_at /
--     last_error, with exponential backoff and DEAD dead-lettering.
--   • `id` is the replay cursor used by clients that reconnect.
--   • Tenant-isolation RLS + FORCE RLS, matching the platform pattern.
--
-- Rollback:
--   DROP TABLE IF EXISTS "realtime_events";
--   DROP TYPE IF EXISTS "RealtimeEventStatus";
-- ============================================================

DO $$ BEGIN
  CREATE TYPE "RealtimeEventStatus" AS ENUM ('PENDING', 'DISPATCHED', 'FAILED', 'DEAD');
EXCEPTION WHEN duplicate_object THEN null; END $$;

CREATE TABLE IF NOT EXISTS "realtime_events" (
  "id"              BIGSERIAL PRIMARY KEY,
  "event_key"       TEXT NOT NULL,
  "type"            TEXT NOT NULL,
  "tenant_id"       INTEGER,
  "aggregate_type"  TEXT,
  "aggregate_id"    TEXT,
  "audience"        JSONB NOT NULL DEFAULT '{}'::jsonb,
  "payload"         JSONB NOT NULL DEFAULT '{}'::jsonb,
  "status"          "RealtimeEventStatus" NOT NULL DEFAULT 'PENDING',
  "attempts"        INTEGER NOT NULL DEFAULT 0,
  "last_error"      TEXT,
  "next_attempt_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "dispatched_at"   TIMESTAMP(3),
  "created_at"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "realtime_events_event_key_key"
  ON "realtime_events"("event_key");
CREATE INDEX IF NOT EXISTS "realtime_events_status_next_attempt_at_id_idx"
  ON "realtime_events"("status", "next_attempt_at", "id");
CREATE INDEX IF NOT EXISTS "realtime_events_type_created_at_idx"
  ON "realtime_events"("type", "created_at");
CREATE INDEX IF NOT EXISTS "realtime_events_tenant_id_id_idx"
  ON "realtime_events"("tenant_id", "id");

-- ---------- Tenant RLS + FORCE RLS ----------
ALTER TABLE "realtime_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "realtime_events" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "realtime_events";
CREATE POLICY tenant_isolation ON "realtime_events" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR (app_is_super_admin())
  );

-- ---------- Grants (align with existing tables) ----------
DO $$ BEGIN
  GRANT SELECT, INSERT, UPDATE ON "realtime_events" TO wmpc_runtime;
  GRANT USAGE, SELECT ON SEQUENCE "realtime_events_id_seq" TO wmpc_runtime;
EXCEPTION WHEN undefined_object THEN null; END $$;
