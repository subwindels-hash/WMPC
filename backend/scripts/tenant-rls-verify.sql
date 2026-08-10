-- ============================================================
-- WMPC Operational SQL — Tenant RLS Verification & Rollback
-- Run against staging PostgreSQL after `prisma migrate deploy`
-- ============================================================

-- 1) Verify baseline check still passes (source-level)
--    npm --prefix backend run db:migrate:baseline:check

-- 2) List RLS-enabled tables among the tenant foundation
SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS rls_forced
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN (
    'app_installations','tenant_subscriptions','tenant_usages','tenant_billings',
    'data_catalog_sharings','connector_installations','agent_installations',
    'customer_revenue_profiles','revenue_recovery_cases','payment_promises',
    'revenue_leakage_alerts','revenue_guardian_activities',
    'revenue_collection_forecasts','revenue_aging_snapshots',
    'revenue_guardian_configs','revenue_recommendations',
    'revenue_executive_summaries','payment_intents','provider_accounts',
    'geo_billing_rules','reconciliation_cases','payment_disputes',
    'vendor_settlement_accounts','vendor_settlement_rules','vendor_settlements',
    'settlement_batches','settlement_funds_checks','settlement_audit_entries',
    'financial_domain_events'
  )
ORDER BY c.relname;

-- Expect 29 rows, rls_enabled = true, rls_forced = true.

-- 2b) P0 Core Commerce tables (20260811000001_tenant_rls_core_commerce)
SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS rls_forced
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN (
    'users','vendor_profiles','products','orders','order_items',
    'wallets','wallet_ledger','escrow_ledger','digital_assets','product_media'
  )
ORDER BY c.relname;

-- Expect 10 rows, rls_enabled = true, rls_forced = false.
-- (FORCE is deferred until the owning services adopt withTenantContext —
--  ENABLE RLS already isolates wmpc_runtime tenant transactions while the
--  owner/base client keeps working so existing functionality is not broken.)

-- 2c) P0 Communication & File tables (20260811000002_tenant_rls_communication)
SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS rls_forced
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN (
    'conversations','conversation_participants','chat_messages',
    'chat_attachments','notifications','notification_inboxes'
  )
ORDER BY c.relname;

-- Expect 6 rows, rls_enabled = true, rls_forced = false.

-- 3) List policies (one per table)
SELECT tablename, policyname, permissive, roles, cmd
FROM pg_policies
WHERE policyname = 'tenant_isolation'
ORDER BY tablename;

-- Expect 45 rows (29 foundation + 10 core commerce + 6 communication), roles = {wmpc_runtime}, cmd = ALL.

-- 4) Helper function presence
SELECT proname FROM pg_proc WHERE proname IN ('app_current_tenant_id','app_is_super_admin');

-- Expect 2 rows.

-- 5) Two-tenant negative test template (run with wmpc_runtime)
--    Requires two real tenant ids (replace 1 and 2).

-- As tenant 1 — should see only tenant 1 rows
-- BEGIN;
-- SET LOCAL ROLE "wmpc_runtime";
-- SET LOCAL "app.tenant_id" = '1';
-- SELECT count(*) FROM payment_intents; -- expect only tenant 1
-- RESET ROLE;
-- ROLLBACK;

-- As tenant 2 — should see zero rows from tenant 1
-- BEGIN;
-- SET LOCAL ROLE "wmpc_runtime";
-- SET LOCAL "app.tenant_id" = '2';
-- SELECT * FROM payment_intents WHERE tenant_id = 1; -- expect 0 rows
-- RESET ROLE;
-- ROLLBACK;

-- As super-admin — should see all
-- BEGIN;
-- SET LOCAL ROLE "wmpc_runtime";
-- SET LOCAL "app.platform_role" = 'SUPER_ADMIN';
-- SELECT count(*) FROM payment_intents; -- expect all rows
-- RESET ROLE;
-- ROLLBACK;

-- Cross-tenant insert must be blocked by WITH CHECK
-- BEGIN;
-- SET LOCAL ROLE "wmpc_runtime";
-- SET LOCAL "app.tenant_id" = '1';
-- INSERT INTO payment_intents (intent_key, tenant_id, amount) VALUES ('WMPC-TENANT-TEST', 2, 100); -- expect error
-- ROLLBACK;

-- ============================================================
-- Rollback (emergency — disables RLS, keeps data)
-- ============================================================
-- SELECT format('ALTER TABLE %I DISABLE ROW LEVEL SECURITY; DROP POLICY IF EXISTS tenant_isolation ON %I;', tablename, tablename)
-- FROM pg_policies WHERE policyname = 'tenant_isolation';
-- Then execute the generated statements, plus:
-- DROP FUNCTION IF EXISTS app_current_tenant_id();
-- DROP FUNCTION IF EXISTS app_is_super_admin();
-- ============================================================
