ALTER TYPE "RoleName" ADD VALUE IF NOT EXISTS 'LOGISTICS_COUNTRY_ADMIN';

-- Platform-wide registry; no tenant-owned rows. Country grants are a separate
-- security boundary, enforced in RLS as well as the API. No seeded grants.
CREATE TABLE IF NOT EXISTS "global_logistics_country_grants" (
  "id" SERIAL PRIMARY KEY, "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "country" VARCHAR(2) NOT NULL CHECK ("country" ~ '^[A-Z]{2}$'),
  "active" BOOLEAN NOT NULL DEFAULT true, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  UNIQUE ("user_id", "country")
);
CREATE INDEX IF NOT EXISTS "global_logistics_country_grants_country_active_idx" ON "global_logistics_country_grants" ("country", "active");
CREATE TABLE IF NOT EXISTS "global_logistics_agents" (
  "id" SERIAL PRIMARY KEY, "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "country" VARCHAR(2) NOT NULL CHECK ("country" ~ '^[A-Z]{2}$'),
  "region_ids" TEXT[] NOT NULL, "supported_levels" TEXT[] NOT NULL,
  "vehicle_type" VARCHAR(80) NOT NULL, "capacity_grams" INTEGER NOT NULL CHECK ("capacity_grams" > 0),
  "max_active_deliveries" INTEGER NOT NULL CHECK ("max_active_deliveries" > 0),
  "verified" BOOLEAN NOT NULL DEFAULT false, "vehicle_verified" BOOLEAN NOT NULL DEFAULT false,
  "payment_account_verified" BOOLEAN NOT NULL DEFAULT false, "available" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL,
  UNIQUE ("user_id", "country")
);
CREATE INDEX IF NOT EXISTS "global_logistics_agents_country_id_idx" ON "global_logistics_agents" ("country", "id");
CREATE TABLE IF NOT EXISTS "global_logistics_agent_rates" (
  "id" SERIAL PRIMARY KEY, "country" VARCHAR(2) NOT NULL CHECK ("country" ~ '^[A-Z]{2}$'),
  "city_id" VARCHAR(120), "level" VARCHAR(20) NOT NULL CHECK ("level" IN ('LOCAL','NATIONAL','CROSS_BORDER','INTERNATIONAL')),
  "currency" VARCHAR(3) NOT NULL CHECK ("currency" ~ '^[A-Z]{3}$'),
  "min_distance_meters" INTEGER NOT NULL CHECK ("min_distance_meters" >= 0),
  "max_distance_meters" INTEGER CHECK ("max_distance_meters" > "min_distance_meters"),
  "amount_minor" INTEGER NOT NULL CHECK ("amount_minor" >= 0), "priority" INTEGER NOT NULL DEFAULT 100,
  "active" BOOLEAN NOT NULL DEFAULT true, "effective_from" TIMESTAMP(3) NOT NULL, "effective_to" TIMESTAMP(3),
  "created_by" INTEGER NOT NULL, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ("effective_to" IS NULL OR "effective_to" > "effective_from")
);
CREATE INDEX IF NOT EXISTS "global_logistics_agent_rates_country_level_currency_active_idx" ON "global_logistics_agent_rates" ("country", "level", "currency", "active");
CREATE TABLE IF NOT EXISTS "global_logistics_audit" (
  "id" SERIAL PRIMARY KEY, "country" VARCHAR(2) NOT NULL,
  "actor_id" INTEGER NOT NULL, "action" VARCHAR(80) NOT NULL, "entity_id" INTEGER NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "global_logistics_audit_country_id_idx" ON "global_logistics_audit" ("country", "id");

ALTER TABLE "global_logistics_country_grants" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "global_logistics_country_grants" FORCE ROW LEVEL SECURITY;
CREATE POLICY "country_grant_read" ON "global_logistics_country_grants" FOR SELECT TO wmpc_runtime USING (
  app_is_super_admin() OR ("user_id"::text = NULLIF(current_setting('app.user_id', true), '') AND current_setting('app.platform_role', true) = 'LOGISTICS_COUNTRY_ADMIN')
);
CREATE POLICY "country_grant_write" ON "global_logistics_country_grants" FOR ALL TO wmpc_runtime USING (app_is_super_admin()) WITH CHECK (app_is_super_admin());

-- Separate explicit country policies; an omitted country filter cannot escape RLS.
ALTER TABLE "global_logistics_agents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "global_logistics_agents" FORCE ROW LEVEL SECURITY;
CREATE POLICY "country_scope" ON "global_logistics_agents" FOR ALL TO wmpc_runtime
  USING (app_is_super_admin() OR (current_setting('app.platform_role', true) = 'LOGISTICS_COUNTRY_ADMIN' AND EXISTS (SELECT 1 FROM "global_logistics_country_grants" g WHERE g.user_id::text = NULLIF(current_setting('app.user_id', true), '') AND g.country = "global_logistics_agents".country AND g.active)))
  WITH CHECK (app_is_super_admin() OR (current_setting('app.platform_role', true) = 'LOGISTICS_COUNTRY_ADMIN' AND EXISTS (SELECT 1 FROM "global_logistics_country_grants" g WHERE g.user_id::text = NULLIF(current_setting('app.user_id', true), '') AND g.country = "global_logistics_agents".country AND g.active)));
ALTER TABLE "global_logistics_agent_rates" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "global_logistics_agent_rates" FORCE ROW LEVEL SECURITY;
CREATE POLICY "country_scope" ON "global_logistics_agent_rates" FOR ALL TO wmpc_runtime
  USING (app_is_super_admin() OR (current_setting('app.platform_role', true) = 'LOGISTICS_COUNTRY_ADMIN' AND EXISTS (SELECT 1 FROM "global_logistics_country_grants" g WHERE g.user_id::text = NULLIF(current_setting('app.user_id', true), '') AND g.country = "global_logistics_agent_rates".country AND g.active)))
  WITH CHECK (app_is_super_admin() OR (current_setting('app.platform_role', true) = 'LOGISTICS_COUNTRY_ADMIN' AND EXISTS (SELECT 1 FROM "global_logistics_country_grants" g WHERE g.user_id::text = NULLIF(current_setting('app.user_id', true), '') AND g.country = "global_logistics_agent_rates".country AND g.active)));
ALTER TABLE "global_logistics_audit" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "global_logistics_audit" FORCE ROW LEVEL SECURITY;
CREATE POLICY "country_scope" ON "global_logistics_audit" FOR SELECT TO wmpc_runtime
  USING (app_is_super_admin() OR (current_setting('app.platform_role', true) = 'LOGISTICS_COUNTRY_ADMIN' AND EXISTS (SELECT 1 FROM "global_logistics_country_grants" g WHERE g.user_id::text = NULLIF(current_setting('app.user_id', true), '') AND g.country = "global_logistics_audit".country AND g.active)));
CREATE POLICY "country_insert" ON "global_logistics_audit" FOR INSERT TO wmpc_runtime
  WITH CHECK ((app_is_super_admin() OR (current_setting('app.platform_role', true) = 'LOGISTICS_COUNTRY_ADMIN' AND EXISTS (SELECT 1 FROM "global_logistics_country_grants" g WHERE g.user_id::text = NULLIF(current_setting('app.user_id', true), '') AND g.country = "global_logistics_audit".country AND g.active))) AND "actor_id"::text = NULLIF(current_setting('app.user_id', true), ''));
GRANT SELECT, INSERT, UPDATE ON "global_logistics_country_grants" TO wmpc_runtime;
GRANT SELECT, INSERT ON "global_logistics_agents" TO wmpc_runtime;
GRANT SELECT, INSERT ON "global_logistics_agent_rates" TO wmpc_runtime;
GRANT UPDATE ("active") ON "global_logistics_agent_rates" TO wmpc_runtime;
GRANT SELECT, INSERT ON "global_logistics_audit" TO wmpc_runtime;
GRANT USAGE, SELECT ON SEQUENCE "global_logistics_country_grants_id_seq", "global_logistics_agents_id_seq", "global_logistics_agent_rates_id_seq", "global_logistics_audit_id_seq" TO wmpc_runtime;
