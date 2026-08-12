-- WMPC Nigerian Services — gateway-funded checkout through the existing
-- PaymentIntent/PaymentAttempt/PaymentTransaction/webhook/wallet-ledger chain.

ALTER TABLE "nigerian_service_orders"
  ADD COLUMN IF NOT EXISTS "payment_status" TEXT NOT NULL DEFAULT 'NOT_REQUIRED',
  ADD COLUMN IF NOT EXISTS "payment_transaction_id" INTEGER,
  ADD COLUMN IF NOT EXISTS "payment_reference" TEXT,
  ADD COLUMN IF NOT EXISTS "payment_authorization_url" TEXT,
  ADD COLUMN IF NOT EXISTS "checkout_payload" TEXT;

CREATE INDEX IF NOT EXISTS "nigerian_service_orders_payment_transaction_id_idx"
  ON "nigerian_service_orders"("payment_transaction_id");
CREATE INDEX IF NOT EXISTS "nigerian_service_orders_payment_status_idx"
  ON "nigerian_service_orders"("payment_status");
