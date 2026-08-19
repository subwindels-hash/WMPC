-- ============================================================
-- SMM Panel engine (2026-08-19)
--
-- Native WMPC replacement for the legacy SmartPanel PHP/CodeIgniter/MySQL
-- SMM reseller script: external SMM providers, a synced service catalog
-- priced per 1000 units, wallet-funded orders, provider order ids and the
-- background status machine (drip-feed, refill, cancel, partial refunds).
--
-- Tenant-isolated with the standard tenant_isolation policy. Reversible via
-- scripts/smm-panel-rollback.sql
-- ============================================================

-- Enum: SmmOrderStatus
DO $$ BEGIN
  CREATE TYPE "SmmOrderStatus" AS ENUM ('PENDING', 'CHARGED', 'PROCESSING', 'IN_PROGRESS', 'PARTIAL', 'COMPLETED', 'CANCELED', 'REFUNDED', 'FAILED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Enum: SmmServiceKind
DO $$ BEGIN
  CREATE TYPE "SmmServiceKind" AS ENUM ('DEFAULT', 'CUSTOM_COMMENTS', 'PACKAGE', 'DRIP_FEED', 'SUBSCRIPTIONS', 'MENTIONS', 'POLL');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Table: SmmProvider
CREATE TABLE IF NOT EXISTS "smm_providers" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "api_url" TEXT NOT NULL,
  "secret_key_ref" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "is_sandbox" BOOLEAN NOT NULL DEFAULT true,
  "balance" DECIMAL(14, 2) NOT NULL DEFAULT 0,
  "balance_currency" CHAR(3) NOT NULL DEFAULT 'USD',
  "default_markup_pct" DECIMAL(6, 2) NOT NULL DEFAULT 0,
  "timeout_ms" INTEGER NOT NULL DEFAULT 20000,
  "service_count" INTEGER NOT NULL DEFAULT 0,
  "last_synced_at" TIMESTAMP(3),
  "last_error" TEXT,
  "description" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "smm_providers_pkey" PRIMARY KEY ("id")
);

-- Table: SmmService
CREATE TABLE IF NOT EXISTS "smm_services" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "provider_id" INTEGER NOT NULL,
  "provider_service_id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'General',
  "platform" TEXT,
  "kind" "SmmServiceKind" NOT NULL DEFAULT 'DEFAULT',
  "provider_rate" DECIMAL(14, 4) NOT NULL,
  "provider_currency" CHAR(3) NOT NULL DEFAULT 'USD',
  "rate" DECIMAL(14, 4) NOT NULL,
  "currency" CHAR(3) NOT NULL DEFAULT 'NGN',
  "markup_pct" DECIMAL(6, 2) NOT NULL DEFAULT 0,
  "min_quantity" INTEGER NOT NULL DEFAULT 1,
  "max_quantity" INTEGER NOT NULL DEFAULT 100000,
  "dripfeed" BOOLEAN NOT NULL DEFAULT false,
  "refill" BOOLEAN NOT NULL DEFAULT false,
  "cancelable" BOOLEAN NOT NULL DEFAULT false,
  "deny_duplicates" BOOLEAN NOT NULL DEFAULT false,
  "avg_time_seconds" INTEGER,
  "description" TEXT,
  "is_enabled" BOOLEAN NOT NULL DEFAULT true,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "last_synced_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "smm_services_pkey" PRIMARY KEY ("id")
);

-- Table: SmmOrder
CREATE TABLE IF NOT EXISTS "smm_orders" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "user_id" INTEGER NOT NULL,
  "service_id" INTEGER NOT NULL,
  "provider_id" INTEGER NOT NULL,
  "link" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "charge" DECIMAL(14, 2) NOT NULL,
  "currency" CHAR(3) NOT NULL DEFAULT 'NGN',
  "provider_cost" DECIMAL(14, 4),
  "rate_per_thousand" DECIMAL(14, 4) NOT NULL,
  "status" "SmmOrderStatus" NOT NULL DEFAULT 'PENDING',
  "provider_order_id" TEXT,
  "start_count" INTEGER,
  "remains" INTEGER,
  "comments" TEXT,
  "dripfeed" BOOLEAN NOT NULL DEFAULT false,
  "dripfeed_runs" INTEGER,
  "dripfeed_interval" INTEGER,
  "refill_id" TEXT,
  "refill_status" TEXT,
  "idempotency_key" TEXT NOT NULL,
  "error" TEXT,
  "next_sync_at" TIMESTAMP(3),
  "sync_attempts" INTEGER NOT NULL DEFAULT 0,
  "last_synced_at" TIMESTAMP(3),
  "charged_at" TIMESTAMP(3),
  "completed_at" TIMESTAMP(3),
  "refunded_at" TIMESTAMP(3),
  "refunded_amount" DECIMAL(14, 2),
  "metadata" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "smm_orders_pkey" PRIMARY KEY ("id")
);

-- Table: SmmOrderEvent
CREATE TABLE IF NOT EXISTS "smm_order_events" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "order_id" INTEGER NOT NULL,
  "level" TEXT NOT NULL DEFAULT 'info',
  "status" "SmmOrderStatus",
  "message" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "smm_order_events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "smm_providers_code_key" ON "smm_providers" ("code");

CREATE INDEX IF NOT EXISTS "smm_providers_tenant_id_idx" ON "smm_providers" ("tenant_id");

CREATE INDEX IF NOT EXISTS "smm_providers_is_active_idx" ON "smm_providers" ("is_active");

CREATE UNIQUE INDEX IF NOT EXISTS "smm_services_provider_id_provider_service_id_key" ON "smm_services" ("provider_id", "provider_service_id");

CREATE INDEX IF NOT EXISTS "smm_services_tenant_id_idx" ON "smm_services" ("tenant_id");

CREATE INDEX IF NOT EXISTS "smm_services_is_enabled_category_idx" ON "smm_services" ("is_enabled", "category");

CREATE UNIQUE INDEX IF NOT EXISTS "smm_orders_user_id_idempotency_key_key" ON "smm_orders" ("user_id", "idempotency_key");

CREATE INDEX IF NOT EXISTS "smm_orders_tenant_id_idx" ON "smm_orders" ("tenant_id");

CREATE INDEX IF NOT EXISTS "smm_orders_user_id_status_idx" ON "smm_orders" ("user_id", "status");

CREATE INDEX IF NOT EXISTS "smm_orders_status_next_sync_at_idx" ON "smm_orders" ("status", "next_sync_at");

CREATE INDEX IF NOT EXISTS "smm_order_events_order_id_created_at_idx" ON "smm_order_events" ("order_id", "created_at");

CREATE INDEX IF NOT EXISTS "smm_order_events_tenant_id_idx" ON "smm_order_events" ("tenant_id");

DO $$ BEGIN
  ALTER TABLE "smm_services" ADD CONSTRAINT "smm_services_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "smm_providers" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "smm_orders" ADD CONSTRAINT "smm_orders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "smm_orders" ADD CONSTRAINT "smm_orders_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "smm_services" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "smm_orders" ADD CONSTRAINT "smm_orders_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "smm_providers" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "smm_order_events" ADD CONSTRAINT "smm_order_events_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "smm_orders" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;


-- ---------- Row Level Security ----------

ALTER TABLE "smm_providers" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "smm_providers";
CREATE POLICY tenant_isolation ON "smm_providers" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "smm_services" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "smm_services";
CREATE POLICY tenant_isolation ON "smm_services" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "smm_orders" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "smm_orders";
CREATE POLICY tenant_isolation ON "smm_orders" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "smm_order_events" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "smm_order_events";
CREATE POLICY tenant_isolation ON "smm_order_events" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
