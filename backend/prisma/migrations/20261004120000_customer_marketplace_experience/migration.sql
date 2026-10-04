-- ============================================================
-- Customer Marketplace Experience & Mobile App update (2026-10-04)
--
-- Extends the EXISTING WMPC platform — no parallel marketplace tables.
--   • banner_ads            §6  admin-managed banners gain description,
--                               entity destination, priority, audience and
--                               geographic targeting
--   • customer_preferences  §20/§35 wallet auto-deduct + currency/language
--   • contact_messages      §36 Contact WMPC form with reference numbers
--
-- Reversible via scripts/customer-marketplace-experience-rollback.sql
-- ============================================================

-- ---------- §6 banner advertisement targeting ----------

ALTER TABLE "banner_ads" ADD COLUMN IF NOT EXISTS "description" TEXT;
ALTER TABLE "banner_ads" ADD COLUMN IF NOT EXISTS "destination_type" TEXT NOT NULL DEFAULT 'URL';
ALTER TABLE "banner_ads" ADD COLUMN IF NOT EXISTS "destination_id" INTEGER;
ALTER TABLE "banner_ads" ADD COLUMN IF NOT EXISTS "priority" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "banner_ads" ADD COLUMN IF NOT EXISTS "target_audience" TEXT NOT NULL DEFAULT 'ALL';
ALTER TABLE "banner_ads" ADD COLUMN IF NOT EXISTS "target_countries" TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE "banner_ads" ADD COLUMN IF NOT EXISTS "target_states" TEXT[] NOT NULL DEFAULT '{}';
ALTER TABLE "banner_ads" ADD COLUMN IF NOT EXISTS "target_cities" TEXT[] NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS "banner_ads_is_active_start_at_end_at_idx"
  ON "banner_ads" ("is_active", "start_at", "end_at");

-- ---------- §20/§35 customer preferences ----------

CREATE TABLE IF NOT EXISTS "customer_preferences" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "user_id" INTEGER NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'NGN',
  "language" TEXT NOT NULL DEFAULT 'en',
  "wallet_auto_deduct" BOOLEAN NOT NULL DEFAULT false,
  "location_sharing" BOOLEAN NOT NULL DEFAULT false,
  "marketing_opt_in" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "customer_preferences_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "customer_preferences_user_id_key" ON "customer_preferences" ("user_id");
CREATE INDEX IF NOT EXISTS "customer_preferences_tenant_id_idx" ON "customer_preferences" ("tenant_id");

DO $$ BEGIN
  ALTER TABLE "customer_preferences" ADD CONSTRAINT "customer_preferences_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------- §36 Contact WMPC ----------

CREATE TABLE IF NOT EXISTS "contact_messages" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "reference" TEXT NOT NULL,
  "user_id" INTEGER,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT,
  "category" TEXT NOT NULL DEFAULT 'GENERAL',
  "order_number" TEXT,
  "message" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "ticket_id" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "contact_messages_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "contact_messages_reference_key" ON "contact_messages" ("reference");
CREATE INDEX IF NOT EXISTS "contact_messages_status_created_at_idx" ON "contact_messages" ("status", "created_at");
CREATE INDEX IF NOT EXISTS "contact_messages_user_id_idx" ON "contact_messages" ("user_id");
CREATE INDEX IF NOT EXISTS "contact_messages_tenant_id_idx" ON "contact_messages" ("tenant_id");

DO $$ BEGIN
  ALTER TABLE "contact_messages" ADD CONSTRAINT "contact_messages_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------- Row Level Security ----------

ALTER TABLE "customer_preferences" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "customer_preferences";
CREATE POLICY tenant_isolation ON "customer_preferences" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "contact_messages" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "contact_messages";
CREATE POLICY tenant_isolation ON "contact_messages" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
