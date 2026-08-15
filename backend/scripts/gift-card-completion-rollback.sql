-- Rollback for 20260815050000_gift_card_completion (session 35).
BEGIN;
DROP TABLE IF EXISTS "gift_card_breakage_forecasts";
DROP TABLE IF EXISTS "gift_card_program_issuances";
DROP TABLE IF EXISTS "gift_card_reloads";
ALTER TABLE "corporate_gift_card_programs" DROP COLUMN IF EXISTS "aml_threshold";
ALTER TABLE "corporate_gift_card_programs" DROP COLUMN IF EXISTS "kyc_status";
ALTER TABLE "corporate_gift_card_programs" DROP COLUMN IF EXISTS "requires_approval";
ALTER TABLE "gift_cards" DROP COLUMN IF EXISTS "expiry_reminder_sent_at";
ALTER TABLE "gift_cards" DROP COLUMN IF EXISTS "reloaded_amount";
ALTER TABLE "gift_cards" DROP COLUMN IF EXISTS "pin_failed_attempts";
ALTER TABLE "gift_cards" DROP COLUMN IF EXISTS "pin_hash";
COMMIT;
