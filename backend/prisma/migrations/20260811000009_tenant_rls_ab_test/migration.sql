-- ============================================================
-- WMPC Additive Migration — Tenant RLS for AbTest
-- Session: P3 - Completing unfinished modules ONE BY ONE
--
-- FOLLOWS: baseline regeneration (tenant_id column added to
-- ab_tests table in the Prisma schema and regenerated into
-- 000000000000_baseline) THEN this additive migration applies RLS
-- infrastructure to the ab_tests table WITHOUT further baseline change.
--
-- Tables covered (1): ab_tests
--
-- Depends on helpers app_current_tenant_id() / app_is_super_admin()
-- and role wmpc_runtime created by 20260811000000_tenant_rls_foundation.
--
-- Pattern (identical to the foundation migration):
--   USING:  tenant_id = GUC OR legacy NULL rows visible only when no
--           tenant context OR super-admin bypass.
--   WITH CHECK: inserts/updates must set tenant_id = GUC unless super-admin.
--
-- Idempotent & reversible (rollback = drop policies, disable RLS).
-- ============================================================

-- Runtime role + default privileges are already established by the
-- foundation migration; re-assert grants idempotently for safety.
GRANT USAGE ON SCHEMA public TO wmpc_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO wmpc_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO wmpc_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO wmpc_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO wmpc_runtime;

-- ---------- ab_tests ----------
ALTER TABLE "ab_tests" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "ab_tests";
CREATE POLICY tenant_isolation ON "ab_tests" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
