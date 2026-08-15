-- ============================================================
-- WMPC Gift Card — first-party ownership & security (session 35)
--
-- Scope correction (2026-08-15): the WMPC Gift Card is a native,
-- first-party store-value product. This migration adds the ownership,
-- transfer and redemption-attempt ledger that make that ownership
-- enforceable:
--
--   gift_card_transfers          -- owner → recipient, accept/decline
--   gift_card_redemption_attempts -- every redeem attempt, success or failure
--
-- The `gift_cards.owner_id` / `code_hash` and `order_items.issued_card_id`
-- columns land in the regenerated baseline (additive, nullable) — this file
-- carries only the two NEW tenant-bound tables and their RLS policies, the
-- same doctrine as marketplace_rfq / seasonal_wishlists / spec_gap_tables.
--
-- Idempotent & reversible (rollback: scripts/gift-card-first-party-rollback.sql).
-- ============================================================

CREATE TABLE IF NOT EXISTS "gift_card_transfers" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "card_id" INTEGER NOT NULL,
  "from_user_id" INTEGER NOT NULL,
  "to_user_id" INTEGER NOT NULL,
  "message" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "responded_at" TIMESTAMP(3),
  CONSTRAINT "gift_card_transfers_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "gift_card_transfers_tenant_id_idx" ON "gift_card_transfers"("tenant_id");
CREATE INDEX IF NOT EXISTS "gift_card_transfers_card_id_idx" ON "gift_card_transfers"("card_id");
CREATE INDEX IF NOT EXISTS "gift_card_transfers_to_user_id_status_idx" ON "gift_card_transfers"("to_user_id", "status");

CREATE TABLE IF NOT EXISTS "gift_card_redemption_attempts" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "card_id" INTEGER NOT NULL,
  "user_id" INTEGER,
  "ip_address" TEXT,
  "success" BOOLEAN NOT NULL DEFAULT false,
  "failure_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "gift_card_redemption_attempts_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "gift_card_redemption_attempts_tenant_id_idx" ON "gift_card_redemption_attempts"("tenant_id");
CREATE INDEX IF NOT EXISTS "gift_card_redemption_attempts_card_id_created_at_idx" ON "gift_card_redemption_attempts"("card_id", "created_at");

-- Tenant isolation (never weakened): every tenant-bound table gets the
-- standard policy against the wmpc_runtime role.
ALTER TABLE "gift_card_transfers" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "gift_card_transfers" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "gift_card_redemption_attempts" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "gift_card_redemption_attempts" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- Add GIFT_CARD to the ProductType enum (additive; PG enum value append).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid WHERE t.typname = 'ProductType' AND e.enumlabel = 'GIFT_CARD') THEN
    ALTER TYPE "ProductType" ADD VALUE 'GIFT_CARD';
  END IF;
END $$;

-- Existing-database upgrade path: the additive nullable columns below land in
-- the regenerated baseline for fresh installs; existing databases get them
-- here (idempotent — no-op on fresh installs where they already exist).
ALTER TABLE "gift_cards" ADD COLUMN IF NOT EXISTS "code_hash" TEXT;
ALTER TABLE "gift_cards" ADD COLUMN IF NOT EXISTS "owner_id" INTEGER;
CREATE INDEX IF NOT EXISTS "gift_cards_owner_id_idx" ON "gift_cards"("owner_id");
ALTER TABLE "order_items" ADD COLUMN IF NOT EXISTS "issued_card_id" INTEGER;
