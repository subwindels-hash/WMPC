-- ============================================================
-- WMPC Rollback — Loyalty / Referrals / Credits Module RLS (P3)
-- ============================================================
ALTER TABLE "loyalty_accounts" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "loyalty_accounts";
ALTER TABLE "loyalty_transactions" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "loyalty_transactions";
ALTER TABLE "product_bundles" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "product_bundles";
ALTER TABLE "bundle_items" DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON "bundle_items";
