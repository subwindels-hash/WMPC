-- ============================================================
-- WMPC — Promotional shopping carousel (WEB homepage only)
--
-- Scope (additive only — no existing column, table, index or policy is
-- dropped or rewritten):
--   • banner_ads gains the card copy/treatment/order columns the web
--     marketplace homepage carousel needs.
--
-- Why banner_ads: the platform already has an admin-managed banner/campaign
-- authority (`banner_ads` + Step 67 monetization service, admin RBAC, audit
-- rows and scheduling windows). The carousel is a PLACEMENT of that authority
-- (`placement = 'HOMEPAGE_CAROUSEL'`), not a second promotional system.
--
-- Every new column is nullable (or defaulted) so existing
-- STOREFRONT_TOP / CATEGORY / SIDEBAR banners keep serving unchanged, and
-- RLS on `banner_ads` already covers the new data — no policy work is needed.
--
-- The carousel is rendered only by the web application. Nothing here is read
-- by the mobile app.
--
-- Rollback (safe — every value in the new columns can be re-entered):
--   DROP INDEX IF EXISTS "banner_ads_placement_is_active_display_order_idx";
--   ALTER TABLE "banner_ads"
--     DROP COLUMN IF EXISTS "background_color",
--     DROP COLUMN IF EXISTS "archived_at",
--     DROP COLUMN IF EXISTS "body",
--     DROP COLUMN IF EXISTS "display_order",
--     DROP COLUMN IF EXISTS "eyebrow",
--     DROP COLUMN IF EXISTS "image_alt",
--     DROP COLUMN IF EXISTS "ink",
--     DROP COLUMN IF EXISTS "offer_text";
-- ============================================================

ALTER TABLE "banner_ads"
  ADD COLUMN IF NOT EXISTS "eyebrow"          TEXT,
  ADD COLUMN IF NOT EXISTS "body"             TEXT,
  ADD COLUMN IF NOT EXISTS "offer_text"       TEXT,
  ADD COLUMN IF NOT EXISTS "image_alt"        TEXT,
  ADD COLUMN IF NOT EXISTS "background_color" TEXT,
  ADD COLUMN IF NOT EXISTS "ink"              TEXT,
  ADD COLUMN IF NOT EXISTS "display_order"    INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "archived_at"      TIMESTAMP(3);

-- Shoppers read "live cards for this placement, in display order"; admins read
-- "everything not archived for this placement". One composite index serves both.
CREATE INDEX IF NOT EXISTS "banner_ads_placement_is_active_display_order_idx"
  ON "banner_ads" ("placement", "is_active", "display_order");
