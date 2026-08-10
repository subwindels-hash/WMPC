-- ============================================================
-- WMPC Operational SQL — P0 Core Commerce Backfill Audit
-- Classifies legacy rows (tenant_id IS NULL) on the 10 core
-- commerce tables bound by 20260811000001_tenant_rls_core_commerce.
--
-- Run on a COPY of production data BEFORE any tenant can hold
-- real revenue. This is the legacy-backfill audit required by
-- GAP_ANALYSIS.md §5 P0. It does NOT mutate data — it reports
-- the classification decision needed per row.
--
-- Product decision required: default tenant vs manual queue vs
-- orphan-holding tenant. See PRODUCTION_READINESS.md §4.
-- ============================================================

-- 1) Per-table count of legacy (unattributed) rows vs total.
SELECT 'users' AS tbl, count(*) FILTER (WHERE tenant_id IS NULL) AS unattributed, count(*) AS total FROM users
UNION ALL SELECT 'vendor_profiles', count(*) FILTER (WHERE tenant_id IS NULL), count(*) FROM vendor_profiles
UNION ALL SELECT 'products', count(*) FILTER (WHERE tenant_id IS NULL), count(*) FROM products
UNION ALL SELECT 'orders', count(*) FILTER (WHERE tenant_id IS NULL), count(*) FROM orders
UNION ALL SELECT 'order_items', count(*) FILTER (WHERE tenant_id IS NULL), count(*) FROM order_items
UNION ALL SELECT 'wallets', count(*) FILTER (WHERE tenant_id IS NULL), count(*) FROM wallets
UNION ALL SELECT 'wallet_ledger', count(*) FILTER (WHERE tenant_id IS NULL), count(*) FROM wallet_ledger
UNION ALL SELECT 'escrow_ledger', count(*) FILTER (WHERE tenant_id IS NULL), count(*) FROM escrow_ledger
UNION ALL SELECT 'digital_assets', count(*) FILTER (WHERE tenant_id IS NULL), count(*) FROM digital_assets
UNION ALL SELECT 'product_media', count(*) FILTER (WHERE tenant_id IS NULL), count(*) FROM product_media
ORDER BY tbl;

-- 2) Suggested backfill probes (read-only). These help the owner decide
--    which tenant a legacy row belongs to by following its existing FKs:
--
--    users        → follow x-tenant membership (UserTenantMembership) if present
--    vendor_profiles → follow users.tenant_id
--    products     → follow vendor_profiles.tenant_id (via products.vendor_id)
--    orders       → follow customers.users.tenant_id (via orders.customer_id)
--    order_items  → follow orders.tenant_id
--    wallets      → follow users.tenant_id
--    wallet_ledger→ follow wallets.tenant_id
--    escrow_ledger→ follow orders.tenant_id
--    product_media→ follow products.tenant_id
--    digital_assets → platform/shared asset: assign default tenant or mark shared

-- 3) Rollback hint: the additive migration is reversible via
--    scripts/tenant-rls-core-commerce-rollback.sql (drops RLS, keeps data).
--    The tenant_id columns remain until the baseline is intentionally
--    regenerated again.
