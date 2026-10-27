-- ============================================================
-- WMPC Vendor Invoicing — invoices + invoice_items (2026-10-27)
--
-- Every approved vendor can create, issue and send invoices to customers.
-- Invoices are receivables paid through the SAME payment gateway /
-- PaymentTransaction rail as orders; payments are verified by the shared
-- payment verifier before the invoice balance/status is updated. Paying an
-- invoice credits the vendor's receivable/ledger but NEVER auto-releases
-- vendor funds — payouts follow the existing settlement rules.
--
-- Additive + idempotent. No column is dropped, no existing value rewritten.
-- ============================================================

-- ---------- 1. payment_transactions: optional invoice link ----------
ALTER TABLE "payment_transactions"
  ADD COLUMN IF NOT EXISTS "invoice_id" INTEGER;

-- ---------- 2. invoice lifecycle enum ----------
DO $$ BEGIN
  CREATE TYPE "InvoiceLifecycleStatus" AS ENUM
    ('DRAFT','SENT','VIEWED','PARTIALLY_PAID','PAID','OVERDUE','CANCELLED','REFUNDED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ---------- 3. invoices ----------
CREATE TABLE IF NOT EXISTS "invoices" (
  "id"                   SERIAL,
  "tenant_id"            INTEGER,
  "vendor_id"            INTEGER NOT NULL,
  "customer_id"          INTEGER,
  "customer_name"        VARCHAR(255) NOT NULL,
  "customer_email"       VARCHAR(320) NOT NULL,
  "customer_phone"       VARCHAR(32),
  "customer_address"     TEXT,
  "invoice_number"       VARCHAR(64) NOT NULL,
  "issue_date"           TIMESTAMP(3) NOT NULL,
  "due_date"             TIMESTAMP(3),
  "currency"             CHAR(3) NOT NULL DEFAULT 'NGN',
  "subtotal"             NUMERIC(12,2) NOT NULL,
  "discount_amount"      NUMERIC(12,2) NOT NULL DEFAULT 0,
  "tax_amount"           NUMERIC(12,2) NOT NULL DEFAULT 0,
  "fee_amount"           NUMERIC(12,2) NOT NULL DEFAULT 0,
  "total_amount"         NUMERIC(12,2) NOT NULL,
  "amount_paid"          NUMERIC(12,2) NOT NULL DEFAULT 0,
  "balance_amount"       NUMERIC(12,2) NOT NULL,
  "status"               "InvoiceLifecycleStatus" NOT NULL DEFAULT 'DRAFT',
  "payment_terms"        TEXT,
  "notes"                TEXT,
  "vendor_business_name" VARCHAR(255) NOT NULL,
  "vendor_contact"       VARCHAR(255),
  "vendor_address"       TEXT,
  "access_token"         VARCHAR(128) UNIQUE,
  "sent_at"               TIMESTAMP(3),
  "viewed_at"            TIMESTAMP(3),
  "paid_at"               TIMESTAMP(3),
  "overdue_notified_at"  TIMESTAMP(3),
  "pdf_generated_at"      TIMESTAMP(3),
  "metadata"             JSONB,
  "created_at"           TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"           TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "invoices_pkey" PRIMARY KEY ("id")
);

-- One invoice number per vendor.
CREATE UNIQUE INDEX IF NOT EXISTS "invoices_vendor_id_invoice_number_key"
  ON "invoices"("vendor_id", "invoice_number");
CREATE INDEX IF NOT EXISTS "invoices_tenant_id_idx"          ON "invoices"("tenant_id");
CREATE INDEX IF NOT EXISTS "invoices_vendor_id_status_idx"   ON "invoices"("vendor_id", "status");
CREATE INDEX IF NOT EXISTS "invoices_customer_id_status_idx" ON "invoices"("customer_id", "status");
CREATE INDEX IF NOT EXISTS "invoices_status_idx"             ON "invoices"("status");

-- ---------- 4. invoice_items ----------
CREATE TABLE IF NOT EXISTS "invoice_items" (
  "id"               SERIAL,
  "tenant_id"        INTEGER,
  "invoice_id"       INTEGER NOT NULL,
  "description"      VARCHAR(512) NOT NULL,
  "quantity"         NUMERIC(12,2) NOT NULL,
  "unit_price"       NUMERIC(12,2) NOT NULL,
  "discount_amount"  NUMERIC(12,2) NOT NULL DEFAULT 0,
  "tax_rate"         NUMERIC(5,2)  NOT NULL DEFAULT 0,
  "amount"           NUMERIC(12,2) NOT NULL,
  "sort_order"       INTEGER NOT NULL DEFAULT 0,
  "created_at"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "invoice_items_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "invoice_items_invoice_id_idx" ON "invoice_items"("invoice_id");
CREATE INDEX IF NOT EXISTS "invoice_items_tenant_id_idx"  ON "invoice_items"("tenant_id");

-- ---------- 5. relations ----------
-- Guarded: the regenerated baseline already contains these constraints (the
-- baseline always mirrors the current schema), so a fresh `migrate deploy`
-- runs this migration AFTER a baseline that created the invoices tables and
-- their foreign keys. Plain ADD CONSTRAINT then fails with
-- `constraint "invoice_items_invoice_id_fkey" for relation "invoice_items"
-- already exists` — verified on a fresh PostgreSQL 17 database. The
-- migration header promises idempotency, so each constraint is added only
-- when it is missing.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'invoice_items_invoice_id_fkey') THEN
    ALTER TABLE "invoice_items"
      ADD CONSTRAINT "invoice_items_invoice_id_fkey"
      FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'invoices_vendor_id_fkey') THEN
    ALTER TABLE "invoices"
      ADD CONSTRAINT "invoices_vendor_id_fkey"
      FOREIGN KEY ("vendor_id") REFERENCES "users"("id") ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'invoices_customer_id_fkey') THEN
    ALTER TABLE "invoices"
      ADD CONSTRAINT "invoices_customer_id_fkey"
      FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE SET NULL;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payment_transactions_invoice_id_fkey') THEN
    ALTER TABLE "payment_transactions"
      ADD CONSTRAINT "payment_transactions_invoice_id_fkey"
      FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE SET NULL;
  END IF;
END $$;

