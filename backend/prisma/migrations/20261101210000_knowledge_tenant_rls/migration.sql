-- ============================================================
-- WMPC AI knowledge — tenant isolation for the knowledge tables
-- (2026-11-01)
--
-- 20261101190000_knowledge_sync_ledger and 20261101193000_knowledge_vectors
-- created these tables with a nullable tenant_id but without the
-- tenant_isolation policy every other tenant-bound table carries, so the
-- runtime role could read another tenant's synchronisation history (entity
-- types, ids, error text) or its indexed record state. It also broke the
-- repository invariant asserted by tests/tenantRlsMigrationIntegrity.test.ts.
--
-- Posture is the same as every other tenant table: ENABLE + FORCE RLS, a
-- tenant_isolation policy for wmpc_runtime, and the grants/sequence usage the
-- writer needs. Written as explicit statements rather than a FOREACH loop so
-- the RLS census (tests/tenantRlsBackfillAuditCoverage.test.ts,
-- scripts/force-rls-cutover.mjs) can see these tables and hold them to the same
-- audit coverage as the rest. Additive and idempotent.
--
-- Platform-level syncs (no tenant) keep the NULL-tenant branch, which the
-- policy allows only under the platform service context; they are never
-- visible from a tenant context.
-- ============================================================

-- ---------- knowledge_sync_events ----------
ALTER TABLE "knowledge_sync_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "knowledge_sync_events" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "knowledge_sync_events";
CREATE POLICY tenant_isolation ON "knowledge_sync_events" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR (app_is_super_admin())
  );

-- ---------- knowledge_sync_records ----------
ALTER TABLE "knowledge_sync_records" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "knowledge_sync_records" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "knowledge_sync_records";
CREATE POLICY tenant_isolation ON "knowledge_sync_records" FOR ALL TO wmpc_runtime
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
  GRANT SELECT, INSERT, UPDATE, DELETE ON "knowledge_sync_events", "knowledge_sync_records" TO wmpc_runtime;
  GRANT USAGE, SELECT ON SEQUENCE "knowledge_sync_events_id_seq", "knowledge_sync_records_id_seq" TO wmpc_runtime;
EXCEPTION WHEN undefined_object THEN null; END $$;
