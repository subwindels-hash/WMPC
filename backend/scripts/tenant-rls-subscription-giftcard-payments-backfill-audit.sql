-- ============================================================
-- Tenant RLS Backfill Audit — Subscription / Gift Card / Payments (P1-5)
-- Run BEFORE applying `20260811000005_tenant_rls_subscription_giftcard_payments`.
-- Purpose: enumerate rows whose tenant_id is NULL so operators can classify
-- them (default tenant / manual queue / orphan holding tenant) prior to RLS
-- enforcement. All 18 tables have additive nullable tenant_id columns;
-- legacy rows will have NULL tenant_id.
-- ============================================================

-- Per-table NULL counts
SELECT 'subscription_plans' AS table_name, COUNT(*) AS null_tenant_rows FROM "subscription_plans" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'user_subscriptions' AS table_name, COUNT(*) AS null_tenant_rows FROM "user_subscriptions" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'subscription_invoices' AS table_name, COUNT(*) AS null_tenant_rows FROM "subscription_invoices" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'payment_transactions' AS table_name, COUNT(*) AS null_tenant_rows FROM "payment_transactions" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'gift_card_templates' AS table_name, COUNT(*) AS null_tenant_rows FROM "gift_card_templates" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'gift_card_batches' AS table_name, COUNT(*) AS null_tenant_rows FROM "gift_card_batches" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'gift_cards' AS table_name, COUNT(*) AS null_tenant_rows FROM "gift_cards" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'gift_card_lifecycle_events' AS table_name, COUNT(*) AS null_tenant_rows FROM "gift_card_lifecycle_events" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'gift_card_listings' AS table_name, COUNT(*) AS null_tenant_rows FROM "gift_card_listings" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'gift_card_distributions' AS table_name, COUNT(*) AS null_tenant_rows FROM "gift_card_distributions" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'gift_card_redemptions' AS table_name, COUNT(*) AS null_tenant_rows FROM "gift_card_redemptions" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'corporate_gift_card_programs' AS table_name, COUNT(*) AS null_tenant_rows FROM "corporate_gift_card_programs" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'gift_card_security_checks' AS table_name, COUNT(*) AS null_tenant_rows FROM "gift_card_security_checks" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'ai_gift_card_recommendations' AS table_name, COUNT(*) AS null_tenant_rows FROM "ai_gift_card_recommendations" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'gift_card_analytics' AS table_name, COUNT(*) AS null_tenant_rows FROM "gift_card_analytics" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'gift_card_providers' AS table_name, COUNT(*) AS null_tenant_rows FROM "gift_card_providers" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'external_gift_card_orders' AS table_name, COUNT(*) AS null_tenant_rows FROM "external_gift_card_orders" WHERE "tenant_id" IS NULL
UNION ALL
SELECT 'gift_card_merchant_onboardings' AS table_name, COUNT(*) AS null_tenant_rows FROM "gift_card_merchant_onboardings" WHERE "tenant_id" IS;

-- Inheritance probes (recommended backfill joins):
--   subscription_plans         — platform-catalog defaults → default tenant per product decision
--   user_subscriptions         → users.tenant_id via user_id
--   subscription_invoices      → user_subscriptions.tenant_id via user_subscription_id
--   payment_transactions       → users.tenant_id via user_id (or orders.tenant_id via order_id)
--   gift_card_templates        — platform catalog → default tenant
--   gift_card_batches          → created_by user join for tenant, else default
--   gift_cards                 → gift_card_batches.tenant_id via batch_id (or template)
--   gift_card_lifecycle_events → gift_cards.tenant_id via card_id
--   gift_card_listings         → seller_id user join
--   gift_card_distributions    → gift_cards.tenant_id via card_id
--   gift_card_redemptions      → gift_cards.tenant_id via card_id (or users via user_id)
--   corporate_gift_card_programs → org-scoped; default tenant per product decision
--   gift_card_security_checks  → gift_cards.tenant_id via card_id
--   ai_gift_card_recommendations → users.tenant_id via user_id
--   gift_card_analytics        — period-rollup; assign to platform default tenant
--   gift_card_providers        — platform-catalog defaults → default tenant
--   external_gift_card_orders  → gift_card_providers.tenant_id via provider_id
--   gift_card_merchant_onboardings → approved_by user join or default tenant
--
-- Operators should confirm the classification strategy (default tenant vs manual vs
-- orphan holding tenant) before running the bulk updates.
