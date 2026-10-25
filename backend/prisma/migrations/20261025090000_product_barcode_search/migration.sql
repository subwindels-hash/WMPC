-- ============================================================
-- WMPC — Unified search, mode 4: barcode / QR product identifiers
-- 2026-10-25
--
-- Scope (additive only — no existing column, table or policy is altered):
--   • product_barcodes — the machine-readable identifiers a vendor publishes
--     for a catalogue product (EAN-13, EAN-8, UPC-A, UPC-E, GTIN-14,
--     Code 128 or a WMPC QR payload). Barcode/QR search resolves a scan to a
--     REAL product row through this table first, then through the already
--     unique product_variations.sku and product_serial_numbers.serial.
--
-- A barcode row never creates a listing: it points at an existing product and
-- inherits its visibility rules (status ACTIVE + vendor ACTIVE + published
-- display locations) at query time, so unpublishing a product immediately
-- removes it from barcode search — no second catalogue, no stale copy.
--
-- Tenant isolation: tenant-bound with the standard tenant_isolation policy +
-- FORCE RLS, matching every other marketplace table. Public scan lookups read
-- through the search platform context exactly like /search and /search/image.
--
-- Rollback:
--   DROP TABLE IF EXISTS "product_barcodes";
-- ============================================================

CREATE TABLE IF NOT EXISTS "product_barcodes" (
  "id"          SERIAL NOT NULL,
  "tenant_id"   INTEGER,
  "product_id"  INTEGER NOT NULL,
  "code"        TEXT NOT NULL,
  "format"      TEXT NOT NULL DEFAULT 'OTHER',
  "label"       TEXT,
  "is_primary"  BOOLEAN NOT NULL DEFAULT false,
  "created_by"  INTEGER,
  "created_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "product_barcodes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "product_barcodes_product_id_code_key" UNIQUE ("product_id", "code"),
  CONSTRAINT "product_barcodes_product_id_fkey"
    FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Scan lookup is an exact-match read on `code`; management reads by product.
CREATE INDEX IF NOT EXISTS "product_barcodes_code_idx" ON "product_barcodes"("code");
CREATE INDEX IF NOT EXISTS "product_barcodes_product_id_idx" ON "product_barcodes"("product_id");
CREATE INDEX IF NOT EXISTS "product_barcodes_tenant_id_idx" ON "product_barcodes"("tenant_id");
CREATE INDEX IF NOT EXISTS "product_barcodes_format_idx" ON "product_barcodes"("format");

-- ---------- Tenant RLS + FORCE RLS (same pattern as every marketplace table) ----------
ALTER TABLE "product_barcodes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "product_barcodes" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "product_barcodes";
CREATE POLICY tenant_isolation ON "product_barcodes" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR (app_is_super_admin())
  );

-- ---------- Grants (align with existing tables) ----------
DO $$ BEGIN
  GRANT SELECT, INSERT, UPDATE, DELETE ON "product_barcodes" TO wmpc_runtime;
  GRANT USAGE, SELECT ON SEQUENCE "product_barcodes_id_seq" TO wmpc_runtime;
EXCEPTION WHEN undefined_object THEN null; END $$;
