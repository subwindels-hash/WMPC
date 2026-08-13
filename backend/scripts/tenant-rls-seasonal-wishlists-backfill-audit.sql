-- Backfill audit for 20260813010000_seasonal_wishlists (SELECT-only).
-- `wishlists` is a brand-new table, so it starts empty: there is no legacy
-- row set to classify. This audit is kept for coverage-invariant parity with
-- every other RLS module and to verify attribution after real usage.
--
-- 1. Rows with no tenant attribution (expect 0 on a fresh install).
SELECT 'wishlists' AS table_name, COUNT(*) AS null_tenant_rows
FROM "wishlists" WHERE "tenant_id" IS NULL;

-- 2. Inheritable attribution: a list belongs to its owner's tenant.
SELECT w.id AS wishlist_id, w.tenant_id AS current_tenant, u.tenant_id AS inheritable_tenant
FROM "wishlists" w
JOIN "users" u ON u.id = w.user_id
WHERE w.tenant_id IS DISTINCT FROM u.tenant_id;

-- 3. Proposed backfill (review before executing):
-- UPDATE "wishlists" w SET tenant_id = u.tenant_id
-- FROM "users" u WHERE u.id = w.user_id AND w.tenant_id IS NULL;
