-- ============================================================
-- WMPC Gift Card — publish the requested GHS / KES / ZAR / AED / INR ladder.
--
-- The original catalogue seeds for these currencies used different, larger
-- legacy tiers (e.g. GHS 50…10,000, INR 500…100,000). The request is the same
-- seven-value ladder in EVERY one of these currencies:
--   5, 10, 20, 50, 100, 500, 1000
--
-- So this is an UPSERT, not just a reactivation: rows for requested values that
-- already exist are repinned, and missing values are created. Unrequested
-- LEGACY_SEED rows are taken off sale (they have never been purchased). All 35
-- published rows are ADMIN_FIXED, so seedGiftCardCatalogue() and ladder refresh
-- leave them on sale without inventing an exchange rate.
--
-- Each currency keeps its own symbol; INR uses ₹ as requested:
--   GHS → GH₵, KES → KSh, ZAR → R, AED → د.إ, INR → ₹
-- The seven premium finishes follow the canonical tier order.
--
-- No FX rate is invented: all FX columns remain NULL. Issued cards, purchases
-- and checkout products are untouched. Idempotent via ON CONFLICT.
-- ============================================================

SELECT set_config('app.platform_role', 'SUPER_ADMIN', true);

-- Retire the superseded legacy tiers for these five currencies. The upsert
-- below immediately repins the requested values (including ones that already
-- exist), so only values outside the requested ladder stay off sale.
UPDATE "gift_card_denominations" AS d
   SET "is_active" = false,
       "superseded_at" = CURRENT_TIMESTAMP,
       "updated_at" = CURRENT_TIMESTAMP
 WHERE d."product_id" = (SELECT "id" FROM "gift_card_products" WHERE "code" = 'WMPC-GIFT-CARD')
   AND d."region_code" = 'GLOBAL'
   AND d."currency" IN ('GHS', 'KES', 'ZAR', 'AED', 'INR')
   AND d."derivation" = 'LEGACY_SEED';

INSERT INTO "gift_card_denominations" (
  "tenant_id", "product_id", "currency", "face_value", "region_code",
  "theme_key", "alternate_theme_keys", "label", "is_active", "sort_order",
  "checkout_product_id", "derivation", "base_currency", "base_face_value",
  "tier_index", "fx_rate", "fx_provider", "fx_source", "fx_retrieved_at",
  "fx_derived_at", "superseded_by_id", "superseded_at", "created_at", "updated_at"
)
SELECT
  NULL::int, p."id", v.currency, v.face_value, 'GLOBAL',
  v.theme_key, '[]'::jsonb, v.label, true, v.sort_order,
  NULL::int, 'ADMIN_FIXED', v.currency, v.face_value,
  v.sort_order, NULL::numeric, NULL::text, NULL::text, NULL::timestamp,
  NULL::timestamp, NULL::int, NULL::timestamp, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM (VALUES
  ('GHS', 5::numeric,    'PREMIUM_BLACK',   'GH₵5 — Premium Black',          0),
  ('GHS', 10::numeric,   'REAL_SILVER',     'GH₵10 — Real Silver',           1),
  ('GHS', 20::numeric,   'REAL_GOLD',       'GH₵20 — Real Gold',             2),
  ('GHS', 50::numeric,   'BLACK_GOLD',      'GH₵50 — Black & Gold',          3),
  ('GHS', 100::numeric,  'PLATINUM_SILVER', 'GH₵100 — Platinum Silver',      4),
  ('GHS', 500::numeric,  'SIGNATURE_GOLD',  'GH₵500 — Signature Gold',       5),
  ('GHS', 1000::numeric, 'BLACK_GOLD_VIP',  'GH₵1,000 — Black Gold VIP',     6),

  ('KES', 5::numeric,    'PREMIUM_BLACK',   'KSh5 — Premium Black',          0),
  ('KES', 10::numeric,   'REAL_SILVER',     'KSh10 — Real Silver',           1),
  ('KES', 20::numeric,   'REAL_GOLD',       'KSh20 — Real Gold',             2),
  ('KES', 50::numeric,   'BLACK_GOLD',      'KSh50 — Black & Gold',          3),
  ('KES', 100::numeric,  'PLATINUM_SILVER', 'KSh100 — Platinum Silver',      4),
  ('KES', 500::numeric,  'SIGNATURE_GOLD',  'KSh500 — Signature Gold',       5),
  ('KES', 1000::numeric, 'BLACK_GOLD_VIP',  'KSh1,000 — Black Gold VIP',     6),

  ('ZAR', 5::numeric,    'PREMIUM_BLACK',   'R5 — Premium Black',            0),
  ('ZAR', 10::numeric,   'REAL_SILVER',     'R10 — Real Silver',             1),
  ('ZAR', 20::numeric,   'REAL_GOLD',       'R20 — Real Gold',               2),
  ('ZAR', 50::numeric,   'BLACK_GOLD',      'R50 — Black & Gold',            3),
  ('ZAR', 100::numeric,  'PLATINUM_SILVER', 'R100 — Platinum Silver',        4),
  ('ZAR', 500::numeric,  'SIGNATURE_GOLD',  'R500 — Signature Gold',         5),
  ('ZAR', 1000::numeric, 'BLACK_GOLD_VIP',  'R1,000 — Black Gold VIP',       6),

  ('AED', 5::numeric,    'PREMIUM_BLACK',   'د.إ5 — Premium Black',          0),
  ('AED', 10::numeric,   'REAL_SILVER',     'د.إ10 — Real Silver',           1),
  ('AED', 20::numeric,   'REAL_GOLD',       'د.إ20 — Real Gold',             2),
  ('AED', 50::numeric,   'BLACK_GOLD',      'د.إ50 — Black & Gold',          3),
  ('AED', 100::numeric,  'PLATINUM_SILVER', 'د.إ100 — Platinum Silver',      4),
  ('AED', 500::numeric,  'SIGNATURE_GOLD',  'د.إ500 — Signature Gold',       5),
  ('AED', 1000::numeric, 'BLACK_GOLD_VIP',  'د.إ1,000 — Black Gold VIP',     6),

  ('INR', 5::numeric,    'PREMIUM_BLACK',   '₹5 — Premium Black',            0),
  ('INR', 10::numeric,   'REAL_SILVER',     '₹10 — Real Silver',             1),
  ('INR', 20::numeric,   'REAL_GOLD',       '₹20 — Real Gold',               2),
  ('INR', 50::numeric,   'BLACK_GOLD',      '₹50 — Black & Gold',            3),
  ('INR', 100::numeric,  'PLATINUM_SILVER', '₹100 — Platinum Silver',        4),
  ('INR', 500::numeric,  'SIGNATURE_GOLD',  '₹500 — Signature Gold',         5),
  ('INR', 1000::numeric, 'BLACK_GOLD_VIP',  '₹1,000 — Black Gold VIP',       6)
) AS v(currency, face_value, theme_key, label, sort_order)
CROSS JOIN (SELECT "id" FROM "gift_card_products" WHERE "code" = 'WMPC-GIFT-CARD') p
ON CONFLICT ("product_id", "currency", "face_value", "region_code")
DO UPDATE SET
  "theme_key" = EXCLUDED."theme_key",
  "alternate_theme_keys" = EXCLUDED."alternate_theme_keys",
  "label" = EXCLUDED."label",
  "is_active" = EXCLUDED."is_active",
  "sort_order" = EXCLUDED."sort_order",
  "derivation" = EXCLUDED."derivation",
  "base_currency" = EXCLUDED."base_currency",
  "base_face_value" = EXCLUDED."base_face_value",
  "tier_index" = EXCLUDED."tier_index",
  "fx_rate" = EXCLUDED."fx_rate",
  "fx_provider" = EXCLUDED."fx_provider",
  "fx_source" = EXCLUDED."fx_source",
  "fx_retrieved_at" = EXCLUDED."fx_retrieved_at",
  "fx_derived_at" = EXCLUDED."fx_derived_at",
  "superseded_by_id" = EXCLUDED."superseded_by_id",
  "superseded_at" = EXCLUDED."superseded_at",
  "updated_at" = CURRENT_TIMESTAMP;
