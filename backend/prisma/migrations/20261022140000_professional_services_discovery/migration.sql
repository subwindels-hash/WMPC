-- ============================================================
-- WMPC — Professional services discovery (search + grounded AI)
-- Session 40
--
-- Scope (additive only — no existing column, table or policy is altered):
--   • professional_service_profiles — the provider identity behind professional
--     services (freelancer / business / agency): skills, credentials, portfolio,
--     availability, service location and verification state. One row per user.
--   • service_products discovery columns — pricing unit, delivery mode, duration,
--     service location, weekly availability, credentials/portfolio snapshot and
--     the booking-contact action. Existing rows keep working with defaults.
--
-- A professional service LISTING remains a catalogue Product
-- (product_type = 'SERVICE') with a 1:1 service_products extension, so cart,
-- checkout, orders, reviews, vendor ownership and RLS are reused — this is not
-- a second marketplace.
--
-- Tenant isolation: the new table is tenant-bound and gets the standard
-- tenant_isolation policy + FORCE RLS, matching every other marketplace table.
--
-- Rollback (safe — the added service_products columns are additive):
--   DROP TABLE IF EXISTS "professional_service_profiles";
--   DROP TYPE IF EXISTS "ProfessionalServiceStatus";
--   DROP TYPE IF EXISTS "ProviderKind";
--   DROP TYPE IF EXISTS "ServiceDeliveryMode";
--   DROP TYPE IF EXISTS "ServicePricingUnit";
--   ALTER TABLE "service_products"
--     DROP COLUMN IF EXISTS "headline", DROP COLUMN IF EXISTS "skills",
--     DROP COLUMN IF EXISTS "languages", DROP COLUMN IF EXISTS "pricing_unit",
--     DROP COLUMN IF EXISTS "delivery_mode", DROP COLUMN IF EXISTS "duration_minutes",
--     DROP COLUMN IF EXISTS "country_id", DROP COLUMN IF EXISTS "state_id",
--     DROP COLUMN IF EXISTS "city_id", DROP COLUMN IF EXISTS "country_name",
--     DROP COLUMN IF EXISTS "state_name", DROP COLUMN IF EXISTS "city_name",
--     DROP COLUMN IF EXISTS "service_radius_km", DROP COLUMN IF EXISTS "availability",
--     DROP COLUMN IF EXISTS "credentials", DROP COLUMN IF EXISTS "portfolio",
--     DROP COLUMN IF EXISTS "contact_action", DROP COLUMN IF EXISTS "booking_horizon_days";
-- ============================================================

DO $$ BEGIN
  CREATE TYPE "ServicePricingUnit" AS ENUM ('HOUR', 'DAY', 'WEEK', 'PROJECT', 'SESSION');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "ServiceDeliveryMode" AS ENUM ('REMOTE', 'ONSITE', 'HYBRID');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "ProviderKind" AS ENUM ('FREELANCER', 'BUSINESS', 'AGENCY');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "ProfessionalServiceStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED', 'SUSPENDED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- ---------- service_products: discovery columns ----------
ALTER TABLE "service_products" ADD COLUMN IF NOT EXISTS "headline" TEXT;
ALTER TABLE "service_products" ADD COLUMN IF NOT EXISTS "skills" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "service_products" ADD COLUMN IF NOT EXISTS "languages" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "service_products" ADD COLUMN IF NOT EXISTS "pricing_unit" "ServicePricingUnit" NOT NULL DEFAULT 'PROJECT';
ALTER TABLE "service_products" ADD COLUMN IF NOT EXISTS "delivery_mode" "ServiceDeliveryMode" NOT NULL DEFAULT 'REMOTE';
ALTER TABLE "service_products" ADD COLUMN IF NOT EXISTS "duration_minutes" INTEGER NOT NULL DEFAULT 60;
ALTER TABLE "service_products" ADD COLUMN IF NOT EXISTS "country_id" INTEGER;
ALTER TABLE "service_products" ADD COLUMN IF NOT EXISTS "state_id" INTEGER;
ALTER TABLE "service_products" ADD COLUMN IF NOT EXISTS "city_id" INTEGER;
ALTER TABLE "service_products" ADD COLUMN IF NOT EXISTS "country_name" TEXT;
ALTER TABLE "service_products" ADD COLUMN IF NOT EXISTS "state_name" TEXT;
ALTER TABLE "service_products" ADD COLUMN IF NOT EXISTS "city_name" TEXT;
ALTER TABLE "service_products" ADD COLUMN IF NOT EXISTS "service_radius_km" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "service_products" ADD COLUMN IF NOT EXISTS "availability" JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE "service_products" ADD COLUMN IF NOT EXISTS "credentials" JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE "service_products" ADD COLUMN IF NOT EXISTS "portfolio" JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE "service_products" ADD COLUMN IF NOT EXISTS "contact_action" TEXT NOT NULL DEFAULT 'MESSAGE';
ALTER TABLE "service_products" ADD COLUMN IF NOT EXISTS "booking_horizon_days" INTEGER NOT NULL DEFAULT 30;

CREATE INDEX IF NOT EXISTS "service_products_city_name_idx" ON "service_products"("city_name");
CREATE INDEX IF NOT EXISTS "service_products_pricing_unit_idx" ON "service_products"("pricing_unit");
CREATE INDEX IF NOT EXISTS "service_products_skills_idx" ON "service_products" USING GIN ("skills");

-- ---------- professional_service_profiles ----------
CREATE TABLE IF NOT EXISTS "professional_service_profiles" (
  "id"                  SERIAL PRIMARY KEY,
  "tenant_id"           INTEGER,
  "user_id"             INTEGER NOT NULL,
  "display_name"        TEXT NOT NULL,
  "headline"            TEXT NOT NULL,
  "bio"                 TEXT,
  "categories"          TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "skills"              TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "languages"           TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "years_experience"    INTEGER NOT NULL DEFAULT 0,
  "hourly_rate"         DECIMAL(12,2),
  "currency"            CHAR(3) NOT NULL DEFAULT 'NGN',
  "provider_kind"       "ProviderKind" NOT NULL DEFAULT 'FREELANCER',
  "delivery_modes"      "ServiceDeliveryMode"[] NOT NULL DEFAULT ARRAY['REMOTE']::"ServiceDeliveryMode"[],
  "country_id"          INTEGER,
  "state_id"            INTEGER,
  "city_id"             INTEGER,
  "country_name"        TEXT,
  "state_name"          TEXT,
  "city_name"           TEXT,
  "service_radius_km"   INTEGER NOT NULL DEFAULT 0,
  "credentials"         JSONB NOT NULL DEFAULT '[]'::jsonb,
  "portfolio"           JSONB NOT NULL DEFAULT '[]'::jsonb,
  "availability"        JSONB NOT NULL DEFAULT '{}'::jsonb,
  "response_time_hours" INTEGER NOT NULL DEFAULT 24,
  "is_verified"         BOOLEAN NOT NULL DEFAULT false,
  "verification_status" TEXT NOT NULL DEFAULT 'UNVERIFIED',
  "rating_average"      DECIMAL(3,2) NOT NULL DEFAULT 0.00,
  "rating_count"        INTEGER NOT NULL DEFAULT 0,
  "completed_jobs"      INTEGER NOT NULL DEFAULT 0,
  "status"              "ProfessionalServiceStatus" NOT NULL DEFAULT 'ACTIVE',
  "created_at"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "professional_service_profiles_user_id_key" UNIQUE ("user_id"),
  CONSTRAINT "professional_service_profiles_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "professional_service_profiles_tenant_id_idx" ON "professional_service_profiles"("tenant_id");
CREATE INDEX IF NOT EXISTS "professional_service_profiles_status_is_verified_idx" ON "professional_service_profiles"("status", "is_verified");
CREATE INDEX IF NOT EXISTS "professional_service_profiles_city_name_idx" ON "professional_service_profiles"("city_name");
CREATE INDEX IF NOT EXISTS "professional_service_profiles_provider_kind_idx" ON "professional_service_profiles"("provider_kind");
CREATE INDEX IF NOT EXISTS "professional_service_profiles_skills_idx" ON "professional_service_profiles" USING GIN ("skills");
CREATE INDEX IF NOT EXISTS "professional_service_profiles_categories_idx" ON "professional_service_profiles" USING GIN ("categories");

-- ---------- Tenant RLS + FORCE RLS (same pattern as every marketplace table) ----------
ALTER TABLE "professional_service_profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "professional_service_profiles" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "professional_service_profiles";
CREATE POLICY tenant_isolation ON "professional_service_profiles" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR (app_is_super_admin())
  );

-- ---------- Grants (align with existing tables) ----------
DO $$ BEGIN
  GRANT SELECT, INSERT, UPDATE, DELETE ON "professional_service_profiles" TO wmpc_runtime;
  GRANT USAGE, SELECT ON SEQUENCE "professional_service_profiles_id_seq" TO wmpc_runtime;
EXCEPTION WHEN undefined_object THEN null; END $$;
