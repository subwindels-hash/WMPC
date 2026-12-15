-- Mandatory email verification support. Existing verified accounts are
-- backfilled with their creation timestamp; existing unverified accounts get
-- a five-day deadline from migration application so they are not deleted
-- immediately due to their historical created_at.
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "email_verified_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "account_deletion_scheduled_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "email_verification_legal_hold" BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE "users"
SET "email_verified_at" = COALESCE("email_verified_at", "created_at")
WHERE "email_verified" = TRUE AND "email_verified_at" IS NULL;

UPDATE "users"
SET "account_deletion_scheduled_at" = COALESCE("account_deletion_scheduled_at", NOW() + INTERVAL '5 days')
WHERE "email_verified" = FALSE AND "is_demo" = FALSE;

CREATE INDEX IF NOT EXISTS "users_email_verification_cleanup_idx"
  ON "users" ("account_deletion_scheduled_at")
  WHERE "email_verified" = FALSE AND "email_verification_legal_hold" = FALSE AND "is_demo" = FALSE;
