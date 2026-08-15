-- ============================================================
-- WMPC Gift Card → WMPC Wallet Settlement (session 35)
-- Owner redeems the FULL available gift-card balance into their
-- WMPC Wallet as one atomic, ledger-based operation. This table is
-- the traceable link between gift_card_redemptions (gift card
-- ledger debit) and wallet_ledger (wallet credit).
--
-- Idempotent & reversible
-- (rollback: scripts/gift-card-wallet-redemption-rollback.sql).
-- ============================================================
CREATE TABLE IF NOT EXISTS "gift_card_wallet_redemptions" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "card_id" INTEGER NOT NULL,
  "user_id" INTEGER NOT NULL,
  "wallet_id" INTEGER NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "currency" CHAR(3) NOT NULL DEFAULT 'NGN',
  "status" TEXT NOT NULL DEFAULT 'COMPLETED',
  "reference" TEXT NOT NULL,
  "idempotency_key" TEXT,
  "wallet_ledger_id" INTEGER,
  "redemption_id" INTEGER,
  "reversal_of_id" INTEGER,
  "reversed_by" INTEGER,
  "reversed_at" TIMESTAMP(3),
  "reversal_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "gift_card_wallet_redemptions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "gift_card_wallet_redemptions_reference_key" ON "gift_card_wallet_redemptions" ("reference");
CREATE UNIQUE INDEX IF NOT EXISTS "gift_card_wallet_redemptions_idempotency_key_key" ON "gift_card_wallet_redemptions" ("idempotency_key");
CREATE INDEX IF NOT EXISTS "gift_card_wallet_redemptions_tenant_id_idx" ON "gift_card_wallet_redemptions" ("tenant_id");
CREATE INDEX IF NOT EXISTS "gift_card_wallet_redemptions_card_id_idx" ON "gift_card_wallet_redemptions" ("card_id");
CREATE INDEX IF NOT EXISTS "gift_card_wallet_redemptions_user_id_idx" ON "gift_card_wallet_redemptions" ("user_id");
CREATE INDEX IF NOT EXISTS "gift_card_wallet_redemptions_wallet_id_idx" ON "gift_card_wallet_redemptions" ("wallet_id");

ALTER TABLE "gift_card_wallet_redemptions" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "gift_card_wallet_redemptions" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
