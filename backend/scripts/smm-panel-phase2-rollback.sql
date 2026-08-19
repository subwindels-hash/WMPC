-- ============================================================
-- SMM Panel phase 2 — ROLLBACK (reverse order)
-- Drops the 3 phase-2 tables and the order-provenance columns. Orders,
-- services, providers and wallet ledger rows are untouched — an immutable
-- ledger is never rewritten by a rollback.
-- ============================================================
ALTER TABLE "smm_orders" DROP COLUMN IF EXISTS "subscription_id";
ALTER TABLE "smm_orders" DROP COLUMN IF EXISTS "source";
DROP TABLE IF EXISTS "smm_favorite_services";
DROP TABLE IF EXISTS "smm_user_prices";
DROP TABLE IF EXISTS "smm_subscriptions";
DROP TYPE IF EXISTS "SmmSubscriptionStatus";
