-- ============================================================
-- WMPC — payout trigger evidence: authenticated delivery/completion
-- confirmations (Session 38, 2026-10-25)
--
-- The order status machine cannot express every authorised confirmation (a
-- customer accepting an unshipped professional service, an administrator
-- resolving a disputed completion). These rows are the immutable evidence the
-- payout engine accepts — vendor self-confirmation is deliberately not stored
-- here and is never treated as proof.
--
-- Additive + idempotent.
-- ============================================================

CREATE TABLE IF NOT EXISTS "vendor_delivery_confirmations" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "order_id" INTEGER NOT NULL,
  "kind" TEXT NOT NULL,
  "confirmed_by" INTEGER NOT NULL,
  "confirmed_by_role" TEXT NOT NULL,
  "note" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "vendor_delivery_confirmations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "vendor_delivery_confirmations_order_id_kind_key"
  ON "vendor_delivery_confirmations"("order_id", "kind");
CREATE INDEX IF NOT EXISTS "vendor_delivery_confirmations_tenant_id_idx"
  ON "vendor_delivery_confirmations"("tenant_id");

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'wmpc_runtime') THEN
    ALTER TABLE "vendor_delivery_confirmations" ENABLE ROW LEVEL SECURITY;
    ALTER TABLE "vendor_delivery_confirmations" FORCE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS tenant_isolation ON "vendor_delivery_confirmations";
    CREATE POLICY tenant_isolation ON "vendor_delivery_confirmations" FOR ALL TO wmpc_runtime
      USING (
        "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
        OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
        OR app_is_super_admin()
      )
      WITH CHECK (
        "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
        OR app_is_super_admin()
      );
  END IF;
END $$;
