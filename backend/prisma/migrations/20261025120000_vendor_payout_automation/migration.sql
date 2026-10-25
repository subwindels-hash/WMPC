-- ============================================================
-- WMPC — Automatic Vendor Payout & Settlement System (2026-10-25)
--
-- Additive extension of the Session 31 settlement engine. Nothing is
-- re-implemented: the payout uses the existing vendor_settlements,
-- bank_transfer_instructions, wallet_ledger, escrow_ledger,
-- settlement_audit_entries and financial_domain_events tables. This migration
-- only adds
--   * the payout-clock trigger record (one per settlement, immutable),
--   * the provider-execution attempt log (idempotency + retry evidence),
--   * the provider webhook inbox (duplicate-webhook protection),
--   * duplicate-settlement protection (`settlement_key`, additive + nullable so
--     historical rows can never collide),
--   * evaluation/retry bookkeeping columns on vendor_settlements.
--
-- Idempotent: every statement is IF NOT EXISTS / additive.
-- ============================================================

-- ---------- 1. vendor_settlements: payout-engine bookkeeping ----------
ALTER TABLE "vendor_settlements"
  ADD COLUMN IF NOT EXISTS "settlement_key" TEXT,
  ADD COLUMN IF NOT EXISTS "payout_category" TEXT,
  ADD COLUMN IF NOT EXISTS "trigger_type" TEXT,
  ADD COLUMN IF NOT EXISTS "triggered_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "hold_code" TEXT,
  ADD COLUMN IF NOT EXISTS "payout_provider" TEXT,
  ADD COLUMN IF NOT EXISTS "attempt_count" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "next_retry_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "last_evaluated_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "review_flag" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "vendor_settlements_settlement_key_key"
  ON "vendor_settlements"("settlement_key");
CREATE INDEX IF NOT EXISTS "vendor_settlements_status_settlement_date_idx"
  ON "vendor_settlements"("status", "settlement_date");
CREATE INDEX IF NOT EXISTS "vendor_settlements_status_next_retry_at_idx"
  ON "vendor_settlements"("status", "next_retry_at");

-- ---------- 2. vendor_settlement_triggers ----------
CREATE TABLE IF NOT EXISTS "vendor_settlement_triggers" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "settlement_id" INTEGER NOT NULL,
  "vendor_id" INTEGER NOT NULL,
  "order_id" INTEGER,
  "payout_category" TEXT NOT NULL,
  "trigger_type" TEXT NOT NULL,
  "trigger_source" TEXT NOT NULL,
  "triggered_at" TIMESTAMP(3) NOT NULL,
  "delay_days" INTEGER NOT NULL DEFAULT 0,
  "due_at" TIMESTAMP(3) NOT NULL,
  "evidence" JSONB NOT NULL DEFAULT '{}',
  "actor_id" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "vendor_settlement_triggers_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "vendor_settlement_triggers_settlement_id_key"
  ON "vendor_settlement_triggers"("settlement_id");
CREATE INDEX IF NOT EXISTS "vendor_settlement_triggers_tenant_id_due_at_idx"
  ON "vendor_settlement_triggers"("tenant_id", "due_at");
CREATE INDEX IF NOT EXISTS "vendor_settlement_triggers_due_at_idx"
  ON "vendor_settlement_triggers"("due_at");

-- ---------- 3. vendor_payout_executions ----------
CREATE TABLE IF NOT EXISTS "vendor_payout_executions" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "settlement_id" INTEGER NOT NULL,
  "transfer_id" INTEGER,
  "vendor_id" INTEGER NOT NULL,
  "attempt" INTEGER NOT NULL DEFAULT 1,
  "provider" TEXT NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "provider_transfer_id" TEXT,
  "status" TEXT NOT NULL DEFAULT 'SUBMITTING',
  "request_payload" JSONB,
  "response_payload" JSONB,
  "error" TEXT,
  "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finished_at" TIMESTAMP(3),
  CONSTRAINT "vendor_payout_executions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "vendor_payout_executions_idempotency_key_key"
  ON "vendor_payout_executions"("idempotency_key");
CREATE INDEX IF NOT EXISTS "vendor_payout_executions_settlement_id_attempt_idx"
  ON "vendor_payout_executions"("settlement_id", "attempt");
CREATE INDEX IF NOT EXISTS "vendor_payout_executions_provider_status_idx"
  ON "vendor_payout_executions"("provider", "status");
CREATE INDEX IF NOT EXISTS "vendor_payout_executions_tenant_id_idx"
  ON "vendor_payout_executions"("tenant_id");

-- ---------- 4. payout_provider_events (webhook inbox) ----------
CREATE TABLE IF NOT EXISTS "payout_provider_events" (
  "id" SERIAL NOT NULL,
  "provider" TEXT NOT NULL,
  "provider_event_id" TEXT NOT NULL,
  "event_type" TEXT NOT NULL,
  "provider_transfer_id" TEXT,
  "transfer_ref" TEXT,
  "settlement_id" INTEGER,
  "tenant_id" INTEGER,
  "signature_valid" BOOLEAN NOT NULL DEFAULT false,
  "status" TEXT NOT NULL DEFAULT 'RECEIVED',
  "payload" JSONB NOT NULL DEFAULT '{}',
  "error" TEXT,
  "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processed_at" TIMESTAMP(3),
  CONSTRAINT "payout_provider_events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "payout_provider_events_provider_provider_event_id_key"
  ON "payout_provider_events"("provider", "provider_event_id");
CREATE INDEX IF NOT EXISTS "payout_provider_events_provider_status_idx"
  ON "payout_provider_events"("provider", "status");
CREATE INDEX IF NOT EXISTS "payout_provider_events_settlement_id_idx"
  ON "payout_provider_events"("settlement_id");
CREATE INDEX IF NOT EXISTS "payout_provider_events_tenant_id_idx"
  ON "payout_provider_events"("tenant_id");

-- ---------- 5. Row level security (same doctrine as the rest of the schema) ----------
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'vendor_settlement_triggers',
    'vendor_payout_executions',
    'payout_provider_events'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format($fmt$
      CREATE POLICY tenant_isolation ON %I FOR ALL TO wmpc_runtime
        USING (
          "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
          OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
          OR app_is_super_admin()
        )
        WITH CHECK (
          "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
          OR app_is_super_admin()
        )
    $fmt$, t);
  END LOOP;
END $$;
