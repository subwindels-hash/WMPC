-- ============================================================
-- SMM Panel phase 2 (2026-08-19)
--
-- Completes the SmartPanel feature set the first pass left out:
--   • smm_subscriptions      auto-order schedule (one order per run)
--   • smm_user_prices        per-customer VIP/reseller rate override
--   • smm_favorite_services  customer favourites
--   • smm_orders.source / subscription_id — order provenance
--     (MANUAL | MASS | SUBSCRIPTION | API)
--
-- Reversible via scripts/smm-panel-phase2-rollback.sql
-- ============================================================

DO $$ BEGIN
  CREATE TYPE "SmmSubscriptionStatus" AS ENUM ('ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELED', 'EXPIRED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "smm_subscriptions" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "user_id" INTEGER NOT NULL,
  "service_id" INTEGER NOT NULL,
  "username" TEXT NOT NULL,
  "link" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL,
  "posts" INTEGER NOT NULL,
  "runs_completed" INTEGER NOT NULL DEFAULT 0,
  "delay_minutes" INTEGER NOT NULL DEFAULT 60,
  "status" "SmmSubscriptionStatus" NOT NULL DEFAULT 'ACTIVE',
  "next_run_at" TIMESTAMP(3),
  "last_run_at" TIMESTAMP(3),
  "expires_at" TIMESTAMP(3),
  "last_error" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "smm_subscriptions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "smm_user_prices" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "user_id" INTEGER NOT NULL,
  "service_id" INTEGER NOT NULL,
  "rate" DECIMAL(14, 4) NOT NULL,
  "note" TEXT,
  "created_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "smm_user_prices_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "smm_favorite_services" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "user_id" INTEGER NOT NULL,
  "service_id" INTEGER NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "smm_favorite_services_pkey" PRIMARY KEY ("id")
);

-- Order provenance. Existing rows are manual orders by definition.
ALTER TABLE "smm_orders" ADD COLUMN IF NOT EXISTS "source" TEXT NOT NULL DEFAULT 'MANUAL';
ALTER TABLE "smm_orders" ADD COLUMN IF NOT EXISTS "subscription_id" INTEGER;

CREATE INDEX IF NOT EXISTS "smm_subscriptions_tenant_id_idx" ON "smm_subscriptions" ("tenant_id");
CREATE INDEX IF NOT EXISTS "smm_subscriptions_user_id_status_idx" ON "smm_subscriptions" ("user_id", "status");
CREATE INDEX IF NOT EXISTS "smm_subscriptions_status_next_run_at_idx" ON "smm_subscriptions" ("status", "next_run_at");
CREATE UNIQUE INDEX IF NOT EXISTS "smm_user_prices_user_id_service_id_key" ON "smm_user_prices" ("user_id", "service_id");
CREATE INDEX IF NOT EXISTS "smm_user_prices_tenant_id_idx" ON "smm_user_prices" ("tenant_id");
CREATE UNIQUE INDEX IF NOT EXISTS "smm_favorite_services_user_id_service_id_key" ON "smm_favorite_services" ("user_id", "service_id");
CREATE INDEX IF NOT EXISTS "smm_favorite_services_tenant_id_idx" ON "smm_favorite_services" ("tenant_id");

DO $$ BEGIN
  ALTER TABLE "smm_subscriptions" ADD CONSTRAINT "smm_subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "smm_subscriptions" ADD CONSTRAINT "smm_subscriptions_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "smm_services" ("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "smm_user_prices" ADD CONSTRAINT "smm_user_prices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "smm_user_prices" ADD CONSTRAINT "smm_user_prices_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "smm_services" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "smm_favorite_services" ADD CONSTRAINT "smm_favorite_services_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "smm_favorite_services" ADD CONSTRAINT "smm_favorite_services_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "smm_services" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------- Row Level Security ----------

ALTER TABLE "smm_subscriptions" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "smm_subscriptions";
CREATE POLICY tenant_isolation ON "smm_subscriptions" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "smm_user_prices" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "smm_user_prices";
CREATE POLICY tenant_isolation ON "smm_user_prices" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "smm_favorite_services" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "smm_favorite_services";
CREATE POLICY tenant_isolation ON "smm_favorite_services" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
