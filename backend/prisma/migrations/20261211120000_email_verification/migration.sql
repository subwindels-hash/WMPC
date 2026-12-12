-- ============================================================
-- WMPC — Email Verification for Password Sign-ups (2026-12-11)
--
-- Additive only. No new table, no new model: `password_reset_tokens` already
-- carries everything a single-use email token needs (tenant_id, hashed token,
-- expiry, used flag). One `purpose` discriminator lets the same table serve
-- both auth flows, which is what keeps this change inside the feature freeze's
-- surface ceiling (models/enums/routes/pages are counted; columns are not).
--
--   PASSWORD_RESET      — existing reset link flow (unchanged behaviour)
--   EMAIL_VERIFICATION  — new "prove you own this address" flow
--
-- Existing rows default to PASSWORD_RESET, so the reset flow keeps working
-- without a backfill.
-- ============================================================

ALTER TABLE "password_reset_tokens"
  ADD COLUMN IF NOT EXISTS "purpose" TEXT NOT NULL DEFAULT 'PASSWORD_RESET';

-- Both flows look up live tokens by purpose; without this an unauthenticated
-- verification request would scan every reset token in the table.
CREATE INDEX IF NOT EXISTS "password_reset_tokens_purpose_index"
  ON "password_reset_tokens" ("purpose");
