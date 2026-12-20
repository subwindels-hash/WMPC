-- ============================================================
-- WMPC — Refresh-token families (proposal 2026-11-05 §10, implemented 2026-12-20)
--
-- Additive only. Three nullable columns on `refresh_tokens` plus one index:
--   family_id       — opaque UUID identifying one login's rotation chain
--   rotated_at      — set when the row was redeemed by rotation (reuse
--                     detection distinguishes these from logout/password-
--                     reset revocations, which leave it NULL)
--   revoked_reason  — 'REUSE_DETECTED' on reuse-driven revocations
--
-- Nullable columns without defaults are metadata-only changes in
-- PostgreSQL 17 (no table rewrite); the index build is the only step that
-- scales with table size. refresh_tokens is FORCE ROW LEVEL SECURITY —
-- plain ALTER TABLE as the table owner is policy-neutral (no policy or
-- FORCE change), and no existing row's checksum changes.
--
-- Lock discipline per proposal §10: fail fast rather than queue behind a
-- long transaction on a hot auth table.
-- ============================================================

SET lock_timeout = '5s';

ALTER TABLE "refresh_tokens" ADD COLUMN IF NOT EXISTS "family_id" UUID NULL;
ALTER TABLE "refresh_tokens" ADD COLUMN IF NOT EXISTS "rotated_at" TIMESTAMPTZ(3) NULL;
ALTER TABLE "refresh_tokens" ADD COLUMN IF NOT EXISTS "revoked_reason" TEXT NULL;
CREATE INDEX IF NOT EXISTS "refresh_tokens_family_id_idx" ON "refresh_tokens" ("family_id");
