-- ============================================================
-- WMPC Additive Migration — Gift Card Trading, Redemption & Payout System
-- Session 38
--
-- Scope:
--   • New tables (all fixed-point DECIMAL, zero FLOAT):
--       gift_card_trade_providers
--       gift_card_trade_products
--       gift_card_trade_rate_history
--       gift_card_trade_quotes
--       gift_card_trade_redemptions
--       gift_card_trade_status_events
--       gift_card_trade_webhook_events
--       gift_card_trade_reconciliations
--       customer_bank_accounts
--       wallet_withdrawals
--       wallet_withdrawal_webhook_events
--   • Tenant-isolation RLS + FORCE RLS policies on every table.
--   • Grants on tables + sequences for wmpc_runtime.
--
-- Rollback script:
--   backend/scripts/gift-card-trading-rollback.sql
-- ============================================================

DO $$ BEGIN
  CREATE TYPE "GiftCardTradeStatus" AS ENUM (
    'PENDING_SUBMISSION',
    'SUBMITTED',
    'UNDER_REVIEW',
    'VERIFICATION_PENDING',
    'VERIFIED',
    'REJECTED',
    'PROCESSING',
    'SETTLEMENT_PENDING',
    'SETTLED',
    'FAILED',
    'DISPUTED',
    'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "GiftCardTradeQuoteStatus" AS ENUM (
    'ACTIVE',
    'ACCEPTED',
    'CONSUMED',
    'EXPIRED',
    'SUPERSEDED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "GiftCardTradeReconciliationStatus" AS ENUM (
    'MATCHED',
    'MISSING_LEDGER',
    'DUPLICATE_LEDGER',
    'AMOUNT_MISMATCH',
    'UNSETTLED_CREDIT',
    'STUCK_TRANSACTION',
    'RESOLVED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "BankAccountVerificationStatus" AS ENUM (
    'PENDING',
    'VERIFIED',
    'FAILED',
    'REVOKED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "WalletWithdrawalStatus" AS ENUM (
    'PENDING',
    'PROCESSING',
    'COMPLETED',
    'FAILED',
    'REVERSED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- ---------- gift_card_trade_providers ----------
CREATE TABLE IF NOT EXISTS "gift_card_trade_providers" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "code" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "provider_type" TEXT NOT NULL DEFAULT 'BUYBACK_API',
  "environment" TEXT NOT NULL DEFAULT 'SANDBOX',
  "base_url" TEXT,
  "is_enabled" BOOLEAN NOT NULL DEFAULT false,
  "health_status" TEXT NOT NULL DEFAULT 'UNCONFIGURED',
  "consecutive_failures" INTEGER NOT NULL DEFAULT 0,
  "circuit_open_until" TIMESTAMP(3),
  "capabilities" JSONB,
  "secret_key_prefix" TEXT NOT NULL,
  "timeout_ms" INTEGER NOT NULL DEFAULT 10000,
  "daily_limit_ngn" DECIMAL(18,2),
  "per_tx_limit_ngn" DECIMAL(18,2),
  "last_health_check_at" TIMESTAMP(3),
  "last_sync_at" TIMESTAMP(3),
  "last_error" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "gift_card_trade_providers_is_enabled_health_status_idx"
  ON "gift_card_trade_providers"("is_enabled", "health_status");
CREATE INDEX IF NOT EXISTS "gift_card_trade_providers_tenant_id_idx"
  ON "gift_card_trade_providers"("tenant_id");

-- ---------- gift_card_trade_products ----------
CREATE TABLE IF NOT EXISTS "gift_card_trade_products" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "provider_id" INTEGER NOT NULL,
  "external_product_code" TEXT,
  "brand" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'gift_card',
  "country" TEXT NOT NULL,
  "currency" TEXT NOT NULL,
  "card_type" TEXT NOT NULL,
  "card_format" TEXT NOT NULL DEFAULT 'DIGITAL',
  "min_value" DECIMAL(18,2) NOT NULL,
  "max_value" DECIMAL(18,2) NOT NULL,
  "fixed_denominations" JSONB,
  "allow_variable_denomination" BOOLEAN NOT NULL DEFAULT true,
  "rate_source" TEXT NOT NULL DEFAULT 'PROVIDER',
  "exchange_rate" DECIMAL(18,4),
  "rate_updated_at" TIMESTAMP(3),
  "rate_max_age_seconds" INTEGER NOT NULL DEFAULT 3600,
  "quote_ttl_seconds" INTEGER NOT NULL DEFAULT 300,
  "service_fee_type" TEXT NOT NULL DEFAULT 'PERCENT',
  "service_fee_percent" DECIMAL(8,4) NOT NULL DEFAULT 0.0000,
  "service_fee_flat_ngn" DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  "min_fee_ngn" DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  "max_fee_ngn" DECIMAL(18,2),
  "requires_code" BOOLEAN NOT NULL DEFAULT true,
  "requires_pin" BOOLEAN NOT NULL DEFAULT false,
  "requires_image" BOOLEAN NOT NULL DEFAULT false,
  "requires_receipt" BOOLEAN NOT NULL DEFAULT false,
  "manual_review_only" BOOLEAN NOT NULL DEFAULT false,
  "issuer_terms_summary" TEXT,
  "submission_instructions" TEXT,
  "availability_status" TEXT NOT NULL DEFAULT 'DISABLED',
  "is_enabled" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "gift_card_trade_products_provider_id_brand_country_currency_key"
  ON "gift_card_trade_products"("provider_id", "brand", "country", "currency", "card_type");
CREATE INDEX IF NOT EXISTS "gift_card_trade_products_is_enabled_availability_status_idx"
  ON "gift_card_trade_products"("is_enabled", "availability_status");
CREATE INDEX IF NOT EXISTS "gift_card_trade_products_brand_country_currency_idx"
  ON "gift_card_trade_products"("brand", "country", "currency");
CREATE INDEX IF NOT EXISTS "gift_card_trade_products_tenant_id_idx"
  ON "gift_card_trade_products"("tenant_id");

-- ---------- gift_card_trade_rate_history ----------
CREATE TABLE IF NOT EXISTS "gift_card_trade_rate_history" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "product_id" INTEGER NOT NULL,
  "previous_rate" DECIMAL(18,4),
  "new_rate" DECIMAL(18,4),
  "previous_fee_percent" DECIMAL(8,4),
  "new_fee_percent" DECIMAL(8,4) NOT NULL,
  "previous_fee_flat" DECIMAL(18,2),
  "new_fee_flat" DECIMAL(18,2) NOT NULL,
  "source" TEXT NOT NULL,
  "changed_by" INTEGER,
  "reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "gift_card_trade_rate_history_product_id_created_at_idx"
  ON "gift_card_trade_rate_history"("product_id", "created_at");
CREATE INDEX IF NOT EXISTS "gift_card_trade_rate_history_tenant_id_idx"
  ON "gift_card_trade_rate_history"("tenant_id");

-- ---------- gift_card_trade_quotes ----------
CREATE TABLE IF NOT EXISTS "gift_card_trade_quotes" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "quote_uid" TEXT NOT NULL UNIQUE,
  "user_id" INTEGER NOT NULL,
  "product_id" INTEGER NOT NULL,
  "provider_id" INTEGER NOT NULL,
  "provider_quote_ref" TEXT,
  "card_amount" DECIMAL(18,2) NOT NULL,
  "card_currency" TEXT NOT NULL,
  "payout_currency" TEXT NOT NULL DEFAULT 'NGN',
  "quoted_rate" DECIMAL(18,4) NOT NULL,
  "gross_amount_ngn" DECIMAL(18,2) NOT NULL,
  "fee_amount_ngn" DECIMAL(18,2) NOT NULL,
  "net_payout_ngn" DECIMAL(18,2) NOT NULL,
  "status" "GiftCardTradeQuoteStatus" NOT NULL DEFAULT 'ACTIVE',
  "expires_at" TIMESTAMP(3) NOT NULL,
  "accepted_at" TIMESTAMP(3),
  "snapshot" JSONB NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "gift_card_trade_quotes_user_id_created_at_idx"
  ON "gift_card_trade_quotes"("user_id", "created_at");
CREATE INDEX IF NOT EXISTS "gift_card_trade_quotes_status_expires_at_idx"
  ON "gift_card_trade_quotes"("status", "expires_at");
CREATE INDEX IF NOT EXISTS "gift_card_trade_quotes_tenant_id_idx"
  ON "gift_card_trade_quotes"("tenant_id");

-- ---------- gift_card_trade_redemptions ----------
CREATE TABLE IF NOT EXISTS "gift_card_trade_redemptions" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "redemption_uid" TEXT NOT NULL UNIQUE,
  "user_id" INTEGER NOT NULL,
  "product_id" INTEGER NOT NULL,
  "provider_id" INTEGER NOT NULL,
  "quote_id" INTEGER NOT NULL UNIQUE,
  "idempotency_key" TEXT NOT NULL UNIQUE,
  "code_fingerprint" TEXT,
  "active_code_fingerprint" TEXT UNIQUE,
  "encrypted_credentials" TEXT,
  "credentials_purged_at" TIMESTAMP(3),
  "masked_code" TEXT,
  "evidence_metadata" JSONB,
  "purchase_reference" TEXT,
  "country" TEXT NOT NULL,
  "card_type" TEXT NOT NULL,
  "card_currency" TEXT NOT NULL,
  "authorized_confirmed" BOOLEAN NOT NULL,
  "authorized_confirmed_at" TIMESTAMP(3) NOT NULL,
  "requested_card_amount" DECIMAL(18,2) NOT NULL,
  "approved_card_amount" DECIMAL(18,2),
  "quoted_rate" DECIMAL(18,4) NOT NULL,
  "applied_rate" DECIMAL(18,4) NOT NULL,
  "gross_amount_ngn" DECIMAL(18,2) NOT NULL,
  "fee_amount_ngn" DECIMAL(18,2) NOT NULL,
  "net_payout_ngn" DECIMAL(18,2) NOT NULL,
  "settlement_amount_ngn" DECIMAL(18,2),
  "status" "GiftCardTradeStatus" NOT NULL DEFAULT 'PENDING_SUBMISSION',
  "provider_status" TEXT,
  "provider_reference" TEXT UNIQUE,
  "settlement_reference" TEXT UNIQUE,
  "clearing_ledger_id" INTEGER UNIQUE,
  "wallet_ledger_id" INTEGER UNIQUE,
  "dispute_id" INTEGER,
  "rejection_reason" TEXT,
  "resubmission_allowed" BOOLEAN NOT NULL DEFAULT false,
  "resubmission_instructions" TEXT,
  "risk_score" INTEGER NOT NULL DEFAULT 0,
  "risk_flags" JSONB,
  "flagged_for_review" BOOLEAN NOT NULL DEFAULT false,
  "quote_snapshot" JSONB NOT NULL,
  "ip_address" TEXT,
  "submitted_at" TIMESTAMP(3),
  "verified_at" TIMESTAMP(3),
  "settled_at" TIMESTAMP(3),
  "wallet_credited_at" TIMESTAMP(3),
  "completed_at" TIMESTAMP(3),
  "cancelled_at" TIMESTAMP(3),
  "last_polled_at" TIMESTAMP(3),
  "retry_count" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "gift_card_trade_redemptions_user_id_created_at_idx"
  ON "gift_card_trade_redemptions"("user_id", "created_at");
CREATE INDEX IF NOT EXISTS "gift_card_trade_redemptions_status_updated_at_idx"
  ON "gift_card_trade_redemptions"("status", "updated_at");
CREATE INDEX IF NOT EXISTS "gift_card_trade_redemptions_code_fingerprint_idx"
  ON "gift_card_trade_redemptions"("code_fingerprint");
CREATE INDEX IF NOT EXISTS "gift_card_trade_redemptions_provider_id_created_at_idx"
  ON "gift_card_trade_redemptions"("provider_id", "created_at");
CREATE INDEX IF NOT EXISTS "gift_card_trade_redemptions_tenant_id_idx"
  ON "gift_card_trade_redemptions"("tenant_id");

-- ---------- gift_card_trade_status_events ----------
CREATE TABLE IF NOT EXISTS "gift_card_trade_status_events" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "redemption_id" INTEGER NOT NULL,
  "previous_status" TEXT,
  "new_status" TEXT NOT NULL,
  "provider_status" TEXT,
  "source" TEXT NOT NULL,
  "actor_id" INTEGER,
  "correlation_id" TEXT,
  "reason" TEXT,
  "sanitized_payload" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "gift_card_trade_status_events_redemption_id_created_at_idx"
  ON "gift_card_trade_status_events"("redemption_id", "created_at");
CREATE INDEX IF NOT EXISTS "gift_card_trade_status_events_tenant_id_idx"
  ON "gift_card_trade_status_events"("tenant_id");

-- ---------- gift_card_trade_webhook_events ----------
CREATE TABLE IF NOT EXISTS "gift_card_trade_webhook_events" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "provider_id" INTEGER,
  "provider_code" TEXT NOT NULL,
  "event_id" TEXT NOT NULL,
  "event_type" TEXT NOT NULL,
  "signature_valid" BOOLEAN NOT NULL,
  "replay_window_ok" BOOLEAN NOT NULL DEFAULT true,
  "processing_status" TEXT NOT NULL DEFAULT 'RECEIVED',
  "redemption_id" INTEGER,
  "sanitized_payload" JSONB,
  "error_message" TEXT,
  "event_timestamp" TIMESTAMP(3),
  "processed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "gift_card_trade_webhook_events_provider_code_event_id_key"
  ON "gift_card_trade_webhook_events"("provider_code", "event_id");
CREATE INDEX IF NOT EXISTS "gift_card_trade_webhook_events_processing_status_created_at_idx"
  ON "gift_card_trade_webhook_events"("processing_status", "created_at");
CREATE INDEX IF NOT EXISTS "gift_card_trade_webhook_events_tenant_id_idx"
  ON "gift_card_trade_webhook_events"("tenant_id");

-- ---------- gift_card_trade_reconciliations ----------
CREATE TABLE IF NOT EXISTS "gift_card_trade_reconciliations" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "reconciliation_uid" TEXT NOT NULL UNIQUE,
  "redemption_id" INTEGER,
  "provider_reference" TEXT,
  "settlement_reference" TEXT,
  "expected_amount_ngn" DECIMAL(18,2) NOT NULL,
  "reported_amount_ngn" DECIMAL(18,2),
  "ledger_amount_ngn" DECIMAL(18,2),
  "wallet_ledger_id" INTEGER,
  "status" "GiftCardTradeReconciliationStatus" NOT NULL DEFAULT 'MATCHED',
  "discrepancy_type" TEXT,
  "discrepancy_amount_ngn" DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  "notes" TEXT,
  "resolution_history" JSONB,
  "resolved_by" INTEGER,
  "resolved_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "gift_card_trade_reconciliations_status_created_at_idx"
  ON "gift_card_trade_reconciliations"("status", "created_at");
CREATE INDEX IF NOT EXISTS "gift_card_trade_reconciliations_redemption_id_idx"
  ON "gift_card_trade_reconciliations"("redemption_id");
CREATE INDEX IF NOT EXISTS "gift_card_trade_reconciliations_tenant_id_idx"
  ON "gift_card_trade_reconciliations"("tenant_id");

-- ---------- customer_bank_accounts ----------
CREATE TABLE IF NOT EXISTS "customer_bank_accounts" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "user_id" INTEGER NOT NULL,
  "bank_code" TEXT NOT NULL,
  "bank_name" TEXT NOT NULL,
  "account_number_hash" TEXT,
  "encrypted_account_number" TEXT,
  "masked_account_number" TEXT,
  "account_name" TEXT,
  "currency" TEXT NOT NULL DEFAULT 'NGN',
  "country" TEXT NOT NULL DEFAULT 'NG',
  "verification_provider" TEXT NOT NULL,
  "verification_status" "BankAccountVerificationStatus" NOT NULL DEFAULT 'PENDING',
  "recipient_code" TEXT,
  "is_default" BOOLEAN NOT NULL DEFAULT false,
  "verified_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "customer_bank_accounts_user_id_bank_code_account_number_hash_key"
  ON "customer_bank_accounts"("user_id", "bank_code", "account_number_hash");
CREATE INDEX IF NOT EXISTS "customer_bank_accounts_user_id_verification_status_idx"
  ON "customer_bank_accounts"("user_id", "verification_status");
CREATE INDEX IF NOT EXISTS "customer_bank_accounts_tenant_id_idx"
  ON "customer_bank_accounts"("tenant_id");

-- ---------- wallet_withdrawals ----------
CREATE TABLE IF NOT EXISTS "wallet_withdrawals" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "withdrawal_uid" TEXT NOT NULL UNIQUE,
  "user_id" INTEGER NOT NULL,
  "wallet_id" INTEGER NOT NULL,
  "bank_account_id" INTEGER NOT NULL,
  "idempotency_key" TEXT NOT NULL UNIQUE,
  "reference" TEXT NOT NULL UNIQUE,
  "amount_ngn" DECIMAL(18,2) NOT NULL,
  "fee_amount_ngn" DECIMAL(18,2) NOT NULL DEFAULT 0.00,
  "total_debit_ngn" DECIMAL(18,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'NGN',
  "payout_provider" TEXT NOT NULL,
  "provider_transfer_code" TEXT UNIQUE,
  "provider_status" TEXT,
  "status" "WalletWithdrawalStatus" NOT NULL DEFAULT 'PENDING',
  "debit_ledger_id" INTEGER UNIQUE,
  "reversal_ledger_id" INTEGER UNIQUE,
  "failure_reason" TEXT,
  "metadata" JSONB,
  "initiated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completed_at" TIMESTAMP(3),
  "failed_at" TIMESTAMP(3),
  "reversed_at" TIMESTAMP(3),
  "last_synced_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "wallet_withdrawals_user_id_created_at_idx"
  ON "wallet_withdrawals"("user_id", "created_at");
CREATE INDEX IF NOT EXISTS "wallet_withdrawals_status_created_at_idx"
  ON "wallet_withdrawals"("status", "created_at");
CREATE INDEX IF NOT EXISTS "wallet_withdrawals_tenant_id_idx"
  ON "wallet_withdrawals"("tenant_id");

-- ---------- wallet_withdrawal_webhook_events ----------
CREATE TABLE IF NOT EXISTS "wallet_withdrawal_webhook_events" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "gateway" TEXT NOT NULL,
  "event_id" TEXT NOT NULL,
  "event_type" TEXT NOT NULL,
  "reference" TEXT,
  "signature_valid" BOOLEAN NOT NULL,
  "processing_status" TEXT NOT NULL DEFAULT 'PROCESSED',
  "withdrawal_id" INTEGER,
  "sanitized_payload" JSONB,
  "error_message" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "wallet_withdrawal_webhook_events_gateway_event_id_key"
  ON "wallet_withdrawal_webhook_events"("gateway", "event_id");
CREATE INDEX IF NOT EXISTS "wallet_withdrawal_webhook_events_processing_status_created_at_idx"
  ON "wallet_withdrawal_webhook_events"("processing_status", "created_at");
CREATE INDEX IF NOT EXISTS "wallet_withdrawal_webhook_events_tenant_id_idx"
  ON "wallet_withdrawal_webhook_events"("tenant_id");

-- ---------- Foreign keys ----------
DO $$ BEGIN
  ALTER TABLE "gift_card_trade_products" ADD CONSTRAINT "gift_card_trade_products_provider_id_fkey"
    FOREIGN KEY ("provider_id") REFERENCES "gift_card_trade_providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "gift_card_trade_rate_history" ADD CONSTRAINT "gift_card_trade_rate_history_product_id_fkey"
    FOREIGN KEY ("product_id") REFERENCES "gift_card_trade_products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "gift_card_trade_quotes" ADD CONSTRAINT "gift_card_trade_quotes_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "gift_card_trade_quotes" ADD CONSTRAINT "gift_card_trade_quotes_product_id_fkey"
    FOREIGN KEY ("product_id") REFERENCES "gift_card_trade_products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "gift_card_trade_quotes" ADD CONSTRAINT "gift_card_trade_quotes_provider_id_fkey"
    FOREIGN KEY ("provider_id") REFERENCES "gift_card_trade_providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "gift_card_trade_redemptions" ADD CONSTRAINT "gift_card_trade_redemptions_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "gift_card_trade_redemptions" ADD CONSTRAINT "gift_card_trade_redemptions_product_id_fkey"
    FOREIGN KEY ("product_id") REFERENCES "gift_card_trade_products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "gift_card_trade_redemptions" ADD CONSTRAINT "gift_card_trade_redemptions_provider_id_fkey"
    FOREIGN KEY ("provider_id") REFERENCES "gift_card_trade_providers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "gift_card_trade_redemptions" ADD CONSTRAINT "gift_card_trade_redemptions_quote_id_fkey"
    FOREIGN KEY ("quote_id") REFERENCES "gift_card_trade_quotes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "gift_card_trade_status_events" ADD CONSTRAINT "gift_card_trade_status_events_redemption_id_fkey"
    FOREIGN KEY ("redemption_id") REFERENCES "gift_card_trade_redemptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "gift_card_trade_webhook_events" ADD CONSTRAINT "gift_card_trade_webhook_events_provider_id_fkey"
    FOREIGN KEY ("provider_id") REFERENCES "gift_card_trade_providers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "gift_card_trade_reconciliations" ADD CONSTRAINT "gift_card_trade_reconciliations_redemption_id_fkey"
    FOREIGN KEY ("redemption_id") REFERENCES "gift_card_trade_redemptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "customer_bank_accounts" ADD CONSTRAINT "customer_bank_accounts_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "wallet_withdrawals" ADD CONSTRAINT "wallet_withdrawals_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "wallet_withdrawals" ADD CONSTRAINT "wallet_withdrawals_wallet_id_fkey"
    FOREIGN KEY ("wallet_id") REFERENCES "wallets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "wallet_withdrawals" ADD CONSTRAINT "wallet_withdrawals_bank_account_id_fkey"
    FOREIGN KEY ("bank_account_id") REFERENCES "customer_bank_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- ---------- Tenant RLS + FORCE RLS on all 11 tables ----------
ALTER TABLE "gift_card_trade_providers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "gift_card_trade_providers" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "gift_card_trade_providers";
CREATE POLICY tenant_isolation ON "gift_card_trade_providers" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "gift_card_trade_products" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "gift_card_trade_products" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "gift_card_trade_products";
CREATE POLICY tenant_isolation ON "gift_card_trade_products" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "gift_card_trade_rate_history" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "gift_card_trade_rate_history" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "gift_card_trade_rate_history";
CREATE POLICY tenant_isolation ON "gift_card_trade_rate_history" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "gift_card_trade_quotes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "gift_card_trade_quotes" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "gift_card_trade_quotes";
CREATE POLICY tenant_isolation ON "gift_card_trade_quotes" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "gift_card_trade_redemptions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "gift_card_trade_redemptions" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "gift_card_trade_redemptions";
CREATE POLICY tenant_isolation ON "gift_card_trade_redemptions" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "gift_card_trade_status_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "gift_card_trade_status_events" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "gift_card_trade_status_events";
CREATE POLICY tenant_isolation ON "gift_card_trade_status_events" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "gift_card_trade_webhook_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "gift_card_trade_webhook_events" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "gift_card_trade_webhook_events";
CREATE POLICY tenant_isolation ON "gift_card_trade_webhook_events" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "gift_card_trade_reconciliations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "gift_card_trade_reconciliations" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "gift_card_trade_reconciliations";
CREATE POLICY tenant_isolation ON "gift_card_trade_reconciliations" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "customer_bank_accounts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "customer_bank_accounts" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "customer_bank_accounts";
CREATE POLICY tenant_isolation ON "customer_bank_accounts" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "wallet_withdrawals" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "wallet_withdrawals" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "wallet_withdrawals";
CREATE POLICY tenant_isolation ON "wallet_withdrawals" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "wallet_withdrawal_webhook_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "wallet_withdrawal_webhook_events" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "wallet_withdrawal_webhook_events";
CREATE POLICY tenant_isolation ON "wallet_withdrawal_webhook_events" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON
  "gift_card_trade_providers",
  "gift_card_trade_products",
  "gift_card_trade_rate_history",
  "gift_card_trade_quotes",
  "gift_card_trade_redemptions",
  "gift_card_trade_status_events",
  "gift_card_trade_webhook_events",
  "gift_card_trade_reconciliations",
  "customer_bank_accounts",
  "wallet_withdrawals",
  "wallet_withdrawal_webhook_events"
TO wmpc_runtime;

GRANT USAGE, SELECT ON SEQUENCE
  "gift_card_trade_providers_id_seq",
  "gift_card_trade_products_id_seq",
  "gift_card_trade_rate_history_id_seq",
  "gift_card_trade_quotes_id_seq",
  "gift_card_trade_redemptions_id_seq",
  "gift_card_trade_status_events_id_seq",
  "gift_card_trade_webhook_events_id_seq",
  "gift_card_trade_reconciliations_id_seq",
  "customer_bank_accounts_id_seq",
  "wallet_withdrawals_id_seq",
  "wallet_withdrawal_webhook_events_id_seq"
TO wmpc_runtime;
