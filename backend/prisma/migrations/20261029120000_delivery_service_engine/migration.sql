-- ============================================================
-- WMPC Delivery Service engine (2026-10-29)
--
-- Adds the delivery domain: providers, coverage zones, pricing rules,
-- platform delivery policy, customer addresses, quotes, fulfilment groups,
-- shipment items, tracking events, courier assignments, exceptions, proof of
-- delivery, pickup locations, return shipments, provider billing, webhook
-- events, delivery audit trail and warehouse-fulfilment enrolment.
--
-- Additive and idempotent (CREATE TABLE IF NOT EXISTS / ADD COLUMN IF NOT
-- EXISTS), so it is a no-op on a database built from the regenerated baseline
-- and a real change on an existing staging database.
--
-- What this migration deliberately does NOT do:
--   * no provider row, credential, zone, rate, pickup point or policy row is
--     seeded — the platform has NO delivery option until an operator
--     configures verified data;
--   * no existing order/shipment row is rewritten. `shipments.order_id`
--     loses its UNIQUE constraint so one order can hold one shipment per
--     fulfilment group; existing rows remain valid.
-- ============================================================

-- ---------- 1. ShipmentStatus: normalized fulfilment statuses ----------
ALTER TYPE "ShipmentStatus" ADD VALUE IF NOT EXISTS 'AWAITING_VENDOR_ACCEPTANCE';
ALTER TYPE "ShipmentStatus" ADD VALUE IF NOT EXISTS 'PREPARING';
ALTER TYPE "ShipmentStatus" ADD VALUE IF NOT EXISTS 'READY_FOR_DISPATCH';
ALTER TYPE "ShipmentStatus" ADD VALUE IF NOT EXISTS 'AWAITING_COURIER_PICKUP';
ALTER TYPE "ShipmentStatus" ADD VALUE IF NOT EXISTS 'AT_SORTING_FACILITY';
ALTER TYPE "ShipmentStatus" ADD VALUE IF NOT EXISTS 'READY_FOR_PICKUP';
ALTER TYPE "ShipmentStatus" ADD VALUE IF NOT EXISTS 'COLLECTED';
ALTER TYPE "ShipmentStatus" ADD VALUE IF NOT EXISTS 'DELIVERY_ATTEMPT_FAILED';
ALTER TYPE "ShipmentStatus" ADD VALUE IF NOT EXISTS 'DELIVERY_EXCEPTION';
ALTER TYPE "ShipmentStatus" ADD VALUE IF NOT EXISTS 'RETURNING_TO_SENDER';
ALTER TYPE "ShipmentStatus" ADD VALUE IF NOT EXISTS 'RETURNED_TO_VENDOR';

-- ---------- 2. Delivery enums ----------
DO $$ BEGIN
  CREATE TYPE "DeliveryProviderKind" AS ENUM ('MANUAL','IN_HOUSE','AGGREGATOR','COURIER','INTERNATIONAL');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "DeliveryMethodType" AS ENUM ('HOME_DELIVERY','PICKUP_POINT','VENDOR_PICKUP','WAREHOUSE_FULFILMENT');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "DeliveryServiceLevel" AS ENUM ('ECONOMY','STANDARD','EXPRESS','SAME_DAY');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "DeliveryParcelSize" AS ENUM ('SMALL','MEDIUM','LARGE','OVERSIZE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "DeliveryPricingBasis" AS ENUM ('FLAT','ZONE','DISTANCE','WEIGHT_SLAB','DIMENSION_SLAB','PROVIDER_QUOTE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "DeliveryQuoteSource" AS ENUM ('PROVIDER_QUOTE','PRICING_RULE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "DeliveryQuoteStatus" AS ENUM ('DRAFT','QUOTED','SELECTED','CONSUMED','EXPIRED','FAILED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "FulfilmentGroupStatus" AS ENUM ('PENDING_ACCEPTANCE','ACCEPTED','PREPARING','READY_FOR_DISPATCH','AWAITING_COURIER_PICKUP','DISPATCHED','DELIVERED','CANCELLED','RETURNED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "DeliveryPickupStatus" AS ENUM ('UNVERIFIED','VERIFIED','SUSPENDED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "ProofOfDeliveryMethod" AS ENUM ('COURIER_EVENT','OTP','SIGNATURE','PHOTO','PICKUP_CODE','STAFF_CONFIRMATION');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "DeliveryExceptionType" AS ENUM ('CUSTOMER_UNREACHABLE','ADDRESS_INVALID','CUSTOMER_REFUSED','COD_UNAVAILABLE','DAMAGED','LOST','WEIGHT_DISCREPANCY','PROVIDER_OUTAGE','WEATHER','OTHER');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "DeliveryExceptionStatus" AS ENUM ('OPEN','INVESTIGATING','RESOLVED','REDELIVERY_SCHEDULED','RETURNED_TO_VENDOR','CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "ReturnShipmentStatus" AS ENUM ('REQUESTED','APPROVED','REJECTED','PICKUP_SCHEDULED','IN_TRANSIT','RECEIVED','INSPECTED','COMPLETED','CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "ProviderBillingStatus" AS ENUM ('DRAFT','ISSUED','MATCHED','DISPUTED','SETTLED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "DeliveryWebhookStatus" AS ENUM ('RECEIVED','PROCESSED','DUPLICATE','IGNORED','REJECTED','FAILED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- `IGNORED` was added after the enum first shipped (a valid callback that
-- cannot be matched to a shipment must be stored, not silently dropped).
ALTER TYPE "DeliveryWebhookStatus" ADD VALUE IF NOT EXISTS 'IGNORED';

DO $$ BEGIN
  CREATE TYPE "DeliveryEventSource" AS ENUM ('SYSTEM','VENDOR','COURIER','PROVIDER_WEBHOOK','PROVIDER_POLL','ADMIN','CUSTOMER','PICKUP_STAFF');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------- 3. shipments: allow multiple shipments per order ----------
ALTER TABLE "shipments" DROP CONSTRAINT IF EXISTS "shipments_order_id_key";

ALTER TABLE "shipments"
  ADD COLUMN IF NOT EXISTS "fulfilment_group_id" INTEGER,
  ADD COLUMN IF NOT EXISTS "provider_id" INTEGER,
  ADD COLUMN IF NOT EXISTS "provider_code" TEXT,
  ADD COLUMN IF NOT EXISTS "provider_shipment_ref" TEXT,
  ADD COLUMN IF NOT EXISTS "provider_tracking_ref" TEXT,
  ADD COLUMN IF NOT EXISTS "tracking_url" TEXT,
  ADD COLUMN IF NOT EXISTS "delivery_method" "DeliveryMethodType",
  ADD COLUMN IF NOT EXISTS "service_level" "DeliveryServiceLevel",
  ADD COLUMN IF NOT EXISTS "parcel_size" "DeliveryParcelSize",
  ADD COLUMN IF NOT EXISTS "weight_grams" INTEGER,
  ADD COLUMN IF NOT EXISTS "length_cm" NUMERIC(8,2),
  ADD COLUMN IF NOT EXISTS "width_cm" NUMERIC(8,2),
  ADD COLUMN IF NOT EXISTS "height_cm" NUMERIC(8,2),
  ADD COLUMN IF NOT EXISTS "declared_value" NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS "cod_amount" NUMERIC(12,2) DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS "quoted_cost" NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS "provider_cost" NUMERIC(12,2),
  ADD COLUMN IF NOT EXISTS "customer_charge" NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  ADD COLUMN IF NOT EXISTS "delivery_quote_id" INTEGER,
  ADD COLUMN IF NOT EXISTS "quote_source" "DeliveryQuoteSource",
  ADD COLUMN IF NOT EXISTS "estimated_delivery_from" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "estimated_delivery_to" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "eta_is_estimate" BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS "pickup_location_id" INTEGER,
  ADD COLUMN IF NOT EXISTS "pickup_ready_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "pickup_deadline_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "collected_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "attempted_deliveries" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "last_provider_status" TEXT,
  ADD COLUMN IF NOT EXISTS "last_provider_sync_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "confirmation_method" "ProofOfDeliveryMethod",
  ADD COLUMN IF NOT EXISTS "delivery_verified_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "delivery_verified_by" INTEGER,
  ADD COLUMN IF NOT EXISTS "cancellation_reason" TEXT,
  ADD COLUMN IF NOT EXISTS "cancelled_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "idempotency_key" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "shipments_idempotency_key_key" ON "shipments" ("idempotency_key");
CREATE INDEX IF NOT EXISTS "shipments_order_id_idx" ON "shipments" ("order_id");
CREATE INDEX IF NOT EXISTS "shipments_fulfilment_group_id_idx" ON "shipments" ("fulfilment_group_id");
CREATE INDEX IF NOT EXISTS "shipments_provider_id_idx" ON "shipments" ("provider_id");
CREATE INDEX IF NOT EXISTS "shipments_pickup_location_id_idx" ON "shipments" ("pickup_location_id");

-- ---------- 4. delivery_providers ----------
CREATE TABLE IF NOT EXISTS "delivery_providers" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "kind" "DeliveryProviderKind" NOT NULL DEFAULT 'MANUAL',
  "adapter" TEXT NOT NULL DEFAULT 'manual',
  "is_enabled" BOOLEAN NOT NULL DEFAULT FALSE,
  "is_sandbox" BOOLEAN NOT NULL DEFAULT FALSE,
  "priority" INTEGER NOT NULL DEFAULT 100,
  "supports_serviceability" BOOLEAN NOT NULL DEFAULT FALSE,
  "supports_quotation" BOOLEAN NOT NULL DEFAULT FALSE,
  "supports_shipment_create" BOOLEAN NOT NULL DEFAULT FALSE,
  "supports_pickup_request" BOOLEAN NOT NULL DEFAULT FALSE,
  "supports_label" BOOLEAN NOT NULL DEFAULT FALSE,
  "supports_tracking" BOOLEAN NOT NULL DEFAULT FALSE,
  "supports_cancel" BOOLEAN NOT NULL DEFAULT FALSE,
  "supports_webhook" BOOLEAN NOT NULL DEFAULT FALSE,
  "supports_cod" BOOLEAN NOT NULL DEFAULT FALSE,
  "credentials_encrypted" TEXT,
  "credentials_updated_at" TIMESTAMP(3),
  "webhook_secret_encrypted" TEXT,
  "config" JSONB NOT NULL DEFAULT '{}',
  "commercial_reference" TEXT,
  "last_verified_at" TIMESTAMP(3),
  "created_by" INTEGER,
  "updated_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "delivery_providers_code_key" UNIQUE ("code")
);
CREATE INDEX IF NOT EXISTS "delivery_providers_tenant_id_idx" ON "delivery_providers" ("tenant_id");
CREATE INDEX IF NOT EXISTS "delivery_providers_is_enabled_idx" ON "delivery_providers" ("is_enabled");

-- ---------- 5. delivery_zones ----------
CREATE TABLE IF NOT EXISTS "delivery_zones" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "provider_id" INTEGER,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "country" TEXT NOT NULL DEFAULT 'NG',
  "state" TEXT,
  "city" TEXT,
  "areas" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "is_remote" BOOLEAN NOT NULL DEFAULT FALSE,
  "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
  "created_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "delivery_zones_code_key" UNIQUE ("code")
);
CREATE INDEX IF NOT EXISTS "delivery_zones_tenant_id_idx" ON "delivery_zones" ("tenant_id");
CREATE INDEX IF NOT EXISTS "delivery_zones_country_state_city_idx" ON "delivery_zones" ("country","state","city");
CREATE INDEX IF NOT EXISTS "delivery_zones_provider_id_idx" ON "delivery_zones" ("provider_id");

-- ---------- 6. delivery_pricing_rules ----------
CREATE TABLE IF NOT EXISTS "delivery_pricing_rules" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "name" TEXT NOT NULL,
  "provider_id" INTEGER,
  "zone_id" INTEGER,
  "vendor_id" INTEGER,
  "method" "DeliveryMethodType",
  "service_level" "DeliveryServiceLevel",
  "basis" "DeliveryPricingBasis" NOT NULL DEFAULT 'ZONE',
  "parcel_size" "DeliveryParcelSize",
  "origin_country" TEXT,
  "origin_state" TEXT,
  "destination_country" TEXT,
  "destination_state" TEXT,
  "destination_city" TEXT,
  "min_weight_grams" INTEGER,
  "max_weight_grams" INTEGER,
  "min_distance_km" NUMERIC(8,2),
  "max_distance_km" NUMERIC(8,2),
  "base_amount" NUMERIC(12,2) NOT NULL,
  "per_kg_amount" NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  "min_charge" NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  "cod_fee" NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  "subsidy_amount" NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  "subsidy_percent" NUMERIC(5,2) NOT NULL DEFAULT 0.00,
  "is_estimate" BOOLEAN NOT NULL DEFAULT TRUE,
  "eta_min_days" INTEGER,
  "eta_max_days" INTEGER,
  "priority" INTEGER NOT NULL DEFAULT 100,
  "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
  "effective_from" TIMESTAMP(3),
  "effective_to" TIMESTAMP(3),
  "notes" TEXT,
  "created_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL
);
CREATE INDEX IF NOT EXISTS "delivery_pricing_rules_tenant_id_idx" ON "delivery_pricing_rules" ("tenant_id");
CREATE INDEX IF NOT EXISTS "delivery_pricing_rules_vendor_id_idx" ON "delivery_pricing_rules" ("vendor_id");
CREATE INDEX IF NOT EXISTS "delivery_pricing_rules_provider_id_idx" ON "delivery_pricing_rules" ("provider_id");
CREATE INDEX IF NOT EXISTS "delivery_pricing_rules_is_active_priority_idx" ON "delivery_pricing_rules" ("is_active","priority");

-- ---------- 7. delivery_policies ----------
CREATE TABLE IF NOT EXISTS "delivery_policies" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "policy_key" TEXT NOT NULL DEFAULT 'PLATFORM',
  "vendor_accept_deadline_hours" INTEGER NOT NULL DEFAULT 24,
  "vendor_dispatch_deadline_hours" INTEGER NOT NULL DEFAULT 48,
  "reminder_lead_hours" INTEGER NOT NULL DEFAULT 4,
  "escalation_hours" INTEGER NOT NULL DEFAULT 12,
  "auto_cancel_on_late" BOOLEAN NOT NULL DEFAULT FALSE,
  "escrow_release_after_delivery_days" INTEGER NOT NULL DEFAULT 7,
  "delivery_otp_required" BOOLEAN NOT NULL DEFAULT TRUE,
  "cod_enabled" BOOLEAN NOT NULL DEFAULT FALSE,
  "cod_fee_amount" NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  "pickup_points_enabled" BOOLEAN NOT NULL DEFAULT FALSE,
  "pickup_collection_deadline_days" INTEGER NOT NULL DEFAULT 7,
  "warehouse_fulfilment_enabled" BOOLEAN NOT NULL DEFAULT FALSE,
  "warehouse_fees_enabled" BOOLEAN NOT NULL DEFAULT FALSE,
  "min_delivery_charge" NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  "free_delivery_threshold" NUMERIC(12,2),
  "max_quote_age_minutes" INTEGER NOT NULL DEFAULT 60,
  "updated_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "delivery_policies_policy_key_key" UNIQUE ("policy_key")
);

-- ---------- 8. delivery_addresses ----------
CREATE TABLE IF NOT EXISTS "delivery_addresses" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "user_id" INTEGER NOT NULL,
  "label" TEXT DEFAULT 'Home',
  "recipient_name" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "line1" TEXT NOT NULL,
  "line2" TEXT,
  "landmark" TEXT,
  "city" TEXT NOT NULL,
  "state" TEXT NOT NULL,
  "postcode" TEXT,
  "country" TEXT NOT NULL DEFAULT 'NG',
  "latitude" NUMERIC(10,7),
  "longitude" NUMERIC(10,7),
  "delivery_notes" TEXT,
  "is_default" BOOLEAN NOT NULL DEFAULT FALSE,
  "is_verified" BOOLEAN NOT NULL DEFAULT FALSE,
  "archived_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL
);
CREATE INDEX IF NOT EXISTS "delivery_addresses_user_id_idx" ON "delivery_addresses" ("user_id");
CREATE INDEX IF NOT EXISTS "delivery_addresses_tenant_id_idx" ON "delivery_addresses" ("tenant_id");

-- ---------- 9. delivery_quotes ----------
CREATE TABLE IF NOT EXISTS "delivery_quotes" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "quote_ref" TEXT NOT NULL,
  "idempotency_key" TEXT,
  "customer_id" INTEGER NOT NULL,
  "vendor_id" INTEGER NOT NULL,
  "order_id" INTEGER,
  "provider_id" INTEGER,
  "provider_code" TEXT,
  "provider_quote_ref" TEXT,
  "pricing_rule_id" INTEGER,
  "zone_id" INTEGER,
  "source" "DeliveryQuoteSource" NOT NULL DEFAULT 'PRICING_RULE',
  "status" "DeliveryQuoteStatus" NOT NULL DEFAULT 'DRAFT',
  "method" "DeliveryMethodType" NOT NULL,
  "service_level" "DeliveryServiceLevel",
  "parcel_size" "DeliveryParcelSize",
  "currency" CHAR(3) NOT NULL DEFAULT 'NGN',
  "amount" NUMERIC(12,2) NOT NULL,
  "provider_amount" NUMERIC(12,2),
  "subsidy_amount" NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  "cod_fee" NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  "breakdown" JSONB NOT NULL DEFAULT '{}',
  "is_estimate" BOOLEAN NOT NULL DEFAULT TRUE,
  "eta_min_days" INTEGER,
  "eta_max_days" INTEGER,
  "eta_from" TIMESTAMP(3),
  "eta_to" TIMESTAMP(3),
  "origin" JSONB NOT NULL DEFAULT '{}',
  "destination" JSONB NOT NULL DEFAULT '{}',
  "parcels" JSONB NOT NULL DEFAULT '[]',
  "request_hash" TEXT NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "consumed_at" TIMESTAMP(3),
  "failure_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "delivery_quotes_quote_ref_key" UNIQUE ("quote_ref"),
  CONSTRAINT "delivery_quotes_idempotency_key_key" UNIQUE ("idempotency_key")
);
CREATE INDEX IF NOT EXISTS "delivery_quotes_tenant_id_idx" ON "delivery_quotes" ("tenant_id");
CREATE INDEX IF NOT EXISTS "delivery_quotes_customer_id_created_at_idx" ON "delivery_quotes" ("customer_id","created_at");
CREATE INDEX IF NOT EXISTS "delivery_quotes_vendor_id_idx" ON "delivery_quotes" ("vendor_id");
CREATE INDEX IF NOT EXISTS "delivery_quotes_order_id_idx" ON "delivery_quotes" ("order_id");
CREATE INDEX IF NOT EXISTS "delivery_quotes_status_expires_at_idx" ON "delivery_quotes" ("status","expires_at");

-- ---------- 10. fulfilment_groups ----------
CREATE TABLE IF NOT EXISTS "fulfilment_groups" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "group_ref" TEXT NOT NULL,
  "order_id" INTEGER NOT NULL,
  "vendor_id" INTEGER NOT NULL,
  "warehouse_id" INTEGER,
  "method" "DeliveryMethodType" NOT NULL DEFAULT 'HOME_DELIVERY',
  "status" "FulfilmentGroupStatus" NOT NULL DEFAULT 'PENDING_ACCEPTANCE',
  "delivery_address" JSONB,
  "item_ids" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
  "delivery_quote_id" INTEGER,
  "shipping_fee" NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  "accept_deadline_at" TIMESTAMP(3),
  "dispatch_deadline_at" TIMESTAMP(3),
  "accepted_at" TIMESTAMP(3),
  "rejected_at" TIMESTAMP(3),
  "rejection_reason" TEXT,
  "prepared_at" TIMESTAMP(3),
  "ready_at" TIMESTAMP(3),
  "dispatched_at" TIMESTAMP(3),
  "delivered_at" TIMESTAMP(3),
  "cancelled_at" TIMESTAMP(3),
  "reminder_sent_at" TIMESTAMP(3),
  "escalated_at" TIMESTAMP(3),
  "notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "fulfilment_groups_group_ref_key" UNIQUE ("group_ref")
);
CREATE INDEX IF NOT EXISTS "fulfilment_groups_tenant_id_idx" ON "fulfilment_groups" ("tenant_id");
CREATE INDEX IF NOT EXISTS "fulfilment_groups_order_id_idx" ON "fulfilment_groups" ("order_id");
CREATE INDEX IF NOT EXISTS "fulfilment_groups_vendor_id_status_idx" ON "fulfilment_groups" ("vendor_id","status");

-- ---------- 11. pickup_locations (before shipment FKs) ----------
CREATE TABLE IF NOT EXISTS "pickup_locations" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "provider_id" INTEGER,
  "address" TEXT NOT NULL,
  "city" TEXT NOT NULL,
  "state" TEXT NOT NULL,
  "country" TEXT NOT NULL DEFAULT 'NG',
  "postcode" TEXT,
  "phone" TEXT,
  "email" TEXT,
  "latitude" NUMERIC(10,7),
  "longitude" NUMERIC(10,7),
  "operating_hours" JSONB NOT NULL DEFAULT '{}',
  "capacity_per_day" INTEGER,
  "collection_deadline_days" INTEGER,
  "supported_methods" "DeliveryMethodType"[] NOT NULL DEFAULT ARRAY[]::"DeliveryMethodType"[],
  "status" "DeliveryPickupStatus" NOT NULL DEFAULT 'UNVERIFIED',
  "verification_note" TEXT,
  "verified_by" INTEGER,
  "verified_at" TIMESTAMP(3),
  "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
  "created_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "pickup_locations_code_key" UNIQUE ("code")
);
CREATE INDEX IF NOT EXISTS "pickup_locations_tenant_id_idx" ON "pickup_locations" ("tenant_id");
CREATE INDEX IF NOT EXISTS "pickup_locations_state_city_idx" ON "pickup_locations" ("state","city");
CREATE INDEX IF NOT EXISTS "pickup_locations_status_is_active_idx" ON "pickup_locations" ("status","is_active");

-- ---------- 12. shipment FKs ----------
DO $$ BEGIN
  ALTER TABLE "shipments" ADD CONSTRAINT "shipments_fulfilment_group_id_fkey"
    FOREIGN KEY ("fulfilment_group_id") REFERENCES "fulfilment_groups"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "shipments" ADD CONSTRAINT "shipments_provider_id_fkey"
    FOREIGN KEY ("provider_id") REFERENCES "delivery_providers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "shipments" ADD CONSTRAINT "shipments_pickup_location_id_fkey"
    FOREIGN KEY ("pickup_location_id") REFERENCES "pickup_locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------- 13. shipment_items ----------
CREATE TABLE IF NOT EXISTS "shipment_items" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "shipment_id" INTEGER NOT NULL,
  "order_item_id" INTEGER,
  "product_id" INTEGER,
  "product_name" TEXT,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "shipment_items_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "shipments"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "shipment_items_shipment_id_idx" ON "shipment_items" ("shipment_id");
CREATE INDEX IF NOT EXISTS "shipment_items_tenant_id_idx" ON "shipment_items" ("tenant_id");

-- ---------- 14. courier_assignments ----------
CREATE TABLE IF NOT EXISTS "courier_assignments" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "shipment_id" INTEGER NOT NULL,
  "provider_id" INTEGER,
  "courier_user_id" INTEGER,
  "courier_name" TEXT,
  "courier_phone" TEXT,
  "vehicle_type" TEXT,
  "external_ref" TEXT,
  "assigned_by" INTEGER NOT NULL,
  "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revoked_at" TIMESTAMP(3),
  CONSTRAINT "courier_assignments_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "shipments"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "courier_assignments_shipment_id_idx" ON "courier_assignments" ("shipment_id");
CREATE INDEX IF NOT EXISTS "courier_assignments_courier_user_id_idx" ON "courier_assignments" ("courier_user_id");
CREATE INDEX IF NOT EXISTS "courier_assignments_tenant_id_idx" ON "courier_assignments" ("tenant_id");

-- ---------- 15. tracking_events ----------
CREATE TABLE IF NOT EXISTS "tracking_events" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "shipment_id" INTEGER NOT NULL,
  "status" "ShipmentStatus" NOT NULL,
  "provider_status_code" TEXT,
  "provider_status_text" TEXT,
  "description" TEXT,
  "location" TEXT,
  "latitude" NUMERIC(10,7),
  "longitude" NUMERIC(10,7),
  "source" "DeliveryEventSource" NOT NULL DEFAULT 'SYSTEM',
  "dedupe_key" TEXT NOT NULL,
  "occurred_at" TIMESTAMP(3) NOT NULL,
  "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actor_id" INTEGER,
  "payload" JSONB,
  "customer_visible" BOOLEAN NOT NULL DEFAULT TRUE,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tracking_events_dedupe_key_key" UNIQUE ("dedupe_key"),
  CONSTRAINT "tracking_events_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "shipments"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "tracking_events_shipment_id_occurred_at_idx" ON "tracking_events" ("shipment_id","occurred_at");
CREATE INDEX IF NOT EXISTS "tracking_events_tenant_id_idx" ON "tracking_events" ("tenant_id");

-- ---------- 16. delivery_exceptions ----------
CREATE TABLE IF NOT EXISTS "delivery_exceptions" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "shipment_id" INTEGER NOT NULL,
  "type" "DeliveryExceptionType" NOT NULL,
  "status" "DeliveryExceptionStatus" NOT NULL DEFAULT 'OPEN',
  "attempt_no" INTEGER NOT NULL DEFAULT 1,
  "reason" TEXT NOT NULL,
  "next_action" TEXT,
  "redelivery_at" TIMESTAMP(3),
  "evidence" JSONB,
  "raised_by" INTEGER,
  "resolved_by" INTEGER,
  "resolved_at" TIMESTAMP(3),
  "resolution_note" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "delivery_exceptions_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "shipments"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "delivery_exceptions_shipment_id_idx" ON "delivery_exceptions" ("shipment_id");
CREATE INDEX IF NOT EXISTS "delivery_exceptions_status_type_idx" ON "delivery_exceptions" ("status","type");
CREATE INDEX IF NOT EXISTS "delivery_exceptions_tenant_id_idx" ON "delivery_exceptions" ("tenant_id");

-- ---------- 17. proof_of_delivery ----------
CREATE TABLE IF NOT EXISTS "proof_of_delivery" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "shipment_id" INTEGER NOT NULL,
  "method" "ProofOfDeliveryMethod" NOT NULL,
  "recipient_name" TEXT,
  "otp_hash" TEXT,
  "otp_expires_at" TIMESTAMP(3),
  "otp_verified_at" TIMESTAMP(3),
  "signature_url" TEXT,
  "photo_url" TEXT,
  "pickup_code_hash" TEXT,
  "verified_by" INTEGER,
  "verified_at" TIMESTAMP(3),
  "evidence" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "proof_of_delivery_shipment_id_key" UNIQUE ("shipment_id"),
  CONSTRAINT "proof_of_delivery_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "shipments"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "proof_of_delivery_tenant_id_idx" ON "proof_of_delivery" ("tenant_id");

-- ---------- 18. return_shipments ----------
CREATE TABLE IF NOT EXISTS "return_shipments" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "return_request_id" INTEGER,
  "original_shipment_id" INTEGER,
  "order_id" INTEGER NOT NULL,
  "customer_id" INTEGER NOT NULL,
  "vendor_id" INTEGER NOT NULL,
  "reverse_tracking_number" TEXT,
  "provider_id" INTEGER,
  "method" "DeliveryMethodType" NOT NULL DEFAULT 'HOME_DELIVERY',
  "status" "ReturnShipmentStatus" NOT NULL DEFAULT 'REQUESTED',
  "reason" TEXT NOT NULL,
  "drop_off_instructions" TEXT,
  "pickup_location_id" INTEGER,
  "pickup_scheduled_at" TIMESTAMP(3),
  "received_at" TIMESTAMP(3),
  "inspected_at" TIMESTAMP(3),
  "completed_at" TIMESTAMP(3),
  "cancelled_at" TIMESTAMP(3),
  "cost_to_customer" NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  "provider_cost" NUMERIC(12,2),
  "refund_amount" NUMERIC(12,2),
  "inspection_result" TEXT,
  "audit_history" JSONB NOT NULL DEFAULT '[]',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "return_shipments_reverse_tracking_number_key" UNIQUE ("reverse_tracking_number")
);
CREATE INDEX IF NOT EXISTS "return_shipments_tenant_id_idx" ON "return_shipments" ("tenant_id");
CREATE INDEX IF NOT EXISTS "return_shipments_order_id_idx" ON "return_shipments" ("order_id");
CREATE INDEX IF NOT EXISTS "return_shipments_customer_id_idx" ON "return_shipments" ("customer_id");
CREATE INDEX IF NOT EXISTS "return_shipments_status_idx" ON "return_shipments" ("status");

-- ---------- 19. delivery_provider_billing ----------
CREATE TABLE IF NOT EXISTS "delivery_provider_billing" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "provider_id" INTEGER NOT NULL,
  "shipment_id" INTEGER,
  "invoice_ref" TEXT NOT NULL,
  "period_start" TIMESTAMP(3),
  "period_end" TIMESTAMP(3),
  "amount" NUMERIC(12,2) NOT NULL,
  "currency" CHAR(3) NOT NULL DEFAULT 'NGN',
  "customer_charge" NUMERIC(12,2),
  "variance" NUMERIC(12,2),
  "status" "ProviderBillingStatus" NOT NULL DEFAULT 'ISSUED',
  "dispute_note" TEXT,
  "document_url" TEXT,
  "reconciled_by" INTEGER,
  "reconciled_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "delivery_provider_billing_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "delivery_providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "delivery_provider_billing_shipment_id_fkey" FOREIGN KEY ("shipment_id") REFERENCES "shipments"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "delivery_provider_billing_tenant_id_idx" ON "delivery_provider_billing" ("tenant_id");
CREATE INDEX IF NOT EXISTS "delivery_provider_billing_provider_id_status_idx" ON "delivery_provider_billing" ("provider_id","status");
CREATE INDEX IF NOT EXISTS "delivery_provider_billing_shipment_id_idx" ON "delivery_provider_billing" ("shipment_id");

-- ---------- 20. delivery_webhook_events ----------
CREATE TABLE IF NOT EXISTS "delivery_webhook_events" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "provider_id" INTEGER NOT NULL,
  "shipment_id" INTEGER,
  "dedupe_key" TEXT NOT NULL,
  "event_ref" TEXT,
  "event_type" TEXT,
  "status" "DeliveryWebhookStatus" NOT NULL DEFAULT 'RECEIVED',
  "signature_valid" BOOLEAN NOT NULL DEFAULT FALSE,
  "payload" JSONB NOT NULL,
  "processing_error" TEXT,
  "processed_at" TIMESTAMP(3),
  "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "delivery_webhook_events_dedupe_key_key" UNIQUE ("dedupe_key"),
  CONSTRAINT "delivery_webhook_events_provider_id_fkey" FOREIGN KEY ("provider_id") REFERENCES "delivery_providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "delivery_webhook_events_provider_id_received_at_idx" ON "delivery_webhook_events" ("provider_id","received_at");
CREATE INDEX IF NOT EXISTS "delivery_webhook_events_shipment_id_idx" ON "delivery_webhook_events" ("shipment_id");
CREATE INDEX IF NOT EXISTS "delivery_webhook_events_status_idx" ON "delivery_webhook_events" ("status");

-- ---------- 21. delivery_audit_logs (append-only) ----------
CREATE TABLE IF NOT EXISTS "delivery_audit_logs" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "actor_id" INTEGER,
  "actor_role" TEXT,
  "action" TEXT NOT NULL,
  "entity_type" TEXT NOT NULL,
  "entity_id" INTEGER,
  "metadata" JSONB,
  "ip_address" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "delivery_audit_logs_entity_type_entity_id_idx" ON "delivery_audit_logs" ("entity_type","entity_id");
CREATE INDEX IF NOT EXISTS "delivery_audit_logs_actor_id_idx" ON "delivery_audit_logs" ("actor_id");
CREATE INDEX IF NOT EXISTS "delivery_audit_logs_created_at_idx" ON "delivery_audit_logs" ("created_at");
CREATE INDEX IF NOT EXISTS "delivery_audit_logs_tenant_id_idx" ON "delivery_audit_logs" ("tenant_id");

-- ---------- 22. warehouse_fulfilment_enrolments ----------
CREATE TABLE IF NOT EXISTS "warehouse_fulfilment_enrolments" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "vendor_id" INTEGER NOT NULL,
  "warehouse_id" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'REQUESTED',
  "storage_fee_per_cubic_m" NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  "fulfilment_fee_per_order" NUMERIC(12,2) NOT NULL DEFAULT 0.00,
  "agreement_reference" TEXT,
  "activated_at" TIMESTAMP(3),
  "activated_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "warehouse_fulfilment_enrolments_vendor_id_key" UNIQUE ("vendor_id"),
  CONSTRAINT "warehouse_fulfilment_status_check" CHECK ("status" IN ('REQUESTED','ACTIVE','SUSPENDED','ENDED'))
);
CREATE INDEX IF NOT EXISTS "warehouse_fulfilment_enrolments_tenant_id_idx" ON "warehouse_fulfilment_enrolments" ("tenant_id");
CREATE INDEX IF NOT EXISTS "warehouse_fulfilment_enrolments_warehouse_id_idx" ON "warehouse_fulfilment_enrolments" ("warehouse_id");

-- ---------- 23. Row-level security (same pattern as the RLS migrations) ----------
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'delivery_providers','delivery_zones','delivery_pricing_rules','delivery_policies',
    'delivery_addresses','delivery_quotes','fulfilment_groups','shipment_items',
    'courier_assignments','tracking_events','delivery_exceptions','proof_of_delivery',
    'pickup_locations','return_shipments','delivery_provider_billing',
    'delivery_webhook_events','delivery_audit_logs','warehouse_fulfilment_enrolments'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format($policy$
      CREATE POLICY tenant_isolation ON %I FOR ALL TO wmpc_runtime
        USING (
          "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
          OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
          OR app_is_super_admin()
        )
        WITH CHECK (
          "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
          OR app_is_super_admin()
        )$policy$, t);
  END LOOP;
END $$;
