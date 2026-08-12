-- WMPC Nigerian Services — Twilio communication + number lifecycle support.

ALTER TABLE "nigerian_service_orders"
  ADD COLUMN IF NOT EXISTS "resource_status" TEXT,
  ADD COLUMN IF NOT EXISTS "released_at" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "nigerian_service_orders_provider_resource_status_idx"
  ON "nigerian_service_orders"("provider", "resource_status");
