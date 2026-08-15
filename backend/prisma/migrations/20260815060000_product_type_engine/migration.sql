-- ============================================================
-- Product Commerce Type Engine (Session 36, Module 1)
-- Type selection engine: product→event/ticket/subscription links,
-- per-product installment configuration, and SuperAdmin
-- availability scope on product type capabilities.
-- Additive columns land in the regenerated baseline for fresh
-- installs; existing databases get them here (idempotent no-ops
-- on fresh installs). Reversible: scripts/product-type-engine-rollback.sql
-- ============================================================

ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "event_id" INTEGER;
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "ticket_type_id" INTEGER;
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "subscription_plan_id" INTEGER;

CREATE INDEX IF NOT EXISTS "products_event_id_idx" ON "products" ("event_id");
CREATE INDEX IF NOT EXISTS "products_ticket_type_id_idx" ON "products" ("ticket_type_id");
CREATE INDEX IF NOT EXISTS "products_subscription_plan_id_idx" ON "products" ("subscription_plan_id");

CREATE TABLE IF NOT EXISTS "installment_configs" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "product_id" INTEGER NOT NULL,
  "deposit_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "installment_count" INTEGER NOT NULL DEFAULT 1,
  "interval_days" INTEGER NOT NULL DEFAULT 30,
  "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "installment_configs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "installment_configs_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "installment_configs_product_id_key" ON "installment_configs" ("product_id");
CREATE INDEX IF NOT EXISTS "installment_configs_tenant_id_idx" ON "installment_configs" ("tenant_id");

ALTER TABLE "product_type_capabilities" ADD COLUMN IF NOT EXISTS "availability_scope" JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE "installment_configs" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "installment_configs" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
