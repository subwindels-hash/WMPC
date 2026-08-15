-- Rollback for 20260815000000_gift_card_first_party (session 35).
-- Drops the two tenant-bound tables introduced by the first-party gift card
-- ownership/security migration. The additive columns on gift_cards and
-- order_items are part of the regenerated baseline and are not touched here.
BEGIN;
DROP TABLE IF EXISTS "gift_card_redemption_attempts";
DROP TABLE IF EXISTS "gift_card_transfers";
COMMIT;
