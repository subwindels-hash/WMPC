-- ============================================================
-- WMPC Auction Module — Rollback (Session 37)
-- Reverses backend/prisma/migrations/20261020000000_auction_system
--
-- Run ONLY after auction data is no longer needed (archive first).
-- The drop order respects FK dependencies: orders → auction
-- references first, then leaf tables, then parents.
-- ============================================================

-- Detach additive columns from existing tables.
ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "orders_auction_winner_id_fkey";
ALTER TABLE "orders" DROP CONSTRAINT IF EXISTS "orders_auction_id_fkey";
ALTER TABLE "orders" DROP COLUMN IF EXISTS "auction_winner_id";
ALTER TABLE "orders" DROP COLUMN IF EXISTS "auction_id";
ALTER TABLE "products" DROP COLUMN IF EXISTS "sale_mode";

-- Leaf tables first (they hold FKs into auctions/users/orders).
DROP TABLE IF EXISTS "auction_watchers" CASCADE;
DROP TABLE IF EXISTS "auction_events" CASCADE;
DROP TABLE IF EXISTS "auction_winners" CASCADE;
DROP TABLE IF EXISTS "auction_bids" CASCADE;
DROP TABLE IF EXISTS "auctions" CASCADE;

-- Enum types (FraudAlertType values are additive; PostgreSQL has no
-- simple "remove enum value", so the three auction alert types remain
-- inert in the type but unused — acceptable for a rollback window).
DROP TYPE IF EXISTS "AuctionWinnerStatus";
DROP TYPE IF EXISTS "AuctionBidStatus";
DROP TYPE IF EXISTS "AuctionStatus";
DROP TYPE IF EXISTS "AuctionMode";
