-- ============================================================
-- WMPC Operational SQL — Rollback for Tenant RLS Core Commerce
-- Reverses 20260811000001_tenant_rls_core_commerce
-- (disables RLS, drops policies — data untouched).
-- ============================================================

ALTER TABLE "users" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "users";
ALTER TABLE "vendor_profiles" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "vendor_profiles";
ALTER TABLE "products" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "products";
ALTER TABLE "orders" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "orders";
ALTER TABLE "order_items" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "order_items";
ALTER TABLE "wallets" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "wallets";
ALTER TABLE "wallet_ledger" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "wallet_ledger";
ALTER TABLE "escrow_ledger" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "escrow_ledger";
ALTER TABLE "digital_assets" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "digital_assets";
ALTER TABLE "product_media" DISABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "product_media";
