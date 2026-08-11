-- WMPC Nigerian Services — VTPass production adapter support.
-- Fulfilment credentials (electricity tokens, education PINs, internet cards)
-- are encrypted before persistence and never mixed into redacted provider logs.

ALTER TABLE "nigerian_service_orders"
  ADD COLUMN IF NOT EXISTS "fulfillment_data" TEXT;
