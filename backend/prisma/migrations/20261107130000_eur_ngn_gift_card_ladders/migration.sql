-- ============================================================
-- WMPC Gift Card — publish the requested EUR and NGN ladders.
--
-- Like the GBP ladder, these are deliberate administrator-approved commercial
-- face values, not USD conversions. The FX-pricing migration retires every
-- non-USD LEGACY_SEED ladder when no audited exchange rate is available, so
-- the rows must be marked ADMIN_FIXED and put back on sale:
--   * seedGiftCardCatalogue() leaves pinned ladders alone,
--   * refreshGiftCardDenominationLadders() reports ADMIN_FIXED and never
--     re-prices them,
--   * denominationProvenance() discloses the pin to buyers/admins.
--
-- Requested values:
--   EUR: 5, 10, 20, 50, 100, 500, 1000
--   NGN: 5000, 10000, 20000, 50000, 100000
--
-- Only those values are published. The two higher NGN LEGACY_SEED rows
-- (500000, 1000000) stay off sale because they were not requested. No FX rate
-- is invented: all FX columns remain NULL. Issued cards, purchases and
-- checkout products are untouched. Idempotent, and it never overwrites a
-- ladder an admin has already pinned or derived.
-- ============================================================

SELECT set_config('app.platform_role', 'SUPER_ADMIN', true);

UPDATE "gift_card_denominations" AS d
   SET "derivation" = 'ADMIN_FIXED',
       "is_active" = true,
       "superseded_at" = NULL,
       "superseded_by_id" = NULL,
       "base_currency" = d."currency",
       "base_face_value" = d."face_value",
       "tier_index" = d."sort_order",
       "fx_rate" = NULL,
       "fx_provider" = NULL,
       "fx_source" = NULL,
       "fx_retrieved_at" = NULL,
       "fx_derived_at" = NULL,
       "updated_at" = CURRENT_TIMESTAMP
 WHERE d."product_id" = (SELECT "id" FROM "gift_card_products" WHERE "code" = 'WMPC-GIFT-CARD')
   AND d."region_code" = 'GLOBAL'
   AND d."derivation" = 'LEGACY_SEED'
   AND (
     (d."currency" = 'EUR' AND d."face_value" IN (5, 10, 20, 50, 100, 500, 1000))
     OR
     (d."currency" = 'NGN' AND d."face_value" IN (5000, 10000, 20000, 50000, 100000))
   );
