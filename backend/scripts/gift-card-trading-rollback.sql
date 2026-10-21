-- ============================================================
-- Rollback Script — Gift Card Trading, Redemption & Payout System
-- Session 38
--
-- PRE-FLIGHT REQUIREMENT:
--   1. Pause new submissions (`gift_card_trading_controls.enabled = false`).
--   2. Settle or cancel all non-terminal redemptions & withdrawals.
--   3. Export full reconciliation archive before dropping tables.
--   Note: Wallet & WalletLedger entries in WMPC's core financial ledger
--   are NEVER deleted by module rollback.
-- ============================================================

BEGIN;

DROP TABLE IF EXISTS "wallet_withdrawal_webhook_events" CASCADE;
DROP TABLE IF EXISTS "wallet_withdrawals" CASCADE;
DROP TABLE IF EXISTS "customer_bank_accounts" CASCADE;
DROP TABLE IF EXISTS "gift_card_trade_reconciliations" CASCADE;
DROP TABLE IF EXISTS "gift_card_trade_webhook_events" CASCADE;
DROP TABLE IF EXISTS "gift_card_trade_status_events" CASCADE;
DROP TABLE IF EXISTS "gift_card_trade_redemptions" CASCADE;
DROP TABLE IF EXISTS "gift_card_trade_quotes" CASCADE;
DROP TABLE IF EXISTS "gift_card_trade_rate_history" CASCADE;
DROP TABLE IF EXISTS "gift_card_trade_products" CASCADE;
DROP TABLE IF EXISTS "gift_card_trade_providers" CASCADE;

DROP TYPE IF EXISTS "WalletWithdrawalStatus";
DROP TYPE IF EXISTS "BankAccountVerificationStatus";
DROP TYPE IF EXISTS "GiftCardTradeReconciliationStatus";
DROP TYPE IF EXISTS "GiftCardTradeQuoteStatus";
DROP TYPE IF EXISTS "GiftCardTradeStatus";

COMMIT;
