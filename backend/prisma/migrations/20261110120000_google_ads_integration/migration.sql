-- Google Ads measurement: additive, disabled until an administrator configures it.
DO $$ BEGIN
  CREATE TYPE "GoogleAdsEventStatus" AS ENUM ('PENDING','PROCESSING','RETRY','DELIVERED','DEAD_LETTER','SUPPRESSED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "google_ads_events" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "event_id" UUID NOT NULL UNIQUE,
  "event_key" TEXT NOT NULL,
  "transaction_id" TEXT NOT NULL,
  "source_type" TEXT NOT NULL,
  "source_id" TEXT NOT NULL,
  "user_id" INTEGER,
  "status" "GoogleAdsEventStatus" NOT NULL DEFAULT 'PENDING',
  "payload" JSONB NOT NULL DEFAULT '{}',
  "occurred_at" TIMESTAMP(3) NOT NULL,
  "browser_claimed_at" TIMESTAMP(3),
  "delivery_attempts" INTEGER NOT NULL DEFAULT 0,
  "next_attempt_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processing_until" TIMESTAMP(3),
  "delivered_at" TIMESTAMP(3),
  "last_error_code" TEXT,
  "last_error_message" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "google_ads_events_event_key_transaction_id_key" UNIQUE ("event_key", "transaction_id")
);
CREATE INDEX IF NOT EXISTS "google_ads_events_user_id_occurred_at_idx" ON "google_ads_events" ("user_id", "occurred_at");
CREATE INDEX IF NOT EXISTS "google_ads_events_status_next_attempt_at_idx" ON "google_ads_events" ("status", "next_attempt_at");
CREATE INDEX IF NOT EXISTS "google_ads_events_source_type_source_id_idx" ON "google_ads_events" ("source_type", "source_id");
CREATE INDEX IF NOT EXISTS "google_ads_events_tenant_id_idx" ON "google_ads_events" ("tenant_id");

CREATE TABLE IF NOT EXISTS "google_ads_oauth_credentials" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "provider_key" TEXT NOT NULL DEFAULT 'google_ads' UNIQUE,
  "encrypted_payload" TEXT NOT NULL,
  "customer_id" TEXT NOT NULL,
  "scopes" TEXT[] NOT NULL,
  "token_expires_at" TIMESTAMP(3),
  "connected_by" INTEGER NOT NULL,
  "connected_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "refreshed_at" TIMESTAMP(3),
  "last_error_code" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "google_ads_oauth_credentials_tenant_id_idx" ON "google_ads_oauth_credentials" ("tenant_id");

-- These are integration-owned records. Runtime reads/writes use the same
-- tenant and service GUCs as the rest of WMPC; OAuth secrets are additionally
-- AES-256-GCM encrypted and are never exposed by an API response.
ALTER TABLE "google_ads_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "google_ads_oauth_credentials" ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  CREATE POLICY "google_ads_events_tenant_isolation" ON "google_ads_events"
    USING (current_setting('app.platform_role', true) = 'SUPER_ADMIN'
      OR current_setting('app.service_identity', true) LIKE 'googleAds.%'
      OR "tenant_id" IS NULL
      OR "tenant_id"::TEXT = current_setting('app.tenant_id', true));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE POLICY "google_ads_oauth_super_admin_only" ON "google_ads_oauth_credentials"
    USING (current_setting('app.platform_role', true) = 'SUPER_ADMIN'
      OR current_setting('app.service_identity', true) = 'googleAds.oauth');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
