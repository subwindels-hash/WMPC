-- ============================================================
-- WMPC — Instant gift-card redemption, wallet credit & withdrawal (2026-10-25)
--
-- The withdrawal engine already reserves funds atomically, dispatches a real
-- provider transfer, and only finalizes the wallet debit on a provider-confirmed
-- payout. What it could not record was the *supervision* around that money:
--
--   • why a request was (or was not) released automatically,
--   • which configured policy version authorised it,
--   • who cleared a risk exception,
--   • which centralized settlement-funding movement paid for it.
--
-- Every column below is additive and nullable (or has a safe default), so
-- existing rows keep their meaning and no historical balance moves.
--
--   review_status        NOT_REQUIRED | PENDING | APPROVED | REJECTED
--   policy_snapshot      the exact limits/fees used when the request was made
--   funding_movement_key the idempotency key of the funding-ledger booking
--
-- Nothing here is a second ledger: the wallet ledger stays authoritative for
-- the customer's balance and `marketplace_funding_entries` stays authoritative
-- for where the payout money came from.
-- ============================================================

ALTER TABLE "wallet_withdrawals"
  ADD COLUMN IF NOT EXISTS "review_status" TEXT NOT NULL DEFAULT 'NOT_REQUIRED',
  ADD COLUMN IF NOT EXISTS "review_reason" TEXT,
  ADD COLUMN IF NOT EXISTS "reviewed_by" INTEGER,
  ADD COLUMN IF NOT EXISTS "reviewed_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "risk_flags" JSONB,
  ADD COLUMN IF NOT EXISTS "policy_snapshot" JSONB,
  ADD COLUMN IF NOT EXISTS "funding_movement_key" TEXT,
  ADD COLUMN IF NOT EXISTS "funding_booked_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "funding_reversal_key" TEXT;

CREATE INDEX IF NOT EXISTS "wallet_withdrawals_review_status_created_at_idx"
  ON "wallet_withdrawals" ("review_status", "created_at");

CREATE INDEX IF NOT EXISTS "wallet_withdrawals_funding_movement_key_idx"
  ON "wallet_withdrawals" ("funding_movement_key");

-- Risk exceptions are the only manual gate; finance must be able to find them
-- without scanning every historical withdrawal.
CREATE INDEX IF NOT EXISTS "wallet_withdrawals_status_provider_status_idx"
  ON "wallet_withdrawals" ("status", "provider_status");
