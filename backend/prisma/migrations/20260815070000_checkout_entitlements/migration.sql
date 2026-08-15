-- ============================================================
-- Unified Checkout Entitlement Dispatcher (Session 36, Module 2)
-- Post-payment per-type entitlement dispatch anchors:
--  • orders.entitlement_status/dispatched_at/error — dispatch ledger
--  • appointments.order_id — order → appointment confirmation anchor
--  • product_bundles.product_id — bundle config → catalog product link
--  • replay-guard unique indexes (idempotent dispatch, no double-grant)
-- Additive + idempotent; no new tables. Reversible:
-- scripts/checkout-entitlements-rollback.sql
-- ============================================================

ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "entitlement_status" TEXT NOT NULL DEFAULT 'PENDING';
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "entitlement_dispatched_at" TIMESTAMP(3);
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "entitlement_error" TEXT;
CREATE INDEX IF NOT EXISTS "orders_entitlement_status_idx" ON "orders" ("entitlement_status");

ALTER TABLE "appointments" ADD COLUMN IF NOT EXISTS "order_id" INTEGER;
CREATE INDEX IF NOT EXISTS "appointments_order_id_idx" ON "appointments" ("order_id");
-- One appointment per (order, slot) — replay-safe dispatch; NULL order_id
-- (legacy direct bookings) is unaffected by the partial unique index.
CREATE UNIQUE INDEX IF NOT EXISTS "appointments_order_slot_key" ON "appointments" ("order_id", "slot_start") WHERE "order_id" IS NOT NULL;

ALTER TABLE "product_bundles" ADD COLUMN IF NOT EXISTS "product_id" INTEGER;
CREATE UNIQUE INDEX IF NOT EXISTS "product_bundles_product_id_key" ON "product_bundles" ("product_id");

-- One installment plan per (order, product) — replay-safe dispatch.
CREATE UNIQUE INDEX IF NOT EXISTS "installment_plans_order_product_key" ON "installment_plans" ("order_id", "product_id") WHERE "order_id" IS NOT NULL;
