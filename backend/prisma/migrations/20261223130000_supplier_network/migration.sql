-- Supplier network phase 1: profiles, verification documents and product trade terms.
CREATE TABLE "supplier_profiles" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER NOT NULL,
  "user_id" INTEGER NOT NULL,
  "supplier_type" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING_VERIFICATION',
  "status_reason" TEXT,
  "business_name" TEXT NOT NULL,
  "country" CHAR(2) NOT NULL,
  "registration_number" TEXT NOT NULL,
  "tax_id" TEXT,
  "address" TEXT NOT NULL,
  "website" TEXT,
  "business_email" TEXT NOT NULL,
  "business_phone" TEXT NOT NULL,
  "representative_name" TEXT NOT NULL,
  "representative_title" TEXT,
  "manufacturing_categories" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "product_categories" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "capabilities" TEXT,
  "export_experience" TEXT,
  "shipping_capabilities" TEXT,
  "payment_methods" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "submitted_at" TIMESTAMP(3),
  "verified_at" TIMESTAMP(3),
  "reviewed_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "supplier_profiles_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "supplier_profiles_user_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
  CONSTRAINT "supplier_profiles_status_check" CHECK ("status" IN ('PENDING_VERIFICATION','UNDER_REVIEW','VERIFIED','REJECTED','SUSPENDED','RESTRICTED'))
);
CREATE UNIQUE INDEX "supplier_profiles_user_id_key" ON "supplier_profiles"("user_id");
CREATE UNIQUE INDEX "supplier_profiles_tenant_id_country_registration_number_key" ON "supplier_profiles"("tenant_id","country","registration_number");
CREATE INDEX "supplier_profiles_tenant_id_status_idx" ON "supplier_profiles"("tenant_id","status");
CREATE INDEX "supplier_profiles_country_supplier_type_idx" ON "supplier_profiles"("country","supplier_type");

CREATE TABLE "supplier_documents" (
  "id" UUID NOT NULL,
  "tenant_id" INTEGER NOT NULL,
  "supplier_id" INTEGER NOT NULL,
  "doc_type" TEXT NOT NULL,
  "file_name" TEXT NOT NULL,
  "mime_type" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  "sha256" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "reviewed_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "supplier_documents_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "supplier_documents_supplier_fk" FOREIGN KEY ("supplier_id") REFERENCES "supplier_profiles"("id") ON DELETE CASCADE
);
CREATE INDEX "supplier_documents_supplier_id_idx" ON "supplier_documents"("supplier_id");
CREATE INDEX "supplier_documents_tenant_id_idx" ON "supplier_documents"("tenant_id");

CREATE TABLE "supplier_listings" (
  "product_id" INTEGER NOT NULL,
  "tenant_id" INTEGER NOT NULL,
  "supplier_id" INTEGER NOT NULL,
  "lead_time_days" INTEGER NOT NULL,
  "dispatch_days" INTEGER NOT NULL,
  "hs_code" TEXT,
  "certifications" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "ship_to" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "return_terms" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "supplier_listings_pkey" PRIMARY KEY ("product_id"),
  CONSTRAINT "supplier_listings_product_fk" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE,
  CONSTRAINT "supplier_listings_supplier_fk" FOREIGN KEY ("supplier_id") REFERENCES "supplier_profiles"("id") ON DELETE CASCADE
);
CREATE INDEX "supplier_listings_supplier_id_idx" ON "supplier_listings"("supplier_id");
CREATE INDEX "supplier_listings_tenant_id_idx" ON "supplier_listings"("tenant_id");

ALTER TABLE "supplier_profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "supplier_profiles" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "supplier_profiles" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());
GRANT SELECT, INSERT, UPDATE, DELETE ON "supplier_profiles" TO wmpc_runtime;

ALTER TABLE "supplier_documents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "supplier_documents" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "supplier_documents" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());
GRANT SELECT, INSERT, UPDATE, DELETE ON "supplier_documents" TO wmpc_runtime;

ALTER TABLE "supplier_listings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "supplier_listings" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "supplier_listings" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());
GRANT SELECT, INSERT, UPDATE, DELETE ON "supplier_listings" TO wmpc_runtime;
GRANT USAGE, SELECT ON SEQUENCE "supplier_profiles_id_seq" TO wmpc_runtime;
