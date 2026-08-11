-- ============================================================
-- Tenant RLS Rollback — Subscription / Gift Card / Payments (P1-5)
-- Reverses `20260811000005_tenant_rls_subscription_giftcard_payments`.
-- Drops the tenant_isolation policy and disables RLS on all 18 tables.
-- Does NOT drop the tenant_id column (kept for data safety; drop in a
-- follow-up if fully abandoning isolation).
-- ============================================================

DROP POLICY IF EXISTS tenant_isolation ON "subscription_plans";
ALTER TABLE "subscription_plans" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "user_subscriptions";
ALTER TABLE "user_subscriptions" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "subscription_invoices";
ALTER TABLE "subscription_invoices" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "payment_transactions";
ALTER TABLE "payment_transactions" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "gift_card_templates";
ALTER TABLE "gift_card_templates" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "gift_card_batches";
ALTER TABLE "gift_card_batches" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "gift_cards";
ALTER TABLE "gift_cards" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "gift_card_lifecycle_events";
ALTER TABLE "gift_card_lifecycle_events" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "gift_card_listings";
ALTER TABLE "gift_card_listings" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "gift_card_distributions";
ALTER TABLE "gift_card_distributions" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "gift_card_redemptions";
ALTER TABLE "gift_card_redemptions" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "corporate_gift_card_programs";
ALTER TABLE "corporate_gift_card_programs" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "gift_card_security_checks";
ALTER TABLE "gift_card_security_checks" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "ai_gift_card_recommendations";
ALTER TABLE "ai_gift_card_recommendations" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "gift_card_analytics";
ALTER TABLE "gift_card_analytics" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "gift_card_providers";
ALTER TABLE "gift_card_providers" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "external_gift_card_orders";
ALTER TABLE "external_gift_card_orders" DISABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON "gift_card_merchant_onboardings";
ALTER TABLE "gift_card_merchant_onboardings" DISABLE ROW LEVEL SECURITY;

