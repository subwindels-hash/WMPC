-- ============================================================
-- WMPC — Post-Purchase Experience, Photo Reviews, Stock/Price Alerts & Push Subscriptions (2026-11-27)
--
-- Additive schema enhancements:
--   1. reviews.images              — verified customer review photo URLs
--   2. wishlist_items alert fields — back-in-stock & target price-drop alert tracking
--   3. push_subscriptions          — Web Push (RFC 8291 VAPID) & Expo mobile push registrations
--
-- `push_subscriptions` ships ENABLE + FORCE ROW LEVEL SECURITY with the standard
-- `tenant_isolation` policy from birth so device endpoints never cross tenants.
-- ============================================================

ALTER TABLE "reviews"
  ADD COLUMN IF NOT EXISTS "images" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "wishlist_items"
  ADD COLUMN IF NOT EXISTS "notify_on_restock" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "notify_on_price_drop" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "target_price" DECIMAL(14, 2),
  ADD COLUMN IF NOT EXISTS "restock_notified_at" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "push_subscriptions" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "platform" TEXT NOT NULL,
  "endpoint" TEXT NOT NULL,
  "p256dh_key" TEXT,
  "auth_key" TEXT,
  "device_label" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "last_delivered_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "push_subscriptions_user_id_endpoint_key"
  ON "push_subscriptions"("user_id", "endpoint");
CREATE INDEX IF NOT EXISTS "push_subscriptions_user_id_is_active_idx"
  ON "push_subscriptions"("user_id", "is_active");
CREATE INDEX IF NOT EXISTS "push_subscriptions_tenant_id_idx"
  ON "push_subscriptions"("tenant_id");

ALTER TABLE "push_subscriptions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "push_subscriptions" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "push_subscriptions";
CREATE POLICY tenant_isolation ON "push_subscriptions" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR ( "tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL) OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());

DO $$ BEGIN
  GRANT SELECT, INSERT, UPDATE, DELETE ON "push_subscriptions" TO wmpc_runtime;
  GRANT USAGE, SELECT ON SEQUENCE "push_subscriptions_id_seq" TO wmpc_runtime;
EXCEPTION WHEN undefined_object THEN NULL; END $$;
