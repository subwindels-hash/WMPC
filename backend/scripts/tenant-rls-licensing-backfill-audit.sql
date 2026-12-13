-- Read-only: all 21 new tables are tenant-bound from creation. Existing
-- license_keys remains in its original audit. Run as a standalone transaction.
-- Reject filtered counts rather than claiming a clean audit from a partial view.
BEGIN READ ONLY;
SET LOCAL row_security = off;
SELECT 'license_activations' AS table_name, count(*) AS missing_tenant FROM "license_activations" WHERE tenant_id IS NULL
UNION ALL
SELECT 'license_activity_reviews' AS table_name, count(*) AS missing_tenant FROM "license_activity_reviews" WHERE tenant_id IS NULL
UNION ALL
SELECT 'license_agreements' AS table_name, count(*) AS missing_tenant FROM "license_agreements" WHERE tenant_id IS NULL
UNION ALL
SELECT 'license_brand_revisions' AS table_name, count(*) AS missing_tenant FROM "license_brand_revisions" WHERE tenant_id IS NULL
UNION ALL
SELECT 'license_changes' AS table_name, count(*) AS missing_tenant FROM "license_changes" WHERE tenant_id IS NULL
UNION ALL
SELECT 'license_compliance_events' AS table_name, count(*) AS missing_tenant FROM "license_compliance_events" WHERE tenant_id IS NULL
UNION ALL
SELECT 'license_daily_observations' AS table_name, count(*) AS missing_tenant FROM "license_daily_observations" WHERE tenant_id IS NULL
UNION ALL
SELECT 'license_hook_deliveries' AS table_name, count(*) AS missing_tenant FROM "license_hook_deliveries" WHERE tenant_id IS NULL
UNION ALL
SELECT 'license_hooks' AS table_name, count(*) AS missing_tenant FROM "license_hooks" WHERE tenant_id IS NULL
UNION ALL
SELECT 'license_lines' AS table_name, count(*) AS missing_tenant FROM "license_lines" WHERE tenant_id IS NULL
UNION ALL
SELECT 'license_notices' AS table_name, count(*) AS missing_tenant FROM "license_notices" WHERE tenant_id IS NULL
UNION ALL
SELECT 'license_plan_revisions' AS table_name, count(*) AS missing_tenant FROM "license_plan_revisions" WHERE tenant_id IS NULL
UNION ALL
SELECT 'license_requests' AS table_name, count(*) AS missing_tenant FROM "license_requests" WHERE tenant_id IS NULL
UNION ALL
SELECT 'license_rights' AS table_name, count(*) AS missing_tenant FROM "license_rights" WHERE tenant_id IS NULL
UNION ALL
SELECT 'license_support_cycles' AS table_name, count(*) AS missing_tenant FROM "license_support_cycles" WHERE tenant_id IS NULL
UNION ALL
SELECT 'product_download_records' AS table_name, count(*) AS missing_tenant FROM "product_download_records" WHERE tenant_id IS NULL
UNION ALL
SELECT 'product_guide_revisions' AS table_name, count(*) AS missing_tenant FROM "product_guide_revisions" WHERE tenant_id IS NULL
UNION ALL
SELECT 'product_versions' AS table_name, count(*) AS missing_tenant FROM "product_versions" WHERE tenant_id IS NULL
UNION ALL
SELECT 'support_ratings' AS table_name, count(*) AS missing_tenant FROM "support_ratings" WHERE tenant_id IS NULL
UNION ALL
SELECT 'ticket_attachments' AS table_name, count(*) AS missing_tenant FROM "ticket_attachments" WHERE tenant_id IS NULL
UNION ALL
SELECT 'ticket_replies' AS table_name, count(*) AS missing_tenant FROM "ticket_replies" WHERE tenant_id IS NULL;
COMMIT;
