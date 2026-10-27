-- ============================================================
-- WMPC — Tenant RLS completion for vendor invoicing
--
-- The vendor-invoicing tables were created with tenant_id columns but
-- without the standard tenant_isolation policy. This additive migration
-- closes that gap; it does not alter table structure or existing data.
-- ============================================================

ALTER TABLE "invoices" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "invoices" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "invoices";
CREATE POLICY tenant_isolation ON "invoices" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "invoice_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "invoice_items" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "invoice_items";
CREATE POLICY tenant_isolation ON "invoice_items" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

DO $$ BEGIN
  GRANT SELECT, INSERT, UPDATE, DELETE ON "invoices" TO wmpc_runtime;
  GRANT SELECT, INSERT, UPDATE, DELETE ON "invoice_items" TO wmpc_runtime;
  GRANT USAGE, SELECT ON SEQUENCE "invoices_id_seq" TO wmpc_runtime;
  GRANT USAGE, SELECT ON SEQUENCE "invoice_items_id_seq" TO wmpc_runtime;
EXCEPTION WHEN undefined_object THEN NULL; END $$;
