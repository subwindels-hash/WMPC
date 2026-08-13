-- ============================================================
-- WMPC Marketplace RFQ (Request for Quotation) — sourcing module.
-- Additive: two tenant-bound tables (requests + vendor quotes) with
-- tenant_isolation RLS. Reuses existing Product/Search (vendor matching),
-- Notification (alerts) and AuditLog systems — no parallel commerce.
-- Idempotent & reversible (rollback: scripts/tenant-rls-marketplace-rfq-rollback.sql).
-- ============================================================

ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'MARKETPLACE';

-- Idempotent enum creation: on fresh databases the regenerated baseline
-- already contains these types (matching the animal_livestock_commerce
-- drift fix — CREATE TYPE unconditionally fails on fresh DBs).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'RfqStatus') THEN
    CREATE TYPE "RfqStatus" AS ENUM ('OPEN', 'MATCHED', 'CLOSED', 'EXPIRED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'RfqQuoteStatus') THEN
    CREATE TYPE "RfqQuoteStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "marketplace_rfqs" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "user_id" INTEGER NOT NULL,
  "product_name" TEXT NOT NULL,
  "description" TEXT,
  "quantity" TEXT,
  "target_price" TEXT,
  "location" TEXT,
  "specs" TEXT,
  "deadline" TIMESTAMP(3),
  "status" "RfqStatus" NOT NULL DEFAULT 'OPEN',
  "matched_vendors" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "marketplace_rfqs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "marketplace_rfqs_user_id_idx" ON "marketplace_rfqs"("user_id");
CREATE INDEX IF NOT EXISTS "marketplace_rfqs_tenant_id_idx" ON "marketplace_rfqs"("tenant_id");
CREATE INDEX IF NOT EXISTS "marketplace_rfqs_status_idx" ON "marketplace_rfqs"("status");

CREATE TABLE IF NOT EXISTS "marketplace_rfq_quotes" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "rfq_id" INTEGER NOT NULL,
  "vendor_id" INTEGER NOT NULL,
  "unit_price" DECIMAL(14,2),
  "total_price" DECIMAL(14,2),
  "moq" INTEGER,
  "lead_time" TEXT,
  "notes" TEXT,
  "status" "RfqQuoteStatus" NOT NULL DEFAULT 'PENDING',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "marketplace_rfq_quotes_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "marketplace_rfq_quotes_rfq_id_vendor_id_key" ON "marketplace_rfq_quotes"("rfq_id","vendor_id");
CREATE INDEX IF NOT EXISTS "marketplace_rfq_quotes_vendor_id_idx" ON "marketplace_rfq_quotes"("vendor_id");
CREATE INDEX IF NOT EXISTS "marketplace_rfq_quotes_tenant_id_idx" ON "marketplace_rfq_quotes"("tenant_id");

ALTER TABLE "marketplace_rfqs" DROP CONSTRAINT IF EXISTS "marketplace_rfqs_user_id_fkey";
ALTER TABLE "marketplace_rfqs" ADD CONSTRAINT "marketplace_rfqs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "marketplace_rfq_quotes" DROP CONSTRAINT IF EXISTS "marketplace_rfq_quotes_rfq_id_fkey";
ALTER TABLE "marketplace_rfq_quotes" ADD CONSTRAINT "marketplace_rfq_quotes_rfq_id_fkey" FOREIGN KEY ("rfq_id") REFERENCES "marketplace_rfqs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "marketplace_rfq_quotes" DROP CONSTRAINT IF EXISTS "marketplace_rfq_quotes_vendor_id_fkey";
ALTER TABLE "marketplace_rfq_quotes" ADD CONSTRAINT "marketplace_rfq_quotes_vendor_id_fkey" FOREIGN KEY ("vendor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- RLS (ENABLE-not-FORCE consistent with WMPC; policy mirrors the foundation pattern).
GRANT USAGE ON SCHEMA public TO wmpc_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO wmpc_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO wmpc_runtime;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO wmpc_runtime;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO wmpc_runtime;

ALTER TABLE "marketplace_rfqs" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "marketplace_rfqs";
CREATE POLICY tenant_isolation ON "marketplace_rfqs" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());

ALTER TABLE "marketplace_rfq_quotes" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "marketplace_rfq_quotes";
CREATE POLICY tenant_isolation ON "marketplace_rfq_quotes" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());
