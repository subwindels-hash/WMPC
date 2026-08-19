-- ============================================================
-- WINDELS Visual Store & Page Builder (2026-08-19)
--
-- Native Next.js/Node/Prisma storefront builder. Structured node trees (never
-- raw HTML), draft vs published columns, version history, per-store ownership,
-- reusable components and global design tokens.
--
-- Tenant-isolated with the standard tenant_isolation policy; the per-store
-- boundary is enforced above this by builder/permissions.ts + the query
-- planner. Reversible via scripts/visual-store-builder-rollback.sql
-- ============================================================

-- Enum: BuilderDocumentKind
DO $$ BEGIN
  CREATE TYPE "BuilderDocumentKind" AS ENUM ('PAGE', 'HOME', 'PRODUCT_TEMPLATE', 'CATEGORY_TEMPLATE', 'COLLECTION_TEMPLATE', 'LANDING', 'HEADER', 'FOOTER', 'POPUP', 'MENU', 'SECTION');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Enum: BuilderDocumentStatus
DO $$ BEGIN
  CREATE TYPE "BuilderDocumentStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'UNPUBLISHED', 'ARCHIVED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Table: BuilderDocument
CREATE TABLE IF NOT EXISTS "builder_documents" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "vendor_id" INTEGER,
  "kind" "BuilderDocumentKind" NOT NULL DEFAULT 'PAGE',
  "status" "BuilderDocumentStatus" NOT NULL DEFAULT 'DRAFT',
  "slug" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "draft_tree" JSONB NOT NULL DEFAULT '{}',
  "published_tree" JSONB,
  "seo" JSONB NOT NULL DEFAULT '{}',
  "settings" JSONB NOT NULL DEFAULT '{}',
  "conditions" JSONB NOT NULL DEFAULT '[]',
  "is_template" BOOLEAN NOT NULL DEFAULT false,
  "is_shared" BOOLEAN NOT NULL DEFAULT false,
  "draft_revision" INTEGER NOT NULL DEFAULT 0,
  "created_by" INTEGER,
  "published_by" INTEGER,
  "published_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "builder_documents_pkey" PRIMARY KEY ("id")
);

-- Table: BuilderDocumentVersion
CREATE TABLE IF NOT EXISTS "builder_document_versions" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "document_id" INTEGER NOT NULL,
  "version" INTEGER NOT NULL,
  "label" TEXT,
  "tree" JSONB NOT NULL,
  "seo" JSONB NOT NULL DEFAULT '{}',
  "settings" JSONB NOT NULL DEFAULT '{}',
  "reason" TEXT NOT NULL DEFAULT 'PUBLISH',
  "restored_from" INTEGER,
  "created_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "builder_document_versions_pkey" PRIMARY KEY ("id")
);

-- Table: BuilderComponent
CREATE TABLE IF NOT EXISTS "builder_components" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "vendor_id" INTEGER,
  "name" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "description" TEXT,
  "tree" JSONB NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'section',
  "is_shared" BOOLEAN NOT NULL DEFAULT false,
  "usage_count" INTEGER NOT NULL DEFAULT 0,
  "created_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "builder_components_pkey" PRIMARY KEY ("id")
);

-- Table: BuilderTheme
CREATE TABLE IF NOT EXISTS "builder_themes" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "vendor_id" INTEGER,
  "name" TEXT NOT NULL DEFAULT 'Default',
  "colors" JSONB NOT NULL DEFAULT '{}',
  "typography" JSONB NOT NULL DEFAULT '{}',
  "breakpoints" JSONB NOT NULL DEFAULT '{}',
  "custom_css" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "builder_themes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "builder_documents_vendor_id_kind_slug_key" ON "builder_documents" ("vendor_id", "kind", "slug");

CREATE INDEX IF NOT EXISTS "builder_documents_tenant_id_idx" ON "builder_documents" ("tenant_id");

CREATE INDEX IF NOT EXISTS "builder_documents_vendor_id_status_idx" ON "builder_documents" ("vendor_id", "status");

CREATE INDEX IF NOT EXISTS "builder_documents_kind_status_idx" ON "builder_documents" ("kind", "status");

CREATE UNIQUE INDEX IF NOT EXISTS "builder_document_versions_document_id_version_key" ON "builder_document_versions" ("document_id", "version");

CREATE INDEX IF NOT EXISTS "builder_document_versions_tenant_id_idx" ON "builder_document_versions" ("tenant_id");

CREATE INDEX IF NOT EXISTS "builder_document_versions_document_id_created_at_idx" ON "builder_document_versions" ("document_id", "created_at");

CREATE UNIQUE INDEX IF NOT EXISTS "builder_components_vendor_id_slug_key" ON "builder_components" ("vendor_id", "slug");

CREATE INDEX IF NOT EXISTS "builder_components_tenant_id_idx" ON "builder_components" ("tenant_id");

CREATE INDEX IF NOT EXISTS "builder_components_is_shared_idx" ON "builder_components" ("is_shared");

CREATE UNIQUE INDEX IF NOT EXISTS "builder_themes_vendor_id_key" ON "builder_themes" ("vendor_id");

CREATE INDEX IF NOT EXISTS "builder_themes_tenant_id_idx" ON "builder_themes" ("tenant_id");

DO $$ BEGIN
  ALTER TABLE "builder_document_versions" ADD CONSTRAINT "builder_document_versions_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "builder_documents" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;


-- ---------- Row Level Security ----------

ALTER TABLE "builder_documents" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "builder_documents";
CREATE POLICY tenant_isolation ON "builder_documents" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "builder_document_versions" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "builder_document_versions";
CREATE POLICY tenant_isolation ON "builder_document_versions" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "builder_components" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "builder_components";
CREATE POLICY tenant_isolation ON "builder_components" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "builder_themes" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "builder_themes";
CREATE POLICY tenant_isolation ON "builder_themes" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
