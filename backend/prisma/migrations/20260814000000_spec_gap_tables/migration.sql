-- ============================================================
-- Spec-gap closure: the four table groups named in the Enterprise
-- Specification (Parts XIV & XV) that had no counterpart in the schema.
--
-- Identified by SPEC_V31_V46_COVERAGE_AUDIT.md, which diffed all 136
-- explicitly-named spec tables against @@map() in schema.prisma. 132 were
-- already present (many under naming variants); these are the genuine gaps:
--
--   STEP 171  search_queries              -- raw per-query log (search analytics
--                                            aggregates, but never stored the
--                                            individual query event)
--   STEP 171  search_merchandising_rules  -- curated ranking / pinning / burying
--   STEP 174  workflow_forms              -- form -> approval-workflow binding
--   STEP 188  meetings                    -- only meeting_notes existed
--   STEP 188  meeting_recordings
--   STEP 188  shared_documents            -- live co-editing surface
--
-- Additive only: no existing table is altered and no column is dropped, so
-- this is backwards compatible per the specification's migration discipline.
-- Every table is tenant-bound and carries the standard `tenant_isolation`
-- RLS policy against the wmpc_runtime role -- matching the doctrine used by
-- marketplace_rfq and seasonal_wishlists. RLS is never weakened here.
--
-- Idempotent & reversible
-- (rollback: scripts/spec-gap-tables-rollback.sql).
-- ============================================================

-- ---------- STEP 171: raw search query log ----------
CREATE TABLE IF NOT EXISTS "search_queries" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "query" TEXT NOT NULL,
  "normalized_query" TEXT,
  "user_id" INTEGER,
  "session_id" TEXT,
  "locale" TEXT NOT NULL DEFAULT 'en',
  "search_type" TEXT NOT NULL DEFAULT 'FULL_TEXT',
  "results_count" INTEGER NOT NULL DEFAULT 0,
  "clicked_position" INTEGER,
  "clicked_entity_type" TEXT,
  "clicked_entity_id" INTEGER,
  "zero_results" BOOLEAN NOT NULL DEFAULT false,
  "duration_ms" INTEGER,
  "filters" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "search_queries_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "search_queries_tenant_id_idx" ON "search_queries"("tenant_id");
CREATE INDEX IF NOT EXISTS "search_queries_normalized_query_idx" ON "search_queries"("normalized_query");
CREATE INDEX IF NOT EXISTS "search_queries_zero_results_created_at_idx" ON "search_queries"("zero_results", "created_at");
CREATE INDEX IF NOT EXISTS "search_queries_created_at_idx" ON "search_queries"("created_at");

-- ---------- STEP 171: search merchandising ----------
CREATE TABLE IF NOT EXISTS "search_merchandising_rules" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "name" TEXT NOT NULL,
  "query_pattern" TEXT NOT NULL,
  "match_type" TEXT NOT NULL DEFAULT 'EXACT',
  "rule_type" TEXT NOT NULL DEFAULT 'PIN',
  "entity_type" TEXT NOT NULL DEFAULT 'product',
  "pinned_ids" JSONB NOT NULL DEFAULT '[]',
  "buried_ids" JSONB NOT NULL DEFAULT '[]',
  "boost_factor" DECIMAL(6,3),
  "locale" TEXT NOT NULL DEFAULT 'en',
  "priority" INTEGER NOT NULL DEFAULT 0,
  "starts_at" TIMESTAMP(3),
  "ends_at" TIMESTAMP(3),
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "search_merchandising_rules_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "search_merchandising_rules_tenant_id_idx" ON "search_merchandising_rules"("tenant_id");
CREATE INDEX IF NOT EXISTS "search_merchandising_rules_query_pattern_idx" ON "search_merchandising_rules"("query_pattern");
CREATE INDEX IF NOT EXISTS "search_merchandising_rules_is_active_priority_idx" ON "search_merchandising_rules"("is_active", "priority");

-- ---------- STEP 174: form -> workflow binding ----------
CREATE TABLE IF NOT EXISTS "workflow_forms" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "form_id" INTEGER NOT NULL,
  "workflow_key" TEXT NOT NULL,
  "trigger_event" TEXT NOT NULL DEFAULT 'ON_SUBMIT',
  "approval_steps" JSONB NOT NULL DEFAULT '[]',
  "auto_approve_rule" JSONB,
  "escalation_after_hours" INTEGER,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "workflow_forms_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "workflow_forms_form_id_workflow_key_key"
  ON "workflow_forms"("form_id", "workflow_key");
CREATE INDEX IF NOT EXISTS "workflow_forms_tenant_id_idx" ON "workflow_forms"("tenant_id");
CREATE INDEX IF NOT EXISTS "workflow_forms_is_active_idx" ON "workflow_forms"("is_active");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'workflow_forms_form_id_fkey' AND table_name = 'workflow_forms'
  ) THEN
    ALTER TABLE "workflow_forms"
      ADD CONSTRAINT "workflow_forms_form_id_fkey"
      FOREIGN KEY ("form_id") REFERENCES "dynamic_forms"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- ---------- STEP 188: meetings ----------
CREATE TABLE IF NOT EXISTS "meetings" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "workspace_id" INTEGER,
  "session_id" INTEGER,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "host_id" INTEGER NOT NULL,
  "meeting_type" TEXT NOT NULL DEFAULT 'VIDEO',
  "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
  "scheduled_start" TIMESTAMP(3),
  "scheduled_end" TIMESTAMP(3),
  "started_at" TIMESTAMP(3),
  "ended_at" TIMESTAMP(3),
  "timezone" TEXT NOT NULL DEFAULT 'Africa/Lagos',
  "join_code" TEXT,
  "participants" JSONB NOT NULL DEFAULT '[]',
  "is_recorded" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "meetings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "meetings_join_code_key" ON "meetings"("join_code");
CREATE INDEX IF NOT EXISTS "meetings_tenant_id_idx" ON "meetings"("tenant_id");
CREATE INDEX IF NOT EXISTS "meetings_host_id_idx" ON "meetings"("host_id");
CREATE INDEX IF NOT EXISTS "meetings_status_scheduled_start_idx" ON "meetings"("status", "scheduled_start");
CREATE INDEX IF NOT EXISTS "meetings_workspace_id_idx" ON "meetings"("workspace_id");

-- ---------- STEP 188: meeting recordings ----------
CREATE TABLE IF NOT EXISTS "meeting_recordings" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "meeting_id" INTEGER NOT NULL,
  "storage_key" TEXT NOT NULL,
  "playback_url" TEXT,
  "format" TEXT NOT NULL DEFAULT 'mp4',
  "duration_seconds" INTEGER,
  "size_bytes" BIGINT,
  "status" TEXT NOT NULL DEFAULT 'PROCESSING',
  "transcript_status" TEXT NOT NULL DEFAULT 'PENDING',
  "transcript_text" TEXT,
  "ai_summary" TEXT,
  "retention_expires_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "meeting_recordings_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "meeting_recordings_tenant_id_idx" ON "meeting_recordings"("tenant_id");
CREATE INDEX IF NOT EXISTS "meeting_recordings_meeting_id_idx" ON "meeting_recordings"("meeting_id");
CREATE INDEX IF NOT EXISTS "meeting_recordings_status_idx" ON "meeting_recordings"("status");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.table_constraints
    WHERE constraint_name = 'meeting_recordings_meeting_id_fkey' AND table_name = 'meeting_recordings'
  ) THEN
    ALTER TABLE "meeting_recordings"
      ADD CONSTRAINT "meeting_recordings_meeting_id_fkey"
      FOREIGN KEY ("meeting_id") REFERENCES "meetings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- ---------- STEP 188: shared documents (live co-editing) ----------
CREATE TABLE IF NOT EXISTS "shared_documents" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "workspace_id" INTEGER,
  "title" TEXT NOT NULL,
  "doc_type" TEXT NOT NULL DEFAULT 'TEXT',
  "content" TEXT,
  "content_format" TEXT NOT NULL DEFAULT 'MARKDOWN',
  "revision" INTEGER NOT NULL DEFAULT 1,
  "owner_id" INTEGER NOT NULL,
  "collaborators" JSONB NOT NULL DEFAULT '[]',
  "access_level" TEXT NOT NULL DEFAULT 'WORKSPACE',
  "share_token" TEXT,
  "is_locked" BOOLEAN NOT NULL DEFAULT false,
  "locked_by" INTEGER,
  "last_edited_by" INTEGER,
  "last_edited_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "shared_documents_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "shared_documents_share_token_key" ON "shared_documents"("share_token");
CREATE INDEX IF NOT EXISTS "shared_documents_tenant_id_idx" ON "shared_documents"("tenant_id");
CREATE INDEX IF NOT EXISTS "shared_documents_workspace_id_idx" ON "shared_documents"("workspace_id");
CREATE INDEX IF NOT EXISTS "shared_documents_owner_id_idx" ON "shared_documents"("owner_id");

-- ============================================================
-- Tenant isolation -- identical doctrine/role to every other WMPC module.
-- ============================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'wmpc_runtime') THEN
    CREATE ROLE wmpc_runtime NOLOGIN;
  END IF;
END $$;

-- Explicit per-table statements (NOT a dynamic loop): the RLS integrity test
-- in tests/tenantRlsMigrationIntegrity.test.ts statically greps migrations for
-- literal CREATE POLICY tenant_isolation statements to prove 100% coverage of every
-- tenant-bound table. A `DO $$ ... EXECUTE format()` loop is invisible to that
-- check, so coverage would silently read as a gap. Verbosity here buys a
-- static guarantee.

GRANT SELECT, INSERT, UPDATE, DELETE ON "search_queries" TO wmpc_runtime;
GRANT USAGE, SELECT ON SEQUENCE "search_queries_id_seq" TO wmpc_runtime;
ALTER TABLE "search_queries" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "search_queries";
CREATE POLICY tenant_isolation ON "search_queries" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON "search_merchandising_rules" TO wmpc_runtime;
GRANT USAGE, SELECT ON SEQUENCE "search_merchandising_rules_id_seq" TO wmpc_runtime;
ALTER TABLE "search_merchandising_rules" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "search_merchandising_rules";
CREATE POLICY tenant_isolation ON "search_merchandising_rules" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON "workflow_forms" TO wmpc_runtime;
GRANT USAGE, SELECT ON SEQUENCE "workflow_forms_id_seq" TO wmpc_runtime;
ALTER TABLE "workflow_forms" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "workflow_forms";
CREATE POLICY tenant_isolation ON "workflow_forms" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON "meetings" TO wmpc_runtime;
GRANT USAGE, SELECT ON SEQUENCE "meetings_id_seq" TO wmpc_runtime;
ALTER TABLE "meetings" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "meetings";
CREATE POLICY tenant_isolation ON "meetings" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON "meeting_recordings" TO wmpc_runtime;
GRANT USAGE, SELECT ON SEQUENCE "meeting_recordings_id_seq" TO wmpc_runtime;
ALTER TABLE "meeting_recordings" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "meeting_recordings";
CREATE POLICY tenant_isolation ON "meeting_recordings" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin());

GRANT SELECT, INSERT, UPDATE, DELETE ON "shared_documents" TO wmpc_runtime;
GRANT USAGE, SELECT ON SEQUENCE "shared_documents_id_seq" TO wmpc_runtime;
ALTER TABLE "shared_documents" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "shared_documents";
CREATE POLICY tenant_isolation ON "shared_documents" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin());
