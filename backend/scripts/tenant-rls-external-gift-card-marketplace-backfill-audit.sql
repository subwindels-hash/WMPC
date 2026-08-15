-- ============================================================
-- External Gift Card Marketplace — backfill audit (new tables are
-- created tenant-stamped by the service layer, so this audit is the
-- SELECT-only classifier for any legacy/unstamped rows: expect zero).
-- ============================================================
SELECT 'external_gift_card_providers' AS table_name
UNION ALL SELECT 'external_gift_card_brands'
UNION ALL SELECT 'external_gift_card_products'
UNION ALL SELECT 'external_gift_card_denominations'
UNION ALL SELECT 'external_gift_card_pricing_rules'
UNION ALL SELECT 'external_gift_card_marketplace_orders'
UNION ALL SELECT 'external_gift_card_transactions'
UNION ALL SELECT 'external_gift_card_deliveries'
UNION ALL SELECT 'external_gift_card_webhook_events'
UNION ALL SELECT 'external_gift_card_catalog_syncs';
