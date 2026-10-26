-- ============================================================
-- WMPC Gift Card — FX-derived pricing & currency conversion (2026-10-26)
--
-- Fixes the defect where a non-USD denomination ladder was a hardcoded
-- multiple of the USD ladder (NGN: [5000, 10000, …] asserted 1 USD = 1000 NGN,
-- so a $5 card was presented as ₦5,000 by symbol substitution).
--
-- From this migration on:
--   * every gift_card_denominations row records HOW its face value came to
--     exist — FX_DERIVED (base value × an audited rate, with provider and
--     retrieval timestamp), ADMIN_FIXED (pinned by an administrator) or
--     LEGACY_SEED (pre-provenance row, still sellable, re-derived on refresh);
--   * every gift_card_purchases row decomposes the money that actually moved
--     (face value vs platform fee vs tax vs disclosed conversion charge vs
--     total charge) and stores the exact rate, provider, source and timestamps
--     used for any converted figure, in integer minor units as well as decimal;
--   * a confirmed quote is bound to the purchase (quote_token) so the amount
--     can be revalidated server-side before payment.
--
-- Additive + idempotent. No column is dropped, no existing value is rewritten:
-- cards already issued keep their face value and their history untouched.
-- ============================================================

-- ---------- 1. gift_card_denominations: ladder provenance ----------
ALTER TABLE "gift_card_denominations"
  ADD COLUMN IF NOT EXISTS "derivation" TEXT NOT NULL DEFAULT 'LEGACY_SEED',
  ADD COLUMN IF NOT EXISTS "base_currency" CHAR(3),
  ADD COLUMN IF NOT EXISTS "base_face_value" DECIMAL(12,2),
  ADD COLUMN IF NOT EXISTS "tier_index" INTEGER,
  ADD COLUMN IF NOT EXISTS "fx_rate" DECIMAL(18,8),
  ADD COLUMN IF NOT EXISTS "fx_provider" TEXT,
  ADD COLUMN IF NOT EXISTS "fx_source" TEXT,
  ADD COLUMN IF NOT EXISTS "fx_retrieved_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "fx_derived_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "superseded_by_id" INTEGER,
  ADD COLUMN IF NOT EXISTS "superseded_at" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "gift_card_denominations_currency_derivation_is_active_idx"
  ON "gift_card_denominations"("currency", "derivation", "is_active");

-- Existing rows predate provenance. They stay sellable (a card that was sold
-- must keep being honourable) and are labelled LEGACY_SEED so the next ladder
-- refresh can identify and supersede the values that came from the hardcoded
-- multiplier instead of a real exchange rate.
UPDATE "gift_card_denominations"
   SET "derivation" = 'LEGACY_SEED'
 WHERE "derivation" IS NULL;

-- ---------- 2. gift_card_purchases: price decomposition + FX audit ----------
ALTER TABLE "gift_card_purchases"
  ADD COLUMN IF NOT EXISTS "face_value_minor_units" BIGINT,
  ADD COLUMN IF NOT EXISTS "charge_minor_units" BIGINT,
  ADD COLUMN IF NOT EXISTS "charge_minor_digits" INTEGER,
  ADD COLUMN IF NOT EXISTS "platform_fee_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "platform_fee_bps" INTEGER,
  ADD COLUMN IF NOT EXISTS "tax_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "conversion_charge_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "conversion_markup_bps" INTEGER,
  ADD COLUMN IF NOT EXISTS "display_currency" CHAR(3),
  ADD COLUMN IF NOT EXISTS "display_amount" DECIMAL(14,2),
  ADD COLUMN IF NOT EXISTS "fx_rate" DECIMAL(18,8),
  ADD COLUMN IF NOT EXISTS "fx_market_rate" DECIMAL(18,8),
  ADD COLUMN IF NOT EXISTS "fx_rate_provider" TEXT,
  ADD COLUMN IF NOT EXISTS "fx_rate_source" TEXT,
  ADD COLUMN IF NOT EXISTS "fx_rate_retrieved_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "fx_converted_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "quote_token" TEXT,
  ADD COLUMN IF NOT EXISTS "quote_expires_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "quote_expected_charge" DECIMAL(12,2);

CREATE UNIQUE INDEX IF NOT EXISTS "gift_card_purchases_quote_token_key"
  ON "gift_card_purchases"("quote_token");
CREATE INDEX IF NOT EXISTS "gift_card_purchases_charge_currency_created_at_idx"
  ON "gift_card_purchases"("charge_currency", "created_at");

-- Backfill the decomposition for rows written before this migration: the whole
-- recorded charge was the face value (no fee, no tax, no conversion charge was
-- ever applied separately), so the components are stated explicitly rather
-- than left NULL and re-derived later by a reader.
UPDATE "gift_card_purchases"
   SET "platform_fee_amount" = 0,
       "tax_amount" = COALESCE("charge_amount", 0) - COALESCE("face_value", 0),
       "conversion_charge_amount" = 0
 WHERE "face_value_minor_units" IS NULL;

-- ---------- 3. gift_card_fx_policies: display vs charge authority ----------
-- A policy row governs a currency PAIR. Two separate permissions:
--   * allow_display — SHOWING a converted value (catalogue, quote, receipt).
--     Display never moves money and never changes the card's face value, so it
--     defaults to ON; a row with allow_display = false is an explicit
--     administrator kill-switch for that pair. With NO row at all, display
--     conversion is still permitted whenever a fresh, provenanced rate exists —
--     otherwise a fresh deployment could not show any converted value.
--   * allow_purchase — CHARGING a converted amount. OFF by default: a card is
--     bought in its issuing currency, so the amount charged is never an FX
--     figure the buyer did not explicitly agree to.
-- Redemption into a wallet of another currency still requires is_enabled.
ALTER TABLE "gift_card_fx_policies"
  ADD COLUMN IF NOT EXISTS "allow_display" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "allow_purchase" BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN "gift_card_fx_policies"."allow_display" IS
  'Pair may be used to SHOW a converted value (catalogue, quote, receipt). Display never moves money.';
COMMENT ON COLUMN "gift_card_fx_policies"."allow_purchase" IS
  'Pair may be used to CHARGE a converted amount. Off by default: cards are bought in their issuing currency.';
