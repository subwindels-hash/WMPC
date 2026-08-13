-- ============================================================
-- WMPC Operational SQL — Rollback for Marketplace RFQ RLS
-- Reverses 20260812100000_marketplace_rfq
-- (disables RLS, drops policies — data untouched).
-- ============================================================

ALTER TABLE "marketplace_rfqs" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "marketplace_rfqs";
ALTER TABLE "marketplace_rfq_quotes" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "marketplace_rfq_quotes";
