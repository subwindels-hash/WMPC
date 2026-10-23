-- Gift Card Public API — event routing provenance.
--
-- Webhook events (gift_card.created/activated/redeemed/cancelled/expired/
-- balance_changed) are delivered to the REGISTERED WEBHOOK ENDPOINTS OF THE
-- ISSUING DEVELOPER. That routing needs to know who issued each card; owner_id
-- only records the holder. Backfill: legacy cards issued by an admin/unknown
-- integrator stay NULL (no external event routing — internal flows unchanged).

ALTER TABLE "gift_cards"
  ADD COLUMN IF NOT EXISTS "issuer_user_id" INTEGER;
CREATE INDEX IF NOT EXISTS "gift_cards_issuer_user_id_idx"
  ON "gift_cards"("issuer_user_id");
