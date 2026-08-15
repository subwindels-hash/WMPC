-- ============================================================
-- Unified Checkout Entitlement Dispatcher — ROLLBACK (reverse of
-- prisma/migrations/20260815070000_checkout_entitlements/migration.sql)
-- Run as superuser. Drops the dispatch status columns and the
-- order-link columns/indexes (entitlement rows themselves — tickets,
-- enrollments, subscriptions, etc. — are preserved).
-- ============================================================

DROP INDEX IF EXISTS "installment_plans_order_product_key";
DROP INDEX IF EXISTS "product_bundles_product_id_key";
DROP INDEX IF EXISTS "appointments_order_slot_key";
DROP INDEX IF EXISTS "appointments_order_id_idx";
DROP INDEX IF EXISTS "orders_entitlement_status_idx";

ALTER TABLE "product_bundles" DROP COLUMN IF EXISTS "product_id";
ALTER TABLE "appointments" DROP COLUMN IF EXISTS "order_id";

ALTER TABLE "orders" DROP COLUMN IF EXISTS "entitlement_error";
ALTER TABLE "orders" DROP COLUMN IF EXISTS "entitlement_dispatched_at";
ALTER TABLE "orders" DROP COLUMN IF EXISTS "entitlement_status";
