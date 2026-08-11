-- ============================================================
-- Tenant RLS Backfill Audit — Affiliate / Commission (P1-4)
-- Run BEFORE applying `20260811000004_tenant_rls_affiliate_commission`.
--
-- Purpose: enumerate rows whose tenant_id is NULL so operators can
-- classify them (default tenant / manual queue / orphan holding tenant)
-- prior to RLS enforcement. All six tables are additive nullable
-- columns — legacy rows exist with NULL tenant_id.
-- ============================================================

-- Per-table NULL counts
SELECT 'affiliate_programs'  AS table_name, COUNT(*) AS null_tenant_rows FROM "affiliate_programs"  WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'affiliate_links'     AS table_name, COUNT(*) AS null_tenant_rows FROM "affiliate_links"     WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'affiliate_referrals' AS table_name, COUNT(*) AS null_tenant_rows FROM "affiliate_referrals" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'affiliate_payouts'   AS table_name, COUNT(*) AS null_tenant_rows FROM "affiliate_payouts"   WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'commission_rules'    AS table_name, COUNT(*) AS null_tenant_rows FROM "commission_rules"    WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'commission_records'  AS table_name, COUNT(*) AS null_tenant_rows FROM "commission_records"  WHERE "tenant_id" IS NULL;

-- Inheritance probe: all six tables are vendor/user-scoped. The
-- associated users.vendor_profiles tenant can drive a backfill join:
--
--   UPDATE "affiliate_programs" ap
--     SET "tenant_id" = (SELECT u."tenant_id" FROM "users" u WHERE u.id = ap."vendor_id")
--     WHERE ap."tenant_id" IS NULL;
--
-- AffiliateLink/AffiliatePayout join affiliate_id → users.tenant_id;
-- AffiliateReferral joins link_id → affiliate_links (already backfilled);
-- CommissionRule with vendor_id set joins users.tenant_id (global/platform
-- rules with vendor_id NULL should be assigned to the platform default
-- tenant per product decision);
-- CommissionRecord joins vendor_id → users.tenant_id.
--
-- Operators should confirm the classification strategy (default tenant
-- vs manual vs orphan) before running the bulk update.
