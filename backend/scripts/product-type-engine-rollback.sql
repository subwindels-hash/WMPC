-- ============================================================
-- Product Commerce Type Engine — ROLLBACK (reverse of
-- prisma/migrations/20260815060000_product_type_engine/migration.sql)
-- Run as superuser. Data-destructive: drops installment_configs
-- rows and the new products link columns/scope data.
-- ============================================================

DROP TABLE IF EXISTS "installment_configs";

ALTER TABLE "product_type_capabilities" DROP COLUMN IF EXISTS "availability_scope";

ALTER TABLE "products" DROP COLUMN IF EXISTS "subscription_plan_id";
ALTER TABLE "products" DROP COLUMN IF EXISTS "ticket_type_id";
ALTER TABLE "products" DROP COLUMN IF EXISTS "event_id";
