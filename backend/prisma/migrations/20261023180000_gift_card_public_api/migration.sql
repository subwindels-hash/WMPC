-- ============================================================
-- Gift Card Public API + Developer Portal (external integrations).
--
-- Adds the developer-integration layer on top of the AUTHORITATIVE gift-card
-- system (no duplicate wallet/ledger/redemption engine — those stay in
-- gift_cards / gift_card_redemptions / gift_card_reloads):
--
--   * api_keys: environment separation (SANDBOX vs PRODUCTION credentials),
--     admin-configurable rate limits + daily quotas, rotation timestamp.
--   * gift_cards: environment flag so sandbox traffic can never affect
--     production balances, ledgers, or analytics.
--   * gift_card_redemptions: unique transaction reference for every
--     successful financial operation (returned to integrators).
--   * api_idempotency_keys: Idempotency-Key support for issuance/redemption —
--     an identical replay returns the stored response; a replayed key with a
--     different body is rejected.
--   * webhook_deliveries: signed gift_card.* event deliveries with event ids,
--     attempts, and retry scheduling (duplicate-event handling on receivers).
--
-- Idempotent: IF NOT EXISTS everywhere; safe to re-run. Existing rows get
-- environment defaults that preserve current behavior (PRODUCTION cards).
-- ============================================================

-- ---- api_keys: sandbox/production + quotas + rotation --------------------
ALTER TABLE "api_keys"
  ADD COLUMN IF NOT EXISTS "environment" TEXT NOT NULL DEFAULT 'SANDBOX',
  ADD COLUMN IF NOT EXISTS "rate_limit_per_min" INTEGER,
  ADD COLUMN IF NOT EXISTS "quota_per_day" INTEGER,
  ADD COLUMN IF NOT EXISTS "rotated_at" TIMESTAMP(3);

-- ---- gift_cards: sandbox isolation --------------------------------------
ALTER TABLE "gift_cards"
  ADD COLUMN IF NOT EXISTS "environment" TEXT NOT NULL DEFAULT 'PRODUCTION';

-- ---- gift_card_redemptions: unique transaction reference ----------------
ALTER TABLE "gift_card_redemptions"
  ADD COLUMN IF NOT EXISTS "reference" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "gift_card_redemptions_reference_key"
  ON "gift_card_redemptions"("reference");

-- ---- api_idempotency_keys ----------------------------------------------
CREATE TABLE IF NOT EXISTS "api_idempotency_keys" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "api_key_id" INTEGER NOT NULL,
  "endpoint" TEXT NOT NULL,
  "idem_key" TEXT NOT NULL,
  "request_hash" TEXT NOT NULL,
  "status_code" INTEGER NOT NULL,
  "response_body" JSONB NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMP(3) NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "api_idempotency_keys_api_key_id_endpoint_idem_key_key"
  ON "api_idempotency_keys"("api_key_id", "endpoint", "idem_key");
CREATE INDEX IF NOT EXISTS "api_idempotency_keys_expires_at_idx"
  ON "api_idempotency_keys"("expires_at");
CREATE INDEX IF NOT EXISTS "api_idempotency_keys_tenant_id_idx"
  ON "api_idempotency_keys"("tenant_id");

-- ---- webhook_deliveries ------------------------------------------------
CREATE TABLE IF NOT EXISTS "webhook_deliveries" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "endpoint_id" INTEGER NOT NULL,
  "event_id" TEXT NOT NULL,
  "event_type" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "next_retry_at" TIMESTAMP(3),
  "delivered_at" TIMESTAMP(3),
  "last_error" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "webhook_deliveries_event_id_key"
  ON "webhook_deliveries"("event_id");
CREATE INDEX IF NOT EXISTS "webhook_deliveries_endpoint_id_status_idx"
  ON "webhook_deliveries"("endpoint_id", "status");
CREATE INDEX IF NOT EXISTS "webhook_deliveries_next_retry_at_idx"
  ON "webhook_deliveries"("next_retry_at");
CREATE INDEX IF NOT EXISTS "webhook_deliveries_tenant_id_idx"
  ON "webhook_deliveries"("tenant_id");
