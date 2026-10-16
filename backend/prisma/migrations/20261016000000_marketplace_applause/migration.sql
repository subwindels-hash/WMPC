-- ============================================================
-- Marketplace Applause / Live Clap-to-Engage (2026-10-16)
--
-- Live-stream and product-showcase engagement: viewers tap a floating
-- applause button, the platform records confirmed claps and broadcasts
-- the running total to everyone watching.
--
--   • applause_counters  ONE row per applaudable piece of content. The
--     server-authoritative total plus the per-content kill switch.
--   • content_applause   ONE row per (content, user). Lifetime claps, the
--     idempotency ref of the last accepted submission, and the sliding
--     rate-limit window.
--
-- Deliberately NO per-tap row: engagement is aggregated at write time, so a
-- viewer who applauds 200 times writes one row, and a retried request replays
-- an idempotency ref instead of double-counting.
--
-- Deliberately NO wallet / ledger / payment touchpoint: applause is an
-- engagement action and never moves money. Nothing here references wallets,
-- wallet_transactions, escrow or payment_transactions.
--
-- Both tables are tenant-scoped and get the same tenant_isolation policy as
-- every other tenant table. Idempotent throughout so it can be re-applied.
-- ============================================================

DO $$ BEGIN
  CREATE TYPE "ApplauseTargetType" AS ENUM ('LIVE_STREAM', 'STREAM_SESSION', 'PRODUCT');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS "applause_counters" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "target_type" "ApplauseTargetType" NOT NULL,
  "target_id" INTEGER NOT NULL,
  "applause_count" INTEGER NOT NULL DEFAULT 0,
  "unique_users" INTEGER NOT NULL DEFAULT 0,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "disabled_by" INTEGER,
  "disabled_at" TIMESTAMP(3),
  "peak_per_minute" INTEGER NOT NULL DEFAULT 0,
  "last_activity_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "applause_counters_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "content_applause" (
  "id" SERIAL NOT NULL,
  "tenant_id" INTEGER,
  "target_type" "ApplauseTargetType" NOT NULL,
  "target_id" INTEGER NOT NULL,
  "user_id" INTEGER NOT NULL,
  "clap_count" INTEGER NOT NULL DEFAULT 0,
  "last_client_ref" TEXT,
  "window_start" TIMESTAMP(3),
  "window_count" INTEGER NOT NULL DEFAULT 0,
  "burst_peak" INTEGER NOT NULL DEFAULT 0,
  "flagged" BOOLEAN NOT NULL DEFAULT false,
  "flag_reason" TEXT,
  "first_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "last_clap_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "content_applause_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "applause_counters_target_type_target_id_key" ON "applause_counters" ("target_type", "target_id");
CREATE INDEX IF NOT EXISTS "applause_counters_target_type_target_id_idx" ON "applause_counters" ("target_type", "target_id");
CREATE INDEX IF NOT EXISTS "applause_counters_tenant_id_idx" ON "applause_counters" ("tenant_id");

CREATE UNIQUE INDEX IF NOT EXISTS "content_applause_target_type_target_id_user_id_key" ON "content_applause" ("target_type", "target_id", "user_id");
CREATE INDEX IF NOT EXISTS "content_applause_user_id_idx" ON "content_applause" ("user_id");
CREATE INDEX IF NOT EXISTS "content_applause_target_type_target_id_idx" ON "content_applause" ("target_type", "target_id");
CREATE INDEX IF NOT EXISTS "content_applause_flagged_idx" ON "content_applause" ("flagged");
CREATE INDEX IF NOT EXISTS "content_applause_tenant_id_idx" ON "content_applause" ("tenant_id");

-- ---------- Row Level Security ----------

ALTER TABLE "applause_counters" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "applause_counters";
CREATE POLICY tenant_isolation ON "applause_counters" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

ALTER TABLE "content_applause" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "content_applause";
CREATE POLICY tenant_isolation ON "content_applause" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );
