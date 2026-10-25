-- ============================================================
-- Gift Card Store (20261024120000_gift_card_store) — backfill audit
--
-- Five tenant-bound RLS tables were added by that migration with no
-- accompanying audit file, which broke the coverage invariant locked by
-- tests/tenantRlsBackfillAuditCoverage.test.ts (every RLS table must appear in
-- exactly one audit file). This is that missing audit.
--
-- The tables are brand new, so a fresh database returns zero rows in every
-- bucket. They are catalogue/pricing data for the first-party gift-card store:
-- none of them references wallets, wallet_transactions, escrow or
-- payment_transactions, so a NULL-tenant row here can never move a balance.
--
-- SELECT-only: this file never mutates rows. Classification buckets follow
-- scripts/pg-evidence/backfill-classify.mjs (PLATFORM_GLOBAL / INHERITABLE /
-- MANUAL_QUEUE).
--   gift_card_products      INHERITABLE(fk) -- from the owning vendor/tenant
--   gift_card_denominations INHERITABLE(fk) -- from gift_card_products
--   gift_card_regions       INHERITABLE(fk) -- from gift_card_products
--   gift_card_fx_policies   INHERITABLE(fk) -- from gift_card_products
--   gift_card_purchases     INHERITABLE(fk) -- from gift_card_products + users
-- ============================================================

-- 1. Rows with no tenant attribution (expect 0 on a fresh install).
SELECT 'gift_card_products' AS table_name, COUNT(*) AS null_tenant_rows
FROM "gift_card_products" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'gift_card_denominations', COUNT(*)
FROM "gift_card_denominations" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'gift_card_regions', COUNT(*)
FROM "gift_card_regions" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'gift_card_fx_policies', COUNT(*)
FROM "gift_card_fx_policies" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'gift_card_purchases', COUNT(*)
FROM "gift_card_purchases" WHERE "tenant_id" IS NULL;

-- 2. Total rows per table (context for the unattributed count above).
SELECT 'gift_card_products' AS table_name, COUNT(*) AS total_rows
FROM "gift_card_products"
UNION ALL
SELECT 'gift_card_denominations', COUNT(*) FROM "gift_card_denominations"
UNION ALL
SELECT 'gift_card_regions', COUNT(*) FROM "gift_card_regions"
UNION ALL
SELECT 'gift_card_fx_policies', COUNT(*) FROM "gift_card_fx_policies"
UNION ALL
SELECT 'gift_card_purchases', COUNT(*) FROM "gift_card_purchases";
