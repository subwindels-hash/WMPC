-- ============================================================
-- Gift card completion (session 35, continued)
-- PIN activation codes + reload ledger + corporate approval &
-- AML/KYC + breakage forecasting. Additive columns land in the
-- regenerated baseline for fresh installs; existing databases get
-- them here (idempotent no-ops on fresh installs). Reversible:
-- scripts/gift-card-completion-rollback.sql
-- ============================================================

ALTER TABLE "gift_cards" ADD COLUMN IF NOT EXISTS "pin_hash" TEXT;
ALTER TABLE "gift_cards" ADD COLUMN IF NOT EXISTS "pin_failed_attempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "gift_cards" ADD COLUMN IF NOT EXISTS "reloaded_amount" DECIMAL(12,2) NOT NULL DEFAULT 0.00;
ALTER TABLE "gift_cards" ADD COLUMN IF NOT EXISTS "expiry_reminder_sent_at" TIMESTAMP(3);
ALTER TABLE "corporate_gift_card_programs" ADD COLUMN IF NOT EXISTS "requires_approval" BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE "corporate_gift_card_programs" ADD COLUMN IF NOT EXISTS "kyc_status" TEXT NOT NULL DEFAULT 'NOT_REQUIRED';
ALTER TABLE "corporate_gift_card_programs" ADD COLUMN IF NOT EXISTS "aml_threshold" DECIMAL(14,2);

CREATE TABLE IF NOT EXISTS "gift_card_reloads" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "card_id" INTEGER NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "funding_source" TEXT NOT NULL,
  "payer_user_id" INTEGER,
  "wallet_ledger_id" INTEGER,
  "reference" TEXT NOT NULL,
  "idempotency_key" TEXT,
  "created_by" INTEGER NOT NULL,
  "reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "gift_card_reloads_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "gift_card_reloads_reference_key" ON "gift_card_reloads" ("reference");
CREATE UNIQUE INDEX IF NOT EXISTS "gift_card_reloads_idempotency_key_key" ON "gift_card_reloads" ("idempotency_key");
CREATE INDEX IF NOT EXISTS "gift_card_reloads_tenant_id_idx" ON "gift_card_reloads" ("tenant_id");
CREATE INDEX IF NOT EXISTS "gift_card_reloads_card_id_idx" ON "gift_card_reloads" ("card_id");

CREATE TABLE IF NOT EXISTS "gift_card_program_issuances" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "program_id" INTEGER NOT NULL,
  "card_id" INTEGER,
  "amount" DECIMAL(12,2) NOT NULL,
  "recipient_email" TEXT,
  "purpose" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING_APPROVAL',
  "requested_by" INTEGER NOT NULL,
  "approved_by" INTEGER,
  "approved_at" TIMESTAMP(3),
  "rejection_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "gift_card_program_issuances_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "gift_card_program_issuances_tenant_id_idx" ON "gift_card_program_issuances" ("tenant_id");
CREATE INDEX IF NOT EXISTS "gift_card_program_issuances_program_id_status_idx" ON "gift_card_program_issuances" ("program_id", "status");

CREATE TABLE IF NOT EXISTS "gift_card_breakage_forecasts" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "period" TEXT NOT NULL,
  "total_outstanding" DECIMAL(14,2) NOT NULL,
  "expected_redemptions" DECIMAL(14,2) NOT NULL,
  "forecast_breakage" DECIMAL(14,2) NOT NULL,
  "redemption_rate_assumption" DECIMAL(5,4) NOT NULL,
  "card_count" INTEGER NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "gift_card_breakage_forecasts_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "gift_card_breakage_forecasts_tenant_id_idx" ON "gift_card_breakage_forecasts" ("tenant_id");
CREATE INDEX IF NOT EXISTS "gift_card_breakage_forecasts_period_idx" ON "gift_card_breakage_forecasts" ("period");


ALTER TABLE "gift_card_reloads" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "gift_card_reloads" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "gift_card_program_issuances" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "gift_card_program_issuances" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "gift_card_breakage_forecasts" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "gift_card_breakage_forecasts" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
