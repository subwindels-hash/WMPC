-- Backfill audit for 20261223000000_automotive_marketplace (SELECT-only).
-- Brand-new tables with tenant_id NOT NULL, ENABLE + FORCE from birth; kept for
-- coverage-invariant parity (tenantRlsBackfillAuditCoverage.test.ts).
SELECT 'auto_configs' AS table_name, COUNT(*) AS null_tenant_rows
FROM "auto_configs" WHERE "tenant_id" IS NULL;
SELECT 'auto_sellers' AS table_name, COUNT(*) AS null_tenant_rows
FROM "auto_sellers" WHERE "tenant_id" IS NULL;
SELECT 'auto_vehicles' AS table_name, COUNT(*) AS null_tenant_rows
FROM "auto_vehicles" WHERE "tenant_id" IS NULL;
SELECT 'auto_orders' AS table_name, COUNT(*) AS null_tenant_rows
FROM "auto_orders" WHERE "tenant_id" IS NULL;
SELECT 'auto_inquiries' AS table_name, COUNT(*) AS null_tenant_rows
FROM "auto_inquiries" WHERE "tenant_id" IS NULL;
SELECT 'auto_documents' AS table_name, COUNT(*) AS null_tenant_rows
FROM "auto_documents" WHERE "tenant_id" IS NULL;
SELECT 'auto_reports' AS table_name, COUNT(*) AS null_tenant_rows
FROM "auto_reports" WHERE "tenant_id" IS NULL;
SELECT 'auto_reviews' AS table_name, COUNT(*) AS null_tenant_rows
FROM "auto_reviews" WHERE "tenant_id" IS NULL;
SELECT 'auto_events' AS table_name, COUNT(*) AS null_tenant_rows
FROM "auto_events" WHERE "tenant_id" IS NULL;
