-- Rollback for 20260815010000_gift_card_merchant_network (session 35).
-- Drops the seven tenant-bound tables introduced by the external merchant
-- payment network. The additive columns on gift_card_merchant_onboardings and
-- gift_card_redemptions are part of the regenerated baseline and are not
-- touched here.
BEGIN;
DROP TABLE IF EXISTS "gift_card_merchant_settlements";
DROP TABLE IF EXISTS "gift_card_webhook_events";
DROP TABLE IF EXISTS "gift_card_payment_ledger";
DROP TABLE IF EXISTS "gift_card_payment_refunds";
DROP TABLE IF EXISTS "gift_card_merchant_payments";
DROP TABLE IF EXISTS "gift_card_authorizations";
DROP TABLE IF EXISTS "gift_card_payment_intents";
COMMIT;
