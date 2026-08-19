-- ============================================================
-- Visual Store & Page Builder phase 2 (2026-08-19)
--
-- Completes the builder feature set the first pass left out:
--   • builder_media_assets          media library index (§38)
--   • builder_experiments/_variants document A/B testing (§26)
--
-- Popups, mega menus, loop datasets and the visual form designer needed no
-- new tables — they reuse builder_documents (kind POPUP/MENU) and the
-- existing dynamic_forms table.
--
-- Reversible via scripts/visual-builder-phase2-rollback.sql
-- ============================================================

DO $$ BEGIN
  CREATE TYPE "BuilderExperimentStatus" AS ENUM ('DRAFT', 'RUNNING', 'PAUSED', 'COMPLETED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "builder_media_assets" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "vendor_id" INTEGER,
  "url" TEXT NOT NULL,
  "filename" TEXT NOT NULL,
  "mime_type" TEXT NOT NULL,
  "size_bytes" INTEGER NOT NULL,
  "width" INTEGER,
  "height" INTEGER,
  "alt" TEXT,
  "folder" TEXT NOT NULL DEFAULT 'uncategorised',
  "uploaded_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "builder_media_assets_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "builder_experiments" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "vendor_id" INTEGER,
  "document_id" INTEGER NOT NULL,
  "name" TEXT NOT NULL,
  "goal" TEXT NOT NULL DEFAULT 'conversion',
  "status" "BuilderExperimentStatus" NOT NULL DEFAULT 'DRAFT',
  "started_at" TIMESTAMP(3),
  "ended_at" TIMESTAMP(3),
  "created_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "builder_experiments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "builder_experiment_variants" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "experiment_id" INTEGER NOT NULL,
  "key" TEXT NOT NULL,
  "document_id" INTEGER NOT NULL,
  "weight" INTEGER NOT NULL DEFAULT 50,
  "impressions" INTEGER NOT NULL DEFAULT 0,
  "conversions" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "builder_experiment_variants_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "builder_media_assets_tenant_id_idx" ON "builder_media_assets" ("tenant_id");
CREATE INDEX IF NOT EXISTS "builder_media_assets_vendor_id_folder_idx" ON "builder_media_assets" ("vendor_id", "folder");
CREATE INDEX IF NOT EXISTS "builder_experiments_tenant_id_idx" ON "builder_experiments" ("tenant_id");
CREATE INDEX IF NOT EXISTS "builder_experiments_document_id_status_idx" ON "builder_experiments" ("document_id", "status");
CREATE UNIQUE INDEX IF NOT EXISTS "builder_experiment_variants_experiment_id_key_key" ON "builder_experiment_variants" ("experiment_id", "key");
CREATE INDEX IF NOT EXISTS "builder_experiment_variants_tenant_id_idx" ON "builder_experiment_variants" ("tenant_id");

DO $$ BEGIN
  ALTER TABLE "builder_experiment_variants" ADD CONSTRAINT "builder_experiment_variants_experiment_id_fkey" FOREIGN KEY ("experiment_id") REFERENCES "builder_experiments" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------- Row Level Security ----------

ALTER TABLE "builder_media_assets" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "builder_media_assets";
CREATE POLICY tenant_isolation ON "builder_media_assets" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "builder_experiments" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "builder_experiments";
CREATE POLICY tenant_isolation ON "builder_experiments" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "builder_experiment_variants" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "builder_experiment_variants";
CREATE POLICY tenant_isolation ON "builder_experiment_variants" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
