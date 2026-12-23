-- Government Services & Payments receipts + delivery (issue #225, Slice 4).
-- Additive only: creates the tenant-owned receipt and receipt-delivery
-- tables; no existing table, wallet, ledger, or payment semantics are
-- touched.
--
-- A receipt row is WMPC's confirmation of a provider-verified PAID
-- payment — never an official agency receipt. The
-- agency_receipt_reference column stays NULL until a provider
-- contract actually issues an agency receipt reference; nothing is
-- fabricated.
--
-- Tenant isolation doctrine (same as Slice 3): tenant_id + ENABLE +
-- FORCE ROW LEVEL SECURITY with the standard tenant_isolation
-- policy, joining the FORCE-RLS census (883 -> 885 enabled /
-- 183 -> 185 forced). The service additionally checks the
-- authenticated payer on every read.

-- CreateEnum
CREATE TYPE "GovernmentReceiptDeliveryStatus" AS ENUM ('QUEUED', 'SENT', 'FAILED');

-- CreateTable
CREATE TABLE IF NOT EXISTS "government_payment_receipts" (
    "id" SERIAL NOT NULL,
    "tenant_id" INTEGER,
    "user_id" INTEGER NOT NULL,
    "transaction_id" INTEGER NOT NULL,
    "receipt_number" TEXT NOT NULL,
    "provider" "GovProvider" NOT NULL DEFAULT 'REMITA',
    "environment" "GovEnvironment" NOT NULL DEFAULT 'SANDBOX',
    "reference" TEXT,
    "agency_receipt_reference" TEXT,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'NGN',
    "agency_name" TEXT NOT NULL,
    "service_name" TEXT NOT NULL,
    "payer_name" TEXT NOT NULL,
    "payer_email" TEXT,
    "paid_at" TIMESTAMP(3) NOT NULL,
    "issued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "government_payment_receipts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "government_receipt_deliveries" (
    "id" SERIAL NOT NULL,
    "tenant_id" INTEGER,
    "user_id" INTEGER NOT NULL,
    "receipt_id" INTEGER NOT NULL,
    "channel" TEXT NOT NULL DEFAULT 'EMAIL',
    "recipient_email" TEXT,
    "status" "GovernmentReceiptDeliveryStatus" NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error_code" TEXT,
    "last_attempt_at" TIMESTAMP(3),
    "sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "government_receipt_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "government_payment_receipts_transaction_id_key" ON "government_payment_receipts"("transaction_id");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "government_payment_receipts_receipt_number_key" ON "government_payment_receipts"("receipt_number");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "government_payment_receipts_tenant_id_user_id_issued_at_idx" ON "government_payment_receipts"("tenant_id", "user_id", "issued_at");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "government_receipt_deliveries_receipt_id_created_at_idx" ON "government_receipt_deliveries"("receipt_id", "created_at");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "government_receipt_deliveries_tenant_id_idx" ON "government_receipt_deliveries"("tenant_id");

-- AddForeignKey
ALTER TABLE "government_payment_receipts" ADD CONSTRAINT "government_payment_receipts_transaction_id_fkey" FOREIGN KEY ("transaction_id") REFERENCES "government_payment_transactions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "government_receipt_deliveries" ADD CONSTRAINT "government_receipt_deliveries_receipt_id_fkey" FOREIGN KEY ("receipt_id") REFERENCES "government_payment_receipts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Tenant isolation doctrine (same as the Slice 3 lifecycle tables).
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['government_payment_receipts', 'government_receipt_deliveries']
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
  "government_payment_receipts",
  "government_receipt_deliveries" TO wmpc_runtime;
GRANT USAGE, SELECT ON SEQUENCE
  "government_payment_receipts_id_seq",
  "government_receipt_deliveries_id_seq" TO wmpc_runtime;
