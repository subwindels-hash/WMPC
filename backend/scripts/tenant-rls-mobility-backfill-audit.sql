-- Backfill audit for 20261223010000_mobility_parts (SELECT-only).
-- Brand-new ENABLE + FORCE tables. fitment_catalog is platform reference data:
-- its rows are expected to have a NULL tenant_id.
SELECT 'mobility_listings' AS table_name, COUNT(*) AS null_tenant_rows
FROM "mobility_listings" WHERE "tenant_id" IS NULL;
SELECT 'part_fitments' AS table_name, COUNT(*) AS null_tenant_rows
FROM "part_fitments" WHERE "tenant_id" IS NULL;
SELECT 'fitment_catalog' AS table_name, COUNT(*) AS null_tenant_rows
FROM "fitment_catalog" WHERE "tenant_id" IS NULL;
