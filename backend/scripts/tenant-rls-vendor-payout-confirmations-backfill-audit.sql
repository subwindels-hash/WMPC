-- ============================================================
-- Vendor payout confirmations (20261025120500_vendor_payout_confirmations)
-- — backfill audit
--
-- vendor_delivery_confirmations is the one ENABLE-RLS table this migration adds.
-- Each row records that a delivery/completion was confirmed for an ORDER, by
-- whom (confirmed_by + confirmed_by_role) and with what note. It gates the
-- automatic vendor payout clock, so a row attributed to the wrong tenant — or to
-- no tenant — would let a payout release against another tenant's order. That
-- is what this audit detects.
--
-- The table is brand new, so it starts empty: there is no legacy row set to
-- classify. The audit is kept for coverage-invariant parity with every other
-- RLS module (tenantRlsBackfillAuditCoverage.test.ts) — an ENABLE ROW LEVEL
-- SECURITY table with no audit file is a gap in that invariant, and this table
-- was the single remaining gap after the search/payout migrations merged.
--
-- The migration also FORCEs RLS and installs the standard tenant_isolation
-- policy, whose WITH CHECK accepts a NULL tenant_id only for a super admin, so
-- any NULL found below is worth reading before it is written off.
--
-- SELECT-only: this file never mutates rows. Buckets follow
-- scripts/pg-evidence/backfill-classify.mjs.
--   vendor_delivery_confirmations  INHERITABLE(fk) -- from orders.tenant_id
-- ============================================================

-- 1. Rows with no tenant attribution (expect 0 on a fresh install).
SELECT 'vendor_delivery_confirmations' AS table_name, COUNT(*) AS null_tenant_rows
FROM "vendor_delivery_confirmations" WHERE "tenant_id" IS NULL;

-- 2. Total rows (context for the unattributed count above).
SELECT 'vendor_delivery_confirmations' AS table_name, COUNT(*) AS total_rows
FROM "vendor_delivery_confirmations";

-- 3. Confirmations whose tenant disagrees with the order they confirm.
--    Expect 0: a confirmation inherits its tenant from its order, and any
--    mismatch would mean a cross-tenant payout trigger slipped through RLS.
SELECT 'vendor_delivery_confirmations' AS table_name, COUNT(*) AS tenant_mismatch_rows
FROM "vendor_delivery_confirmations" c
JOIN "orders" o ON o."id" = c."order_id"
WHERE c."tenant_id" IS DISTINCT FROM o."tenant_id";

-- 4. Confirmations pointing at an order that does not exist (expect 0).
--    The FK is declared in schema.prisma; this catches rows written before the
--    constraint existed or through a super-admin context that bypassed RLS.
SELECT 'vendor_delivery_confirmations' AS table_name, COUNT(*) AS orphaned_rows
FROM "vendor_delivery_confirmations" c
LEFT JOIN "orders" o ON o."id" = c."order_id"
WHERE o."id" IS NULL;
