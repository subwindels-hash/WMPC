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

-- 2d) P1 Analytics/BI tables (20260811000003_tenant_rls_analytics_bi)
SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS rls_forced
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN (
    'analytics_events','product_analytics','bi_reports','api_analytics'
  )
ORDER BY c.relname;

-- Expect 4 rows, rls_enabled = true, rls_forced = false.

-- 2e) P1 Affiliate/Commission tables (20260811000004_tenant_rls_affiliate_commission)
SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS rls_forced
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN (
    'affiliate_programs','affiliate_links','affiliate_referrals',
    'affiliate_payouts','commission_rules','commission_records'
  )
ORDER BY c.relname;

-- Expect 6 rows, rls_enabled = true, rls_forced = false.

-- 2f) P1 Subscription/Gift Card/Payments tables (20260811000005_tenant_rls_subscription_giftcard_payments)
SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS rls_forced
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN (
    'subscription_plans','user_subscriptions','subscription_invoices',
    'payment_transactions','gift_card_templates','gift_card_batches',
    'gift_cards','gift_card_lifecycle_events','gift_card_listings',
    'gift_card_distributions','gift_card_redemptions',
    'corporate_gift_card_programs','gift_card_security_checks',
    'ai_gift_card_recommendations','gift_card_analytics',
    'gift_card_providers','external_gift_card_orders',
    'gift_card_merchant_onboardings'
  )
ORDER BY c.relname;

-- Expect 18 rows, rls_enabled = true, rls_forced = false.

-- 2g) P2 Customer Care / AI Workforce tables (20260811000006_tenant_rls_customer_care_ai)
SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS rls_forced
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN (
    'conversation_reports','investigation_cases','support_tickets',
    'ai_agents','ai_agent_tasks','ai_agent_departments','ai_agent_memories',
    'ai_agent_tools','ai_agent_sessions','ai_agent_prompt_versions',
    'ai_agent_permissions','ai_agent_metrics','ai_agent_profiles',
    'customer_care_conversations','escalation_cases','customer_care_analytics',
    'agent_supervision_events'
  )
ORDER BY c.relname;

-- Expect 17 rows, rls_enabled = true, rls_forced = false.

-- 2h) P2 Data Platform / Mesh / Content Intelligence tables (20260811000007_tenant_rls_data_platform_mesh_content)
SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS rls_forced
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN (
    'data_catalogs','data_classifications','data_lineages',
    'knowledge_graph_nodes','knowledge_graph_edges','knowledge_graph_insights',
    'digital_twin_assets','digital_twin_events','digital_twin_metrics',
    'digital_twin_simulations','digital_twin_networks',
    'data_products','data_contracts',
    'enterprise_reports','revenue_forecasts',
    'content_assets','content_tags','content_classifications'
  )
ORDER BY c.relname;

-- Expect 18 rows, rls_enabled = true, rls_forced = false.

-- 2j) P3 Media / Files tables (batch migrations 09–34 cover these — enabled but not FORCE)
SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS rls_forced
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN (
    'product_videos','product_documents','product_360_images',
    'product_3d_models','product_ar_assets','product_ai_assets',
    'theme_assets','assets','asset_assignments','content_assets'
  )
ORDER BY c.relname;

-- Expect 10 rows, rls_enabled = true, rls_forced = false.

-- 2i) P2 Workflow / Search Intelligence / Governance tables (20260811000008_tenant_rls_workflow_search_governance)
SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS rls_forced
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN (
    'workflows','workflow_runs','workflow_versions','workflow_audit_logs',
    'search_history','search_indexes','search_synonyms','search_suggestions','search_analytics',
    'governance_policies','compliance_checklists','policy_versions','policy_approvals',
    'policy_enforcements','governance_bodies','compliance_dashboards','audit_logs'
  )
ORDER BY c.relname;

-- Expect 17 rows, rls_enabled = true, rls_forced = false.

-- 2k) P3 Final unbound tables — Webhooks / Integrations finish
--     (20260811050000_tenant_rls_batch_remaining, repaired 2026-08-12)
SELECT
  c.relname AS table_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS rls_forced
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN (
    'bank_transfer_instructions','external_chargebacks','kill_switches',
    'merchant_settlements','reconciliation_records','routing_decisions',
    'settlement_holds','settlement_schedule_configs','webhook_inbound_events'
  )
ORDER BY c.relname;

-- Expect 9 rows, rls_enabled = true, rls_forced = false.

-- 3) List policies (one per table)
SELECT tablename, policyname, permissive, roles, cmd
FROM pg_policies
WHERE policyname = 'tenant_isolation'
ORDER BY tablename;

-- Expect 648 rows — every tenant-bound table in the platform, landed via
-- additive migrations 20260811000000–20260811000008 (125 distinct tables),
-- numbered batches 09–34 (520 distinct, ~9 overlapping earlier module
-- tables such as escrow_events/media/nigerian-services), and the repaired
-- batch_remaining (9 final tables — subsection 2k). Distinct total:
-- 125 + 520 - 9 overlaps + 9 final = 645 policies.
-- (664 tables total - 19 intentionally platform-global tables with no
-- tenant_id: tenants, roles, permissions, feature/platform config, geo
-- reference data, currencies/FX, KMS/secrets catalogs.)
-- roles = {wmpc_runtime}, cmd = ALL.
--
-- Invariants (must both hold on staging):
--   648 = count(*) FROM pg_policies WHERE policyname = 'tenant_isolation'
--        (645 + marketplace_rfqs + marketplace_rfq_quotes + wishlists)
--   0   = tenant-bound tables (pg_attribute tenant_id) lacking the policy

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
