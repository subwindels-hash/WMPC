-- ============================================================
-- WMPC Gift Card Merchant Network (session 35)
-- External websites/apps/marketplaces accept WMPC Gift Cards as a
-- payment method through the WMPC API. WMPC remains the source of
-- truth for card, balance, authorization, redemption, payment and
-- audit trail.
--
-- The seven tables are CREATE'd with their RLS policies here; the
-- additive columns on gift_card_merchant_onboardings and
-- gift_card_redemptions land in the regenerated baseline (nullable,
-- additive). Same doctrine as the first-party gift card migration.
--
-- Idempotent & reversible
-- (rollback: scripts/gift-card-merchant-network-rollback.sql).
-- ============================================================

CREATE TABLE IF NOT EXISTS "gift_card_payment_intents" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "merchant_onboarding_id" INTEGER NOT NULL,
  "environment" TEXT NOT NULL DEFAULT 'SANDBOX',
  "merchant_reference" TEXT NOT NULL,
  "order_id" TEXT,
  "amount" DECIMAL(14,2) NOT NULL,
  "currency" CHAR(3) NOT NULL DEFAULT 'NGN',
  "customer_reference" TEXT,
  "description" TEXT,
  "metadata" JSONB NOT NULL DEFAULT '{}',
  "status" TEXT NOT NULL DEFAULT 'CREATED',
  "idempotency_key" TEXT,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "authorized_at" TIMESTAMP(3),
  "captured_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "gift_card_payment_intents_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "gift_card_payment_intents_idempotency_key_key" ON "gift_card_payment_intents" ("idempotency_key");
CREATE INDEX IF NOT EXISTS "gift_card_payment_intents_tenant_id_idx" ON "gift_card_payment_intents" ("tenant_id");
CREATE INDEX IF NOT EXISTS "gift_card_payment_intents_merchant_onboarding_id_status_idx" ON "gift_card_payment_intents" ("merchant_onboarding_id", "status");
CREATE INDEX IF NOT EXISTS "gift_card_payment_intents_merchant_reference_idx" ON "gift_card_payment_intents" ("merchant_reference");

CREATE TABLE IF NOT EXISTS "gift_card_authorizations" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "intent_id" INTEGER NOT NULL,
  "gift_card_id" INTEGER,
  "merchant_onboarding_id" INTEGER NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "currency" CHAR(3) NOT NULL DEFAULT 'NGN',
  "status" TEXT NOT NULL DEFAULT 'AUTHORIZED',
  "idempotency_key" TEXT,
  "decline_reason" TEXT,
  "customer_reference" TEXT,
  "ip_address" TEXT,
  "authorized_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "captured_at" TIMESTAMP(3),
  "voided_at" TIMESTAMP(3),
  "expires_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "gift_card_authorizations_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "gift_card_authorizations_intent_id_key" ON "gift_card_authorizations" ("intent_id");
CREATE UNIQUE INDEX IF NOT EXISTS "gift_card_authorizations_idempotency_key_key" ON "gift_card_authorizations" ("idempotency_key");
CREATE INDEX IF NOT EXISTS "gift_card_authorizations_tenant_id_idx" ON "gift_card_authorizations" ("tenant_id");
CREATE INDEX IF NOT EXISTS "gift_card_authorizations_gift_card_id_status_idx" ON "gift_card_authorizations" ("gift_card_id", "status");
CREATE INDEX IF NOT EXISTS "gift_card_authorizations_merchant_onboarding_id_status_idx" ON "gift_card_authorizations" ("merchant_onboarding_id", "status");

CREATE TABLE IF NOT EXISTS "gift_card_merchant_payments" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "intent_id" INTEGER NOT NULL,
  "authorization_id" INTEGER NOT NULL,
  "merchant_onboarding_id" INTEGER NOT NULL,
  "gift_card_id" INTEGER,
  "amount" DECIMAL(14,2) NOT NULL,
  "currency" CHAR(3) NOT NULL DEFAULT 'NGN',
  "status" TEXT NOT NULL DEFAULT 'CAPTURED',
  "gross_amount" DECIMAL(14,2) NOT NULL,
  "wmpc_fee" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "net_amount" DECIMAL(14,2) NOT NULL,
  "idempotency_key" TEXT,
  "merchant_reference" TEXT NOT NULL,
  "wmpc_reference" TEXT NOT NULL,
  "captured_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "gift_card_merchant_payments_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "gift_card_merchant_payments_intent_id_key" ON "gift_card_merchant_payments" ("intent_id");
CREATE UNIQUE INDEX IF NOT EXISTS "gift_card_merchant_payments_authorization_id_key" ON "gift_card_merchant_payments" ("authorization_id");
CREATE UNIQUE INDEX IF NOT EXISTS "gift_card_merchant_payments_idempotency_key_key" ON "gift_card_merchant_payments" ("idempotency_key");
CREATE INDEX IF NOT EXISTS "gift_card_merchant_payments_tenant_id_idx" ON "gift_card_merchant_payments" ("tenant_id");
CREATE INDEX IF NOT EXISTS "gift_card_merchant_payments_merchant_onboarding_id_status_idx" ON "gift_card_merchant_payments" ("merchant_onboarding_id", "status");
CREATE INDEX IF NOT EXISTS "gift_card_merchant_payments_gift_card_id_idx" ON "gift_card_merchant_payments" ("gift_card_id");

CREATE TABLE IF NOT EXISTS "gift_card_payment_refunds" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "payment_id" INTEGER NOT NULL,
  "merchant_onboarding_id" INTEGER NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'COMPLETED',
  "reason" TEXT,
  "idempotency_key" TEXT,
  "refunded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "gift_card_payment_refunds_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "gift_card_payment_refunds_idempotency_key_key" ON "gift_card_payment_refunds" ("idempotency_key");
CREATE INDEX IF NOT EXISTS "gift_card_payment_refunds_tenant_id_idx" ON "gift_card_payment_refunds" ("tenant_id");
CREATE INDEX IF NOT EXISTS "gift_card_payment_refunds_payment_id_idx" ON "gift_card_payment_refunds" ("payment_id");
CREATE INDEX IF NOT EXISTS "gift_card_payment_refunds_merchant_onboarding_id_status_idx" ON "gift_card_payment_refunds" ("merchant_onboarding_id", "status");

CREATE TABLE IF NOT EXISTS "gift_card_payment_ledger" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "gift_card_id" INTEGER,
  "merchant_onboarding_id" INTEGER,
  "intent_id" INTEGER,
  "payment_id" INTEGER,
  "amount" DECIMAL(14,2) NOT NULL,
  "currency" CHAR(3) NOT NULL DEFAULT 'NGN',
  "transaction_type" TEXT NOT NULL,
  "previous_balance" DECIMAL(14,2) NOT NULL,
  "new_balance" DECIMAL(14,2) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'COMPLETED',
  "idempotency_key" TEXT,
  "merchant_reference" TEXT,
  "wmpc_reference" TEXT,
  "metadata" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "gift_card_payment_ledger_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "gift_card_payment_ledger_idempotency_key_key" ON "gift_card_payment_ledger" ("idempotency_key");
CREATE INDEX IF NOT EXISTS "gift_card_payment_ledger_tenant_id_idx" ON "gift_card_payment_ledger" ("tenant_id");
CREATE INDEX IF NOT EXISTS "gift_card_payment_ledger_gift_card_id_created_at_idx" ON "gift_card_payment_ledger" ("gift_card_id", "created_at");
CREATE INDEX IF NOT EXISTS "gift_card_payment_ledger_payment_id_idx" ON "gift_card_payment_ledger" ("payment_id");

CREATE TABLE IF NOT EXISTS "gift_card_webhook_events" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "merchant_onboarding_id" INTEGER NOT NULL,
  "event_id" TEXT NOT NULL,
  "event_type" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "last_error" TEXT,
  "next_retry_at" TIMESTAMP(3),
  "delivered_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "gift_card_webhook_events_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "gift_card_webhook_events_event_id_key" ON "gift_card_webhook_events" ("event_id");
CREATE INDEX IF NOT EXISTS "gift_card_webhook_events_tenant_id_idx" ON "gift_card_webhook_events" ("tenant_id");
CREATE INDEX IF NOT EXISTS "gift_card_webhook_events_merchant_onboarding_id_status_idx" ON "gift_card_webhook_events" ("merchant_onboarding_id", "status");
CREATE INDEX IF NOT EXISTS "gift_card_webhook_events_next_retry_at_idx" ON "gift_card_webhook_events" ("next_retry_at");

CREATE TABLE IF NOT EXISTS "gift_card_merchant_settlements" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "payment_id" INTEGER NOT NULL,
  "merchant_onboarding_id" INTEGER NOT NULL,
  "gross_amount" DECIMAL(14,2) NOT NULL,
  "wmpc_fee" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "net_amount" DECIMAL(14,2) NOT NULL,
  "currency" CHAR(3) NOT NULL DEFAULT 'NGN',
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "batch_number" TEXT,
  "destination" JSONB NOT NULL DEFAULT '{}',
  "settlement_date" TIMESTAMP(3),
  "reconciliation_reference" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "gift_card_merchant_settlements_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "gift_card_merchant_settlements_payment_id_key" ON "gift_card_merchant_settlements" ("payment_id");
CREATE UNIQUE INDEX IF NOT EXISTS "gift_card_merchant_settlements_reconciliation_reference_key" ON "gift_card_merchant_settlements" ("reconciliation_reference");
CREATE INDEX IF NOT EXISTS "gift_card_merchant_settlements_tenant_id_idx" ON "gift_card_merchant_settlements" ("tenant_id");
CREATE INDEX IF NOT EXISTS "gift_card_merchant_settlements_merchant_onboarding_id_status_idx" ON "gift_card_merchant_settlements" ("merchant_onboarding_id", "status");



ALTER TABLE "gift_card_payment_intents" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "gift_card_payment_intents" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "gift_card_authorizations" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "gift_card_authorizations" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "gift_card_merchant_payments" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "gift_card_merchant_payments" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "gift_card_payment_refunds" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "gift_card_payment_refunds" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "gift_card_payment_ledger" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "gift_card_payment_ledger" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "gift_card_webhook_events" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "gift_card_webhook_events" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "gift_card_merchant_settlements" ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON "gift_card_merchant_settlements" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- Existing-database upgrade path: additive nullable columns from the
-- regenerated baseline (idempotent no-ops on fresh installs).
ALTER TABLE "gift_card_merchant_onboardings" ADD COLUMN IF NOT EXISTS "client_id" TEXT;
ALTER TABLE "gift_card_merchant_onboardings" ADD COLUMN IF NOT EXISTS "client_secret" TEXT;
ALTER TABLE "gift_card_merchant_onboardings" ADD COLUMN IF NOT EXISTS "webhook_url" TEXT;
ALTER TABLE "gift_card_merchant_onboardings" ADD COLUMN IF NOT EXISTS "allowed_currencies" TEXT[] NOT NULL DEFAULT ARRAY['NGN'];
ALTER TABLE "gift_card_merchant_onboardings" ADD COLUMN IF NOT EXISTS "capabilities" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "gift_card_merchant_onboardings" ADD COLUMN IF NOT EXISTS "per_transaction_limit" DECIMAL(14,2);
ALTER TABLE "gift_card_merchant_onboardings" ADD COLUMN IF NOT EXISTS "daily_limit" DECIMAL(14,2);
ALTER TABLE "gift_card_merchant_onboardings" ADD COLUMN IF NOT EXISTS "risk_config" JSONB NOT NULL DEFAULT '{}';
CREATE UNIQUE INDEX IF NOT EXISTS "gift_card_merchant_onboardings_client_id_key" ON "gift_card_merchant_onboardings"("client_id");
ALTER TABLE "gift_card_redemptions" ADD COLUMN IF NOT EXISTS "merchant_payment_id" INTEGER;
CREATE INDEX IF NOT EXISTS "gift_card_redemptions_merchant_payment_id_idx" ON "gift_card_redemptions"("merchant_payment_id");
