-- ============================================================
-- Customer Marketplace Experience & Mobile App update — ROLLBACK
-- Drops the new preference/contact tables and the banner targeting columns.
-- Existing banner rows, orders, wallets and tickets are untouched.
-- ============================================================
DROP TABLE IF EXISTS "contact_messages";
DROP TABLE IF EXISTS "customer_preferences";

DROP INDEX IF EXISTS "banner_ads_is_active_start_at_end_at_idx";
ALTER TABLE "banner_ads" DROP COLUMN IF EXISTS "target_cities";
ALTER TABLE "banner_ads" DROP COLUMN IF EXISTS "target_states";
ALTER TABLE "banner_ads" DROP COLUMN IF EXISTS "target_countries";
ALTER TABLE "banner_ads" DROP COLUMN IF EXISTS "target_audience";
ALTER TABLE "banner_ads" DROP COLUMN IF EXISTS "priority";
ALTER TABLE "banner_ads" DROP COLUMN IF EXISTS "destination_id";
ALTER TABLE "banner_ads" DROP COLUMN IF EXISTS "destination_type";
ALTER TABLE "banner_ads" DROP COLUMN IF EXISTS "description";
