-- ============================================================
-- WMPC — 31-department marketplace catalogue (categories + artwork)
--
-- Scope (additive only — no existing column, table, index, policy or row is
-- dropped, renamed or rewritten):
--   • product_categories gains the presentation, ordering and SEO columns the
--     full catalogue needs (description, card artwork + alt, landing banner +
--     alt, compact icon, tree level, sort order, featured flag, SEO copy).
--   • Two covering indexes so the storefront can read "active categories in
--     display order" and "children of this parent in display order" without a
--     sort step on every catalog, search and mega-menu request.
--
-- Why here: `product_categories` is already the single catalogue authority
-- read by GET /products/categories on every storefront surface (homepage
-- rails, desktop mega-menu, mobile drawer, /categories, product filters,
-- vendor listing forms). Extending that table keeps one source of truth
-- instead of adding a parallel presentation table that could drift.
--
-- Every new column is nullable or defaulted, so existing rows — and every
-- product and vendor already linked to them by category_id — keep serving
-- unchanged. Child categories intentionally leave image_url NULL and inherit
-- the nearest ancestor's artwork on the read path (see
-- src/services/categoryCatalogue.service.ts), which is why no NOT NULL
-- constraint is added.
--
-- Data: the 31 departments, 152 subcategories and 762 child categories are
-- loaded by the idempotent seeder (npm run db:seed:categories), not by this
-- migration, so an operator can re-run or repair the catalogue without
-- re-applying DDL.
--
-- Rollback (safe — nothing else depends on these columns):
--   DROP INDEX IF EXISTS "product_categories_is_active_sort_order_idx";
--   DROP INDEX IF EXISTS "product_categories_parent_id_sort_order_idx";
--   ALTER TABLE "product_categories"
--     DROP COLUMN IF EXISTS "description",
--     DROP COLUMN IF EXISTS "image_url",
--     DROP COLUMN IF EXISTS "image_alt",
--     DROP COLUMN IF EXISTS "banner_url",
--     DROP COLUMN IF EXISTS "banner_alt",
--     DROP COLUMN IF EXISTS "icon",
--     DROP COLUMN IF EXISTS "level",
--     DROP COLUMN IF EXISTS "sort_order",
--     DROP COLUMN IF EXISTS "is_featured",
--     DROP COLUMN IF EXISTS "seo_title",
--     DROP COLUMN IF EXISTS "seo_description";
-- ============================================================

ALTER TABLE "product_categories"
  ADD COLUMN IF NOT EXISTS "description"     TEXT,
  ADD COLUMN IF NOT EXISTS "image_url"       TEXT,
  ADD COLUMN IF NOT EXISTS "image_alt"       TEXT,
  ADD COLUMN IF NOT EXISTS "banner_url"      TEXT,
  ADD COLUMN IF NOT EXISTS "banner_alt"      TEXT,
  ADD COLUMN IF NOT EXISTS "icon"            TEXT,
  ADD COLUMN IF NOT EXISTS "level"           INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "sort_order"      INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "is_featured"     BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "seo_title"       TEXT,
  ADD COLUMN IF NOT EXISTS "seo_description" TEXT;

CREATE INDEX IF NOT EXISTS "product_categories_is_active_sort_order_idx"
  ON "product_categories" ("is_active", "sort_order");

CREATE INDEX IF NOT EXISTS "product_categories_parent_id_sort_order_idx"
  ON "product_categories" ("parent_id", "sort_order");
