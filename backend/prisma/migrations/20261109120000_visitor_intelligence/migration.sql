-- ============================================================
-- WMPC — Visitor Intelligence (visitor analytics, live visitor
-- map and real-time online-user monitoring).
--
-- Additive and idempotent: safe to run against an environment that
-- already has the platform tables. Six tables, all tenant-stamped
-- and all shipped ENABLE + FORCE ROW LEVEL SECURITY with the
-- standard `tenant_isolation` policy — a visitor row attributed to
-- the wrong tenant must not leak one tenant's traffic to another,
-- and a guest row (NULL tenant) is platform traffic that only the
-- platform context or a super admin may read.
--
-- Privacy invariants encoded here, not only in code:
--   • no raw IP column exists — only `ip_hash` (truncated SHA-256);
--   • no latitude/longitude columns exist — country/region/city
--     only, which is approximate by construction;
--   • `session_key` is UNIQUE so duplicate heartbeats upsert one
--     row instead of inflating the online count.
-- ============================================================

-- Platform default configuration row (tenant_id NULL = platform scope).
-- Inserted under the super-admin GUC pair so the FORCE RLS WITH CHECK
-- accepts it; the SET LOCAL is transaction-scoped.
SELECT set_config('app.platform_role', 'SUPER_ADMIN', true);
SELECT set_config('app.tenant_id', '', true);

CREATE TABLE IF NOT EXISTS "visitor_sessions" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "visitor_key" TEXT NOT NULL,
  "session_key" TEXT NOT NULL UNIQUE,
  "user_id" INTEGER REFERENCES "users"("id") ON DELETE SET NULL,
  "role" TEXT NOT NULL DEFAULT 'GUEST',
  "status" TEXT NOT NULL DEFAULT 'ONLINE',
  "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "last_seen_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "ended_at" TIMESTAMPTZ,
  "is_new_visitor" BOOLEAN NOT NULL DEFAULT true,
  "country_iso2" CHAR(2),
  "region" TEXT,
  "city" TEXT,
  "geo_source" TEXT,
  "device" TEXT,
  "browser" TEXT,
  "os" TEXT,
  "current_path" TEXT,
  "referrer" TEXT,
  "utm_source" TEXT,
  "page_views" INTEGER NOT NULL DEFAULT 0,
  "ip_hash" TEXT,
  "consent" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "visitor_sessions_tenant_id_last_seen_at_idx" ON "visitor_sessions"("tenant_id", "last_seen_at");
CREATE INDEX IF NOT EXISTS "visitor_sessions_status_last_seen_at_idx" ON "visitor_sessions"("status", "last_seen_at");
CREATE INDEX IF NOT EXISTS "visitor_sessions_visitor_key_idx" ON "visitor_sessions"("visitor_key");
CREATE INDEX IF NOT EXISTS "visitor_sessions_user_id_idx" ON "visitor_sessions"("user_id");
CREATE INDEX IF NOT EXISTS "visitor_sessions_country_iso2_idx" ON "visitor_sessions"("country_iso2");
CREATE INDEX IF NOT EXISTS "visitor_sessions_started_at_idx" ON "visitor_sessions"("started_at");

CREATE TABLE IF NOT EXISTS "visitor_activities" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "session_id" INTEGER NOT NULL REFERENCES "visitor_sessions"("id") ON DELETE CASCADE,
  "visitor_key" TEXT NOT NULL,
  "user_id" INTEGER,
  "activity_type" TEXT NOT NULL,
  "entity_type" TEXT,
  "entity_id" INTEGER,
  "path" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "visitor_activities_tenant_id_created_at_idx" ON "visitor_activities"("tenant_id", "created_at");
CREATE INDEX IF NOT EXISTS "visitor_activities_session_id_created_at_idx" ON "visitor_activities"("session_id", "created_at");
CREATE INDEX IF NOT EXISTS "visitor_activities_activity_type_created_at_idx" ON "visitor_activities"("activity_type", "created_at");
CREATE INDEX IF NOT EXISTS "visitor_activities_visitor_key_idx" ON "visitor_activities"("visitor_key");

CREATE TABLE IF NOT EXISTS "visitor_locations" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "session_id" INTEGER NOT NULL REFERENCES "visitor_sessions"("id") ON DELETE CASCADE,
  "visitor_key" TEXT NOT NULL,
  "country_iso2" CHAR(2) NOT NULL,
  "region" TEXT,
  "city" TEXT,
  "source" TEXT,
  "first_seen_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "last_seen_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE ("session_id", "country_iso2")
);
CREATE INDEX IF NOT EXISTS "visitor_locations_country_iso2_last_seen_at_idx" ON "visitor_locations"("country_iso2", "last_seen_at");
CREATE INDEX IF NOT EXISTS "visitor_locations_tenant_id_idx" ON "visitor_locations"("tenant_id");

CREATE TABLE IF NOT EXISTS "visitor_page_views" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "session_id" INTEGER NOT NULL REFERENCES "visitor_sessions"("id") ON DELETE CASCADE,
  "visitor_key" TEXT NOT NULL,
  "user_id" INTEGER,
  "path" TEXT NOT NULL,
  "referrer" TEXT,
  "device" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "visitor_page_views_tenant_id_created_at_idx" ON "visitor_page_views"("tenant_id", "created_at");
CREATE INDEX IF NOT EXISTS "visitor_page_views_path_created_at_idx" ON "visitor_page_views"("path", "created_at");
CREATE INDEX IF NOT EXISTS "visitor_page_views_session_id_created_at_idx" ON "visitor_page_views"("session_id", "created_at");

CREATE TABLE IF NOT EXISTS "visitor_analytics_daily" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "day" DATE NOT NULL,
  "day_key" TEXT NOT NULL UNIQUE,
  "sessions" INTEGER NOT NULL DEFAULT 0,
  "visitors" INTEGER NOT NULL DEFAULT 0,
  "new_visitors" INTEGER NOT NULL DEFAULT 0,
  "returning_visitors" INTEGER NOT NULL DEFAULT 0,
  "guests" INTEGER NOT NULL DEFAULT 0,
  "registered" INTEGER NOT NULL DEFAULT 0,
  "page_views" INTEGER NOT NULL DEFAULT 0,
  "checkout_sessions" INTEGER NOT NULL DEFAULT 0,
  "by_country" JSONB,
  "by_device" JSONB,
  "by_source" JSONB,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "visitor_analytics_daily_tenant_id_day_idx" ON "visitor_analytics_daily"("tenant_id", "day");

CREATE TABLE IF NOT EXISTS "visitor_tracking_configurations" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "scope_key" TEXT NOT NULL UNIQUE,
  "tracking_enabled" BOOLEAN NOT NULL DEFAULT true,
  "live_map_enabled" BOOLEAN NOT NULL DEFAULT true,
  "online_monitoring_enabled" BOOLEAN NOT NULL DEFAULT true,
  "session_timeout_seconds" INTEGER NOT NULL DEFAULT 300 CHECK ("session_timeout_seconds" BETWEEN 30 AND 3600),
  "heartbeat_interval_seconds" INTEGER NOT NULL DEFAULT 30 CHECK ("heartbeat_interval_seconds" BETWEEN 10 AND 300),
  "retention_days" INTEGER NOT NULL DEFAULT 180 CHECK ("retention_days" BETWEEN 7 AND 730),
  "excluded_ip_hashes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "exclude_admin_traffic" BOOLEAN NOT NULL DEFAULT false,
  "consent_required" BOOLEAN NOT NULL DEFAULT false,
  "privacy_notice" TEXT,
  "export_role" TEXT NOT NULL DEFAULT 'SUPER_ADMIN' CHECK ("export_role" IN ('ADMIN', 'SUPER_ADMIN')),
  "updated_by" INTEGER,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "visitor_tracking_configurations_tenant_id_idx" ON "visitor_tracking_configurations"("tenant_id");

-- Platform default (tenant_id NULL). scope_key makes the row unique even
-- though NULL tenant_id would not, so re-runs never stack defaults.
INSERT INTO "visitor_tracking_configurations" ("tenant_id", "scope_key")
VALUES (NULL, 'platform')
ON CONFLICT ("scope_key") DO NOTHING;

-- ------------------------------------------------------------------
-- RLS: literal per-table statements (static policy statements are what
-- the RLS census greps for — a DO/EXECUTE loop is invisible to it).
-- ------------------------------------------------------------------
ALTER TABLE "visitor_sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "visitor_sessions" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "visitor_sessions";
CREATE POLICY tenant_isolation ON "visitor_sessions" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR ( "tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL) OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());

ALTER TABLE "visitor_activities" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "visitor_activities" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "visitor_activities";
CREATE POLICY tenant_isolation ON "visitor_activities" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR ( "tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL) OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());

ALTER TABLE "visitor_locations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "visitor_locations" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "visitor_locations";
CREATE POLICY tenant_isolation ON "visitor_locations" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR ( "tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL) OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());

ALTER TABLE "visitor_page_views" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "visitor_page_views" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "visitor_page_views";
CREATE POLICY tenant_isolation ON "visitor_page_views" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR ( "tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL) OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());

ALTER TABLE "visitor_analytics_daily" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "visitor_analytics_daily" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "visitor_analytics_daily";
CREATE POLICY tenant_isolation ON "visitor_analytics_daily" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR ( "tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL) OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());

ALTER TABLE "visitor_tracking_configurations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "visitor_tracking_configurations" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "visitor_tracking_configurations";
CREATE POLICY tenant_isolation ON "visitor_tracking_configurations" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR ( "tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL) OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());

DO $$ BEGIN
  GRANT SELECT, INSERT, UPDATE, DELETE ON
    "visitor_sessions", "visitor_activities", "visitor_locations",
    "visitor_page_views", "visitor_analytics_daily", "visitor_tracking_configurations"
    TO wmpc_runtime;
  GRANT USAGE, SELECT ON SEQUENCE
    "visitor_sessions_id_seq", "visitor_activities_id_seq", "visitor_locations_id_seq",
    "visitor_page_views_id_seq", "visitor_analytics_daily_id_seq",
    "visitor_tracking_configurations_id_seq"
    TO wmpc_runtime;
EXCEPTION WHEN undefined_object THEN NULL; END $$;
