-- ============================================================
-- Unified search, mode 4 — product barcode / QR identifiers
-- (20261025090000_product_barcode_search) — backfill audit
--
-- product_barcodes is the one tenant-bound table this migration adds. It maps a
-- machine-readable identifier (EAN-13, EAN-8, UPC-A, UPC-E, GTIN-14, Code 128
-- or a WMPC QR payload) onto an EXISTING product row; it never creates a
-- listing and never carries a price, so a NULL-tenant row here cannot change
-- what a shopper pays — but it would make the identifier invisible to that
-- tenant's vendor dashboard, which is exactly what this audit detects.
--
-- Rows are written by setProductBarcodes() inside the vendor's own tenant
-- transaction (resolveProductVendor → withFreshTenantContext), so `withTenantId`
-- stamps tenant_id from the product being edited. A fresh database returns 0.
--
-- SELECT-only: this file never mutates rows. Buckets follow
-- scripts/pg-evidence/backfill-classify.mjs.
--   product_barcodes  INHERITABLE(fk) -- from products.vendor (users.tenant_id)
-- ============================================================

-- 1. Rows with no tenant attribution (expect 0 on a fresh install).
SELECT 'product_barcodes' AS table_name, COUNT(*) AS null_tenant_rows
FROM "product_barcodes" WHERE "tenant_id" IS NULL;

-- 2. Total rows (context for the unattributed count above).
SELECT 'product_barcodes' AS table_name, COUNT(*) AS total_rows
FROM "product_barcodes";

-- 3. Identifiers whose tenant disagrees with the product they point at.
--    Expect 0: a barcode row inherits its tenant from its product, and any
--    mismatch would mean a cross-tenant identifier write slipped through RLS.
SELECT 'product_barcodes' AS table_name, COUNT(*) AS tenant_mismatch_rows
FROM "product_barcodes" b
JOIN "products" p ON p."id" = b."product_id"
WHERE b."tenant_id" IS DISTINCT FROM p."tenant_id";
