-- ============================================================
-- WMPC Additive Migration — Tenant RLS Batch {batch_num}
-- Session: P3 - Completing unfinished modules in batches
--
-- This migration applies RLS to {count} tables that have tenant_id
-- but don't yet have RLS policies.
--
-- Depends on helpers app_current_tenant_id() / app_is_super_admin()
-- and role wmpc_runtime created by 20260811000000_tenant_rls_foundation.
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

-- ---------- taxrules ----------
ALTER TABLE "taxrules" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "taxrules";
CREATE POLICY tenant_isolation ON "taxrules" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- taxexemptions ----------
ALTER TABLE "taxexemptions" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "taxexemptions";
CREATE POLICY tenant_isolation ON "taxexemptions" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- taxinvoices ----------
ALTER TABLE "taxinvoices" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "taxinvoices";
CREATE POLICY tenant_isolation ON "taxinvoices" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- taxcreditnotes ----------
ALTER TABLE "taxcreditnotes" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "taxcreditnotes";
CREATE POLICY tenant_isolation ON "taxcreditnotes" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- taxreports ----------
ALTER TABLE "taxreports" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "taxreports";
CREATE POLICY tenant_isolation ON "taxreports" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- taxauditlogs ----------
ALTER TABLE "taxauditlogs" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "taxauditlogs";
CREATE POLICY tenant_isolation ON "taxauditlogs" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- taxairecommendations ----------
ALTER TABLE "taxairecommendations" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "taxairecommendations";
CREATE POLICY tenant_isolation ON "taxairecommendations" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- compliancechecks ----------
ALTER TABLE "compliancechecks" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "compliancechecks";
CREATE POLICY tenant_isolation ON "compliancechecks" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- amltransactionmonitorings ----------
ALTER TABLE "amltransactionmonitorings" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "amltransactionmonitorings";
CREATE POLICY tenant_isolation ON "amltransactionmonitorings" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- suspiciousactivityreports ----------
ALTER TABLE "suspiciousactivityreports" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "suspiciousactivityreports";
CREATE POLICY tenant_isolation ON "suspiciousactivityreports" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- financialcrimecases ----------
ALTER TABLE "financialcrimecases" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "financialcrimecases";
CREATE POLICY tenant_isolation ON "financialcrimecases" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- riskscorings ----------
ALTER TABLE "riskscorings" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "riskscorings";
CREATE POLICY tenant_isolation ON "riskscorings" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- networkanalysiss ----------
ALTER TABLE "networkanalysiss" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "networkanalysiss";
CREATE POLICY tenant_isolation ON "networkanalysiss" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- fraudringdetections ----------
ALTER TABLE "fraudringdetections" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "fraudringdetections";
CREATE POLICY tenant_isolation ON "fraudringdetections" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- suppliers ----------
ALTER TABLE "suppliers" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "suppliers";
CREATE POLICY tenant_isolation ON "suppliers" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- suppliercontracts ----------
ALTER TABLE "suppliercontracts" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "suppliercontracts";
CREATE POLICY tenant_isolation ON "suppliercontracts" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- procurementplans ----------
ALTER TABLE "procurementplans" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "procurementplans";
CREATE POLICY tenant_isolation ON "procurementplans" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- manufacturingorders ----------
ALTER TABLE "manufacturingorders" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "manufacturingorders";
CREATE POLICY tenant_isolation ON "manufacturingorders" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- supplyforecasts ----------
ALTER TABLE "supplyforecasts" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "supplyforecasts";
CREATE POLICY tenant_isolation ON "supplyforecasts" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- inventoryoptimizations ----------
ALTER TABLE "inventoryoptimizations" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "inventoryoptimizations";
CREATE POLICY tenant_isolation ON "inventoryoptimizations" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

