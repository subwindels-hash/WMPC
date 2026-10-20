-- ============================================================
-- WMPC Additive Migration — Auction Module (Session 37)
-- Product Bidding & Highest-Bidder-Win Auction System
--
-- Scope:
--   • New tables: auctions, auction_bids, auction_winners,
--     auction_events, auction_watchers
--   • Additive columns: products.sale_mode, orders.auction_id,
--     orders.auction_winner_id
--   • Tenant-isolation RLS policies on every new table
--     (same predicate pattern as the tenant RLS foundation).
--
-- Purely additive: no existing column is altered or dropped,
-- so the baseline DDL hash is unchanged and the migration is
-- safe to roll forward. Rollback script:
--   backend/scripts/auction-rollback.sql
-- ============================================================

-- ---------- Enums ----------
DO $$ BEGIN
  CREATE TYPE "AuctionMode" AS ENUM ('AUCTION', 'AUCTION_BUY_NOW');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "AuctionStatus" AS ENUM (
    'DRAFT', 'SCHEDULED', 'ACTIVE', 'ENDING',
    'ENDED_AWAITING_PAYMENT', 'PAYMENT_PENDING', 'SOLD',
    'ENDED_NO_BIDS', 'ENDED_RESERVE_NOT_MET',
    'WINNER_PAYMENT_EXPIRED', 'UNSOLD', 'CANCELLED', 'DISPUTED'
  );
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "AuctionBidStatus" AS ENUM ('ACTIVE', 'OUTBID', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  CREATE TYPE "AuctionWinnerStatus" AS ENUM ('PENDING_PAYMENT', 'PAID', 'EXPIRED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- ---------- Fraud enum extension (self-bid / shill / pattern) ----------
ALTER TYPE "FraudAlertType" ADD VALUE IF NOT EXISTS 'AUCTION_SELF_BID';
ALTER TYPE "FraudAlertType" ADD VALUE IF NOT EXISTS 'AUCTION_SHILL_BIDDING';
ALTER TYPE "FraudAlertType" ADD VALUE IF NOT EXISTS 'AUCTION_SUSPICIOUS_PATTERN';

-- ---------- auctions ----------
CREATE TABLE IF NOT EXISTS "auctions" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "product_id" INTEGER NOT NULL UNIQUE,
  "vendor_id" INTEGER NOT NULL,
  "mode" "AuctionMode" NOT NULL DEFAULT 'AUCTION',
  "status" "AuctionStatus" NOT NULL DEFAULT 'DRAFT',
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "start_price" DECIMAL(12,2) NOT NULL,
  "min_increment" DECIMAL(12,2) NOT NULL,
  "reserve_price" DECIMAL(12,2),
  "buy_now_price" DECIMAL(12,2),
  "buy_now_available" BOOLEAN NOT NULL DEFAULT true,
  "starts_at" TIMESTAMP(3) NOT NULL,
  "ends_at" TIMESTAMP(3) NOT NULL,
  "original_ends_at" TIMESTAMP(3) NOT NULL,
  "anti_sniping_enabled" BOOLEAN NOT NULL DEFAULT false,
  "anti_sniping_window_minutes" INTEGER NOT NULL DEFAULT 2,
  "anti_sniping_extension_minutes" INTEGER NOT NULL DEFAULT 2,
  "max_extensions" INTEGER,
  "extension_count" INTEGER NOT NULL DEFAULT 0,
  "payment_deadline_minutes" INTEGER NOT NULL DEFAULT 1440,
  "rules" JSONB,
  "current_bid_id" INTEGER,
  "current_price" DECIMAL(12,2),
  "bid_count" INTEGER NOT NULL DEFAULT 0,
  "winner_bid_id" INTEGER,
  "fallback_depth" INTEGER NOT NULL DEFAULT 0,
  "ended_at" TIMESTAMP(3),
  "cancelled_at" TIMESTAMP(3),
  "cancelled_by" INTEGER,
  "cancel_reason" TEXT,
  "final_price" DECIMAL(12,2),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "auctions_current_bid_id_key" ON "auctions"("current_bid_id");
CREATE UNIQUE INDEX IF NOT EXISTS "auctions_winner_bid_id_key" ON "auctions"("winner_bid_id");
CREATE INDEX IF NOT EXISTS "auctions_vendor_id_idx" ON "auctions"("vendor_id");
CREATE INDEX IF NOT EXISTS "auctions_status_idx" ON "auctions"("status");
CREATE INDEX IF NOT EXISTS "auctions_starts_at_idx" ON "auctions"("starts_at");
CREATE INDEX IF NOT EXISTS "auctions_ends_at_idx" ON "auctions"("ends_at");
CREATE INDEX IF NOT EXISTS "auctions_tenant_id_idx" ON "auctions"("tenant_id");

-- ---------- auction_bids ----------
CREATE TABLE IF NOT EXISTS "auction_bids" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "auction_id" INTEGER NOT NULL,
  "bidder_id" INTEGER NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "status" "AuctionBidStatus" NOT NULL DEFAULT 'ACTIVE',
  "idempotency_key" TEXT UNIQUE,
  "accepted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ip_address" TEXT,
  "device_fingerprint" TEXT,
  "metadata" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Winning-bid ordering: amount desc, then FIRST server-accepted
-- bid wins the tie (published default tie-break rule).
CREATE INDEX IF NOT EXISTS "auction_bids_amount_time_idx"
  ON "auction_bids"("auction_id", "amount" DESC, "accepted_at" ASC);
CREATE INDEX IF NOT EXISTS "auction_bids_auction_id_idx" ON "auction_bids"("auction_id");
CREATE INDEX IF NOT EXISTS "auction_bids_bidder_id_idx" ON "auction_bids"("bidder_id");
CREATE INDEX IF NOT EXISTS "auction_bids_accepted_at_idx" ON "auction_bids"("accepted_at");
CREATE INDEX IF NOT EXISTS "auction_bids_tenant_id_idx" ON "auction_bids"("tenant_id");

-- ---------- auction_winners ----------
CREATE TABLE IF NOT EXISTS "auction_winners" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "auction_id" INTEGER NOT NULL,   -- NOT unique: an auction keeps one row per
                                   -- winner ATTEMPT (see auction_winners_one_live)
  "winning_bid_id" INTEGER UNIQUE, -- nullable: Buy Now wins without a bid row
  "bidder_id" INTEGER NOT NULL,
  "final_amount" DECIMAL(12,2) NOT NULL,
  "status" "AuctionWinnerStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
  "payment_deadline" TIMESTAMP(3) NOT NULL,
  "paid_at" TIMESTAMP(3),
  "expired_at" TIMESTAMP(3),
  "order_id" INTEGER UNIQUE,
  "fallback_offered" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL
);

-- At most ONE live attempt per auction. Expired/forfeited attempts stay in the
-- table as history, so a fallback winner does not overwrite the record of who
-- won first or which order belonged to them.
CREATE UNIQUE INDEX IF NOT EXISTS "auction_winners_one_live"
  ON "auction_winners"("auction_id")
  WHERE "status" IN ('PENDING_PAYMENT', 'PAID');

CREATE INDEX IF NOT EXISTS "auction_winners_auction_id_status_idx" ON "auction_winners"("auction_id", "status");
CREATE INDEX IF NOT EXISTS "auction_winners_bidder_id_idx" ON "auction_winners"("bidder_id");
CREATE INDEX IF NOT EXISTS "auction_winners_status_idx" ON "auction_winners"("status");
CREATE INDEX IF NOT EXISTS "auction_winners_payment_deadline_idx" ON "auction_winners"("payment_deadline");
CREATE INDEX IF NOT EXISTS "auction_winners_tenant_id_idx" ON "auction_winners"("tenant_id");

-- ---------- auction_events ----------
CREATE TABLE IF NOT EXISTS "auction_events" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "auction_id" INTEGER NOT NULL,
  "event_type" TEXT NOT NULL,
  "actor_id" INTEGER,
  "actor_role" TEXT,
  "metadata" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "auction_events_auction_id_idx" ON "auction_events"("auction_id");
CREATE INDEX IF NOT EXISTS "auction_events_event_type_idx" ON "auction_events"("event_type");
CREATE INDEX IF NOT EXISTS "auction_events_created_at_idx" ON "auction_events"("created_at");
CREATE INDEX IF NOT EXISTS "auction_events_tenant_id_idx" ON "auction_events"("tenant_id");

-- ---------- auction_watchers ----------
CREATE TABLE IF NOT EXISTS "auction_watchers" (
  "id" SERIAL PRIMARY KEY,
  "tenant_id" INTEGER,
  "auction_id" INTEGER NOT NULL,
  "user_id" INTEGER NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX IF NOT EXISTS "auction_watchers_auction_id_user_id_key"
  ON "auction_watchers"("auction_id", "user_id");
CREATE INDEX IF NOT EXISTS "auction_watchers_user_id_idx" ON "auction_watchers"("user_id");
CREATE INDEX IF NOT EXISTS "auction_watchers_tenant_id_idx" ON "auction_watchers"("tenant_id");

-- ---------- Additive columns on existing tables ----------
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "sale_mode" TEXT NOT NULL DEFAULT 'BUY_NOW';
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "auction_id" INTEGER;
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "auction_winner_id" INTEGER UNIQUE;
CREATE INDEX IF NOT EXISTS "orders_auction_id_idx" ON "orders"("auction_id");

-- ---------- Foreign keys ----------
DO $$ BEGIN
  ALTER TABLE "auctions" ADD CONSTRAINT "auctions_product_id_fkey"
    FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "auctions" ADD CONSTRAINT "auctions_vendor_id_fkey"
    FOREIGN KEY ("vendor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "auctions" ADD CONSTRAINT "auctions_current_bid_id_fkey"
    FOREIGN KEY ("current_bid_id") REFERENCES "auction_bids"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "auctions" ADD CONSTRAINT "auctions_winner_bid_id_fkey"
    FOREIGN KEY ("winner_bid_id") REFERENCES "auction_bids"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "auction_bids" ADD CONSTRAINT "auction_bids_auction_id_fkey"
    FOREIGN KEY ("auction_id") REFERENCES "auctions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "auction_bids" ADD CONSTRAINT "auction_bids_bidder_id_fkey"
    FOREIGN KEY ("bidder_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "auction_winners" ADD CONSTRAINT "auction_winners_auction_id_fkey"
    FOREIGN KEY ("auction_id") REFERENCES "auctions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "auction_winners" ADD CONSTRAINT "auction_winners_winning_bid_id_fkey"
    FOREIGN KEY ("winning_bid_id") REFERENCES "auction_bids"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "auction_winners" ADD CONSTRAINT "auction_winners_bidder_id_fkey"
    FOREIGN KEY ("bidder_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "auction_winners" ADD CONSTRAINT "auction_winners_order_id_fkey"
    FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "auction_events" ADD CONSTRAINT "auction_events_auction_id_fkey"
    FOREIGN KEY ("auction_id") REFERENCES "auctions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "auction_watchers" ADD CONSTRAINT "auction_watchers_auction_id_fkey"
    FOREIGN KEY ("auction_id") REFERENCES "auctions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "auction_watchers" ADD CONSTRAINT "auction_watchers_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "orders" ADD CONSTRAINT "orders_auction_id_fkey"
    FOREIGN KEY ("auction_id") REFERENCES "auctions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

DO $$ BEGIN
  ALTER TABLE "orders" ADD CONSTRAINT "orders_auction_winner_id_fkey"
    FOREIGN KEY ("auction_winner_id") REFERENCES "auction_winners"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN null; END $$;

-- ---------- Tenant RLS (same predicate as the foundation migration) ----------
-- auctions
ALTER TABLE "auctions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "auctions" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "auctions";
CREATE POLICY tenant_isolation ON "auctions" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- auction_bids
ALTER TABLE "auction_bids" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "auction_bids" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "auction_bids";
CREATE POLICY tenant_isolation ON "auction_bids" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- auction_winners
ALTER TABLE "auction_winners" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "auction_winners" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "auction_winners";
CREATE POLICY tenant_isolation ON "auction_winners" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- auction_events
ALTER TABLE "auction_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "auction_events" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "auction_events";
CREATE POLICY tenant_isolation ON "auction_events" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

-- auction_watchers
ALTER TABLE "auction_watchers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "auction_watchers" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "auction_watchers";
CREATE POLICY tenant_isolation ON "auction_watchers" FOR ALL TO wmpc_runtime
  USING (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL)
    OR app_is_super_admin()
  )
  WITH CHECK (
    "tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '')
    OR app_is_super_admin()
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON "auctions", "auction_bids", "auction_winners", "auction_events", "auction_watchers" TO wmpc_runtime;
GRANT USAGE, SELECT ON SEQUENCE "auctions_id_seq", "auction_bids_id_seq", "auction_winners_id_seq", "auction_events_id_seq", "auction_watchers_id_seq" TO wmpc_runtime;
