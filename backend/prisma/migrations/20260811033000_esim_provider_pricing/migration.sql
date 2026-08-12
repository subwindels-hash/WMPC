-- WMPC eSIM providers — preserve provider currency while charging the wallet
-- in its supported billing currency using an explicit FX snapshot.

ALTER TABLE "nigerian_service_orders"
  ADD COLUMN IF NOT EXISTS "provider_amount" DECIMAL(12,4),
  ADD COLUMN IF NOT EXISTS "provider_currency" CHAR(3),
  ADD COLUMN IF NOT EXISTS "exchange_rate" DECIMAL(18,8);
