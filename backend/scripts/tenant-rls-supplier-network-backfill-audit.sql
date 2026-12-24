-- Backfill audit for 20261223130000_supplier_network (SELECT-only).
-- Brand-new tables with tenant_id NOT NULL, ENABLE + FORCE from birth; kept for
-- coverage-invariant parity (tenantRlsBackfillAuditCoverage.test.ts).
SELECT 'supplier_profiles' AS table_name, COUNT(*) AS null_tenant_rows
FROM "supplier_profiles" WHERE "tenant_id" IS NULL;
SELECT 'supplier_documents' AS table_name, COUNT(*) AS null_tenant_rows
FROM "supplier_documents" WHERE "tenant_id" IS NULL;
SELECT 'supplier_listings' AS table_name, COUNT(*) AS null_tenant_rows
FROM "supplier_listings" WHERE "tenant_id" IS NULL;
