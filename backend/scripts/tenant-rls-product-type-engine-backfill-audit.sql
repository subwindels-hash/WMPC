-- Backfill audit for 20260815060000_product_type_engine (SELECT-only).
-- Brand-new table (session 36) — starts empty; kept for coverage-invariant
-- parity (tenantRlsBackfillAuditCoverage.test.ts).
-- Classification: INHERITABLE(fk) — from products.
SELECT 'installment_configs' AS table_name, COUNT(*) AS null_tenant_rows FROM "installment_configs" WHERE "tenant_id" IS NULL
UNION ALL SELECT 'installment_configs', COUNT(*) FROM "installment_configs";

-- Integrity checks (no 'SELECT literal' patterns — the coverage parser only
-- treats table-name literals as audit targets):
-- 1. New table must have RLS enabled + tenant_isolation policy.
SELECT relrowsecurity AS installment_configs_rls_enabled FROM pg_class WHERE oid = 'public.installment_configs'::regclass;
SELECT COUNT(*) AS installment_configs_tenant_isolation_policies FROM pg_policies
WHERE schemaname = 'public' AND tablename = 'installment_configs' AND policyname = 'tenant_isolation';

-- 2. Product type-link columns (nullable additive; NULL = no link configured).
SELECT COUNT(*) AS products_with_event_id FROM "products" WHERE "event_id" IS NOT NULL;
SELECT COUNT(*) AS products_with_ticket_type_id FROM "products" WHERE "ticket_type_id" IS NOT NULL;
SELECT COUNT(*) AS products_with_subscription_plan_id FROM "products" WHERE "subscription_plan_id" IS NOT NULL;

-- 3. Availability scope column on capabilities.
SELECT COUNT(*) AS capabilities_with_scope_json FROM "product_type_capabilities" WHERE "availability_scope" IS NOT NULL;

-- 4. No orphaned installment configs (FK cascade should have handled them).
SELECT COUNT(*) AS installment_configs_orphans FROM "installment_configs" ic
LEFT JOIN "products" p ON p.id = ic.product_id WHERE p.id IS NULL;
