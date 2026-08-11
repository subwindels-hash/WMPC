-- ============================================================
-- WMPC Additive Migration — Tenant RLS: Subscription / Gift Card / Payments (P1-5)
-- Session: P1 Platform Isolation Parity · Subscription / Gift Card / Payments Binding
--
-- Follows: baseline regeneration (tenant_id columns added to the
-- Prisma schema and regenerated into 000000000000_baseline — 5,468 cols)
-- THEN this additive migration applies RLS infrastructure to the 18
-- subscription / gift-card / payments tables WITHOUT further baseline change.
--
-- Tables covered (18): subscription_plans, user_subscriptions,
--   subscription_invoices, payment_transactions, gift_card_templates,
--   gift_card_batches, gift_cards, gift_card_lifecycle_events,
--   gift_card_listings, gift_card_distributions, gift_card_redemptions,
--   corporate_gift_card_programs, gift_card_security_checks,
--   ai_gift_card_recommendations, gift_card_analytics, gift_card_providers,
--   external_gift_card_orders, gift_card_merchant_onboardings.
--
-- Depends on helpers app_current_tenant_id() / app_is_super_admin()
-- and role wmpc_runtime created by 20260811000000_tenant_rls_foundation.
--
-- Pattern (identical to prior P0/P1 modules):
--   ENABLE RLS (not FORCE) so the base owner Prisma client keeps working
--   while wmpc_runtime tenant transactions are isolated. FORCE +
--   withTenantContext adoption is the documented final hardening step.
-- ============================================================

GRANT USAGE ON SCHEMA public TO wmpc_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO wmpc_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO wmpc_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO wmpc_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO wmpc_runtime;

-- ---------- subscription_plans ----------
ALTER TABLE "subscription_plans" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "subscription_plans";
CREATE POLICY tenant_isolation ON "subscription_plans" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
-- ---------- user_subscriptions ----------
ALTER TABLE "user_subscriptions" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "user_subscriptions";
CREATE POLICY tenant_isolation ON "user_subscriptions" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
-- ---------- subscription_invoices ----------
ALTER TABLE "subscription_invoices" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "subscription_invoices";
CREATE POLICY tenant_isolation ON "subscription_invoices" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
-- ---------- payment_transactions ----------
ALTER TABLE "payment_transactions" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "payment_transactions";
CREATE POLICY tenant_isolation ON "payment_transactions" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
-- ---------- gift_card_templates ----------
ALTER TABLE "gift_card_templates" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "gift_card_templates";
CREATE POLICY tenant_isolation ON "gift_card_templates" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
-- ---------- gift_card_batches ----------
ALTER TABLE "gift_card_batches" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "gift_card_batches";
CREATE POLICY tenant_isolation ON "gift_card_batches" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
-- ---------- gift_cards ----------
ALTER TABLE "gift_cards" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "gift_cards";
CREATE POLICY tenant_isolation ON "gift_cards" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
-- ---------- gift_card_lifecycle_events ----------
ALTER TABLE "gift_card_lifecycle_events" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "gift_card_lifecycle_events";
CREATE POLICY tenant_isolation ON "gift_card_lifecycle_events" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
-- ---------- gift_card_listings ----------
ALTER TABLE "gift_card_listings" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "gift_card_listings";
CREATE POLICY tenant_isolation ON "gift_card_listings" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
-- ---------- gift_card_distributions ----------
ALTER TABLE "gift_card_distributions" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "gift_card_distributions";
CREATE POLICY tenant_isolation ON "gift_card_distributions" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
-- ---------- gift_card_redemptions ----------
ALTER TABLE "gift_card_redemptions" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "gift_card_redemptions";
CREATE POLICY tenant_isolation ON "gift_card_redemptions" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
-- ---------- corporate_gift_card_programs ----------
ALTER TABLE "corporate_gift_card_programs" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "corporate_gift_card_programs";
CREATE POLICY tenant_isolation ON "corporate_gift_card_programs" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
-- ---------- gift_card_security_checks ----------
ALTER TABLE "gift_card_security_checks" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "gift_card_security_checks";
CREATE POLICY tenant_isolation ON "gift_card_security_checks" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
-- ---------- ai_gift_card_recommendations ----------
ALTER TABLE "ai_gift_card_recommendations" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "ai_gift_card_recommendations";
CREATE POLICY tenant_isolation ON "ai_gift_card_recommendations" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
-- ---------- gift_card_analytics ----------
ALTER TABLE "gift_card_analytics" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "gift_card_analytics";
CREATE POLICY tenant_isolation ON "gift_card_analytics" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
-- ---------- gift_card_providers ----------
ALTER TABLE "gift_card_providers" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "gift_card_providers";
CREATE POLICY tenant_isolation ON "gift_card_providers" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
-- ---------- external_gift_card_orders ----------
ALTER TABLE "external_gift_card_orders" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "external_gift_card_orders";
CREATE POLICY tenant_isolation ON "external_gift_card_orders" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
-- ---------- gift_card_merchant_onboardings ----------
ALTER TABLE "gift_card_merchant_onboardings" ENABLE ROW LEVEL SECURITY;
-- FORCE ROW LEVEL SECURITY deferred (base Prisma client owner role).
DROP POLICY IF EXISTS tenant_isolation ON "gift_card_merchant_onboardings";
CREATE POLICY tenant_isolation ON "gift_card_merchant_onboardings" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
