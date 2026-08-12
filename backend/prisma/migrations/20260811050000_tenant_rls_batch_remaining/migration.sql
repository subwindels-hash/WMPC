-- ============================================================
-- WMPC Additive Migration — Remaining Unbound Tables Batch (REPAIRED)
-- Generated: 2026-08-11
-- Repaired: 2026-08-12 (arena/019ff41e-shop)
--
-- REPAIR NOTE: the original generator emitted 624 policies using
-- lowercased Prisma MODEL names (e.g. "affiliatelink") instead of the
-- real @@map table names (e.g. "affiliate_links"). Every targeted name
-- was phantom (0/624 matched a real table), so `prisma migrate deploy`
-- would have failed on a live database and no additional table was
-- actually protected. This repaired version targets only the genuinely
-- uncovered tenant-bound tables (645 tenant-bound tables - 636 already
-- covered by foundation + module + batch_09-34 migrations), resolved
-- via @@map-aware table-name resolution:
--   bank_transfer_instructions, external_chargebacks, kill_switches,
--   merchant_settlements, reconciliation_records, routing_decisions,
--   settlement_holds, settlement_schedule_configs, webhook_inbound_events
-- After this migration: 645/645 tenant-bound tables under RLS (100%).
-- The 19 platform-global tables (no tenant_id by design: tenants, roles,
-- permissions, feature/platform config, geo reference data, currencies/FX,
-- KMS/secrets catalogs) are intentionally excluded.
-- Idempotent: DROP POLICY IF EXISTS precedes every CREATE POLICY.
-- ============================================================
GRANT USAGE ON SCHEMA public TO wmpc_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO wmpc_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO wmpc_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO wmpc_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO wmpc_runtime;
ALTER TABLE "bank_transfer_instructions" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "bank_transfer_instructions";
CREATE POLICY tenant_isolation ON "bank_transfer_instructions" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  ) WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
ALTER TABLE "external_chargebacks" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "external_chargebacks";
CREATE POLICY tenant_isolation ON "external_chargebacks" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  ) WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
ALTER TABLE "kill_switches" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "kill_switches";
CREATE POLICY tenant_isolation ON "kill_switches" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  ) WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
ALTER TABLE "merchant_settlements" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "merchant_settlements";
CREATE POLICY tenant_isolation ON "merchant_settlements" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  ) WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
ALTER TABLE "reconciliation_records" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "reconciliation_records";
CREATE POLICY tenant_isolation ON "reconciliation_records" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  ) WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
ALTER TABLE "routing_decisions" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "routing_decisions";
CREATE POLICY tenant_isolation ON "routing_decisions" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  ) WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
ALTER TABLE "settlement_holds" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "settlement_holds";
CREATE POLICY tenant_isolation ON "settlement_holds" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  ) WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
ALTER TABLE "settlement_schedule_configs" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "settlement_schedule_configs";
CREATE POLICY tenant_isolation ON "settlement_schedule_configs" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  ) WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
ALTER TABLE "webhook_inbound_events" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "webhook_inbound_events";
CREATE POLICY tenant_isolation ON "webhook_inbound_events" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  ) WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
