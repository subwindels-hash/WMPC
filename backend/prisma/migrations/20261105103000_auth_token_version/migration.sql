-- F-02: server-side access-token revocation via per-user token version.
-- Existing access tokens carry no version claim and are rejected by the
-- auth middleware (fail-closed); users simply sign in again.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "auth_token_version" INTEGER NOT NULL DEFAULT 0;
