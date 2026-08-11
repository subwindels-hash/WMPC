-- ============================================================
-- Tenant RLS Rollback — Affiliate / Commission (P1-4)
-- Reverses `20260811000004_tenant_rls_affiliate_commission`.
-- Drops the tenant_isolation policy and disables RLS on the 6 tables.
-- Does NOT drop the tenant_id column (kept for data safety; drop in a
-- follow-up if fully abandoning isolation).
-- ============================================================

DROP POLICY IF EXISTS tenant_isolation ON "affiliate_programs";
ALTER TABLE "affiliate_programs" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "affiliate_links";
ALTER TABLE "affiliate_links" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "affiliate_referrals";
ALTER TABLE "affiliate_referrals" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "affiliate_payouts";
ALTER TABLE "affiliate_payouts" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "commission_rules";
ALTER TABLE "commission_rules" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "commission_records";
ALTER TABLE "commission_records" DISABLE ROW LEVEL SECURITY;
