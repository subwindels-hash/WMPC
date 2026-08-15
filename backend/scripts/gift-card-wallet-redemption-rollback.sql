-- Rollback for 20260815020000_gift_card_wallet_redemption (session 35).
BEGIN;
DROP TABLE IF EXISTS "gift_card_wallet_redemptions";
COMMIT;
