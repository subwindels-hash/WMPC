-- Rollback for 20260815030000_gift_card_info_expiration (session 35).
-- Drops the unique index + the two additive columns (null-safe — the columns
-- are nullable and no other table references them).
BEGIN;
DROP INDEX IF EXISTS "gift_cards_card_number_key";
ALTER TABLE "gift_cards" DROP COLUMN IF EXISTS "issued_at";
ALTER TABLE "gift_cards" DROP COLUMN IF EXISTS "card_number";
COMMIT;
