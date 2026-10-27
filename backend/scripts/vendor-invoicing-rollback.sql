-- ============================================================
-- Rollback for 20261027000000_vendor_invoicing
--                 + 20261027120000_vendor_invoicing_rls
--
-- Drops vendor invoicing. This is a DATA-LOSS operation: it deletes every
-- invoice, invoice line and the link from settled payment transactions to
-- the invoice they paid. Payment transactions themselves are NOT deleted —
-- only the invoice_id link is removed — so the money history stays auditable.
--
-- Run only after (a) the invoicing UI/routes have been disabled, (b) any
-- outstanding receivables have been exported, and (c) the payments that paid
-- invoices have been reconciled outside WMPC. Reviewed operation, never a
-- routine deploy step.
--
-- The migrations are additive: no existing column was dropped or rewritten,
-- so nothing else needs restoring.
-- ============================================================

-- ---------- views/links on payment_transactions ----------
ALTER TABLE IF EXISTS "payment_transactions"
  DROP CONSTRAINT IF EXISTS "payment_transactions_invoice_id_fkey";

DROP INDEX IF EXISTS "payment_transactions_invoice_id_idx";

ALTER TABLE IF EXISTS "payment_transactions"
  DROP COLUMN IF EXISTS "invoice_id";

-- ---------- invoice_items ----------
DROP TABLE IF EXISTS "invoice_items" CASCADE;

-- ---------- invoices ----------
DROP TABLE IF EXISTS "invoices" CASCADE;

-- ---------- enum ----------
DROP TYPE IF EXISTS "InvoiceLifecycleStatus";
