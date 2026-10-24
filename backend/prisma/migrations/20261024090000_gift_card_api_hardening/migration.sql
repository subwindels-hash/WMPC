-- ============================================================
-- Gift Card Public API — authorization + financial-control hardening.
--
-- Closes the gaps found in the 2026-10-24 audit (docs/gift-card-public-api.md):
--
--   * developer_accounts: independent API / sandbox kill switches and the
--     configured ISSUANCE RULES for production (issuance disabled until a
--     super admin enables it; per-card and per-day amount caps; allowed
--     currencies). Production issuance is funded from the developer's own
--     WMPC wallet through the existing double-entry ledger — no value is
--     minted from nothing.
--   * gift_cards: unique issuance transaction reference + funding source so
--     cancellation refunds go back to whoever funded the card.
--   * gift_card_redemptions: which API credential performed a redemption
--     (authorizes reversals) and reversal linkage (refund rows point at the
--     redemption they reverse; cumulative reversals can never exceed it).
--
-- Additive + idempotent (IF NOT EXISTS). Existing rows keep current behaviour.
-- New columns inherit each table's existing tenant_isolation RLS policy.
-- ============================================================

ALTER TABLE "developer_accounts"
  ADD COLUMN IF NOT EXISTS "api_access_enabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "sandbox_access_enabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "production_issuance_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "max_issue_amount" DECIMAL(12,2),
  ADD COLUMN IF NOT EXISTS "daily_issue_limit" DECIMAL(12,2),
  ADD COLUMN IF NOT EXISTS "allowed_currencies" TEXT[] NOT NULL DEFAULT ARRAY['NGN']::TEXT[];

ALTER TABLE "gift_cards"
  ADD COLUMN IF NOT EXISTS "issuance_reference" TEXT,
  ADD COLUMN IF NOT EXISTS "funding_source" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "gift_cards_issuance_reference_key"
  ON "gift_cards"("issuance_reference");
CREATE INDEX IF NOT EXISTS "gift_cards_issuer_user_id_environment_idx"
  ON "gift_cards"("issuer_user_id", "environment");

ALTER TABLE "gift_card_redemptions"
  ADD COLUMN IF NOT EXISTS "api_key_id" INTEGER,
  ADD COLUMN IF NOT EXISTS "reversal_of_id" INTEGER;
CREATE INDEX IF NOT EXISTS "gift_card_redemptions_api_key_id_idx"
  ON "gift_card_redemptions"("api_key_id");
CREATE INDEX IF NOT EXISTS "gift_card_redemptions_reversal_of_id_idx"
  ON "gift_card_redemptions"("reversal_of_id");
