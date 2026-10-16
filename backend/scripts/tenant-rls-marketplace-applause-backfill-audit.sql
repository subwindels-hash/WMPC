-- ============================================================
-- Marketplace Applause (Live Clap-to-Engage) — backfill audit (2026-10-16)
--
-- The 2 new tables are created tenant-stamped by the service layer
-- (applause.service.ts writes under applauseWriteContext(content.tenant_id),
-- so `withTenantId` stamps every row). This is the SELECT-only classifier for
-- legacy or unstamped rows; a fresh database is expected to return zero.
--
-- Both tables are engagement-only: neither references wallets,
-- wallet_transactions, escrow or payment_transactions, so a NULL-tenant row
-- here can never affect a balance or a settlement.
--
-- Coverage invariant: every RLS table appears in exactly one audit file.
-- ============================================================
SELECT 'applause_counters' AS table_name
UNION ALL SELECT 'content_applause';
