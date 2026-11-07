-- ============================================================
-- WMPC Gift Card — publish the seven UK pound denominations.
--
-- The FX-pricing migration retires every non-USD LEGACY_SEED ladder when no
-- audited exchange rate can be resolved, because those old values came from a
-- hardcoded multiplier (a $5 card offered as £5, ₦5,000, €5 …). The UK
-- catalogue is different: £5 / £10 / £20 / £50 / £100 / £500 / £1,000 is a
-- deliberate, administrator-approved commercial ladder, not a USD conversion.
--
-- Mark the existing GBP rows ADMIN_FIXED and put them back on sale. That is the
-- provenance the service layer already understands:
--   * seedGiftCardCatalogue() leaves derived/pinned ladders alone (it only
--     retires active LEGACY_SEED rows with no rate),
--   * refreshGiftCardDenominationLadders() reports ADMIN_FIXED and never
--     re-prices a pinned ladder,
--   * denominationProvenance() tells the buyer/admin it was pinned by an admin.
--
-- No FX rate is invented: the FX columns stay NULL. Issued cards, purchases and
-- checkout products are untouched; only the sellable catalogue rows change.
-- Idempotent, and it never overwrites a ladder an admin has already pinned or
-- derived.
-- ============================================================

SELECT set_config('app.platform_role', 'SUPER_ADMIN', true);

UPDATE "gift_card_denominations" AS d
   SET "derivation" = 'ADMIN_FIXED',
       "is_active" = true,
       "superseded_at" = NULL,
       "superseded_by_id" = NULL,
       "base_currency" = 'GBP',
       "base_face_value" = d."face_value",
       "tier_index" = d."sort_order",
       "fx_rate" = NULL,
       "fx_provider" = NULL,
       "fx_source" = NULL,
       "fx_retrieved_at" = NULL,
       "fx_derived_at" = NULL,
       "updated_at" = CURRENT_TIMESTAMP
 WHERE d."product_id" = (SELECT "id" FROM "gift_card_products" WHERE "code" = 'WMPC-GIFT-CARD')
   AND d."currency" = 'GBP'
   AND d."region_code" = 'GLOBAL'
   AND d."face_value" IN (5, 10, 20, 50, 100, 500, 1000)
   AND d."derivation" = 'LEGACY_SEED';
