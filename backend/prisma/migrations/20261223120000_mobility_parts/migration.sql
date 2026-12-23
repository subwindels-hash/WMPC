-- Automotive & Mobility: listing metadata and compatibility for parts and bicycles.
-- Additive only. Money, orders and stock stay in the existing tables.
CREATE TYPE "FitmentKind" AS ENUM ('AUTOMOTIVE', 'MOTORCYCLE', 'BICYCLE');

CREATE TABLE "mobility_listings" (
  "product_id" INTEGER NOT NULL,
  "tenant_id" INTEGER,
  "listing_type" TEXT NOT NULL CHECK ("listing_type" IN ('AUTOMOTIVE_PART','AUTOMOTIVE_ACCESSORY','MOTORCYCLE_PART','BICYCLE','BICYCLE_PART')),
  "shipping_available" BOOLEAN NOT NULL DEFAULT true,
  "delivery_location" TEXT NOT NULL,
  "universal_fit" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "mobility_listings_pkey" PRIMARY KEY ("product_id"),
  CONSTRAINT "mobility_listings_product_fk" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE
);
CREATE INDEX "mobility_listings_tenant_id_idx" ON "mobility_listings"("tenant_id");
CREATE INDEX "mobility_listings_listing_type_idx" ON "mobility_listings"("listing_type");

CREATE TABLE "part_fitments" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "product_id" INTEGER NOT NULL,
  "kind" "FitmentKind" NOT NULL,
  "make" TEXT, "model" TEXT, "year_from" INTEGER, "year_to" INTEGER,
  "engine_type" TEXT, "trim" TEXT, "engine_cc" INTEGER,
  "oem_number" TEXT, "part_number" TEXT,
  "bicycle_type" TEXT, "frame_size" TEXT, "wheel_size" TEXT, "specs" TEXT,
  CONSTRAINT "part_fitments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "part_fitments_product_fk" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE,
  CONSTRAINT "part_fitments_years" CHECK ("year_from" IS NULL OR "year_to" IS NULL OR "year_to" >= "year_from")
);
CREATE INDEX "part_fitments_tenant_id_idx" ON "part_fitments"("tenant_id");
CREATE INDEX "part_fitments_product_id_idx" ON "part_fitments"("product_id");
CREATE INDEX "part_fitments_kind_make_model_idx" ON "part_fitments"("kind", "make", "model");

CREATE TABLE "fitment_catalog" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "kind" "FitmentKind" NOT NULL,
  "make" TEXT NOT NULL,
  "model" TEXT NOT NULL DEFAULT '',
  "year_from" INTEGER, "year_to" INTEGER,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "fitment_catalog_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "fitment_catalog_kind_make_model_key" ON "fitment_catalog"("kind", "make", "model");
CREATE INDEX "fitment_catalog_tenant_id_idx" ON "fitment_catalog"("tenant_id");

ALTER TABLE "mobility_listings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "mobility_listings" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "mobility_listings" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());
GRANT SELECT, INSERT, UPDATE, DELETE ON "mobility_listings" TO wmpc_runtime;

ALTER TABLE "part_fitments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "part_fitments" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "part_fitments" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());
GRANT SELECT, INSERT, UPDATE, DELETE ON "part_fitments" TO wmpc_runtime;

ALTER TABLE "fitment_catalog" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "fitment_catalog" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "fitment_catalog" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());
GRANT SELECT, INSERT, UPDATE, DELETE ON "fitment_catalog" TO wmpc_runtime;
GRANT USAGE, SELECT ON SEQUENCE "part_fitments_id_seq", "fitment_catalog_id_seq" TO wmpc_runtime;

-- Complete vehicles and motorcycles are filed under the platform categories too.
ALTER TABLE "auto_vehicles" ADD COLUMN "category_id" INTEGER;
