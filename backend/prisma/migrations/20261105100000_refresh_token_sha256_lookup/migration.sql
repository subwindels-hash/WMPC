-- ============================================================
-- WMPC refresh-token identity fix (2026-11-05, security)
--
-- Refresh tokens were stored as bcrypt hashes and found by scanning every
-- live row of the user with bcrypt.compare. bcrypt reads only the first 72
-- bytes; for user ids of five or more digits those bytes contain no tokenId,
-- so distinct sessions of one user compared equal. Logout could revoke the
-- wrong session and a logged-out token could still rotate.
--
-- The application now stores SHA-256 hex digests of the exact refresh-token
-- string in the existing unique column token_hash and looks them up by equality
-- (one row per session). Legacy bcrypt rows cannot be attributed safely: a
-- bcrypt match does not prove which token was presented, so they are revoked
-- rather than accepted. Affected users sign in once more; new sessions and
-- multi-device sessions work as before.
--
-- Data-only and idempotent. Digest rows (64 lowercase hex characters) are never
-- touched. No DDL: token_hash is already UNIQUE.
-- ============================================================
UPDATE "refresh_tokens"
SET "is_revoked" = true
WHERE "is_revoked" = false
  AND "token_hash" !~ '^[0-9a-f]{64}$';
