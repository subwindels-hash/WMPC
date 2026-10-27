-- ============================================================
-- Vendor invoicing (20261027000000_vendor_invoicing +
-- 20261027130000_invoice_tenant_rls) — backfill audit
--
-- The invoice tables were created with tenant_id columns, but shipped without
-- FORCE RLS or an audit file. The additive RLS migration closes the policy
-- gap; this SELECT-only audit closes the backfill-coverage gap locked by
-- tests/tenantRlsBackfillAuditCoverage.test.ts.
--
-- Both tables are brand new, so a fresh install has zero unattributed rows.
-- Classification follows scripts/pg-evidence/backfill-classify.mjs:
--   invoices       INHERITABLE(fk) -- from the issuing vendor / orders tenant
--   invoice_items  INHERITABLE(fk) -- from invoices.tenant_id
-- ============================================================

-- 1. Rows with no tenant attribution (expect 0 on a fresh install).
SELECT 'invoices' AS table_name, COUNT(*) AS null_tenant_rows
FROM "invoices" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'invoice_items', COUNT(*)
FROM "invoice_items" WHERE "tenant_id" IS NULL;

-- 2. Total rows per table (context for the unattributed count above).
SELECT 'invoices' AS table_name, COUNT(*) AS total_rows
FROM "invoices"
UNION ALL
SELECT 'invoice_items', COUNT(*) FROM "invoice_items";

-- 3. Invoice items whose tenant disagrees with their parent invoice (expect 0).
SELECT 'invoice_items' AS table_name, COUNT(*) AS tenant_mismatch_rows
FROM "invoice_items" i
JOIN "invoices" inv ON inv."id" = i."invoice_id"
WHERE i."tenant_id" IS DISTINCT FROM inv."tenant_id";

-- 4. Invoice items pointing at a missing invoice (expect 0).
SELECT 'invoice_items' AS table_name, COUNT(*) AS orphaned_rows
FROM "invoice_items" i
LEFT JOIN "invoices" inv ON inv."id" = i."invoice_id"
WHERE inv."id" IS NULL;
