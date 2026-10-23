-- Close tenant-isolation gap in the gift-card developer API persistence tables.
-- These models have tenant_id and are written through tenant-aware service
-- contexts. Keep them aligned with the forced-RLS posture of newer tables.

ALTER TABLE "api_idempotency_keys" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "api_idempotency_keys" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "api_idempotency_keys";
CREATE POLICY tenant_isolation ON "api_idempotency_keys" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "webhook_deliveries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "webhook_deliveries" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "webhook_deliveries";
CREATE POLICY tenant_isolation ON "webhook_deliveries" FOR ALL TO wmpc_runtime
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
  GRANT SELECT, INSERT, UPDATE, DELETE ON "api_idempotency_keys" TO wmpc_runtime;
  GRANT USAGE, SELECT ON SEQUENCE "api_idempotency_keys_id_seq" TO wmpc_runtime;
  GRANT SELECT, INSERT, UPDATE, DELETE ON "webhook_deliveries" TO wmpc_runtime;
  GRANT USAGE, SELECT ON SEQUENCE "webhook_deliveries_id_seq" TO wmpc_runtime;
EXCEPTION WHEN undefined_object THEN null; END $$;
