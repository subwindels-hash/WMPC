-- ============================================================
-- Auction Module (Product Bidding & Highest-Bidder-Win) — backfill audit (2026-10-20)
--
-- The 5 new auction tables are tenant-stamped by the service layer:
-- every create payload passes through `withTenantId`, and the lifecycle
-- job writes under each auction row's OWN tenant GUC (never a NULL
-- context), so new rows are attributed at insert time.
--
-- This is the SELECT-only classifier for legacy or unstamped rows; a
-- fresh database is expected to return zero.
--
-- Financial isolation: none of these tables holds or moves money.
-- `auction_bids` records an OFFER only; no wallet, escrow or payment
-- row is created at bid time. `auction_winners.final_amount` is a
-- price snapshot; the authoritative charge lives on the linked WMPC
-- order + payment transaction + escrow ledger. A NULL-tenant row here
-- therefore cannot alter a balance or a settlement, but it would break
-- tenant isolation of bid history, so it is classified like any other
-- tenant-scoped commerce table.
--
-- Coverage invariant: every RLS table appears in exactly one audit file.
-- ============================================================
SELECT 'auctions' AS table_name
UNION ALL SELECT 'auction_bids'
UNION ALL SELECT 'auction_winners'
UNION ALL SELECT 'auction_events'
UNION ALL SELECT 'auction_watchers';
