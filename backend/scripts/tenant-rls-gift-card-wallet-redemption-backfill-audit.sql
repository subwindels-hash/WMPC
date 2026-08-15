-- Backfill audit for 20260815020000_gift_card_wallet_redemption (SELECT-only).
-- Brand-new table (session 35) — starts empty; kept for coverage-invariant
-- parity (tenantRlsBackfillAuditCoverage.test.ts) and for post-launch
-- attribution checks.
-- Classification: INHERITABLE(fk) — from gift_cards / wallets / users.
SELECT 'gift_card_wallet_redemptions' AS table_name, COUNT(*) AS null_tenant_rows
FROM "gift_card_wallet_redemptions" WHERE "tenant_id" IS NULL;
SELECT 'gift_card_wallet_redemptions' AS table_name, COUNT(*) AS total_rows
FROM "gift_card_wallet_redemptions";
