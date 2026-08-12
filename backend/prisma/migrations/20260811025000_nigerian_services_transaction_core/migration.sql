-- WMPC Nigerian Services — catalog and transaction-core completion.
-- Additive/idempotent for existing deployments; the frozen baseline is regenerated
-- for fresh installations and these guards keep migrate deploy replay-safe.

ALTER TYPE "NigerianServiceType" ADD VALUE IF NOT EXISTS 'TRADEMARK';
ALTER TYPE "NigerianServiceType" ADD VALUE IF NOT EXISTS 'SMM';
ALTER TYPE "NigerianServiceType" ADD VALUE IF NOT EXISTS 'BANK_WITHDRAWAL';
ALTER TYPE "NigerianServiceType" ADD VALUE IF NOT EXISTS 'VIRTUAL_NUMBER';
ALTER TYPE "NigerianServiceType" ADD VALUE IF NOT EXISTS 'VOIP';
ALTER TYPE "NigerianServiceType" ADD VALUE IF NOT EXISTS 'SMS';
ALTER TYPE "NigerianServiceType" ADD VALUE IF NOT EXISTS 'OTP';
ALTER TYPE "NigerianServiceType" ADD VALUE IF NOT EXISTS 'WHATSAPP';
ALTER TYPE "NigerianServiceType" ADD VALUE IF NOT EXISTS 'EMAIL';
ALTER TYPE "NigerianServiceType" ADD VALUE IF NOT EXISTS 'USAGE_MONITORING';

ALTER TABLE "nigerian_service_orders"
  ADD COLUMN IF NOT EXISTS "face_value" DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS "currency" CHAR(3) NOT NULL DEFAULT 'NGN',
  ADD COLUMN IF NOT EXISTS "payment_method" TEXT NOT NULL DEFAULT 'WALLET',
  ADD COLUMN IF NOT EXISTS "payment_intent_id" INTEGER,
  ADD COLUMN IF NOT EXISTS "idempotency_key" TEXT,
  ADD COLUMN IF NOT EXISTS "provider_response" JSONB,
  ADD COLUMN IF NOT EXISTS "fulfilled_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "refunded_at" TIMESTAMP(3);

-- Existing rows predate the face-value/charge split; their recorded charge is
-- the safest available legacy face-value for reconciliation.
UPDATE "nigerian_service_orders"
SET "face_value" = "amount"
WHERE "face_value" = 0;

CREATE UNIQUE INDEX IF NOT EXISTS "nigerian_service_orders_user_id_idempotency_key_key"
  ON "nigerian_service_orders"("user_id", "idempotency_key");
CREATE INDEX IF NOT EXISTS "nigerian_service_orders_payment_intent_id_idx"
  ON "nigerian_service_orders"("payment_intent_id");
