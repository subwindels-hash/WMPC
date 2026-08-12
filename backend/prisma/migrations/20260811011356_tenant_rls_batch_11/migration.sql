-- ============================================================
-- WMPC Additive Migration — Tenant RLS Batch 11
-- Session: P3 - Completing unfinished modules in batches
--
-- This migration applies RLS to 20 tables that have tenant_id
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

-- ---------- loyalty_transactions ----------
ALTER TABLE "loyalty_transactions" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "loyalty_transactions";
CREATE POLICY tenant_isolation ON "loyalty_transactions" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- legal_documents ----------
ALTER TABLE "legal_documents" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "legal_documents";
CREATE POLICY tenant_isolation ON "legal_documents" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- legal_acceptances ----------
ALTER TABLE "legal_acceptances" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "legal_acceptances";
CREATE POLICY tenant_isolation ON "legal_acceptances" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- data_requests ----------
ALTER TABLE "data_requests" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "data_requests";
CREATE POLICY tenant_isolation ON "data_requests" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- blog_categories ----------
ALTER TABLE "blog_categories" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "blog_categories";
CREATE POLICY tenant_isolation ON "blog_categories" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- blog_posts ----------
ALTER TABLE "blog_posts" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "blog_posts";
CREATE POLICY tenant_isolation ON "blog_posts" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- disputes ----------
ALTER TABLE "disputes" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "disputes";
CREATE POLICY tenant_isolation ON "disputes" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- vendor_slas ----------
ALTER TABLE "vendor_slas" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "vendor_slas";
CREATE POLICY tenant_isolation ON "vendor_slas" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- campaigns ----------
ALTER TABLE "campaigns" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "campaigns";
CREATE POLICY tenant_isolation ON "campaigns" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- product_likes ----------
ALTER TABLE "product_likes" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "product_likes";
CREATE POLICY tenant_isolation ON "product_likes" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- vendor_follows ----------
ALTER TABLE "vendor_follows" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "vendor_follows";
CREATE POLICY tenant_isolation ON "vendor_follows" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- show_love_payments ----------
ALTER TABLE "show_love_payments" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "show_love_payments";
CREATE POLICY tenant_isolation ON "show_love_payments" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- product_bundles ----------
ALTER TABLE "product_bundles" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "product_bundles";
CREATE POLICY tenant_isolation ON "product_bundles" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- bundle_items ----------
ALTER TABLE "bundle_items" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "bundle_items";
CREATE POLICY tenant_isolation ON "bundle_items" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- cart_sessions ----------
ALTER TABLE "cart_sessions" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "cart_sessions";
CREATE POLICY tenant_isolation ON "cart_sessions" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- refunds ----------
ALTER TABLE "refunds" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "refunds";
CREATE POLICY tenant_isolation ON "refunds" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- pages ----------
ALTER TABLE "pages" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "pages";
CREATE POLICY tenant_isolation ON "pages" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- page_blocks ----------
ALTER TABLE "page_blocks" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "page_blocks";
CREATE POLICY tenant_isolation ON "page_blocks" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- nigerian_service_catalog ----------
ALTER TABLE "nigerian_service_catalog" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "nigerian_service_catalog";
CREATE POLICY tenant_isolation ON "nigerian_service_catalog" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- nigerian_service_orders ----------
ALTER TABLE "nigerian_service_orders" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as the owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "nigerian_service_orders";
CREATE POLICY tenant_isolation ON "nigerian_service_orders" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

