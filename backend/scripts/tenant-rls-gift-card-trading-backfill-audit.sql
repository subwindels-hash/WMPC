-- ============================================================
-- Tenant RLS Backfill Audit — Gift Card Trading & Payout Tables
-- Audits every one of the 11 new FORCE-RLS tables. Provider catalogue,
-- provider health, rate history, webhook and reconciliation records are
-- platform operations; customer quote/redemption/bank/withdrawal rows must
-- carry the customer's resolved tenant_id.
-- ============================================================

SELECT 'gift_card_trade_providers' AS table_name, COUNT(*) AS null_tenant_rows
  FROM "gift_card_trade_providers" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'gift_card_trade_products', COUNT(*)
  FROM "gift_card_trade_products" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'gift_card_trade_rate_history', COUNT(*)
  FROM "gift_card_trade_rate_history" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'gift_card_trade_quotes', COUNT(*)
  FROM "gift_card_trade_quotes" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'gift_card_trade_redemptions', COUNT(*)
  FROM "gift_card_trade_redemptions" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'gift_card_trade_status_events', COUNT(*)
  FROM "gift_card_trade_status_events" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'gift_card_trade_webhook_events', COUNT(*)
  FROM "gift_card_trade_webhook_events" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'gift_card_trade_reconciliations', COUNT(*)
  FROM "gift_card_trade_reconciliations" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'customer_bank_accounts', COUNT(*)
  FROM "customer_bank_accounts" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'wallet_withdrawals', COUNT(*)
  FROM "wallet_withdrawals" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'wallet_withdrawal_webhook_events', COUNT(*)
  FROM "wallet_withdrawal_webhook_events" WHERE "tenant_id" IS NULL;
