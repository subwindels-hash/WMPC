-- Gift Card Public API — close the tenant-isolation gap for integration state.
--
-- Both tables contain tenant-attributed financial responses and webhook
-- payloads. Their services already use withTenantContext/withTenantId, so they
-- can be protected from birth with the same policy shape as the other
-- tenant-bound commerce tables. Background retries/cleanup use explicit
-- trusted worker contexts; request contexts are never elevated.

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

GRANT SELECT, INSERT, UPDATE, DELETE ON "api_idempotency_keys", "webhook_deliveries" TO wmpc_runtime;
GRANT USAGE, SELECT ON SEQUENCE "api_idempotency_keys_id_seq", "webhook_deliveries_id_seq" TO wmpc_runtime;
