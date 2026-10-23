-- ============================================================
-- Multi-Currency Product Posting with Automatic Default-Currency
-- Conversion (Session 37).
--
-- Sellers price listings in their own currency. Every listing price is
-- converted server-side into the platform default currency with a recorded
-- exchange rate (provider + retrieval timestamp + conversion timestamp) and
-- an immutable, versioned audit row. The seller-entered original is never
-- overwritten; order/ledger/payment rows are untouched by design.
--
-- Platform-default currency + enabled listing currencies + rate-freshness
-- policy live in platform_settings (keys seeded below, defaults also
-- enforced in code). Rate syncs are audited in fx_rate_syncs (platform-global
-- like fx_rates/currencies — no tenant_id by design).
--
-- Idempotent: IF NOT EXISTS everywhere; safe to re-run.
-- ============================================================

-- ---- currencies: per-currency rounding precision ------------------------
ALTER TABLE "currencies"
  ADD COLUMN IF NOT EXISTS "precision_digits" INTEGER NOT NULL DEFAULT 2;

-- ---- fx_rates: provider provenance + retrieval timestamp ----------------
ALTER TABLE "fx_rates"
  ADD COLUMN IF NOT EXISTS "provider" TEXT;
ALTER TABLE "fx_rates"
  ADD COLUMN IF NOT EXISTS "retrieved_at" TIMESTAMP(3);
-- Widen rate precision so small pairs (e.g. NGN→USD ≈ 0.0006) are exact.
ALTER TABLE "fx_rates"
  ALTER COLUMN "rate" TYPE DECIMAL(18, 8) USING "rate"::DECIMAL(18, 8);

-- ---- listing currency columns on non-Product price tables ---------------
ALTER TABLE "event_tickets"
  ADD COLUMN IF NOT EXISTS "currency" CHAR(3) NOT NULL DEFAULT 'NGN';
ALTER TABLE "subscription_plans"
  ADD COLUMN IF NOT EXISTS "currency" CHAR(3) NOT NULL DEFAULT 'NGN';
ALTER TABLE "product_bundles"
  ADD COLUMN IF NOT EXISTS "currency" CHAR(3) NOT NULL DEFAULT 'NGN';

-- ---- listing_prices: versioned conversion audit -------------------------
CREATE TABLE IF NOT EXISTS "listing_prices" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "entity_type" TEXT NOT NULL,
  "entity_id" INTEGER NOT NULL,
  "original_amount" DECIMAL(12, 2) NOT NULL,
  "original_currency" CHAR(3) NOT NULL,
  "converted_amount" DECIMAL(18, 6),
  "converted_currency" CHAR(3) NOT NULL,
  "conversion_status" TEXT NOT NULL DEFAULT 'CONVERTED',
  "exchange_rate" DECIMAL(18, 8),
  "rate_provider" TEXT,
  "rate_retrieved_at" TIMESTAMP(3),
  "converted_at" TIMESTAMP(3) NOT NULL,
  "precision_digits" INTEGER NOT NULL DEFAULT 2,
  "rounding" TEXT NOT NULL DEFAULT 'HALF_UP',
  "version" INTEGER NOT NULL DEFAULT 1,
  "is_current" BOOLEAN NOT NULL DEFAULT true,
  "reason" TEXT,
  "changed_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "listing_prices_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "listing_prices_entity_type_entity_id_version_key"
  ON "listing_prices"("entity_type", "entity_id", "version");
CREATE INDEX IF NOT EXISTS "listing_prices_entity_type_entity_id_is_current_idx"
  ON "listing_prices"("entity_type", "entity_id", "is_current");
CREATE INDEX IF NOT EXISTS "listing_prices_original_currency_idx"
  ON "listing_prices"("original_currency");
CREATE INDEX IF NOT EXISTS "listing_prices_converted_currency_idx"
  ON "listing_prices"("converted_currency");
CREATE INDEX IF NOT EXISTS "listing_prices_tenant_id_idx"
  ON "listing_prices"("tenant_id");

-- Tenant isolation (same policy shape as the other tenant-bound tables).
ALTER TABLE "listing_prices" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "listing_prices";
CREATE POLICY tenant_isolation ON "listing_prices" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---- fx_rate_syncs: rate-sync monitoring/audit (platform-global) -------
CREATE TABLE IF NOT EXISTS "fx_rate_syncs" (
  "id" SERIAL NOT NULL,
  "provider" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "base_currency" CHAR(3) NOT NULL,
  "rates_updated" INTEGER NOT NULL DEFAULT 0,
  "errors" JSONB NOT NULL DEFAULT '[]',
  "triggered_by" TEXT,
  "started_at" TIMESTAMP(3) NOT NULL,
  "finished_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "fx_rate_syncs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "fx_rate_syncs_status_started_at_idx"
  ON "fx_rate_syncs"("status", "started_at");
CREATE INDEX IF NOT EXISTS "fx_rate_syncs_provider_started_at_idx"
  ON "fx_rate_syncs"("provider", "started_at");

-- ---- platform_settings: default currency, enabled currencies, FX policy --
-- Value shapes:
--   pricing.default_currency   { "currency": "NGN" }
--   pricing.listing_currencies { "currencies": ["NGN","USD","GBP","EUR","GHS"] }
--   fx.policy                  { "provider": "wmpc-reference", "refreshMinutes": 360,
--                                "maxRateAgeMinutes": 1440 }
INSERT INTO "platform_settings" ("key", "value", "category", "created_at", "updated_at")
VALUES
  ('pricing.default_currency', '{"currency":"NGN"}', 'pricing', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('pricing.listing_currencies', '{"currencies":["NGN","USD","GBP","EUR","GHS","KES","ZAR","CAD","AUD","CHF","INR","AED"]}', 'pricing', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
  ('fx.policy', '{"provider":"wmpc-reference","refreshMinutes":360,"maxRateAgeMinutes":1440}', 'pricing', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;
