-- Backfill audit for 20260815000000_gift_card_first_party (SELECT-only).
--
-- Both tables are brand new (session 35, WMPC gift card scope correction),
-- so they start empty: there is no legacy row set to classify. This audit is
-- kept for coverage-invariant parity with every other RLS module
-- (tenantRlsBackfillAuditCoverage.test.ts) and to verify tenant attribution
-- once the tables carry real traffic.
--
-- Classification per the standard buckets:
--   gift_card_transfers          INHERITABLE(fk)  -- from users (from/to) or gift_cards
--   gift_card_redemption_attempts INHERITABLE(fk) -- from gift_cards

-- 1. Rows with no tenant attribution (expect 0 on a fresh install).
SELECT 'gift_card_transfers' AS table_name, COUNT(*) AS null_tenant_rows
FROM "gift_card_transfers" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'gift_card_redemption_attempts', COUNT(*)
FROM "gift_card_redemption_attempts" WHERE "tenant_id" IS NULL;

-- 2. Total rows per table (context for the unattributed count above).
SELECT 'gift_card_transfers' AS table_name, COUNT(*) AS total_rows
FROM "gift_card_transfers"
UNION ALL
SELECT 'gift_card_redemption_attempts', COUNT(*)
FROM "gift_card_redemption_attempts";
