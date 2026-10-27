-- ============================================================
-- WMPC Vendor Invoicing — tenant isolation for invoices + invoice_items
-- (2026-10-27)
--
-- 20261027000000_vendor_invoicing created both tables with a nullable
-- tenant_id but without the tenant_isolation policy every other
-- tenant-bound marketplace table carries. That left two financial tables
-- (invoice totals, balances and payment links) readable across tenants by
-- the runtime role, and it broke the repository invariant asserted by
-- tests/tenantRlsMigrationIntegrity.test.ts ("every tenant-bound table is
-- covered by a tenant_isolation policy").
--
-- This migration installs the same posture as every other tenant table:
-- ENABLE + FORCE RLS, a tenant_isolation policy for wmpc_runtime, and the
-- runtime grants/sequence usage the service needs. It is additive and
-- idempotent: re-running it changes nothing.
--
-- Invoice rows are attributed to the VENDOR's tenant (createInvoice stamps
-- withTenantId from the vendor profile; when a registered customer is
-- matched the row stays on the vendor's tenant, because the invoice is the
-- vendor's receivable). Guest invoices (customer_id IS NULL) are still
-- tenant-bound: they are only readable through the token-scoped lookup,
-- which runs under the platform service context, and through the vendor's
-- own tenant context.
-- ============================================================

-- ---------- Tenant RLS + FORCE RLS (same pattern as every marketplace table) ----------
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'invoices',
    'invoice_items'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format($policy$
      CREATE POLICY tenant_isolation ON %I FOR ALL TO wmpc_runtime
        USING (
          "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
          OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
          OR app_is_super_admin()
        )
        WITH CHECK (
          "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
          OR (app_is_super_admin())
        )
    $policy$, t);
  END LOOP;
END $$;

-- ---------- Grants (align with existing tables) ----------
DO $$ BEGIN
  GRANT SELECT, INSERT, UPDATE, DELETE ON
    "invoices",
    "invoice_items"
  TO wmpc_runtime;
  GRANT USAGE, SELECT ON SEQUENCE
    "invoices_id_seq",
    "invoice_items_id_seq"
  TO wmpc_runtime;
EXCEPTION WHEN undefined_object THEN null; END $$;
