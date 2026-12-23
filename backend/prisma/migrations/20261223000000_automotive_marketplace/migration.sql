-- WMPC Automotive Marketplace (additive only)

CREATE TYPE "AutoSellerType" AS ENUM ('INDIVIDUAL', 'DEALERSHIP');
CREATE TYPE "AutoVerificationStatus" AS ENUM ('PENDING', 'VERIFIED', 'REJECTED', 'REVOKED');
CREATE TYPE "AutoListingStatus" AS ENUM ('DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'SUSPENDED', 'ARCHIVED');
CREATE TYPE "AutoAvailability" AS ENUM ('AVAILABLE', 'RESERVED', 'SOLD');
CREATE TYPE "AutoOrderStatus" AS ENUM ('RESERVED', 'PAID', 'HANDOVER', 'BUYER_CONFIRMED', 'DISPUTED', 'COMPLETED', 'CANCELLED', 'EXPIRED', 'REFUNDED');
CREATE TYPE "AutoInquiryType" AS ENUM ('QUESTION', 'MESSAGE', 'INSPECTION');
CREATE TYPE "AutoInquiryStatus" AS ENUM ('OPEN', 'ANSWERED', 'SCHEDULED', 'COMPLETED', 'CANCELLED');

CREATE TABLE "auto_configs" (
  "id" SERIAL NOT NULL PRIMARY KEY,
  "tenant_id" INTEGER NOT NULL,
  "marketplace_enabled" BOOLEAN NOT NULL DEFAULT true,
  "inspections_enabled" BOOLEAN NOT NULL DEFAULT true,
  "financing_enabled" BOOLEAN NOT NULL DEFAULT false,
  "auctions_enabled" BOOLEAN NOT NULL DEFAULT true,
  "commission_bps" INTEGER NOT NULL DEFAULT 250,
  "listing_fee" DECIMAL(12,2) NOT NULL DEFAULT '0.00',
  "deposit_bps" INTEGER NOT NULL DEFAULT 1000,
  "reservation_hours" INTEGER NOT NULL DEFAULT 48,
  "updated_by" INTEGER,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "auto_configs_tenant_id_key" ON "auto_configs" ("tenant_id");

CREATE TABLE "auto_sellers" (
  "id" SERIAL NOT NULL PRIMARY KEY,
  "tenant_id" INTEGER NOT NULL,
  "user_id" INTEGER NOT NULL,
  "seller_type" "AutoSellerType" NOT NULL,
  "display_name" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "country" CHAR(2) NOT NULL,
  "state" TEXT,
  "city" TEXT NOT NULL,
  "address" TEXT,
  "registration_number" TEXT,
  "about" TEXT,
  "status" "AutoVerificationStatus" NOT NULL DEFAULT 'PENDING',
  "review_note" TEXT,
  "reviewed_by" INTEGER,
  "reviewed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "auto_sellers_user_id_key" ON "auto_sellers" ("user_id");
CREATE INDEX "auto_sellers_tenant_id_status_idx" ON "auto_sellers" ("tenant_id", "status");

CREATE TABLE "auto_vehicles" (
  "id" SERIAL NOT NULL PRIMARY KEY,
  "tenant_id" INTEGER NOT NULL,
  "seller_id" INTEGER NOT NULL,
  "slug" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "make" TEXT NOT NULL,
  "model" TEXT NOT NULL,
  "trim" TEXT,
  "year" INTEGER NOT NULL,
  "price" DECIMAL(14,2) NOT NULL,
  "currency" CHAR(3) NOT NULL DEFAULT 'NGN',
  "condition" TEXT NOT NULL,
  "body_type" TEXT NOT NULL,
  "transmission" TEXT NOT NULL,
  "fuel_type" TEXT NOT NULL,
  "mileage_km" INTEGER NOT NULL,
  "color" TEXT NOT NULL,
  "interior_color" TEXT,
  "engine_size" TEXT,
  "doors" INTEGER,
  "seats" INTEGER,
  "drivetrain" TEXT,
  "vin" TEXT,
  "customs_status" TEXT,
  "registration_status" TEXT,
  "accident_history" TEXT,
  "service_history" TEXT,
  "warranty" TEXT,
  "financing_info" TEXT,
  "delivery_options" TEXT,
  "international_shipping" BOOLEAN NOT NULL DEFAULT false,
  "import_notes" TEXT,
  "description" TEXT NOT NULL,
  "images" JSONB NOT NULL,
  "country" CHAR(2) NOT NULL,
  "state" TEXT,
  "city" TEXT NOT NULL,
  "status" "AutoListingStatus" NOT NULL DEFAULT 'DRAFT',
  "availability" "AutoAvailability" NOT NULL DEFAULT 'AVAILABLE',
  "featured" BOOLEAN NOT NULL DEFAULT false,
  "listing_fee_paid" BOOLEAN NOT NULL DEFAULT false,
  "review_note" TEXT,
  "reviewed_by" INTEGER,
  "view_count" INTEGER NOT NULL DEFAULT 0,
  "is_demo" BOOLEAN NOT NULL DEFAULT false,
  "published_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "auto_vehicles_slug_key" ON "auto_vehicles" ("slug");
CREATE INDEX "auto_vehicles_tenant_id_status_availability_idx" ON "auto_vehicles" ("tenant_id", "status", "availability");
CREATE INDEX "auto_vehicles_tenant_id_make_model_idx" ON "auto_vehicles" ("tenant_id", "make", "model");
CREATE INDEX "auto_vehicles_seller_id_idx" ON "auto_vehicles" ("seller_id");

CREATE TABLE "auto_orders" (
  "id" SERIAL NOT NULL PRIMARY KEY,
  "tenant_id" INTEGER NOT NULL,
  "vehicle_id" INTEGER NOT NULL,
  "buyer_id" INTEGER NOT NULL,
  "seller_user_id" INTEGER NOT NULL,
  "status" "AutoOrderStatus" NOT NULL,
  "price" DECIMAL(12,2) NOT NULL,
  "deposit_amount" DECIMAL(12,2) NOT NULL,
  "amount_held" DECIMAL(12,2) NOT NULL,
  "commission_bps" INTEGER NOT NULL,
  "commission" DECIMAL(12,2) NOT NULL DEFAULT '0.00',
  "idempotency_key" TEXT NOT NULL,
  "expires_at" TIMESTAMP(3),
  "handover_note" TEXT,
  "dispute_reason" TEXT,
  "resolution_note" TEXT,
  "settled_by" INTEGER,
  "completed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "auto_orders_buyer_id_idempotency_key_key" ON "auto_orders" ("buyer_id", "idempotency_key");
CREATE INDEX "auto_orders_tenant_id_status_idx" ON "auto_orders" ("tenant_id", "status");
CREATE INDEX "auto_orders_vehicle_id_idx" ON "auto_orders" ("vehicle_id");
CREATE INDEX "auto_orders_seller_user_id_idx" ON "auto_orders" ("seller_user_id");

CREATE TABLE "auto_inquiries" (
  "id" SERIAL NOT NULL PRIMARY KEY,
  "tenant_id" INTEGER NOT NULL,
  "vehicle_id" INTEGER NOT NULL,
  "user_id" INTEGER NOT NULL,
  "type" "AutoInquiryType" NOT NULL,
  "message" TEXT NOT NULL,
  "preferred_at" TIMESTAMP(3),
  "response" TEXT,
  "status" "AutoInquiryStatus" NOT NULL DEFAULT 'OPEN',
  "responded_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "auto_inquiries_tenant_id_vehicle_id_idx" ON "auto_inquiries" ("tenant_id", "vehicle_id");
CREATE INDEX "auto_inquiries_user_id_idx" ON "auto_inquiries" ("user_id");

CREATE TABLE "auto_reports" (
  "id" SERIAL NOT NULL PRIMARY KEY,
  "tenant_id" INTEGER NOT NULL,
  "vehicle_id" INTEGER NOT NULL,
  "user_id" INTEGER NOT NULL,
  "reason" TEXT NOT NULL,
  "resolved" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "auto_reports_vehicle_id_user_id_key" ON "auto_reports" ("vehicle_id", "user_id");
CREATE INDEX "auto_reports_tenant_id_resolved_idx" ON "auto_reports" ("tenant_id", "resolved");

CREATE TABLE "auto_reviews" (
  "id" SERIAL NOT NULL PRIMARY KEY,
  "tenant_id" INTEGER NOT NULL,
  "order_id" INTEGER NOT NULL,
  "seller_user_id" INTEGER NOT NULL,
  "buyer_id" INTEGER NOT NULL,
  "rating" INTEGER NOT NULL,
  "comment" TEXT,
  "hidden" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "auto_reviews_order_id_key" ON "auto_reviews" ("order_id");
CREATE INDEX "auto_reviews_tenant_id_seller_user_id_idx" ON "auto_reviews" ("tenant_id", "seller_user_id");

CREATE TABLE "auto_documents" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "tenant_id" INTEGER NOT NULL,
  "seller_id" INTEGER NOT NULL,
  "vehicle_id" INTEGER,
  "doc_type" TEXT NOT NULL,
  "file_name" TEXT NOT NULL,
  "mime_type" TEXT NOT NULL,
  "size" INTEGER NOT NULL,
  "sha256" CHAR(64) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "reviewed_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "auto_documents_tenant_id_seller_id_idx" ON "auto_documents" ("tenant_id", "seller_id");
CREATE INDEX "auto_documents_vehicle_id_idx" ON "auto_documents" ("vehicle_id");

CREATE TABLE "auto_events" (
  "id" SERIAL NOT NULL PRIMARY KEY,
  "tenant_id" INTEGER NOT NULL,
  "entity_type" TEXT NOT NULL,
  "entity_id" INTEGER NOT NULL,
  "action" TEXT NOT NULL,
  "actor_id" INTEGER,
  "metadata" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "auto_events_tenant_id_entity_type_entity_id_idx" ON "auto_events" ("tenant_id", "entity_type", "entity_id");

ALTER TABLE "auto_vehicles" ADD CONSTRAINT "auto_vehicles_seller_id_fkey" FOREIGN KEY ("seller_id") REFERENCES "auto_sellers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "auto_orders" ADD CONSTRAINT "auto_orders_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "auto_vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "auto_inquiries" ADD CONSTRAINT "auto_inquiries_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "auto_vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "auto_reviews" ADD CONSTRAINT "auto_reviews_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "auto_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- At most ONE live order per vehicle: the database-level guard against double reservation.
CREATE UNIQUE INDEX "auto_orders_one_live_per_vehicle" ON "auto_orders" ("vehicle_id")
  WHERE "status" IN ('RESERVED','PAID','HANDOVER','BUYER_CONFIRMED','DISPUTED');
ALTER TABLE "auto_orders" ADD CONSTRAINT "auto_orders_amounts_check"
  CHECK ("price" > 0 AND "amount_held" >= 0 AND "amount_held" <= "price" AND "commission" >= 0 AND "commission" <= "price");
ALTER TABLE "auto_vehicles" ADD CONSTRAINT "auto_vehicles_price_check" CHECK ("price" > 0 AND "mileage_km" >= 0);
ALTER TABLE "auto_reviews" ADD CONSTRAINT "auto_reviews_rating_check" CHECK ("rating" BETWEEN 1 AND 5);

-- Append-only automotive audit trail.
CREATE FUNCTION auto_events_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'auto_events is append-only';
END $$;
CREATE TRIGGER auto_events_no_change BEFORE UPDATE OR DELETE ON "auto_events"
  FOR EACH ROW EXECUTE FUNCTION auto_events_immutable();

ALTER TABLE "auto_configs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "auto_configs" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "auto_configs" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());
GRANT SELECT, INSERT, UPDATE, DELETE ON "auto_configs" TO wmpc_runtime;
GRANT USAGE, SELECT ON SEQUENCE "auto_configs_id_seq" TO wmpc_runtime;

ALTER TABLE "auto_sellers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "auto_sellers" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "auto_sellers" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());
GRANT SELECT, INSERT, UPDATE, DELETE ON "auto_sellers" TO wmpc_runtime;
GRANT USAGE, SELECT ON SEQUENCE "auto_sellers_id_seq" TO wmpc_runtime;

ALTER TABLE "auto_vehicles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "auto_vehicles" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "auto_vehicles" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());
GRANT SELECT, INSERT, UPDATE, DELETE ON "auto_vehicles" TO wmpc_runtime;
GRANT USAGE, SELECT ON SEQUENCE "auto_vehicles_id_seq" TO wmpc_runtime;

ALTER TABLE "auto_orders" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "auto_orders" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "auto_orders" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());
GRANT SELECT, INSERT, UPDATE, DELETE ON "auto_orders" TO wmpc_runtime;
GRANT USAGE, SELECT ON SEQUENCE "auto_orders_id_seq" TO wmpc_runtime;

ALTER TABLE "auto_inquiries" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "auto_inquiries" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "auto_inquiries" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());
GRANT SELECT, INSERT, UPDATE, DELETE ON "auto_inquiries" TO wmpc_runtime;
GRANT USAGE, SELECT ON SEQUENCE "auto_inquiries_id_seq" TO wmpc_runtime;

ALTER TABLE "auto_reports" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "auto_reports" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "auto_reports" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());
GRANT SELECT, INSERT, UPDATE, DELETE ON "auto_reports" TO wmpc_runtime;
GRANT USAGE, SELECT ON SEQUENCE "auto_reports_id_seq" TO wmpc_runtime;

ALTER TABLE "auto_reviews" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "auto_reviews" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "auto_reviews" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());
GRANT SELECT, INSERT, UPDATE, DELETE ON "auto_reviews" TO wmpc_runtime;
GRANT USAGE, SELECT ON SEQUENCE "auto_reviews_id_seq" TO wmpc_runtime;

ALTER TABLE "auto_documents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "auto_documents" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "auto_documents" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());
GRANT SELECT, INSERT, UPDATE, DELETE ON "auto_documents" TO wmpc_runtime;

ALTER TABLE "auto_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "auto_events" FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "auto_events" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());
GRANT SELECT, INSERT, UPDATE, DELETE ON "auto_events" TO wmpc_runtime;
GRANT USAGE, SELECT ON SEQUENCE "auto_events_id_seq" TO wmpc_runtime;

REVOKE UPDATE, DELETE ON "auto_events" FROM wmpc_runtime;
