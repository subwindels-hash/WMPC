-- ============================================================
-- External Gift Card Marketplace — ROLLBACK (reverse order)
-- Drops the 10 marketplace tables (child → parent). The internal
-- WMPC Gift Card system is untouched.
-- ============================================================
DROP TABLE IF EXISTS "external_gift_card_catalog_syncs";
DROP TABLE IF EXISTS "external_gift_card_webhook_events";
DROP TABLE IF EXISTS "external_gift_card_deliveries";
DROP TABLE IF EXISTS "external_gift_card_transactions";
DROP TABLE IF EXISTS "external_gift_card_marketplace_orders";
DROP TABLE IF EXISTS "external_gift_card_pricing_rules";
DROP TABLE IF EXISTS "external_gift_card_denominations";
DROP TABLE IF EXISTS "external_gift_card_products";
DROP TABLE IF EXISTS "external_gift_card_brands";
DROP TABLE IF EXISTS "external_gift_card_providers";
