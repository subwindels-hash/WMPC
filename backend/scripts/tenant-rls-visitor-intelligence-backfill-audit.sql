-- ============================================================
-- Visitor Intelligence (20261109120000_visitor_intelligence)
-- — backfill audit
--
-- visitor_sessions                   one row per browser tab; guests are
--                                    platform rows (NULL tenant) by design,
--                                    signed-in visitors carry their account
--                                    tenant from X-Tenant-ID
-- visitor_activities                 landmark activity bound to a session
-- visitor_locations                  per-session country observation
-- visitor_page_views                 per page view (top-pages reporting)
-- visitor_analytics_daily            per-day rollup; platform scope row is
--                                    keyed by day_key = 'platform:<date>'
-- visitor_tracking_configurations    Super Admin switches; exactly one
--                                    platform row (scope_key = 'platform')
--
-- All six ship ENABLE + FORCE RLS with the standard tenant_isolation
-- policy in the same migration. A visitor row attributed to the wrong
-- tenant would leak one tenant's traffic to another, and a NULL tenant
-- row is legitimate only for platform-wide guest traffic and the
-- platform configuration/rollup rows.
--
-- SELECT-only: this file never mutates rows.
--   visitor_sessions                   INHERITABLE_OR_DECISION -- guest rows keep NULL
--   visitor_activities                 INHERITABLE_OR_DECISION -- follow their session
--   visitor_locations                  INHERITABLE_OR_DECISION -- follow their session
--   visitor_page_views                 INHERITABLE_OR_DECISION -- follow their session
--   visitor_analytics_daily            INHERITABLE_OR_DECISION -- 'platform:' rows keep NULL
--   visitor_tracking_configurations    PLATFORM_GLOBAL -- platform default keeps NULL
-- ============================================================

-- 1. Guest / platform-scope visitor sessions with no tenant attribution.
SELECT 'visitor_sessions' AS table_name, COUNT(*) AS null_tenant_rows
FROM "visitor_sessions" WHERE "tenant_id" IS NULL;

-- 2. Activity, location and page-view rows hanging off tenant sessions but
--    stamped NULL (would be invisible to the tenant that produced them).
SELECT 'visitor_activities' AS table_name, COUNT(*) AS null_tenant_rows
FROM "visitor_activities" WHERE "tenant_id" IS NULL;

SELECT 'visitor_locations' AS table_name, COUNT(*) AS null_tenant_rows
FROM "visitor_locations" WHERE "tenant_id" IS NULL;

SELECT 'visitor_page_views' AS table_name, COUNT(*) AS null_tenant_rows
FROM "visitor_page_views" WHERE "tenant_id" IS NULL;

-- 3. Daily rollup rows with no tenant attribution (only the 'platform:' rows
--    may be NULL; a tenant rollup must carry its tenant).
SELECT 'visitor_analytics_daily' AS table_name, COUNT(*) AS null_tenant_rows
FROM "visitor_analytics_daily" WHERE "tenant_id" IS NULL;

-- 4. Configuration rows with no tenant attribution (exactly one expected:
--    the platform default).
SELECT 'visitor_tracking_configurations' AS table_name, COUNT(*) AS null_tenant_rows
FROM "visitor_tracking_configurations" WHERE "tenant_id" IS NULL;

-- 5. Total row counts, as context for the unattributed numbers.
SELECT 'visitor_sessions' AS table_name, COUNT(*) AS total_rows FROM "visitor_sessions"
UNION ALL
SELECT 'visitor_activities' AS table_name, COUNT(*) AS total_rows FROM "visitor_activities"
UNION ALL
SELECT 'visitor_locations' AS table_name, COUNT(*) AS total_rows FROM "visitor_locations"
UNION ALL
SELECT 'visitor_page_views' AS table_name, COUNT(*) AS total_rows FROM "visitor_page_views"
UNION ALL
SELECT 'visitor_analytics_daily' AS table_name, COUNT(*) AS total_rows FROM "visitor_analytics_daily"
UNION ALL
SELECT 'visitor_tracking_configurations' AS table_name, COUNT(*) AS total_rows FROM "visitor_tracking_configurations";

-- 6. Orphaned rows: children whose session row is gone (should be zero —
--    children cascade with their session, and the purge deletes children
--    before sessions).
SELECT 'visitor_activities' AS table_name, COUNT(*) AS orphaned_rows
FROM "visitor_activities" a
WHERE NOT EXISTS (SELECT 1 FROM "visitor_sessions" s WHERE s."id" = a."session_id");

SELECT 'visitor_page_views' AS table_name, COUNT(*) AS orphaned_rows
FROM "visitor_page_views" p
WHERE NOT EXISTS (SELECT 1 FROM "visitor_sessions" s WHERE s."id" = p."session_id");
