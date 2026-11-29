-- ============================================================
-- WMPC Push Subscriptions (20261127120000_post_purchase_reviews_alerts_push)
-- — backfill audit
--
-- push_subscriptions  Web Push (VAPID) and Expo mobile push endpoints owned by
--                     one user. Ships ENABLE + FORCE RLS with the standard
--                     tenant_isolation policy from birth.
--
-- SELECT-only: this file never mutates rows. Buckets follow
-- scripts/pg-evidence/backfill-classify.mjs.
--   push_subscriptions  INHERITABLE(fk) -- from users.tenant_id (user_id)
-- ============================================================

-- 1. Rows with no tenant attribution (expect 0 on tenant-scoped accounts).
SELECT 'push_subscriptions' AS table_name, COUNT(*) AS null_tenant_rows
FROM "push_subscriptions" WHERE "tenant_id" IS NULL;

-- 2. Total row count.
SELECT 'push_subscriptions' AS table_name, COUNT(*) AS total_rows
FROM "push_subscriptions";

-- 3. Rows whose tenant disagrees with the owning user (expect 0).
SELECT 'push_subscriptions' AS table_name, COUNT(*) AS tenant_mismatch_rows
FROM "push_subscriptions" p
JOIN "users" u ON u."id" = p."user_id"
WHERE p."tenant_id" IS DISTINCT FROM u."tenant_id";
