-- ============================================================
-- WMPC refresh-token identity fix (2026-11-05, security)
--
-- Refresh tokens were stored as bcrypt hashes and found by scanning every live
-- row of the user with bcrypt.compare. bcrypt reads only the first 72 bytes; for
-- user ids of five or more digits those bytes contain no tokenId, so distinct
-- sessions of one user compared equal. Logout could revoke the wrong session and
-- a logged-out token could still rotate.
--
-- The application stores SHA-256 hex digests of the exact refresh-token string in
-- the existing unique column token_hash (one row per session) and looks them up by
-- equality. A legacy bcrypt row can never match a digest lookup, so legacy rows are
-- inert even before this migration runs. This migration revokes them so they are
-- also not live in the database. A bcrypt match cannot prove which token was
-- presented, so they are revoked rather than upgraded. Affected users sign in once
-- more.
--
-- Safety properties:
--   * Data-only: no DDL. Digest rows (64 lowercase hex characters) are never touched.
--   * Idempotent: a second run updates zero rows and passes the post-check.
--   * Fails loudly, never silently: if refresh_tokens is FORCE ROW LEVEL SECURITY,
--     the owner cannot see the legacy rows. With row_security = off, Postgres raises
--     an error instead of reporting zero rows, and the post-check would also fail.
--     The migration then halts, and a DBA must run it under an approved role.
-- ============================================================
DO $$
DECLARE
  remaining BIGINT;
BEGIN
  PERFORM set_config('row_security', 'off', true);

  UPDATE "refresh_tokens"
     SET "is_revoked" = true
   WHERE "is_revoked" = false
     AND "token_hash" !~ '^[0-9a-f]{64}$';

  SELECT count(*) INTO remaining
    FROM "refresh_tokens"
   WHERE "is_revoked" = false
     AND "token_hash" !~ '^[0-9a-f]{64}$';

  IF remaining <> 0 THEN
    RAISE EXCEPTION 'refresh-token migration: % legacy rows remain live', remaining;
  END IF;
END $$;
