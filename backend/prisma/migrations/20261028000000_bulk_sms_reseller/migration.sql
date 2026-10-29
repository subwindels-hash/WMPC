-- SMS reseller records are additive. No provider, credential or price is seeded.
CREATE TABLE IF NOT EXISTS "sms_provider_configs" (
  "id" SERIAL PRIMARY KEY, "code" TEXT NOT NULL UNIQUE, "api_url" TEXT NOT NULL,
  "secret_key_ref" TEXT, "is_enabled" BOOLEAN NOT NULL DEFAULT FALSE,
  "agreement_reference" TEXT, "timeout_ms" INTEGER NOT NULL DEFAULT 15000,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "sms_provider_timeout_check" CHECK ("timeout_ms" BETWEEN 1000 AND 60000)
);
CREATE TABLE IF NOT EXISTS "sms_price_rules" (
  "id" SERIAL PRIMARY KEY, "provider_id" INTEGER NOT NULL REFERENCES "sms_provider_configs"("id") ON DELETE RESTRICT,
  "message_type" TEXT NOT NULL, "user_id" INTEGER REFERENCES "users"("id") ON DELETE RESTRICT,
  "min_monthly_segments" INTEGER NOT NULL DEFAULT 0, "retail_kobo" INTEGER NOT NULL,
  "wholesale_kobo" INTEGER NOT NULL, "cost_reference" TEXT NOT NULL, "below_cost_reason" TEXT, "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
  "created_by" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "sms_price_type_check" CHECK ("message_type" IN ('TRANSACTIONAL', 'PROMOTIONAL', 'OTP')),
  CONSTRAINT "sms_price_nonnegative_check" CHECK ("retail_kobo" > 0 AND "wholesale_kobo" > 0 AND length(trim("cost_reference")) >= 10 AND "min_monthly_segments" >= 0),
  CONSTRAINT "sms_price_below_cost_check" CHECK ("retail_kobo" >= "wholesale_kobo" OR COALESCE(length(trim("below_cost_reason")), 0) >= 10)
);
CREATE INDEX IF NOT EXISTS "sms_price_rules_provider_id_message_type_is_active_idx" ON "sms_price_rules" ("provider_id", "message_type", "is_active");
CREATE INDEX IF NOT EXISTS "sms_price_rules_user_id_idx" ON "sms_price_rules" ("user_id");
CREATE TABLE IF NOT EXISTS "sms_accounts" (
  "id" SERIAL PRIMARY KEY, "tenant_id" INTEGER, "user_id" INTEGER NOT NULL UNIQUE REFERENCES "users"("id") ON DELETE RESTRICT,
  "status" TEXT NOT NULL DEFAULT 'PENDING', "review_note" TEXT, "reviewed_by" INTEGER REFERENCES "users"("id") ON DELETE RESTRICT,
  "reviewed_at" TIMESTAMP(3), "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "sms_account_status_check" CHECK ("status" IN ('PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'))
);
CREATE INDEX IF NOT EXISTS "sms_accounts_tenant_id_idx" ON "sms_accounts" ("tenant_id");
CREATE INDEX IF NOT EXISTS "sms_accounts_status_created_at_idx" ON "sms_accounts" ("status", "created_at");
CREATE TABLE IF NOT EXISTS "sms_sender_ids" (
  "id" SERIAL PRIMARY KEY, "tenant_id" INTEGER, "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "name" TEXT NOT NULL, "status" TEXT NOT NULL DEFAULT 'PENDING', "review_note" TEXT, "reviewed_by" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "sms_sender_status_check" CHECK ("status" IN ('PENDING', 'APPROVED', 'REJECTED')),
  UNIQUE ("user_id", "name")
);
CREATE INDEX IF NOT EXISTS "sms_sender_ids_tenant_id_idx" ON "sms_sender_ids" ("tenant_id");
CREATE INDEX IF NOT EXISTS "sms_sender_ids_status_idx" ON "sms_sender_ids" ("status");
CREATE TABLE IF NOT EXISTS "sms_contacts" (
  "id" SERIAL PRIMARY KEY, "tenant_id" INTEGER, "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "phone" TEXT NOT NULL, "display_name" TEXT, "consent_source" TEXT, "consent_at" TIMESTAMP(3), "opted_out_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL,
  UNIQUE ("user_id", "phone")
);
CREATE INDEX IF NOT EXISTS "sms_contacts_tenant_id_idx" ON "sms_contacts" ("tenant_id");
CREATE TABLE IF NOT EXISTS "sms_campaigns" (
  "id" SERIAL PRIMARY KEY, "tenant_id" INTEGER, "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "sender_id" INTEGER NOT NULL REFERENCES "sms_sender_ids"("id") ON DELETE RESTRICT,
  "provider_id" INTEGER NOT NULL REFERENCES "sms_provider_configs"("id") ON DELETE RESTRICT,
  "idempotency_key" TEXT NOT NULL, "request_hash" TEXT NOT NULL, "encrypted_body" TEXT NOT NULL,
  "message_type" TEXT NOT NULL, "encoding" TEXT NOT NULL, "segments" INTEGER NOT NULL,
  "recipient_count" INTEGER NOT NULL, "billable_segments" INTEGER NOT NULL, "retail_kobo" INTEGER NOT NULL, "wholesale_kobo" INTEGER NOT NULL,
  "total_kobo" INTEGER NOT NULL, "price_rule_id" INTEGER NOT NULL REFERENCES "sms_price_rules"("id") ON DELETE RESTRICT,
  "scheduled_at" TIMESTAMP(3) NOT NULL, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "sms_campaign_counts_check" CHECK ("segments" > 0 AND "recipient_count" > 0 AND "total_kobo" > 0),
  UNIQUE ("user_id", "idempotency_key")
);
CREATE INDEX IF NOT EXISTS "sms_campaigns_user_id_created_at_idx" ON "sms_campaigns" ("user_id", "created_at");
CREATE INDEX IF NOT EXISTS "sms_campaigns_tenant_id_idx" ON "sms_campaigns" ("tenant_id");
CREATE TABLE IF NOT EXISTS "sms_messages" (
  "id" SERIAL PRIMARY KEY, "tenant_id" INTEGER, "user_id" INTEGER NOT NULL REFERENCES "users"("id") ON DELETE RESTRICT,
  "campaign_id" INTEGER NOT NULL REFERENCES "sms_campaigns"("id") ON DELETE RESTRICT, "recipient" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'QUEUED', "retail_kobo" INTEGER NOT NULL, "provider_reference" TEXT NOT NULL UNIQUE,
  "provider_request_id" TEXT, "provider_status" TEXT, "actual_cost_kobo" INTEGER,
  "refunded_at" TIMESTAMP(3), "claimed_at" TIMESTAMP(3), "last_polled_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "sms_message_status_check" CHECK ("status" IN ('QUEUED', 'SENDING', 'ACCEPTED', 'SENT', 'DELIVERED', 'FAILED', 'REJECTED', 'UNKNOWN')),
  CONSTRAINT "sms_message_money_check" CHECK ("retail_kobo" > 0 AND ("actual_cost_kobo" IS NULL OR "actual_cost_kobo" >= 0)),
  UNIQUE ("campaign_id", "recipient")
);
CREATE INDEX IF NOT EXISTS "sms_messages_status_created_at_idx" ON "sms_messages" ("status", "created_at");
CREATE INDEX IF NOT EXISTS "sms_messages_user_id_created_at_idx" ON "sms_messages" ("user_id", "created_at");
CREATE INDEX IF NOT EXISTS "sms_messages_provider_request_id_idx" ON "sms_messages" ("provider_request_id");
CREATE INDEX IF NOT EXISTS "sms_messages_tenant_id_idx" ON "sms_messages" ("tenant_id");

-- Consistent tenant RLS, with service-level user_id ownership checks in addition.
DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['sms_accounts', 'sms_sender_ids', 'sms_contacts', 'sms_campaigns', 'sms_messages'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format($policy$CREATE POLICY tenant_isolation ON %I FOR ALL TO wmpc_runtime
      USING (tenant_id::text = NULLIF(current_setting('app.tenant_id', true), '') OR
        (tenant_id IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL) OR app_is_super_admin())
      WITH CHECK (tenant_id::text = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin())$policy$, t);
  END LOOP;
END $$;
GRANT SELECT, INSERT, UPDATE, DELETE ON "sms_provider_configs", "sms_price_rules", "sms_accounts", "sms_sender_ids", "sms_contacts", "sms_campaigns", "sms_messages" TO wmpc_runtime;
GRANT USAGE, SELECT ON SEQUENCE "sms_provider_configs_id_seq", "sms_price_rules_id_seq", "sms_accounts_id_seq", "sms_sender_ids_id_seq", "sms_contacts_id_seq", "sms_campaigns_id_seq", "sms_messages_id_seq" TO wmpc_runtime;
