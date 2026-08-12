-- WMPC Nigerian Services — authenticated provider callbacks and automated
-- reconciliation scheduling for non-terminal fulfilment orders.

ALTER TABLE "nigerian_service_orders"
  ADD COLUMN IF NOT EXISTS "reconciliation_attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "next_reconciliation_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "last_reconciled_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "reconciliation_error" TEXT;

CREATE INDEX IF NOT EXISTS "nigerian_service_orders_status_next_reconciliation_at_idx"
  ON "nigerian_service_orders"("status", "next_reconciliation_at");
