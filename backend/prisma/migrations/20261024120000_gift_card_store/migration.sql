-- ============================================================
-- WMPC Gift Card store (2026-10-24)
--
-- Consumer-facing global gift card product:
--   * catalogue: products, denominations (currency + face value + region +
--     premium design theme), supported regions, explicit FX policy
--   * purchase intents linked 1:1 to a paid order (payment is the only
--     activation gate — no card is minted from a client claim)
--   * card-level identity: product/denomination/theme/region/order, gifting
--     metadata, AES-256-GCM credential envelopes, private artwork paths and a
--     non-guessable QR reference
--
-- Additive + idempotent. No existing column is altered destructively and the
-- legacy gift card platform (code_hash / pin_hash / redemptions) keeps working.
-- ============================================================

-- ---------- 1. gift_cards: store identity + credential envelopes ----------
ALTER TABLE "gift_cards"
  ADD COLUMN IF NOT EXISTS "product_id" INTEGER,
  ADD COLUMN IF NOT EXISTS "denomination_id" INTEGER,
  ADD COLUMN IF NOT EXISTS "region_code" TEXT,
  ADD COLUMN IF NOT EXISTS "theme_key" TEXT,
  ADD COLUMN IF NOT EXISTS "order_id" INTEGER,
  ADD COLUMN IF NOT EXISTS "recipient_name" TEXT,
  ADD COLUMN IF NOT EXISTS "recipient_message" TEXT,
  ADD COLUMN IF NOT EXISTS "sender_name" TEXT,
  ADD COLUMN IF NOT EXISTS "code_encrypted" TEXT,
  ADD COLUMN IF NOT EXISTS "pin_encrypted" TEXT,
  ADD COLUMN IF NOT EXISTS "front_image_path" TEXT,
  ADD COLUMN IF NOT EXISTS "back_image_path" TEXT,
  ADD COLUMN IF NOT EXISTS "artwork_version" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "qr_reference" TEXT,
  ADD COLUMN IF NOT EXISTS "delivered_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "claim_token_hash" TEXT,
  ADD COLUMN IF NOT EXISTS "claim_expires_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "claimed_at" TIMESTAMP(3);

CREATE UNIQUE INDEX IF NOT EXISTS "gift_cards_qr_reference_key" ON "gift_cards"("qr_reference");
CREATE UNIQUE INDEX IF NOT EXISTS "gift_cards_claim_token_hash_key" ON "gift_cards"("claim_token_hash");
CREATE INDEX IF NOT EXISTS "gift_cards_order_id_idx" ON "gift_cards"("order_id");
CREATE INDEX IF NOT EXISTS "gift_cards_product_id_denomination_id_idx" ON "gift_cards"("product_id", "denomination_id");
CREATE INDEX IF NOT EXISTS "gift_cards_region_code_idx" ON "gift_cards"("region_code");

-- ---------- 2. gift_card_products ----------
CREATE TABLE IF NOT EXISTS "gift_card_products" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "tagline" TEXT,
  "description" TEXT,
  "issuer" TEXT NOT NULL DEFAULT 'WINDELS Marketplace Community (WMPC)',
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "requires_expiry" BOOLEAN NOT NULL DEFAULT false,
  "redemption_url" TEXT,
  "support_url" TEXT,
  "terms" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "gift_card_products_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "gift_card_products_code_key" ON "gift_card_products"("code");
CREATE INDEX IF NOT EXISTS "gift_card_products_tenant_id_idx" ON "gift_card_products"("tenant_id");
CREATE INDEX IF NOT EXISTS "gift_card_products_is_active_idx" ON "gift_card_products"("is_active");

-- ---------- 3. gift_card_denominations ----------
CREATE TABLE IF NOT EXISTS "gift_card_denominations" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "product_id" INTEGER NOT NULL,
  "currency" CHAR(3) NOT NULL,
  "face_value" DECIMAL(12,2) NOT NULL,
  "region_code" TEXT NOT NULL DEFAULT 'GLOBAL',
  "theme_key" TEXT NOT NULL,
  "alternate_theme_keys" JSONB NOT NULL DEFAULT '[]',
  "label" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "checkout_product_id" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "gift_card_denominations_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "gift_card_denominations_product_id_currency_face_value_regio_key"
  ON "gift_card_denominations"("product_id", "currency", "face_value", "region_code");
CREATE UNIQUE INDEX IF NOT EXISTS "gift_card_denominations_checkout_product_id_key" ON "gift_card_denominations"("checkout_product_id");
CREATE INDEX IF NOT EXISTS "gift_card_denominations_tenant_id_idx" ON "gift_card_denominations"("tenant_id");
CREATE INDEX IF NOT EXISTS "gift_card_denominations_currency_is_active_idx" ON "gift_card_denominations"("currency", "is_active");
CREATE INDEX IF NOT EXISTS "gift_card_denominations_region_code_idx" ON "gift_card_denominations"("region_code");
DO $$ BEGIN
  ALTER TABLE "gift_card_denominations"
    ADD CONSTRAINT "gift_card_denominations_product_id_fkey"
    FOREIGN KEY ("product_id") REFERENCES "gift_card_products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------- 4. gift_card_regions ----------
CREATE TABLE IF NOT EXISTS "gift_card_regions" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "country_code" CHAR(2) NOT NULL,
  "country_name" TEXT NOT NULL,
  "region" TEXT NOT NULL DEFAULT 'Global',
  "currency" CHAR(3) NOT NULL,
  "purchase_enabled" BOOLEAN NOT NULL DEFAULT true,
  "redemption_enabled" BOOLEAN NOT NULL DEFAULT true,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "restriction_note" TEXT,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "gift_card_regions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "gift_card_regions_country_code_key" ON "gift_card_regions"("country_code");
CREATE INDEX IF NOT EXISTS "gift_card_regions_tenant_id_idx" ON "gift_card_regions"("tenant_id");
CREATE INDEX IF NOT EXISTS "gift_card_regions_currency_idx" ON "gift_card_regions"("currency");
CREATE INDEX IF NOT EXISTS "gift_card_regions_is_active_idx" ON "gift_card_regions"("is_active");

-- ---------- 5. gift_card_fx_policies ----------
CREATE TABLE IF NOT EXISTS "gift_card_fx_policies" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "from_currency" CHAR(3) NOT NULL,
  "to_currency" CHAR(3) NOT NULL,
  "is_enabled" BOOLEAN NOT NULL DEFAULT false,
  "markup_bps" INTEGER NOT NULL DEFAULT 0,
  "max_rate_age_hours" INTEGER NOT NULL DEFAULT 24,
  "updated_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "gift_card_fx_policies_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "gift_card_fx_policies_from_currency_to_currency_key"
  ON "gift_card_fx_policies"("from_currency", "to_currency");
CREATE INDEX IF NOT EXISTS "gift_card_fx_policies_tenant_id_idx" ON "gift_card_fx_policies"("tenant_id");

-- ---------- 6. gift_card_purchases ----------
CREATE TABLE IF NOT EXISTS "gift_card_purchases" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "order_id" INTEGER NOT NULL,
  "product_id" INTEGER NOT NULL,
  "denomination_id" INTEGER NOT NULL,
  "buyer_id" INTEGER NOT NULL,
  "currency" CHAR(3) NOT NULL,
  "face_value" DECIMAL(12,2) NOT NULL,
  "charge_amount" DECIMAL(12,2) NOT NULL,
  "charge_currency" CHAR(3) NOT NULL,
  "region_code" TEXT NOT NULL,
  "theme_key" TEXT NOT NULL,
  "recipient_name" TEXT,
  "recipient_email" TEXT,
  "sender_name" TEXT,
  "message" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING_PAYMENT',
  "card_id" INTEGER,
  "idempotency_key" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "gift_card_purchases_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "gift_card_purchases_order_id_key" ON "gift_card_purchases"("order_id");
CREATE UNIQUE INDEX IF NOT EXISTS "gift_card_purchases_idempotency_key_key" ON "gift_card_purchases"("idempotency_key");
CREATE INDEX IF NOT EXISTS "gift_card_purchases_tenant_id_idx" ON "gift_card_purchases"("tenant_id");
CREATE INDEX IF NOT EXISTS "gift_card_purchases_buyer_id_created_at_idx" ON "gift_card_purchases"("buyer_id", "created_at");
CREATE INDEX IF NOT EXISTS "gift_card_purchases_status_idx" ON "gift_card_purchases"("status");

-- ---------- 7. Tenant isolation (same policy shape as the rest of the schema) ----------
ALTER TABLE "gift_card_products" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "gift_card_products" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "gift_card_products";
CREATE POLICY tenant_isolation ON "gift_card_products" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "gift_card_denominations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "gift_card_denominations" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "gift_card_denominations";
CREATE POLICY tenant_isolation ON "gift_card_denominations" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "gift_card_regions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "gift_card_regions" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "gift_card_regions";
CREATE POLICY tenant_isolation ON "gift_card_regions" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "gift_card_fx_policies" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "gift_card_fx_policies" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "gift_card_fx_policies";
CREATE POLICY tenant_isolation ON "gift_card_fx_policies" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "gift_card_purchases" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "gift_card_purchases" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "gift_card_purchases";
CREATE POLICY tenant_isolation ON "gift_card_purchases" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON
  "gift_card_products", "gift_card_denominations", "gift_card_regions",
  "gift_card_fx_policies", "gift_card_purchases" TO wmpc_runtime;
GRANT USAGE, SELECT ON SEQUENCE
  "gift_card_products_id_seq", "gift_card_denominations_id_seq",
  "gift_card_regions_id_seq", "gift_card_fx_policies_id_seq",
  "gift_card_purchases_id_seq" TO wmpc_runtime;

-- ---------- 8. Catalogue seed (idempotent; admin edits are never overwritten) ----------
-- The seed runs as the application role while FORCE RLS is already active on
-- these tables, so it needs the platform-admin GUC (the same bypass the
-- service layer uses for platform-wide reads). Transaction-local: `true`
-- means it is discarded when this migration's transaction ends.
SELECT set_config('app.platform_role', 'SUPER_ADMIN', true);
INSERT INTO "gift_card_products"
  ("code", "name", "tagline", "description", "issuer", "is_active", "sort_order", "redemption_url", "support_url", "terms", "updated_at")
VALUES (
  'WMPC-GIFT-CARD',
  'WMPC Gift Card',
  'One card. The whole marketplace.',
  'A premium digital gift card issued by WINDELS Marketplace Community. Spend it on eligible products, services and WMPC experiences in the currency and region shown on the card.',
  'WINDELS Marketplace Community (WMPC)',
  true, 1,
  'https://app.windels.com/gift-cards',
  'https://app.windels.com/help',
  '{"eligible":"Eligible WMPC marketplace products, services and experiences in the card''s issuing region.","cash":"Not redeemable for cash except where required by law.","refunds":"Refunds are returned to the card balance where eligible."}'::jsonb,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("code") DO NOTHING;

-- `updated_at` has no database default (Prisma @updatedAt): supply it explicitly.
INSERT INTO "gift_card_regions"
  ("country_code", "country_name", "region", "currency", "purchase_enabled", "redemption_enabled", "is_active", "restriction_note", "sort_order", "updated_at")
VALUES
  ('NG', 'Nigeria', 'Africa', 'NGN', true, true, true, 'Redeemable on the WMPC marketplace and at participating WMPC merchants in Nigeria.', 1, CURRENT_TIMESTAMP),
  ('US', 'United States', 'North America', 'USD', true, true, true, 'Redeemable on the WMPC marketplace for US-region purchases.', 2, CURRENT_TIMESTAMP),
  ('GB', 'United Kingdom', 'Europe', 'GBP', true, true, true, 'Redeemable on the WMPC marketplace for UK-region purchases.', 3, CURRENT_TIMESTAMP),
  ('CA', 'Canada', 'North America', 'CAD', true, true, true, 'Redeemable on the WMPC marketplace for Canadian purchases.', 4, CURRENT_TIMESTAMP),
  ('AU', 'Australia', 'Oceania', 'AUD', true, true, true, 'Redeemable on the WMPC marketplace for Australian purchases.', 5, CURRENT_TIMESTAMP),
  ('DE', 'Germany', 'Europe', 'EUR', true, true, true, NULL, 6, CURRENT_TIMESTAMP),
  ('FR', 'France', 'Europe', 'EUR', true, true, true, NULL, 7, CURRENT_TIMESTAMP),
  ('ES', 'Spain', 'Europe', 'EUR', true, true, true, NULL, 8, CURRENT_TIMESTAMP),
  ('IT', 'Italy', 'Europe', 'EUR', true, true, true, NULL, 9, CURRENT_TIMESTAMP),
  ('NL', 'Netherlands', 'Europe', 'EUR', true, true, true, NULL, 10, CURRENT_TIMESTAMP),
  ('IE', 'Ireland', 'Europe', 'EUR', true, true, true, NULL, 11, CURRENT_TIMESTAMP),
  ('PT', 'Portugal', 'Europe', 'EUR', true, true, true, NULL, 12, CURRENT_TIMESTAMP),
  ('BE', 'Belgium', 'Europe', 'EUR', true, true, true, NULL, 13, CURRENT_TIMESTAMP),
  ('AT', 'Austria', 'Europe', 'EUR', true, true, true, NULL, 14, CURRENT_TIMESTAMP),
  ('FI', 'Finland', 'Europe', 'EUR', true, true, true, NULL, 15, CURRENT_TIMESTAMP),
  ('GH', 'Ghana', 'Africa', 'GHS', true, true, true, NULL, 16, CURRENT_TIMESTAMP),
  ('KE', 'Kenya', 'Africa', 'KES', true, true, true, NULL, 17, CURRENT_TIMESTAMP),
  ('ZA', 'South Africa', 'Africa', 'ZAR', true, true, true, NULL, 18, CURRENT_TIMESTAMP),
  ('AE', 'United Arab Emirates', 'Middle East', 'AED', true, true, true, NULL, 19, CURRENT_TIMESTAMP),
  ('IN', 'India', 'Asia', 'INR', true, true, true, NULL, 20, CURRENT_TIMESTAMP)
ON CONFLICT ("country_code") DO NOTHING;

-- Seven premium denominations per configured currency. The theme order is the
-- specification's tier ladder: Premium Black → Real Silver → Real Gold →
-- Black & Gold → Platinum Silver → Signature Gold → Black Gold VIP.
INSERT INTO "gift_card_denominations"
  ("product_id", "currency", "face_value", "region_code", "theme_key", "alternate_theme_keys", "label", "is_active", "sort_order", "updated_at")
SELECT p."id", d.currency, d.face_value, 'GLOBAL', d.theme_key, '[]'::jsonb, d.label, true, d.sort_order, CURRENT_TIMESTAMP
FROM "gift_card_products" p
CROSS JOIN (VALUES
  ('USD', 5::numeric, 'PREMIUM_BLACK', '$5 — Premium Black', 0),
  ('USD', 10::numeric, 'REAL_SILVER', '$10 — Real Silver', 1),
  ('USD', 20::numeric, 'REAL_GOLD', '$20 — Real Gold', 2),
  ('USD', 50::numeric, 'BLACK_GOLD', '$50 — Black & Gold', 3),
  ('USD', 100::numeric, 'PLATINUM_SILVER', '$100 — Platinum Silver', 4),
  ('USD', 500::numeric, 'SIGNATURE_GOLD', '$500 — Signature Gold', 5),
  ('USD', 1000::numeric, 'BLACK_GOLD_VIP', '$1,000 — Black Gold VIP', 6),
  ('NGN', 5000::numeric, 'PREMIUM_BLACK', '₦5,000 — Premium Black', 0),
  ('NGN', 10000::numeric, 'REAL_SILVER', '₦10,000 — Real Silver', 1),
  ('NGN', 20000::numeric, 'REAL_GOLD', '₦20,000 — Real Gold', 2),
  ('NGN', 50000::numeric, 'BLACK_GOLD', '₦50,000 — Black & Gold', 3),
  ('NGN', 100000::numeric, 'PLATINUM_SILVER', '₦100,000 — Platinum Silver', 4),
  ('NGN', 500000::numeric, 'SIGNATURE_GOLD', '₦500,000 — Signature Gold', 5),
  ('NGN', 1000000::numeric, 'BLACK_GOLD_VIP', '₦1,000,000 — Black Gold VIP', 6),
  ('GBP', 5::numeric, 'PREMIUM_BLACK', '£5 — Premium Black', 0),
  ('GBP', 10::numeric, 'REAL_SILVER', '£10 — Real Silver', 1),
  ('GBP', 20::numeric, 'REAL_GOLD', '£20 — Real Gold', 2),
  ('GBP', 50::numeric, 'BLACK_GOLD', '£50 — Black & Gold', 3),
  ('GBP', 100::numeric, 'PLATINUM_SILVER', '£100 — Platinum Silver', 4),
  ('GBP', 500::numeric, 'SIGNATURE_GOLD', '£500 — Signature Gold', 5),
  ('GBP', 1000::numeric, 'BLACK_GOLD_VIP', '£1,000 — Black Gold VIP', 6),
  ('EUR', 5::numeric, 'PREMIUM_BLACK', '€5 — Premium Black', 0),
  ('EUR', 10::numeric, 'REAL_SILVER', '€10 — Real Silver', 1),
  ('EUR', 20::numeric, 'REAL_GOLD', '€20 — Real Gold', 2),
  ('EUR', 50::numeric, 'BLACK_GOLD', '€50 — Black & Gold', 3),
  ('EUR', 100::numeric, 'PLATINUM_SILVER', '€100 — Platinum Silver', 4),
  ('EUR', 500::numeric, 'SIGNATURE_GOLD', '€500 — Signature Gold', 5),
  ('EUR', 1000::numeric, 'BLACK_GOLD_VIP', '€1,000 — Black Gold VIP', 6),
  ('CAD', 5::numeric, 'PREMIUM_BLACK', 'CA$5 — Premium Black', 0),
  ('CAD', 10::numeric, 'REAL_SILVER', 'CA$10 — Real Silver', 1),
  ('CAD', 20::numeric, 'REAL_GOLD', 'CA$20 — Real Gold', 2),
  ('CAD', 50::numeric, 'BLACK_GOLD', 'CA$50 — Black & Gold', 3),
  ('CAD', 100::numeric, 'PLATINUM_SILVER', 'CA$100 — Platinum Silver', 4),
  ('CAD', 500::numeric, 'SIGNATURE_GOLD', 'CA$500 — Signature Gold', 5),
  ('CAD', 1000::numeric, 'BLACK_GOLD_VIP', 'CA$1,000 — Black Gold VIP', 6),
  ('AUD', 5::numeric, 'PREMIUM_BLACK', 'A$5 — Premium Black', 0),
  ('AUD', 10::numeric, 'REAL_SILVER', 'A$10 — Real Silver', 1),
  ('AUD', 20::numeric, 'REAL_GOLD', 'A$20 — Real Gold', 2),
  ('AUD', 50::numeric, 'BLACK_GOLD', 'A$50 — Black & Gold', 3),
  ('AUD', 100::numeric, 'PLATINUM_SILVER', 'A$100 — Platinum Silver', 4),
  ('AUD', 500::numeric, 'SIGNATURE_GOLD', 'A$500 — Signature Gold', 5),
  ('AUD', 1000::numeric, 'BLACK_GOLD_VIP', 'A$1,000 — Black Gold VIP', 6),
  ('GHS', 50::numeric, 'PREMIUM_BLACK', 'GH₵50 — Premium Black', 0),
  ('GHS', 100::numeric, 'REAL_SILVER', 'GH₵100 — Real Silver', 1),
  ('GHS', 200::numeric, 'REAL_GOLD', 'GH₵200 — Real Gold', 2),
  ('GHS', 500::numeric, 'BLACK_GOLD', 'GH₵500 — Black & Gold', 3),
  ('GHS', 1000::numeric, 'PLATINUM_SILVER', 'GH₵1,000 — Platinum Silver', 4),
  ('GHS', 5000::numeric, 'SIGNATURE_GOLD', 'GH₵5,000 — Signature Gold', 5),
  ('GHS', 10000::numeric, 'BLACK_GOLD_VIP', 'GH₵10,000 — Black Gold VIP', 6),
  ('KES', 500::numeric, 'PREMIUM_BLACK', 'KSh 500 — Premium Black', 0),
  ('KES', 1000::numeric, 'REAL_SILVER', 'KSh 1,000 — Real Silver', 1),
  ('KES', 2000::numeric, 'REAL_GOLD', 'KSh 2,000 — Real Gold', 2),
  ('KES', 5000::numeric, 'BLACK_GOLD', 'KSh 5,000 — Black & Gold', 3),
  ('KES', 10000::numeric, 'PLATINUM_SILVER', 'KSh 10,000 — Platinum Silver', 4),
  ('KES', 50000::numeric, 'SIGNATURE_GOLD', 'KSh 50,000 — Signature Gold', 5),
  ('KES', 100000::numeric, 'BLACK_GOLD_VIP', 'KSh 100,000 — Black Gold VIP', 6),
  ('ZAR', 50::numeric, 'PREMIUM_BLACK', 'R50 — Premium Black', 0),
  ('ZAR', 100::numeric, 'REAL_SILVER', 'R100 — Real Silver', 1),
  ('ZAR', 200::numeric, 'REAL_GOLD', 'R200 — Real Gold', 2),
  ('ZAR', 500::numeric, 'BLACK_GOLD', 'R500 — Black & Gold', 3),
  ('ZAR', 1000::numeric, 'PLATINUM_SILVER', 'R1,000 — Platinum Silver', 4),
  ('ZAR', 5000::numeric, 'SIGNATURE_GOLD', 'R5,000 — Signature Gold', 5),
  ('ZAR', 10000::numeric, 'BLACK_GOLD_VIP', 'R10,000 — Black Gold VIP', 6),
  ('AED', 20::numeric, 'PREMIUM_BLACK', 'د.إ20 — Premium Black', 0),
  ('AED', 50::numeric, 'REAL_SILVER', 'د.إ50 — Real Silver', 1),
  ('AED', 100::numeric, 'REAL_GOLD', 'د.إ100 — Real Gold', 2),
  ('AED', 200::numeric, 'BLACK_GOLD', 'د.إ200 — Black & Gold', 3),
  ('AED', 500::numeric, 'PLATINUM_SILVER', 'د.إ500 — Platinum Silver', 4),
  ('AED', 2000::numeric, 'SIGNATURE_GOLD', 'د.إ2,000 — Signature Gold', 5),
  ('AED', 5000::numeric, 'BLACK_GOLD_VIP', 'د.إ5,000 — Black Gold VIP', 6),
  ('INR', 500::numeric, 'PREMIUM_BLACK', '₹500 — Premium Black', 0),
  ('INR', 1000::numeric, 'REAL_SILVER', '₹1,000 — Real Silver', 1),
  ('INR', 2000::numeric, 'REAL_GOLD', '₹2,000 — Real Gold', 2),
  ('INR', 5000::numeric, 'BLACK_GOLD', '₹5,000 — Black & Gold', 3),
  ('INR', 10000::numeric, 'PLATINUM_SILVER', '₹10,000 — Platinum Silver', 4),
  ('INR', 50000::numeric, 'SIGNATURE_GOLD', '₹50,000 — Signature Gold', 5),
  ('INR', 100000::numeric, 'BLACK_GOLD_VIP', '₹100,000 — Black Gold VIP', 6)
) AS d(currency, face_value, theme_key, label, sort_order)
WHERE p."code" = 'WMPC-GIFT-CARD'
ON CONFLICT ("product_id", "currency", "face_value", "region_code") DO NOTHING;
