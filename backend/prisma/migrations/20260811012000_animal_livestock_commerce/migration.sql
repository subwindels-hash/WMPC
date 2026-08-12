-- ============================================================
-- WMPC Animal & Livestock commerce capability
-- Additive: new ANIMAL product type, product statuses and thin
-- animal extension tables. Reuses ONE Product, Cart, Checkout,
-- Payment, Wallet/Ledger, Order, Shipment, Review, CRM, Analytics,
-- Notification, Fraud, Super Admin, Workflow and WhatsApp system.
-- Safe: existing enum labels are added; existing rows are unchanged.
-- ============================================================

ALTER TYPE "ProductType" ADD VALUE IF NOT EXISTS 'ANIMAL';
ALTER TYPE "ProductStatus" ADD VALUE IF NOT EXISTS 'SUSPENDED';
ALTER TYPE "ProductStatus" ADD VALUE IF NOT EXISTS 'SOLD';
ALTER TYPE "ProductStatus" ADD VALUE IF NOT EXISTS 'EXPIRED';

CREATE TABLE IF NOT EXISTS "animal_products" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "product_id" INTEGER NOT NULL,
  "animal_category" TEXT NOT NULL,
  "species" TEXT,
  "breed" TEXT,
  "sex" TEXT,
  "age_value" DECIMAL(10,2),
  "age_unit" TEXT,
  "date_of_birth" TIMESTAMP(3),
  "weight_value" DECIMAL(10,2),
  "weight_unit" TEXT,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "health_info" JSONB,
  "location" JSONB,
  "asking_price" DECIMAL(12,2),
  "pricing_unit" TEXT NOT NULL DEFAULT 'HEAD',
  "availability" TEXT NOT NULL DEFAULT 'AVAILABLE',
  "seller_info" JSONB,
  "fulfillment_options" TEXT[] DEFAULT ARRAY['VENDOR_PICKUP','CUSTOMER_PICKUP']::TEXT[],
  "required_documents" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "permits_certifications" JSONB,
  "terms_conditions" TEXT,
  "animal_id" TEXT,
  "tag_number" TEXT,
  "batch_id" TEXT,
  "farm_id" TEXT,
  "breed_registration" TEXT,
  "certification_number" TEXT,
  "documents_provided" JSONB,
  "document_status" TEXT NOT NULL DEFAULT 'VENDOR_PROVIDED',
  "verification_status" TEXT NOT NULL DEFAULT 'NOT_SUBMITTED',
  "admin_notes" TEXT,
  "metadata" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "animal_products_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "animal_products_product_id_key" ON "animal_products"("product_id");
CREATE INDEX IF NOT EXISTS "animal_products_animal_category_verification_status_idx" ON "animal_products"("animal_category","verification_status");
CREATE INDEX IF NOT EXISTS "animal_products_tenant_id_idx" ON "animal_products"("tenant_id");

CREATE TABLE IF NOT EXISTS "animal_seller_eligibility" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "vendor_id" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'NOT_APPLIED',
  "requested_categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "allowed_categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "restricted_categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "application_data" JSONB,
  "reviewer_id" INTEGER,
  "review_note" TEXT,
  "reviewed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "animal_seller_eligibility_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "animal_seller_eligibility_vendor_id_key" ON "animal_seller_eligibility"("vendor_id");
CREATE INDEX IF NOT EXISTS "animal_seller_eligibility_vendor_id_status_idx" ON "animal_seller_eligibility"("vendor_id","status");
CREATE INDEX IF NOT EXISTS "animal_seller_eligibility_tenant_id_idx" ON "animal_seller_eligibility"("tenant_id");

CREATE TABLE IF NOT EXISTS "animal_policies" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "require_approval" BOOLEAN NOT NULL DEFAULT true,
  "require_documentation" BOOLEAN NOT NULL DEFAULT false,
  "require_seller_verification" BOOLEAN NOT NULL DEFAULT true,
  "allowed_categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "restricted_categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "prohibited_categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "allowed_countries" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "restricted_countries" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "allowed_states" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "restricted_states" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "allowed_cities" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "restricted_cities" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "pickup_only_regions" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "delivery_enabled_regions" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "min_age_months" DECIMAL(10,2),
  "max_age_months" DECIMAL(10,2),
  "min_quantity" INTEGER,
  "max_quantity" INTEGER,
  "transport_rules" JSONB,
  "documentation_requirements" JSONB,
  "fulfillment_methods" TEXT[] DEFAULT ARRAY['VENDOR_PICKUP','CUSTOMER_PICKUP']::TEXT[],
  "updated_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "animal_policies_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "animal_policies_tenant_id_is_active_idx" ON "animal_policies"("tenant_id","is_active");

CREATE TABLE IF NOT EXISTS "animal_policy_audits" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "policy_id" INTEGER,
  "action" TEXT NOT NULL,
  "changed_by" INTEGER,
  "before_data" JSONB,
  "after_data" JSONB,
  "reason" TEXT,
  "ip_address" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "animal_policy_audits_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "animal_policy_audits_policy_id_created_at_idx" ON "animal_policy_audits"("policy_id","created_at");
CREATE INDEX IF NOT EXISTS "animal_policy_audits_tenant_id_idx" ON "animal_policy_audits"("tenant_id");

CREATE TABLE IF NOT EXISTS "animal_fulfillments" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "order_id" INTEGER NOT NULL,
  "method" TEXT NOT NULL DEFAULT 'CUSTOMER_PICKUP',
  "status" TEXT NOT NULL DEFAULT 'ARRANGED',
  "transport_provider" TEXT,
  "pickup_address" TEXT,
  "delivery_address" JSONB,
  "scheduled_at" TIMESTAMP(3),
  "handed_over_at" TIMESTAMP(3),
  "confirmed_at" TIMESTAMP(3),
  "notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "animal_fulfillments_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "animal_fulfillments_order_id_key" ON "animal_fulfillments"("order_id");
CREATE INDEX IF NOT EXISTS "animal_fulfillments_tenant_id_status_idx" ON "animal_fulfillments"("tenant_id","status");

ALTER TABLE "animal_products" DROP CONSTRAINT IF EXISTS "animal_products_product_id_fkey";
ALTER TABLE "animal_products" ADD CONSTRAINT "animal_products_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- RLS for Animal & Livestock tables (ENABLE-not-FORCE consistent with WMPC).
-- Runtime grants follow the existing 20260811000000_tenant_rls_foundation pattern.
GRANT USAGE ON SCHEMA public TO wmpc_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO wmpc_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO wmpc_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO wmpc_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO wmpc_runtime;

ALTER TABLE "animal_products" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "animal_products";
CREATE POLICY tenant_isolation ON "animal_products" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());

ALTER TABLE "animal_seller_eligibility" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "animal_seller_eligibility";
CREATE POLICY tenant_isolation ON "animal_seller_eligibility" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());

ALTER TABLE "animal_policies" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "animal_policies";
CREATE POLICY tenant_isolation ON "animal_policies" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());

ALTER TABLE "animal_policy_audits" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "animal_policy_audits";
CREATE POLICY tenant_isolation ON "animal_policy_audits" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());

ALTER TABLE "animal_fulfillments" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "animal_fulfillments";
CREATE POLICY tenant_isolation ON "animal_fulfillments" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());
ALTER TABLE "animal_fulfillments" DROP CONSTRAINT IF EXISTS "animal_fulfillments_order_id_fkey";
ALTER TABLE "animal_fulfillments" ADD CONSTRAINT "animal_fulfillments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "order_items" DROP CONSTRAINT IF EXISTS "order_items_product_id_fkey";
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
