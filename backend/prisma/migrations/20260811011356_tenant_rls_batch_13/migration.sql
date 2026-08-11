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

-- ---------- threatfeeds ----------
ALTER TABLE "threatfeeds" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "threatfeeds";
CREATE POLICY tenant_isolation ON "threatfeeds" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- attackpredictions ----------
ALTER TABLE "attackpredictions" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "attackpredictions";
CREATE POLICY tenant_isolation ON "attackpredictions" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- behaviorprofiles ----------
ALTER TABLE "behaviorprofiles" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "behaviorprofiles";
CREATE POLICY tenant_isolation ON "behaviorprofiles" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- deviceprofiles ----------
ALTER TABLE "deviceprofiles" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "deviceprofiles";
CREATE POLICY tenant_isolation ON "deviceprofiles" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- securityreports ----------
ALTER TABLE "securityreports" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "securityreports";
CREATE POLICY tenant_isolation ON "securityreports" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- productvariations ----------
ALTER TABLE "productvariations" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "productvariations";
CREATE POLICY tenant_isolation ON "productvariations" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- productattributes ----------
ALTER TABLE "productattributes" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "productattributes";
CREATE POLICY tenant_isolation ON "productattributes" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- serviceproducts ----------
ALTER TABLE "serviceproducts" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "serviceproducts";
CREATE POLICY tenant_isolation ON "serviceproducts" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- courseproducts ----------
ALTER TABLE "courseproducts" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "courseproducts";
CREATE POLICY tenant_isolation ON "courseproducts" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- bookingproducts ----------
ALTER TABLE "bookingproducts" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "bookingproducts";
CREATE POLICY tenant_isolation ON "bookingproducts" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- membershipproducts ----------
ALTER TABLE "membershipproducts" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "membershipproducts";
CREATE POLICY tenant_isolation ON "membershipproducts" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- streamproducts ----------
ALTER TABLE "streamproducts" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "streamproducts";
CREATE POLICY tenant_isolation ON "streamproducts" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- communityproducts ----------
ALTER TABLE "communityproducts" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "communityproducts";
CREATE POLICY tenant_isolation ON "communityproducts" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- productbrands ----------
ALTER TABLE "productbrands" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "productbrands";
CREATE POLICY tenant_isolation ON "productbrands" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- productbrandcategorys ----------
ALTER TABLE "productbrandcategorys" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "productbrandcategorys";
CREATE POLICY tenant_isolation ON "productbrandcategorys" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- producttags ----------
ALTER TABLE "producttags" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "producttags";
CREATE POLICY tenant_isolation ON "producttags" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- producttagmaps ----------
ALTER TABLE "producttagmaps" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "producttagmaps";
CREATE POLICY tenant_isolation ON "producttagmaps" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- productattributevalues ----------
ALTER TABLE "productattributevalues" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "productattributevalues";
CREATE POLICY tenant_isolation ON "productattributevalues" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- productvariationoptions ----------
ALTER TABLE "productvariationoptions" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "productvariationoptions";
CREATE POLICY tenant_isolation ON "productvariationoptions" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- productinventorys ----------
ALTER TABLE "productinventorys" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "productinventorys";
CREATE POLICY tenant_isolation ON "productinventorys" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

