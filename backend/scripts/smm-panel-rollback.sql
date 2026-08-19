-- ============================================================
-- SMM Panel engine — ROLLBACK (reverse order)
-- Drops the 4 SMM tables (child → parent) and their enums. Wallet ledger
-- rows written by SMM orders are deliberately NOT removed: an immutable
-- ledger is never rewritten by a rollback — reconcile them manually if the
-- module is retired.
-- ============================================================
DROP TABLE IF EXISTS "smm_order_events";
DROP TABLE IF EXISTS "smm_orders";
DROP TABLE IF EXISTS "smm_services";
DROP TABLE IF EXISTS "smm_providers";
DROP TYPE IF EXISTS "SmmServiceKind";
DROP TYPE IF EXISTS "SmmOrderStatus";
