-- ============================================================
-- WMPC Gift Card — complete card information & expiration (session 35)
--
-- Adds the PUBLIC card identity + explicit issue date columns:
--   gift_cards.card_number  -- public serial (WMPC-GC-…), safe to display
--   gift_cards.issued_at    -- official issue date shown on the card
--
-- These are additive nullable columns carried by the regenerated
-- baseline for fresh installs; existing databases get them here
-- (idempotent no-ops on fresh installs).
--
-- Expiration itself is enforced in the service layer (central,
-- per-request checks + the expiry sweep in sweeps.job) — the column
-- was added by the first-party migration and is populated per the
-- admin-configurable expiration policy.
--
-- Reversible: scripts/gift-card-info-expiration-rollback.sql
-- ============================================================

ALTER TABLE "gift_cards" ADD COLUMN IF NOT EXISTS "card_number" TEXT;
ALTER TABLE "gift_cards" ADD COLUMN IF NOT EXISTS "issued_at" TIMESTAMP(3);
CREATE UNIQUE INDEX IF NOT EXISTS "gift_cards_card_number_key" ON "gift_cards"("card_number");
