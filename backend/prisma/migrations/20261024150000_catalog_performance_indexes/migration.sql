-- ============================================================
-- Catalog performance indexes (performance engineering, 2026-10)
--
-- Targets the measured hot paths:
--   * product search/browse filters status + category/vendor/type together
--     (previously only independent single-column indexes existed, so the
--     planner combined them via bitmap scans or fell back to seq scans);
--   * keyword search uses case-insensitive ILIKE across product names and
--     descriptions and vendor business names — pg_trgm GIN indexes turn
--     those into index scans instead of full-table sequential scans, which
--     matters as the catalog grows beyond the 3k-row benchmark size;
--   * flash-sale enrichment looks up active sales by product_id.
--
-- All indexes are created IF NOT EXISTS so the migration is idempotent.
-- Standard (non-concurrent) creation keeps the file compatible with the
-- transaction-wrapping offline migration runner; on a large production
-- table the DBA may choose CREATE INDEX CONCURRENTLY manually instead.
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Keyword search acceleration (trigram GIN supports ILIKE '%term%').
CREATE INDEX IF NOT EXISTS "products_name_trgm_idx" ON "products" USING gin ("name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "products_description_trgm_idx" ON "products" USING gin ("description" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "vendor_profiles_business_name_trgm_idx" ON "vendor_profiles" USING gin ("business_name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "vendor_profiles_what_are_you_selling_trgm_idx" ON "vendor_profiles" USING gin ("what_are_you_selling" gin_trgm_ops);

-- Composite B-tree indexes matching the real catalog filter combinations.
CREATE INDEX IF NOT EXISTS "products_status_category_id_idx" ON "products" ("status", "category_id");
CREATE INDEX IF NOT EXISTS "products_status_vendor_id_idx" ON "products" ("status", "vendor_id");
CREATE INDEX IF NOT EXISTS "products_status_product_type_idx" ON "products" ("status", "product_type");

-- Active flash-sale lookups by product (enrichment runs on every feed/search).
CREATE INDEX IF NOT EXISTS "flash_sales_active_product_idx" ON "flash_sales" ("product_id") WHERE "is_active" = true;
