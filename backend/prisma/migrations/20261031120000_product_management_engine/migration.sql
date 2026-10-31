-- ============================================================
-- WMPC Product Posting & Management Engine (2026-10-31)
--
-- Additive and idempotent. No existing product, order, vendor or customer
-- row is rewritten: every new column is nullable or defaulted, and the new
-- tables start empty.
--
-- Fixes a live defect: productApproval.service transitions products to
-- APPROVED, but the ProductStatus enum never contained that value, so
-- Super Admin approval could not persist. APPROVED + SCHEDULED are added.
-- ============================================================

-- ---------- 1. ProductStatus: APPROVED + SCHEDULED ----------
ALTER TYPE "ProductStatus" ADD VALUE IF NOT EXISTS 'APPROVED';
ALTER TYPE "ProductStatus" ADD VALUE IF NOT EXISTS 'SCHEDULED';

-- ---------- 2. products: professional listing fields ----------
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "subtitle" TEXT;
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "short_description" TEXT;
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "sku" TEXT;
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "manufacturer" TEXT;
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "model_number" TEXT;
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "condition" TEXT NOT NULL DEFAULT 'NEW';
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "country_of_origin" TEXT;
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "warranty_info" TEXT;
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "sale_price" DECIMAL(12,2);
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "compare_at_price" DECIMAL(12,2);
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "cost_price" DECIMAL(12,2);
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "wholesale_price" DECIMAL(12,2);
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "promotion_starts_at" TIMESTAMP(3);
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "promotion_ends_at" TIMESTAMP(3);
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "min_order_qty" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "max_order_qty" INTEGER;
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "tax_class" TEXT NOT NULL DEFAULT 'STANDARD';
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "tax_inclusive" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "negotiable" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "allow_backorder" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "allow_preorder" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "preorder_release_at" TIMESTAMP(3);
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "scheduled_at" TIMESTAMP(3);
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "published_at" TIMESTAMP(3);
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "is_featured" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "quality_score" INTEGER NOT NULL DEFAULT 0;

-- A vendor's SKU is unique among that vendor's products (NULLs unrestricted).
CREATE UNIQUE INDEX IF NOT EXISTS "products_vendor_id_sku_key"
  ON "products" ("vendor_id", "sku") WHERE "sku" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "products_vendor_status_idx" ON "products" ("vendor_id", "status");
-- Plain index: a partial predicate referencing 'SCHEDULED' would be an
-- "unsafe use of new enum value" in the same transaction as ADD VALUE.
CREATE INDEX IF NOT EXISTS "products_scheduled_at_idx" ON "products" ("scheduled_at");

-- ---------- 3. product_variations: sellable-variation completeness ----------
ALTER TABLE "product_variations" ADD COLUMN IF NOT EXISTS "barcode" TEXT;
ALTER TABLE "product_variations" ADD COLUMN IF NOT EXISTS "regular_price" DECIMAL(12,2);
ALTER TABLE "product_variations" ADD COLUMN IF NOT EXISTS "sale_price" DECIMAL(12,2);
ALTER TABLE "product_variations" ADD COLUMN IF NOT EXISTS "length_cm" DECIMAL(8,2);
ALTER TABLE "product_variations" ADD COLUMN IF NOT EXISTS "width_cm" DECIMAL(8,2);
ALTER TABLE "product_variations" ADD COLUMN IF NOT EXISTS "height_cm" DECIMAL(8,2);
ALTER TABLE "product_variations" ADD COLUMN IF NOT EXISTS "image_url" TEXT;

-- ---------- 4. product_media: variants / dedupe / dimensions ----------
ALTER TABLE "product_media" ADD COLUMN IF NOT EXISTS "variants" JSONB;
ALTER TABLE "product_media" ADD COLUMN IF NOT EXISTS "content_hash" TEXT;
ALTER TABLE "product_media" ADD COLUMN IF NOT EXISTS "width" INTEGER;
ALTER TABLE "product_media" ADD COLUMN IF NOT EXISTS "height" INTEGER;
CREATE INDEX IF NOT EXISTS "product_media_content_hash_idx" ON "product_media" ("content_hash");

-- ---------- 5. product_drafts (DB-backed editor autosave) ----------
CREATE TABLE IF NOT EXISTS "product_drafts" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "vendor_id" INTEGER NOT NULL,
  "product_id" INTEGER REFERENCES "products"("id") ON DELETE SET NULL,
  "title" TEXT NOT NULL DEFAULT 'Untitled product',
  "step" INTEGER NOT NULL DEFAULT 0,
  "payload" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "product_drafts_vendor_id_updated_at_idx" ON "product_drafts" ("vendor_id", "updated_at");
CREATE INDEX IF NOT EXISTS "product_drafts_product_id_idx" ON "product_drafts" ("product_id");
CREATE INDEX IF NOT EXISTS "product_drafts_tenant_id_idx" ON "product_drafts" ("tenant_id");

-- ---------- 6. category_attribute_definitions ----------
CREATE TABLE IF NOT EXISTS "category_attribute_definitions" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "category_id" INTEGER NOT NULL REFERENCES "product_categories"("id") ON DELETE CASCADE,
  "name" TEXT NOT NULL,
  "field_type" TEXT NOT NULL DEFAULT 'text',
  "unit" TEXT,
  "options" JSONB,
  "is_required" BOOLEAN NOT NULL DEFAULT false,
  "is_searchable" BOOLEAN NOT NULL DEFAULT true,
  "is_filterable" BOOLEAN NOT NULL DEFAULT true,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "help_text" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "category_attribute_definitions_category_id_name_key" UNIQUE ("category_id", "name")
);
CREATE INDEX IF NOT EXISTS "category_attribute_definitions_category_id_sort_order_idx" ON "category_attribute_definitions" ("category_id", "sort_order");
CREATE INDEX IF NOT EXISTS "category_attribute_definitions_tenant_id_idx" ON "category_attribute_definitions" ("tenant_id");

-- ---------- 7. product_import_jobs + errors ----------
CREATE TABLE IF NOT EXISTS "product_import_jobs" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "vendor_id" INTEGER NOT NULL,
  "kind" TEXT NOT NULL DEFAULT 'IMPORT',
  "format" TEXT NOT NULL DEFAULT 'csv',
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "file_name" TEXT,
  "source_url" TEXT,
  "total_rows" INTEGER NOT NULL DEFAULT 0,
  "processed_rows" INTEGER NOT NULL DEFAULT 0,
  "succeeded_rows" INTEGER NOT NULL DEFAULT 0,
  "failed_rows" INTEGER NOT NULL DEFAULT 0,
  "mode" TEXT NOT NULL DEFAULT 'create',
  "mapping" JSONB,
  "preview" JSONB,
  "report" JSONB,
  "result_url" TEXT,
  "error" TEXT,
  "started_at" TIMESTAMP(3),
  "finished_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "product_import_jobs_vendor_id_created_at_idx" ON "product_import_jobs" ("vendor_id", "created_at");
CREATE INDEX IF NOT EXISTS "product_import_jobs_status_idx" ON "product_import_jobs" ("status");
CREATE INDEX IF NOT EXISTS "product_import_jobs_tenant_id_idx" ON "product_import_jobs" ("tenant_id");

CREATE TABLE IF NOT EXISTS "product_import_errors" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "job_id" INTEGER NOT NULL REFERENCES "product_import_jobs"("id") ON DELETE CASCADE,
  "row_number" INTEGER NOT NULL,
  "message" TEXT NOT NULL,
  "raw" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "product_import_errors_job_id_idx" ON "product_import_errors" ("job_id");
CREATE INDEX IF NOT EXISTS "product_import_errors_tenant_id_idx" ON "product_import_errors" ("tenant_id");

-- ---------- 8. product_promotion_requests ----------
CREATE TABLE IF NOT EXISTS "product_promotion_requests" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "product_id" INTEGER NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
  "vendor_id" INTEGER NOT NULL,
  "kind" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "note" TEXT,
  "decision_note" TEXT,
  "reviewed_by" INTEGER,
  "reviewed_at" TIMESTAMP(3),
  "starts_at" TIMESTAMP(3),
  "ends_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "product_promotion_requests_vendor_id_created_at_idx" ON "product_promotion_requests" ("vendor_id", "created_at");
CREATE INDEX IF NOT EXISTS "product_promotion_requests_status_idx" ON "product_promotion_requests" ("status");
CREATE INDEX IF NOT EXISTS "product_promotion_requests_tenant_id_idx" ON "product_promotion_requests" ("tenant_id");

-- ---------- 9. Row-level security (same pattern as the RLS migrations) ----------
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'product_drafts','category_attribute_definitions','product_import_jobs',
    'product_import_errors','product_promotion_requests'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format($policy$
      CREATE POLICY tenant_isolation ON %I FOR ALL TO wmpc_runtime
        USING (
          "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
          OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
          OR app_is_super_admin()
        )
        WITH CHECK (
          "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
          OR app_is_super_admin()
        )$policy$, t);
  END LOOP;
END $$;
