-- ============================================================
-- External Gift Card Marketplace (Session 36 addendum — SEPARATE system)
-- Second, independent gift-card integration: sells third-party provider
-- catalogs (Reloadly/Tillo/Giftbit…). Never reuses or overwrites the
-- internal WMPC gift card tables/business logic. Tenant-isolated with
-- the standard tenant_isolation policy; reversible via
-- scripts/external-gift-card-marketplace-rollback.sql
-- ============================================================
CREATE TABLE IF NOT EXISTS "external_gift_card_providers" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "mode" TEXT NOT NULL DEFAULT 'SANDBOX',
  "base_url" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "capabilities" JSONB NOT NULL DEFAULT '{}',
  "config" JSONB NOT NULL DEFAULT '{}',
  "status" TEXT NOT NULL DEFAULT 'UNCONFIGURED',
  "last_health_check_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "external_gift_card_providers_pkey" PRIMARY KEY ("id"));
CREATE TABLE IF NOT EXISTS "external_gift_card_brands" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "provider_id" INTEGER NOT NULL,
  "external_id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "logo_url" TEXT,
  "category" TEXT,
  "is_enabled" BOOLEAN NOT NULL DEFAULT true,
  "metadata" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "external_gift_card_brands_pkey" PRIMARY KEY ("id"));
CREATE TABLE IF NOT EXISTS "external_gift_card_products" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "provider_id" INTEGER NOT NULL,
  "brand_id" INTEGER NOT NULL,
  "external_id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "country" TEXT,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "min_denomination" DECIMAL(14,2) NOT NULL,
  "max_denomination" DECIMAL(14,2) NOT NULL,
  "fixed_denominations" JSONB NOT NULL DEFAULT '[]',
  "variable_denominations" BOOLEAN NOT NULL DEFAULT true,
  "description" TEXT,
  "image_url" TEXT,
  "terms" TEXT,
  "redemption_instructions" TEXT,
  "provider_price" DECIMAL(14,2) NOT NULL,
  "discount_pct" DECIMAL(6,2) NOT NULL DEFAULT 0,
  "availability" TEXT NOT NULL DEFAULT 'AVAILABLE',
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "delivery_methods" TEXT[] NOT NULL DEFAULT ARRAY['EMAIL']::TEXT[],
  "is_enabled" BOOLEAN NOT NULL DEFAULT true,
  "metadata" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "external_gift_card_products_pkey" PRIMARY KEY ("id"));
CREATE TABLE IF NOT EXISTS "external_gift_card_denominations" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "product_id" INTEGER NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "provider_price" DECIMAL(14,2) NOT NULL,
  "customer_price" DECIMAL(14,2) NOT NULL,
  "is_enabled" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "external_gift_card_denominations_pkey" PRIMARY KEY ("id"));
CREATE TABLE IF NOT EXISTS "external_gift_card_pricing_rules" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "provider_id" INTEGER,
  "brand_id" INTEGER,
  "country" TEXT,
  "currency" TEXT,
  "markup_type" TEXT NOT NULL DEFAULT 'PERCENT',
  "markup_value" DECIMAL(12,2) NOT NULL,
  "platform_fee" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "discount_pct" DECIMAL(6,2) NOT NULL DEFAULT 0,
  "priority" INTEGER NOT NULL DEFAULT 100,
  "is_enabled" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "external_gift_card_pricing_rules_pkey" PRIMARY KEY ("id"));
CREATE TABLE IF NOT EXISTS "external_gift_card_marketplace_orders" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "order_ref" TEXT NOT NULL,
  "wmpc_order_id" INTEGER,
  "idempotency_key" TEXT NOT NULL,
  "customer_id" INTEGER NOT NULL,
  "provider_id" INTEGER NOT NULL,
  "brand_id" INTEGER NOT NULL,
  "product_id" INTEGER NOT NULL,
  "denomination" DECIMAL(14,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "amount" DECIMAL(14,2) NOT NULL,
  "provider_cost" DECIMAL(14,2) NOT NULL,
  "markup_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "platform_fee" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "payment_status" TEXT NOT NULL DEFAULT 'PENDING',
  "fulfillment_status" TEXT NOT NULL DEFAULT 'PENDING',
  "delivery_status" TEXT NOT NULL DEFAULT 'PENDING',
  "provider_order_id" TEXT,
  "failure_reason" TEXT,
  "refund_status" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  "paid_at" TIMESTAMP(3),
  "fulfilled_at" TIMESTAMP(3),
  "delivered_at" TIMESTAMP(3),
  CONSTRAINT "external_gift_card_marketplace_orders_pkey" PRIMARY KEY ("id"));
CREATE TABLE IF NOT EXISTS "external_gift_card_transactions" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "order_id" INTEGER NOT NULL,
  "type" TEXT NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "reference" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'COMPLETED',
  "metadata" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "external_gift_card_transactions_pkey" PRIMARY KEY ("id"));
CREATE TABLE IF NOT EXISTS "external_gift_card_deliveries" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "order_id" INTEGER NOT NULL,
  "method" TEXT NOT NULL DEFAULT 'EMAIL',
  "recipient" TEXT,
  "provider_delivery_id" TEXT,
  "code_encrypted" TEXT,
  "pin_encrypted" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "delivered_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "external_gift_card_deliveries_pkey" PRIMARY KEY ("id"));
CREATE TABLE IF NOT EXISTS "external_gift_card_webhook_events" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "provider_id" INTEGER NOT NULL,
  "event_id" TEXT NOT NULL,
  "event_type" TEXT NOT NULL,
  "payload" JSONB NOT NULL DEFAULT '{}',
  "status" TEXT NOT NULL DEFAULT 'RECEIVED',
  "processed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "external_gift_card_webhook_events_pkey" PRIMARY KEY ("id"));
CREATE TABLE IF NOT EXISTS "external_gift_card_catalog_syncs" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "provider_id" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'RUNNING',
  "counts" JSONB NOT NULL DEFAULT '{}',
  "errors" JSONB NOT NULL DEFAULT '[]',
  "triggered_by" INTEGER,
  "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finished_at" TIMESTAMP(3),
  CONSTRAINT "external_gift_card_catalog_syncs_pkey" PRIMARY KEY ("id"));

CREATE UNIQUE INDEX IF NOT EXISTS "external_gift_card_providers_code_key" ON "external_gift_card_providers" ("code");
CREATE INDEX IF NOT EXISTS "external_gift_card_providers_tenant_id_idx" ON "external_gift_card_providers" ("tenant_id");
CREATE INDEX IF NOT EXISTS "external_gift_card_providers_is_active_mode_idx" ON "external_gift_card_providers" ("is_active", "mode");
CREATE UNIQUE INDEX IF NOT EXISTS "external_gift_card_brands_provider_id_external_id_key" ON "external_gift_card_brands" ("provider_id", "external_id");
CREATE INDEX IF NOT EXISTS "external_gift_card_brands_tenant_id_idx" ON "external_gift_card_brands" ("tenant_id");
CREATE INDEX IF NOT EXISTS "external_gift_card_brands_category_idx" ON "external_gift_card_brands" ("category");
CREATE UNIQUE INDEX IF NOT EXISTS "external_gift_card_products_provider_id_external_id_key" ON "external_gift_card_products" ("provider_id", "external_id");
CREATE INDEX IF NOT EXISTS "external_gift_card_products_tenant_id_idx" ON "external_gift_card_products" ("tenant_id");
CREATE INDEX IF NOT EXISTS "external_gift_card_products_brand_id_idx" ON "external_gift_card_products" ("brand_id");
CREATE INDEX IF NOT EXISTS "external_gift_card_products_country_currency_idx" ON "external_gift_card_products" ("country", "currency");
CREATE INDEX IF NOT EXISTS "external_gift_card_products_is_enabled_status_availability_idx" ON "external_gift_card_products" ("is_enabled", "status", "availability");
CREATE UNIQUE INDEX IF NOT EXISTS "external_gift_card_denominations_product_id_amount_key" ON "external_gift_card_denominations" ("product_id", "amount");
CREATE INDEX IF NOT EXISTS "external_gift_card_denominations_tenant_id_idx" ON "external_gift_card_denominations" ("tenant_id");
CREATE INDEX IF NOT EXISTS "external_gift_card_pricing_rules_tenant_id_idx" ON "external_gift_card_pricing_rules" ("tenant_id");
CREATE INDEX IF NOT EXISTS "external_gift_card_pricing_rules_provider_id_brand_id_idx" ON "external_gift_card_pricing_rules" ("provider_id", "brand_id");
CREATE UNIQUE INDEX IF NOT EXISTS "external_gift_card_marketplace_orders_order_ref_key" ON "external_gift_card_marketplace_orders" ("order_ref");
CREATE UNIQUE INDEX IF NOT EXISTS "external_gift_card_marketplace_orders_idempotency_key_key" ON "external_gift_card_marketplace_orders" ("idempotency_key");
CREATE INDEX IF NOT EXISTS "external_gift_card_marketplace_orders_tenant_id_idx" ON "external_gift_card_marketplace_orders" ("tenant_id");
CREATE INDEX IF NOT EXISTS "external_gift_card_marketplace_orders_customer_id_idx" ON "external_gift_card_marketplace_orders" ("customer_id");
CREATE INDEX IF NOT EXISTS "external_gift_card_marketplace_orders_status_idx" ON "external_gift_card_marketplace_orders" ("status");
CREATE INDEX IF NOT EXISTS "external_gift_card_marketplace_orders_provider_id_status_idx" ON "external_gift_card_marketplace_orders" ("provider_id", "status");
CREATE UNIQUE INDEX IF NOT EXISTS "external_gift_card_transactions_reference_key" ON "external_gift_card_transactions" ("reference");
CREATE INDEX IF NOT EXISTS "external_gift_card_transactions_tenant_id_idx" ON "external_gift_card_transactions" ("tenant_id");
CREATE INDEX IF NOT EXISTS "external_gift_card_transactions_order_id_idx" ON "external_gift_card_transactions" ("order_id");
CREATE UNIQUE INDEX IF NOT EXISTS "external_gift_card_deliveries_order_id_key" ON "external_gift_card_deliveries" ("order_id");
CREATE INDEX IF NOT EXISTS "external_gift_card_deliveries_tenant_id_idx" ON "external_gift_card_deliveries" ("tenant_id");
CREATE INDEX IF NOT EXISTS "external_gift_card_deliveries_status_idx" ON "external_gift_card_deliveries" ("status");
CREATE UNIQUE INDEX IF NOT EXISTS "external_gift_card_webhook_events_event_id_key" ON "external_gift_card_webhook_events" ("event_id");
CREATE INDEX IF NOT EXISTS "external_gift_card_webhook_events_tenant_id_idx" ON "external_gift_card_webhook_events" ("tenant_id");
CREATE INDEX IF NOT EXISTS "external_gift_card_webhook_events_provider_id_status_idx" ON "external_gift_card_webhook_events" ("provider_id", "status");
CREATE INDEX IF NOT EXISTS "external_gift_card_catalog_syncs_tenant_id_idx" ON "external_gift_card_catalog_syncs" ("tenant_id");
CREATE INDEX IF NOT EXISTS "external_gift_card_catalog_syncs_provider_id_status_idx" ON "external_gift_card_catalog_syncs" ("provider_id", "status");

DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'external_gift_card_brands_provider_id_fkey') THEN ALTER TABLE "external_gift_card_brands" ADD CONSTRAINT "external_gift_card_brands_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "external_gift_card_providers" ("id") ON DELETE CASCADE ON UPDATE CASCADE; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'external_gift_card_products_provider_id_fkey') THEN ALTER TABLE "external_gift_card_products" ADD CONSTRAINT "external_gift_card_products_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "external_gift_card_providers" ("id") ON DELETE CASCADE ON UPDATE CASCADE; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'external_gift_card_products_brand_id_fkey') THEN ALTER TABLE "external_gift_card_products" ADD CONSTRAINT "external_gift_card_products_brand_id_fkey" FOREIGN KEY ("brand_id") REFERENCES "external_gift_card_brands" ("id") ON DELETE CASCADE ON UPDATE CASCADE; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'external_gift_card_denominations_product_id_fkey') THEN ALTER TABLE "external_gift_card_denominations" ADD CONSTRAINT "external_gift_card_denominations_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "external_gift_card_products" ("id") ON DELETE CASCADE ON UPDATE CASCADE; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'external_gift_card_marketplace_orders_provider_id_fkey') THEN ALTER TABLE "external_gift_card_marketplace_orders" ADD CONSTRAINT "external_gift_card_marketplace_orders_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "external_gift_card_providers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'external_gift_card_marketplace_orders_product_id_fkey') THEN ALTER TABLE "external_gift_card_marketplace_orders" ADD CONSTRAINT "external_gift_card_marketplace_orders_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "external_gift_card_products" ("id") ON DELETE RESTRICT ON UPDATE CASCADE; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'external_gift_card_transactions_order_id_fkey') THEN ALTER TABLE "external_gift_card_transactions" ADD CONSTRAINT "external_gift_card_transactions_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "external_gift_card_marketplace_orders" ("id") ON DELETE CASCADE ON UPDATE CASCADE; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'external_gift_card_deliveries_order_id_fkey') THEN ALTER TABLE "external_gift_card_deliveries" ADD CONSTRAINT "external_gift_card_deliveries_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "external_gift_card_marketplace_orders" ("id") ON DELETE CASCADE ON UPDATE CASCADE; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'external_gift_card_webhook_events_provider_id_fkey') THEN ALTER TABLE "external_gift_card_webhook_events" ADD CONSTRAINT "external_gift_card_webhook_events_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "external_gift_card_providers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE; END IF; END $$;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'external_gift_card_catalog_syncs_provider_id_fkey') THEN ALTER TABLE "external_gift_card_catalog_syncs" ADD CONSTRAINT "external_gift_card_catalog_syncs_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "external_gift_card_providers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE; END IF; END $$;

ALTER TABLE "external_gift_card_providers" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "external_gift_card_providers";
CREATE POLICY tenant_isolation ON "external_gift_card_providers" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "external_gift_card_brands" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "external_gift_card_brands";
CREATE POLICY tenant_isolation ON "external_gift_card_brands" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "external_gift_card_products" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "external_gift_card_products";
CREATE POLICY tenant_isolation ON "external_gift_card_products" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "external_gift_card_denominations" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "external_gift_card_denominations";
CREATE POLICY tenant_isolation ON "external_gift_card_denominations" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "external_gift_card_pricing_rules" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "external_gift_card_pricing_rules";
CREATE POLICY tenant_isolation ON "external_gift_card_pricing_rules" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "external_gift_card_marketplace_orders" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "external_gift_card_marketplace_orders";
CREATE POLICY tenant_isolation ON "external_gift_card_marketplace_orders" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "external_gift_card_transactions" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "external_gift_card_transactions";
CREATE POLICY tenant_isolation ON "external_gift_card_transactions" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "external_gift_card_deliveries" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "external_gift_card_deliveries";
CREATE POLICY tenant_isolation ON "external_gift_card_deliveries" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "external_gift_card_webhook_events" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "external_gift_card_webhook_events";
CREATE POLICY tenant_isolation ON "external_gift_card_webhook_events" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "external_gift_card_catalog_syncs" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "external_gift_card_catalog_syncs";
CREATE POLICY tenant_isolation ON "external_gift_card_catalog_syncs" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

