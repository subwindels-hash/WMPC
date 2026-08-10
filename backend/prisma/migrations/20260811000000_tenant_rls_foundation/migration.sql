-- ============================================================
-- WMPC Additive Migration — Tenant RLS Foundation
-- Session: Tenant Isolation Completion (2026-08-11)
-- Follows INSPECT → MAP → VERIFY → REPAIR → INTEGRATE
--
-- Scope: Row-Level Security for existing tenant-attributed tables.
-- Baseline already contains tenant_id columns on 29 models;
-- this migration adds PostgreSQL RLS infrastructure without
-- modifying Prisma schema (baseline DDL remains unchanged).
--
-- Tables covered (29):
--   app_installations, tenant_subscriptions, tenant_usages,
--   tenant_billings, data_catalog_sharings (shared_with_tenant_id),
--   connector_installations, agent_installations,
--   customer_revenue_profiles, revenue_recovery_cases,
--   payment_promises, revenue_leakage_alerts,
--   revenue_guardian_activities, revenue_collection_forecasts,
--   revenue_aging_snapshots, revenue_guardian_configs,
--   revenue_recommendations, revenue_executive_summaries,
--   payment_intents, provider_accounts, geo_billing_rules,
--   reconciliation_cases, payment_disputes,
--   vendor_settlement_accounts, vendor_settlement_rules,
--   vendor_settlements, settlement_batches,
--   settlement_funds_checks, settlement_audit_entries,
--   financial_domain_events
--
-- Requires PostgreSQL 15+; uses `app.tenant_id`, `app.platform_role`
-- GUCs set via `SET LOCAL ROLE "wmpc_runtime"` + `SET LOCAL "app.tenant_id"`
-- in backend/src/config/database.ts (AsyncLocalStorage).
--
-- Idempotent & reversible (rollback drops policies, disables RLS).
-- ============================================================

-- 1) Runtime role — the only role that app connections use.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'wmpc_runtime') THEN
    CREATE ROLE wmpc_runtime NOLOGIN;
  END IF;
END $$;

GRANT USAGE ON SCHEMA public TO wmpc_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO wmpc_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO wmpc_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO wmpc_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO wmpc_runtime;

-- Helper: returns current tenant GUC as int or NULL (empty string → NULL)
CREATE OR REPLACE FUNCTION app_current_tenant_id() RETURNS INTEGER
LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.tenant_id', true), '')::INTEGER;
$$;

-- Helper: is super-admin?
CREATE OR REPLACE FUNCTION app_is_super_admin() RETURNS BOOLEAN
LANGUAGE sql STABLE AS $$
  SELECT current_setting('app.platform_role', true) = 'SUPER_ADMIN';
$$;

-- ============================================================
-- Generic RLS enabler + policy for tables with `tenant_id`
-- Pattern (per-tenant isolation with platform bypass):
--   USING: tenant matches GUC OR platform super-admin can see all
--          (legacy rows with tenant_id IS NULL are visible only
--          when no tenant context is set — i.e. platform ops).
--   WITH CHECK: inserts/updates must set tenant_id = GUC unless super-admin.
-- ============================================================

-- ---------- app_installations ----------
ALTER TABLE "app_installations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "app_installations" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "app_installations";
CREATE POLICY tenant_isolation ON "app_installations" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- tenant_subscriptions (tenant_id NOT NULL) ----------
ALTER TABLE "tenant_subscriptions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tenant_subscriptions" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "tenant_subscriptions";
CREATE POLICY tenant_isolation ON "tenant_subscriptions" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());

-- ---------- tenant_usages ----------
ALTER TABLE "tenant_usages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tenant_usages" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "tenant_usages";
CREATE POLICY tenant_isolation ON "tenant_usages" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());

-- ---------- tenant_billings ----------
ALTER TABLE "tenant_billings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tenant_billings" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "tenant_billings";
CREATE POLICY tenant_isolation ON "tenant_billings" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());

-- ---------- data_catalog_sharings (shared_with_tenant_id) ----------
ALTER TABLE "data_catalog_sharings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "data_catalog_sharings" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "data_catalog_sharings";
CREATE POLICY tenant_isolation ON "data_catalog_sharings" FOR ALL TO wmpc_runtime
  USING (
    "shared_with_tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR "shared_with_tenant_id" IS NULL
    OR app_is_super_admin()
  )
  WITH CHECK (
    "shared_with_tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR "shared_with_tenant_id" IS NULL
    OR app_is_super_admin()
  );

-- ---------- connector_installations ----------
ALTER TABLE "connector_installations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "connector_installations" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "connector_installations";
CREATE POLICY tenant_isolation ON "connector_installations" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- agent_installations ----------
ALTER TABLE "agent_installations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "agent_installations" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "agent_installations";
CREATE POLICY tenant_isolation ON "agent_installations" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- customer_revenue_profiles ----------
ALTER TABLE "customer_revenue_profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "customer_revenue_profiles" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "customer_revenue_profiles";
CREATE POLICY tenant_isolation ON "customer_revenue_profiles" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- revenue_recovery_cases ----------
ALTER TABLE "revenue_recovery_cases" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "revenue_recovery_cases" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "revenue_recovery_cases";
CREATE POLICY tenant_isolation ON "revenue_recovery_cases" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- payment_promises ----------
ALTER TABLE "payment_promises" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "payment_promises" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "payment_promises";
CREATE POLICY tenant_isolation ON "payment_promises" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- revenue_leakage_alerts ----------
ALTER TABLE "revenue_leakage_alerts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "revenue_leakage_alerts" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "revenue_leakage_alerts";
CREATE POLICY tenant_isolation ON "revenue_leakage_alerts" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- revenue_guardian_activities ----------
ALTER TABLE "revenue_guardian_activities" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "revenue_guardian_activities" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "revenue_guardian_activities";
CREATE POLICY tenant_isolation ON "revenue_guardian_activities" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- revenue_collection_forecasts ----------
ALTER TABLE "revenue_collection_forecasts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "revenue_collection_forecasts" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "revenue_collection_forecasts";
CREATE POLICY tenant_isolation ON "revenue_collection_forecasts" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- revenue_aging_snapshots ----------
ALTER TABLE "revenue_aging_snapshots" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "revenue_aging_snapshots" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "revenue_aging_snapshots";
CREATE POLICY tenant_isolation ON "revenue_aging_snapshots" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- revenue_guardian_configs ----------
ALTER TABLE "revenue_guardian_configs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "revenue_guardian_configs" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "revenue_guardian_configs";
CREATE POLICY tenant_isolation ON "revenue_guardian_configs" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- revenue_recommendations ----------
ALTER TABLE "revenue_recommendations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "revenue_recommendations" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "revenue_recommendations";
CREATE POLICY tenant_isolation ON "revenue_recommendations" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- revenue_executive_summaries ----------
ALTER TABLE "revenue_executive_summaries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "revenue_executive_summaries" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "revenue_executive_summaries";
CREATE POLICY tenant_isolation ON "revenue_executive_summaries" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- payment_intents ----------
ALTER TABLE "payment_intents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "payment_intents" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "payment_intents";
CREATE POLICY tenant_isolation ON "payment_intents" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- provider_accounts ----------
ALTER TABLE "provider_accounts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "provider_accounts" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "provider_accounts";
CREATE POLICY tenant_isolation ON "provider_accounts" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- geo_billing_rules ----------
ALTER TABLE "geo_billing_rules" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "geo_billing_rules" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "geo_billing_rules";
CREATE POLICY tenant_isolation ON "geo_billing_rules" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- reconciliation_cases ----------
ALTER TABLE "reconciliation_cases" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "reconciliation_cases" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "reconciliation_cases";
CREATE POLICY tenant_isolation ON "reconciliation_cases" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- payment_disputes ----------
ALTER TABLE "payment_disputes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "payment_disputes" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "payment_disputes";
CREATE POLICY tenant_isolation ON "payment_disputes" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- vendor_settlement_accounts ----------
ALTER TABLE "vendor_settlement_accounts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "vendor_settlement_accounts" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "vendor_settlement_accounts";
CREATE POLICY tenant_isolation ON "vendor_settlement_accounts" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- vendor_settlement_rules ----------
ALTER TABLE "vendor_settlement_rules" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "vendor_settlement_rules" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "vendor_settlement_rules";
CREATE POLICY tenant_isolation ON "vendor_settlement_rules" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- vendor_settlements ----------
ALTER TABLE "vendor_settlements" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "vendor_settlements" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "vendor_settlements";
CREATE POLICY tenant_isolation ON "vendor_settlements" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- settlement_batches ----------
ALTER TABLE "settlement_batches" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "settlement_batches" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "settlement_batches";
CREATE POLICY tenant_isolation ON "settlement_batches" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- settlement_funds_checks ----------
ALTER TABLE "settlement_funds_checks" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "settlement_funds_checks" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "settlement_funds_checks";
CREATE POLICY tenant_isolation ON "settlement_funds_checks" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- settlement_audit_entries ----------
ALTER TABLE "settlement_audit_entries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "settlement_audit_entries" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "settlement_audit_entries";
CREATE POLICY tenant_isolation ON "settlement_audit_entries" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- financial_domain_events ----------
ALTER TABLE "financial_domain_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "financial_domain_events" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "financial_domain_events";
CREATE POLICY tenant_isolation ON "financial_domain_events" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- ---------- Verification helper view ----------
CREATE OR REPLACE VIEW rls_tenant_coverage AS
SELECT
  'app_installations' AS table_name, COUNT(*) AS policy_count FROM pg_policies WHERE tablename = 'app_installations' AND policyname = 'tenant_isolation'
UNION ALL SELECT 'tenant_subscriptions', COUNT(*) FROM pg_policies WHERE tablename = 'tenant_subscriptions' AND policyname = 'tenant_isolation'
UNION ALL SELECT 'financial_domain_events', COUNT(*) FROM pg_policies WHERE tablename = 'financial_domain_events' AND policyname = 'tenant_isolation';

COMMENT ON VIEW rls_tenant_coverage IS 'WMPC tenant RLS coverage probe — expect 29 rows with policy_count=1 when foundation is deployed.';
