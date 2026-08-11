-- ============================================================
-- WMPC Announcement Bar & Promotional Notification System
-- Additive: announcement models + notification channels/types.
-- Reuses Notification Center, Campaign, Communication Hub,
-- Analytics and Audit systems. No production reset.
-- ============================================================

ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'ANNOUNCEMENT';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'SECURITY';
ALTER TYPE "NotificationChannel" ADD VALUE IF NOT EXISTS 'PUSH';
ALTER TYPE "NotificationChannel" ADD VALUE IF NOT EXISTS 'WHATSAPP';

DO $$ BEGIN CREATE TYPE "AnnouncementStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'ACTIVE', 'PAUSED', 'EXPIRED', 'ARCHIVED'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE "AnnouncementType" AS ENUM ('PROMOTIONAL', 'INFORMATIONAL', 'EMERGENCY_SYSTEM', 'FEATURE_UPDATE', 'EVENT', 'VENDOR_PROMOTION'); EXCEPTION WHEN duplicate_object THEN null; END $$;
DO $$ BEGIN CREATE TYPE "AnnouncementPriority" AS ENUM ('CRITICAL_SYSTEM', 'SECURITY', 'IMPORTANT_PLATFORM', 'PROMOTIONAL', 'VENDOR_PROMOTION', 'GENERAL_INFORMATION'); EXCEPTION WHEN duplicate_object THEN null; END $$;

CREATE TABLE IF NOT EXISTS "announcements" (
  "id" SERIAL NOT NULL, "tenant_id" INTEGER, "title" TEXT NOT NULL, "message" TEXT NOT NULL,
  "type" "AnnouncementType" NOT NULL DEFAULT 'INFORMATIONAL', "status" "AnnouncementStatus" NOT NULL DEFAULT 'DRAFT',
  "priority" "AnnouncementPriority" NOT NULL DEFAULT 'GENERAL_INFORMATION', "image_url" TEXT, "icon" TEXT,
  "cta_text" TEXT, "cta_destination" TEXT, "internal_url" TEXT, "external_url" TEXT, "coupon_code" TEXT,
  "campaign_id" INTEGER, "vendor_id" INTEGER, "locations" TEXT[] DEFAULT ARRAY['HOMEPAGE','MARKETPLACE','CUSTOMER_DASHBOARD','VENDOR_DASHBOARD']::TEXT[],
  "channels" TEXT[] DEFAULT ARRAY['IN_APP']::TEXT[], "target_audience" JSONB, "language" TEXT NOT NULL DEFAULT 'en', "style" JSONB,
  "start_at" TIMESTAMP(3), "end_at" TIMESTAMP(3), "display_position" TEXT NOT NULL DEFAULT 'TOP', "rotation_seconds" INTEGER,
  "max_shown" INTEGER NOT NULL DEFAULT 1, "dismissible" BOOLEAN NOT NULL DEFAULT true, "is_vendor_announcement" BOOLEAN NOT NULL DEFAULT false,
  "requires_moderation" BOOLEAN NOT NULL DEFAULT false, "moderation_status" TEXT NOT NULL DEFAULT 'APPROVED',
  "created_by" INTEGER, "updated_by" INTEGER, "published_at" TIMESTAMP(3), "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "announcements_pkey" PRIMARY KEY ("id"));
CREATE INDEX IF NOT EXISTS "announcements_status_start_at_end_at_idx" ON "announcements"("status","start_at","end_at");
CREATE INDEX IF NOT EXISTS "announcements_type_priority_idx" ON "announcements"("type","priority");
CREATE INDEX IF NOT EXISTS "announcements_vendor_id_idx" ON "announcements"("vendor_id");
CREATE INDEX IF NOT EXISTS "announcements_tenant_id_idx" ON "announcements"("tenant_id");

CREATE TABLE IF NOT EXISTS "announcement_notifications" (
  "id" SERIAL NOT NULL, "tenant_id" INTEGER, "announcement_id" INTEGER NOT NULL, "user_id" INTEGER NOT NULL,
  "notification_id" INTEGER, "channel" TEXT NOT NULL DEFAULT 'in_app', "status" TEXT NOT NULL DEFAULT 'PENDING',
  "sent_at" TIMESTAMP(3), "delivered_at" TIMESTAMP(3), "failed_reason" TEXT, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "announcement_notifications_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX IF NOT EXISTS "announcement_notifications_announcement_id_user_id_channel_key" ON "announcement_notifications"("announcement_id","user_id","channel");
CREATE INDEX IF NOT EXISTS "announcement_notifications_user_id_status_idx" ON "announcement_notifications"("user_id","status");
CREATE INDEX IF NOT EXISTS "announcement_notifications_tenant_id_idx" ON "announcement_notifications"("tenant_id");
ALTER TABLE "announcement_notifications" DROP CONSTRAINT IF EXISTS "announcement_notifications_announcement_id_fkey";
ALTER TABLE "announcement_notifications" ADD CONSTRAINT "announcement_notifications_announcement_id_fkey" FOREIGN KEY ("announcement_id") REFERENCES "announcements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "announcement_impressions" (
  "id" SERIAL NOT NULL, "tenant_id" INTEGER, "announcement_id" INTEGER NOT NULL, "user_id" INTEGER, "location" TEXT, "anonymous_id" TEXT, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "announcement_impressions_pkey" PRIMARY KEY ("id"));
CREATE INDEX IF NOT EXISTS "announcement_impressions_announcement_id_created_at_idx" ON "announcement_impressions"("announcement_id","created_at");
CREATE INDEX IF NOT EXISTS "announcement_impressions_tenant_id_idx" ON "announcement_impressions"("tenant_id");
ALTER TABLE "announcement_impressions" DROP CONSTRAINT IF EXISTS "announcement_impressions_announcement_id_fkey";
ALTER TABLE "announcement_impressions" ADD CONSTRAINT "announcement_impressions_announcement_id_fkey" FOREIGN KEY ("announcement_id") REFERENCES "announcements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "announcement_clicks" (
  "id" SERIAL NOT NULL, "tenant_id" INTEGER, "announcement_id" INTEGER NOT NULL, "user_id" INTEGER, "destination" TEXT, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "announcement_clicks_pkey" PRIMARY KEY ("id"));
CREATE INDEX IF NOT EXISTS "announcement_clicks_announcement_id_created_at_idx" ON "announcement_clicks"("announcement_id","created_at");
CREATE INDEX IF NOT EXISTS "announcement_clicks_tenant_id_idx" ON "announcement_clicks"("tenant_id");
ALTER TABLE "announcement_clicks" DROP CONSTRAINT IF EXISTS "announcement_clicks_announcement_id_fkey";
ALTER TABLE "announcement_clicks" ADD CONSTRAINT "announcement_clicks_announcement_id_fkey" FOREIGN KEY ("announcement_id") REFERENCES "announcements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "announcement_dismissals" (
  "id" SERIAL NOT NULL, "tenant_id" INTEGER, "announcement_id" INTEGER NOT NULL, "user_id" INTEGER NOT NULL, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "announcement_dismissals_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX IF NOT EXISTS "announcement_dismissals_announcement_id_user_id_key" ON "announcement_dismissals"("announcement_id","user_id");
CREATE INDEX IF NOT EXISTS "announcement_dismissals_tenant_id_idx" ON "announcement_dismissals"("tenant_id");
ALTER TABLE "announcement_dismissals" DROP CONSTRAINT IF EXISTS "announcement_dismissals_announcement_id_fkey";
ALTER TABLE "announcement_dismissals" ADD CONSTRAINT "announcement_dismissals_announcement_id_fkey" FOREIGN KEY ("announcement_id") REFERENCES "announcements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "announcement_audit_logs" (
  "id" SERIAL NOT NULL, "tenant_id" INTEGER, "announcement_id" INTEGER NOT NULL, "action" TEXT NOT NULL, "actor_id" INTEGER, "before_data" JSONB, "after_data" JSONB, "ip_address" TEXT, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "announcement_audit_logs_pkey" PRIMARY KEY ("id"));
CREATE INDEX IF NOT EXISTS "announcement_audit_logs_announcement_id_created_at_idx" ON "announcement_audit_logs"("announcement_id","created_at");
CREATE INDEX IF NOT EXISTS "announcement_audit_logs_tenant_id_idx" ON "announcement_audit_logs"("tenant_id");
ALTER TABLE "announcement_audit_logs" DROP CONSTRAINT IF EXISTS "announcement_audit_logs_announcement_id_fkey";
ALTER TABLE "announcement_audit_logs" ADD CONSTRAINT "announcement_audit_logs_announcement_id_fkey" FOREIGN KEY ("announcement_id") REFERENCES "announcements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "announcement_frequency_states" (
  "id" SERIAL NOT NULL, "tenant_id" INTEGER, "user_id" INTEGER NOT NULL, "channel" TEXT NOT NULL, "period" TEXT NOT NULL, "count" INTEGER NOT NULL DEFAULT 0, "window_start" TIMESTAMP(3) NOT NULL, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "announcement_frequency_states_pkey" PRIMARY KEY ("id"));
CREATE UNIQUE INDEX IF NOT EXISTS "announcement_frequency_states_user_id_channel_period_key" ON "announcement_frequency_states"("user_id","channel","period");
CREATE INDEX IF NOT EXISTS "announcement_frequency_states_tenant_id_idx" ON "announcement_frequency_states"("tenant_id");

GRANT USAGE ON SCHEMA public TO wmpc_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO wmpc_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO wmpc_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO wmpc_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO wmpc_runtime;

ALTER TABLE "announcements" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "announcements";
CREATE POLICY tenant_isolation ON "announcements" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL) OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());

ALTER TABLE "announcement_notifications" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "announcement_notifications";
CREATE POLICY tenant_isolation ON "announcement_notifications" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL) OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());

ALTER TABLE "announcement_impressions" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "announcement_impressions";
CREATE POLICY tenant_isolation ON "announcement_impressions" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL) OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());

ALTER TABLE "announcement_clicks" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "announcement_clicks";
CREATE POLICY tenant_isolation ON "announcement_clicks" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL) OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());

ALTER TABLE "announcement_dismissals" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "announcement_dismissals";
CREATE POLICY tenant_isolation ON "announcement_dismissals" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL) OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());

ALTER TABLE "announcement_audit_logs" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "announcement_audit_logs";
CREATE POLICY tenant_isolation ON "announcement_audit_logs" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL) OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());

ALTER TABLE "announcement_frequency_states" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "announcement_frequency_states";
CREATE POLICY tenant_isolation ON "announcement_frequency_states" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL) OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());
