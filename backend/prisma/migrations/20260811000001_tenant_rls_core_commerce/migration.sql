-- ============================================================
-- WMPC Additive Migration — Tenant RLS Core Commerce Binding
-- Session: P0 Core Commerce Tenant Binding (2026-08-12)
--
-- FOLLOWS: baseline regeneration (tenant_id columns added to the
-- Prisma schema and regenerated into 000000000000_baseline) THEN
-- this additive migration applies RLS infrastructure to the 10 core
-- commerce tables WITHOUT further baseline change.
--
-- Tables covered (10): users, vendor_profiles, products, orders,
--   order_items, wallets, wallet_ledger, escrow_ledger,
--   digital_assets, product_media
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

-- ---------- users ----------
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: core services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as each owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "users";
CREATE POLICY tenant_isolation ON "users" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- vendor_profiles ----------
ALTER TABLE "vendor_profiles" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: core services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as each owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "vendor_profiles";
CREATE POLICY tenant_isolation ON "vendor_profiles" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- products ----------
ALTER TABLE "products" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: core services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as each owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "products";
CREATE POLICY tenant_isolation ON "products" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- orders ----------
ALTER TABLE "orders" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: core services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as each owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "orders";
CREATE POLICY tenant_isolation ON "orders" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- order_items ----------
ALTER TABLE "order_items" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: core services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as each owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "order_items";
CREATE POLICY tenant_isolation ON "order_items" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- wallets ----------
ALTER TABLE "wallets" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: core services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as each owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "wallets";
CREATE POLICY tenant_isolation ON "wallets" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- wallet_ledger ----------
ALTER TABLE "wallet_ledger" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: core services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as each owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "wallet_ledger";
CREATE POLICY tenant_isolation ON "wallet_ledger" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- escrow_ledger ----------
ALTER TABLE "escrow_ledger" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: core services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as each owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "escrow_ledger";
CREATE POLICY tenant_isolation ON "escrow_ledger" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- digital_assets ----------
ALTER TABLE "digital_assets" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: core services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as each owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "digital_assets";
CREATE POLICY tenant_isolation ON "digital_assets" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- product_media ----------
ALTER TABLE "product_media" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred: core services use the base Prisma client (owner role),
-- so FORCE would apply RLS to the owner with no applicable policy and break the platform.
-- FINAL HARDENING (post service adoption of withTenantContext): uncomment FORCE on the
-- target table below as each owning service is migrated to tenant-scoped transactions.
DROP POLICY IF EXISTS tenant_isolation ON "product_media";
CREATE POLICY tenant_isolation ON "product_media" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
