-- Government Services & Payments payment lifecycle (issue #225, Slice 3).
-- Additive only: creates the tenant-owned transaction, reference,
-- verification, and notification tables; no existing table, wallet,
-- ledger, or payment semantics are touched.
--
-- Unlike the Slice 1 catalogue (global reference data, no RLS), these
-- tables carry tenant_id and ship ENABLE + FORCE ROW LEVEL SECURITY
-- with the standard tenant_isolation policy, joining the FORCE-RLS
-- census (879 -> 882 enabled / 179 -> 182 forced; ENABLE-only
-- candidate set unchanged because they arrive already FORCEd).
--
-- Server-side verification only: PAID is reachable exclusively
-- through provider status checks or signature-verified notifications
-- (application enforced, recorded in government_payment_verifications).

-- CreateEnum
CREATE TYPE "GovernmentPaymentStatus" AS ENUM ('CREATED', 'PENDING', 'PAID', 'FAILED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "GovernmentVerificationOutcome" AS ENUM ('PAID_CONFIRMED', 'FAILED_CONFIRMED', 'PENDING_CONFIRMED', 'MISMATCH', 'UNKNOWN_STATUS', 'PROVIDER_UNAVAILABLE', 'PROVIDER_REJECTED', 'RESPONSE_INVALID');

-- CreateTable
CREATE TABLE IF NOT EXISTS "government_payment_transactions" (
    "id" SERIAL NOT NULL,
    "tenant_id" INTEGER,
    "user_id" INTEGER NOT NULL,
    "agency_id" INTEGER NOT NULL,
    "service_id" INTEGER NOT NULL,
    "provider" "GovProvider" NOT NULL DEFAULT 'REMITA',
    "environment" "GovEnvironment" NOT NULL DEFAULT 'SANDBOX',
    "status" "GovernmentPaymentStatus" NOT NULL DEFAULT 'CREATED',
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'NGN',
    "idempotency_key" TEXT NOT NULL,
    "payer_name" TEXT NOT NULL,
    "payer_email" TEXT,
    "payer_phone" TEXT,
    "custom_fields" JSONB,
    "failure_reason" TEXT,
    "mismatch_detected_at" TIMESTAMP(3),
    "mismatch_reason" TEXT,
    "paid_at" TIMESTAMP(3),
    "verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "government_payment_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "government_payment_references" (
    "id" SERIAL NOT NULL,
    "tenant_id" INTEGER,
    "transaction_id" INTEGER NOT NULL,
    "provider" "GovProvider" NOT NULL DEFAULT 'REMITA',
    "environment" "GovEnvironment" NOT NULL DEFAULT 'SANDBOX',
    "reference" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'NGN',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "provider_status" TEXT,
    "expires_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "government_payment_references_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "government_payment_verifications" (
    "id" SERIAL NOT NULL,
    "tenant_id" INTEGER,
    "transaction_id" INTEGER NOT NULL,
    "reference_id" INTEGER,
    "notification_id" INTEGER,
    "source" TEXT NOT NULL,
    "outcome" "GovernmentVerificationOutcome" NOT NULL,
    "provider_status" TEXT,
    "reported_status" TEXT,
    "reported_amount" DECIMAL(12,2),
    "reported_currency" CHAR(3),
    "detail" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "government_payment_verifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "government_payment_notifications" (
    "id" SERIAL NOT NULL,
    "tenant_id" INTEGER,
    "transaction_id" INTEGER,
    "provider" "GovProvider" NOT NULL DEFAULT 'REMITA',
    "environment" "GovEnvironment" NOT NULL DEFAULT 'SANDBOX',
    "event_id" TEXT,
    "reference" TEXT,
    "reported_status" TEXT,
    "provider_status" TEXT,
    "reported_amount" DECIMAL(12,2),
    "reported_currency" CHAR(3),
    "payload_hash" CHAR(64) NOT NULL,
    "signature_valid" BOOLEAN NOT NULL DEFAULT false,
    "outcome" TEXT NOT NULL DEFAULT 'RECEIVED',
    "payload" JSONB,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMP(3),

    CONSTRAINT "government_payment_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "government_payment_transactions_user_id_idempotency_key_key" ON "government_payment_transactions"("user_id", "idempotency_key");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "government_payment_transactions_tenant_id_user_id_created_at_idx" ON "government_payment_transactions"("tenant_id", "user_id", "created_at");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "government_payment_transactions_service_id_idx" ON "government_payment_transactions"("service_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "government_payment_transactions_status_idx" ON "government_payment_transactions"("status");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "government_payment_references_provider_environment_reference_key" ON "government_payment_references"("provider", "environment", "reference");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "government_payment_references_transaction_id_status_idx" ON "government_payment_references"("transaction_id", "status");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "government_payment_references_tenant_id_idx" ON "government_payment_references"("tenant_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "government_payment_verifications_transaction_id_created_at_idx" ON "government_payment_verifications"("transaction_id", "created_at");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "government_payment_verifications_tenant_id_idx" ON "government_payment_verifications"("tenant_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "government_payment_notifications_transaction_id_idx" ON "government_payment_notifications"("transaction_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "government_payment_notifications_tenant_id_idx" ON "government_payment_notifications"("tenant_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "government_payment_notifications_reference_idx" ON "government_payment_notifications"("reference");

-- Idempotency: a provider event id is processed at most once, and a
-- byte-identical redelivery for the same reference is a duplicate.
CREATE UNIQUE INDEX IF NOT EXISTS "government_payment_notifications_provider_event_key"
  ON "government_payment_notifications" ("provider", "environment", "event_id")
  WHERE "event_id" IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "government_payment_notifications_provider_reference_hash_key"
  ON "government_payment_notifications" ("provider", "environment", "reference", "payload_hash")
  WHERE "reference" IS NOT NULL;

-- AddForeignKey
ALTER TABLE "government_payment_transactions" ADD CONSTRAINT "government_payment_transactions_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "government_services"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "government_payment_references" ADD CONSTRAINT "government_payment_references_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "government_payment_transactions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "government_payment_verifications" ADD CONSTRAINT "government_payment_verifications_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "government_payment_transactions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "government_payment_notifications" ADD CONSTRAINT "government_payment_notifications_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "government_payment_transactions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Tenant isolation doctrine (same as the secure-payout tables): the
-- service additionally checks the authenticated payer on every read.
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['government_payment_transactions', 'government_payment_references', 'government_payment_verifications', 'government_payment_notifications']
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format($fmt$
      CREATE POLICY tenant_isolation ON %I FOR ALL TO wmpc_runtime
        USING (
          "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
          OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
          OR app_is_super_admin()
        )
        WITH CHECK (
          "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
          OR app_is_super_admin()
        )
    $fmt$, t);
  END LOOP;
END $$;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  "government_payment_transactions",
  "government_payment_references",
  "government_payment_verifications",
  "government_payment_notifications" TO wmpc_runtime;
GRANT USAGE, SELECT ON SEQUENCE
  "government_payment_transactions_id_seq",
  "government_payment_references_id_seq",
  "government_payment_verifications_id_seq",
  "government_payment_notifications_id_seq" TO wmpc_runtime;
