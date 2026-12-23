-- Government Services & Payments catalogue (issue #225, Slice 1).
-- Additive only: creates the global reference catalogue tables; no
-- existing table, wallet, ledger, or payment semantics are touched.
--
-- These four tables are GLOBAL reference data (one catalogue for every
-- tenant): no tenant_id and deliberately NO ROW LEVEL SECURITY
-- statements, so the FORCE-RLS census ignores them. Access is
-- API-mediated (public reads; administrator writes from Slice 5).
-- Tenant-owned government payment tables arrive in Slice 3 with
-- tenant_id + ENABLE/FORCE ROW LEVEL SECURITY.

-- CreateEnum
CREATE TYPE "GovernmentLevel" AS ENUM ('FEDERAL', 'STATE', 'FCT', 'LOCAL');

-- CreateEnum
CREATE TYPE "GovProvider" AS ENUM ('REMITA');

-- CreateEnum
CREATE TYPE "GovEnvironment" AS ENUM ('SANDBOX', 'PRODUCTION');

-- CreateEnum
CREATE TYPE "GovernmentServiceStatus" AS ENUM ('AVAILABLE', 'UNAVAILABLE', 'DISABLED');

-- CreateTable
CREATE TABLE IF NOT EXISTS "government_agencies" (
    "id" SERIAL NOT NULL,
    "provider" "GovProvider" NOT NULL DEFAULT 'REMITA',
    "provider_code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "level" "GovernmentLevel" NOT NULL,
    "state_code" TEXT,
    "lga_code" TEXT,
    "status" "GovernmentServiceStatus" NOT NULL DEFAULT 'UNAVAILABLE',
    "source" TEXT NOT NULL DEFAULT 'ADMIN_MANAGED',
    "provider_status" TEXT,
    "last_synced_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "government_agencies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "government_services" (
    "id" SERIAL NOT NULL,
    "agency_id" INTEGER NOT NULL,
    "provider" "GovProvider" NOT NULL DEFAULT 'REMITA',
    "provider_service_code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "amount" DECIMAL(12,2),
    "amount_label" TEXT,
    "currency" CHAR(3) NOT NULL DEFAULT 'NGN',
    "instructions" TEXT,
    "processing_info" TEXT,
    "status" "GovernmentServiceStatus" NOT NULL DEFAULT 'UNAVAILABLE',
    "source" TEXT NOT NULL DEFAULT 'ADMIN_MANAGED',
    "provider_status" TEXT,
    "last_synced_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "government_services_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "government_service_fields" (
    "id" SERIAL NOT NULL,
    "service_id" INTEGER NOT NULL,
    "field_key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "field_type" TEXT NOT NULL DEFAULT 'TEXT',
    "required" BOOLEAN NOT NULL DEFAULT false,
    "help_text" TEXT,
    "options" JSONB,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "government_service_fields_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "government_provider_configurations" (
    "id" SERIAL NOT NULL,
    "provider" "GovProvider" NOT NULL,
    "environment" "GovEnvironment" NOT NULL DEFAULT 'SANDBOX',
    "is_active" BOOLEAN NOT NULL DEFAULT false,
    "merchant_id" TEXT,
    "service_type_id" TEXT,
    "callback_url" TEXT,
    "status" TEXT NOT NULL DEFAULT 'NOT_CONFIGURED',
    "last_checked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "government_provider_configurations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "government_agencies_provider_provider_code_key" ON "government_agencies"("provider", "provider_code");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "government_agencies_level_idx" ON "government_agencies"("level");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "government_agencies_state_code_idx" ON "government_agencies"("state_code");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "government_agencies_status_idx" ON "government_agencies"("status");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "government_services_provider_provider_service_code_key" ON "government_services"("provider", "provider_service_code");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "government_services_agency_id_idx" ON "government_services"("agency_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "government_services_status_idx" ON "government_services"("status");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "government_service_fields_service_id_field_key_key" ON "government_service_fields"("service_id", "field_key");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "government_service_fields_service_id_idx" ON "government_service_fields"("service_id");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "government_provider_configurations_provider_environment_key" ON "government_provider_configurations"("provider", "environment");

-- AddForeignKey
ALTER TABLE "government_services" ADD CONSTRAINT "government_services_agency_id_fkey" FOREIGN KEY ("agency_id") REFERENCES "government_agencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "government_service_fields" ADD CONSTRAINT "government_service_fields_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "government_services"("id") ON DELETE CASCADE ON UPDATE CASCADE;
