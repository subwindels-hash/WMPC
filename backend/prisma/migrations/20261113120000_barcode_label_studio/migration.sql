-- ============================================================
-- WMPC — WINDELS Barcode & Label Studio (2026-11-13)
--
-- Three additive tables behind the Barcode & Label Studio:
-- saved label templates, generation history metadata and CSV
-- bulk-generation jobs. No generated document (PNG/SVG/PDF) is
-- ever persisted — renders happen in-request and only activity
-- metadata is recorded, so there is no file store to authorise,
-- leak or expire.
--
-- All three ship ENABLE + FORCE ROW LEVEL SECURITY with the
-- standard `tenant_isolation` policy: a template or history row
-- attributed to the wrong tenant must not leak across tenants.
-- A guest row (NULL tenant) is readable only under the platform
-- context or a super admin, exactly like the other studio
-- surfaces' data.
-- ============================================================

CREATE TABLE IF NOT EXISTS "barcode_label_templates" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "user_id" INTEGER NOT NULL,
  "name" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "scope" TEXT NOT NULL DEFAULT 'PRIVATE',
  "definition" JSONB NOT NULL,
  "is_default" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "barcode_label_templates_user_id_idx"
  ON "barcode_label_templates"("user_id");
CREATE INDEX IF NOT EXISTS "barcode_label_templates_tenant_id_idx"
  ON "barcode_label_templates"("tenant_id");
CREATE INDEX IF NOT EXISTS "barcode_label_templates_scope_idx"
  ON "barcode_label_templates"("scope");

CREATE TABLE IF NOT EXISTS "barcode_generation_records" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "user_id" INTEGER NOT NULL,
  "kind" TEXT NOT NULL,
  "symbology" TEXT,
  "summary" JSONB NOT NULL DEFAULT '{}',
  "output_format" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'SUCCESS',
  "error_code" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "barcode_generation_records_user_id_created_at_idx"
  ON "barcode_generation_records"("user_id", "created_at");
CREATE INDEX IF NOT EXISTS "barcode_generation_records_tenant_id_idx"
  ON "barcode_generation_records"("tenant_id");
CREATE INDEX IF NOT EXISTS "barcode_generation_records_kind_created_at_idx"
  ON "barcode_generation_records"("kind", "created_at");

CREATE TABLE IF NOT EXISTS "barcode_bulk_jobs" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "user_id" INTEGER NOT NULL,
  "kind" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'QUEUED',
  "total_rows" INTEGER NOT NULL DEFAULT 0,
  "processed_rows" INTEGER NOT NULL DEFAULT 0,
  "failed_rows" INTEGER NOT NULL DEFAULT 0,
  "results" JSONB NOT NULL DEFAULT '[]',
  "options" JSONB NOT NULL DEFAULT '{}',
  "error" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "barcode_bulk_jobs_user_id_created_at_idx"
  ON "barcode_bulk_jobs"("user_id", "created_at");
CREATE INDEX IF NOT EXISTS "barcode_bulk_jobs_status_idx"
  ON "barcode_bulk_jobs"("status");
CREATE INDEX IF NOT EXISTS "barcode_bulk_jobs_tenant_id_idx"
  ON "barcode_bulk_jobs"("tenant_id");

ALTER TABLE "barcode_label_templates" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "barcode_label_templates" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "barcode_label_templates";
CREATE POLICY tenant_isolation ON "barcode_label_templates" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR ( "tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL) OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());

ALTER TABLE "barcode_generation_records" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "barcode_generation_records" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "barcode_generation_records";
CREATE POLICY tenant_isolation ON "barcode_generation_records" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR ( "tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL) OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());

ALTER TABLE "barcode_bulk_jobs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "barcode_bulk_jobs" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "barcode_bulk_jobs";
CREATE POLICY tenant_isolation ON "barcode_bulk_jobs" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR ( "tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL) OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());

DO $$ BEGIN
  GRANT SELECT, INSERT, UPDATE, DELETE ON
    "barcode_label_templates", "barcode_generation_records", "barcode_bulk_jobs"
    TO wmpc_runtime;
  GRANT USAGE, SELECT ON SEQUENCE
    "barcode_label_templates_id_seq", "barcode_generation_records_id_seq", "barcode_bulk_jobs_id_seq"
    TO wmpc_runtime;
EXCEPTION WHEN undefined_object THEN NULL; END $$;
