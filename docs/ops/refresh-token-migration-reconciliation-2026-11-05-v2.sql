-- ============================================================
-- WMPC: reconcile an existing install that recorded the superseded
-- refresh-token migration (checksum b3b7bcc…, the unguarded 2eb5f44b version)
-- with the committed migration (checksum 8882a840…, the guarded 002d724a version).
--
-- v2 (2026-11-05). Differences from v1 (refresh-token-migration-reconciliation-2026-11-05.sql):
--   * All preconditions run BEFORE any data change (fail fast, nothing to roll back).
--   * Explicit refusal under FORCE ROW LEVEL SECURITY unless the role bypasses RLS.
--   * lock_timeout set inside the transaction, so a blocked run fails instead of queuing.
--   * Digest-row invariant: count, revoked count and a fingerprint of every valid
--     SHA-256 digest row are captured before and compared after. Any change aborts.
--   * Migration record must match exactly one row in exactly one of the two known states.
--
-- Run ONLY after all of the following, each recorded in the change ticket:
--   1. Owner approval for this environment (this changes a revocation outcome and a
--      tracking record in that environment's database).
--   2. A binary backup of refresh_tokens and a CSV of _prisma_migrations were taken, with
--      row count and fingerprint recorded (see the runbook).
--   3. The read-only checks in the runbook returned the stated values.
--
-- Run as the table owner, or as a role with BYPASSRLS. Never as the runtime role.
-- Single transaction: any error aborts everything, including the record update.
-- ============================================================
BEGIN;

-- Bounded lock wait. A blocked run must fail, not queue behind live refresh traffic.
SET LOCAL lock_timeout = '5s';

-- 0. Preconditions. Nothing below this block changes data.
DO $$
DECLARE
  rec_count   INTEGER;
  rec_ck      TEXT;
  rec_done    BOOLEAN;
  forced      BOOLEAN;
  bypass      BOOLEAN;
  owner_name  TEXT;
BEGIN
  -- 0a. Role: owner, superuser, or BYPASSRLS. Never the runtime role.
  SELECT tableowner INTO owner_name FROM pg_tables
   WHERE schemaname = 'public' AND tablename = 'refresh_tokens';
  SELECT rolbypassrls OR rolsuper INTO bypass FROM pg_roles WHERE rolname = current_user;
  IF current_user <> owner_name AND NOT coalesce(bypass, false) THEN
    RAISE EXCEPTION 'refresh-token reconciliation: run as the table owner (%) or a BYPASSRLS role, not %',
      owner_name, current_user;
  END IF;

  -- 0b. FORCE RLS: the owner would see only visible rows. Refuse unless the role bypasses RLS.
  SELECT relforcerowsecurity INTO forced FROM pg_class
   WHERE oid = 'public.refresh_tokens'::regclass;
  IF forced AND NOT coalesce(bypass, false) THEN
    RAISE EXCEPTION 'refresh-token reconciliation: FORCE ROW LEVEL SECURITY is on; run as a BYPASSRLS role';
  END IF;

  -- 0c. Exact migration record: exactly one row, finished, in a known state.
  SELECT count(*) INTO rec_count FROM "_prisma_migrations"
   WHERE "migration_name" = '20261105100000_refresh_token_sha256_lookup';
  IF rec_count <> 1 THEN
    RAISE EXCEPTION 'refresh-token reconciliation: expected 1 tracking row, found %', rec_count;
  END IF;

  SELECT "checksum", "finished_at" IS NOT NULL INTO rec_ck, rec_done FROM "_prisma_migrations"
   WHERE "migration_name" = '20261105100000_refresh_token_sha256_lookup';
  IF NOT rec_done THEN
    RAISE EXCEPTION 'refresh-token reconciliation: migration is recorded but not finished; investigate first';
  END IF;
  IF rec_ck NOT IN (
       'b3b7bccaa65d986fa91ea7818bc4e9ddc22f2825fdceb5b5c7709594992f1031',  -- superseded (2eb5f44b)
       '8882a840c4b5f007a28f57d846cf6a30df2fe5ad8e4d951e3cdbca350a53780e'   -- committed (002d724a)
     ) THEN
    RAISE EXCEPTION 'refresh-token reconciliation: tracking checksum is neither known state (%); stop and investigate', rec_ck;
  END IF;
END $$;

-- 0d. Digest-row snapshot: every valid SHA-256 digest row, with its revoked flag.
CREATE TEMP TABLE recon_digest_before ON COMMIT DROP AS
  SELECT count(*)::BIGINT AS n,
         count(*) FILTER (WHERE "is_revoked")::BIGINT AS revoked,
         md5(coalesce(string_agg("id"::text || ':' || "token_hash" || ':' || "is_revoked"::text,
                                 ',' ORDER BY "id"), '')) AS fp
    FROM "refresh_tokens"
   WHERE "token_hash" ~ '^[0-9a-f]{64}$';

-- A. Data step: the committed migration body, with row_security off. Idempotent.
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
    RAISE EXCEPTION 'refresh-token reconciliation: % legacy rows remain live', remaining;
  END IF;
END $$;

-- B. Tracking record: change only the superseded checksum, only for the exact row.
--    Already-committed checksum is a no-op (the re-run case).
UPDATE "_prisma_migrations"
   SET "checksum" = '8882a840c4b5f007a28f57d846cf6a30df2fe5ad8e4d951e3cdbca350a53780e'
 WHERE "migration_name" = '20261105100000_refresh_token_sha256_lookup'
   AND "checksum" = 'b3b7bccaa65d986fa91ea7818bc4e9ddc22f2825fdceb5b5c7709594992f1031'
   AND "finished_at" IS NOT NULL;

-- C. Postconditions, checked before commit.
DO $$
DECLARE
  live     BIGINT;
  ck       TEXT;
  after_n  BIGINT;
  after_r  BIGINT;
  after_fp TEXT;
  b        RECORD;
BEGIN
  SELECT count(*) INTO live FROM "refresh_tokens"
   WHERE "is_revoked" = false AND "token_hash" !~ '^[0-9a-f]{64}$';
  IF live <> 0 THEN
    RAISE EXCEPTION 'refresh-token reconciliation postcondition: % legacy rows live', live;
  END IF;

  SELECT "checksum" INTO ck FROM "_prisma_migrations"
   WHERE "migration_name" = '20261105100000_refresh_token_sha256_lookup';
  IF ck <> '8882a840c4b5f007a28f57d846cf6a30df2fe5ad8e4d951e3cdbca350a53780e' THEN
    RAISE EXCEPTION 'refresh-token reconciliation postcondition: tracking checksum is not the committed one';
  END IF;

  SELECT count(*)::BIGINT AS n,
         count(*) FILTER (WHERE "is_revoked")::BIGINT AS revoked,
         md5(coalesce(string_agg("id"::text || ':' || "token_hash" || ':' || "is_revoked"::text,
                                 ',' ORDER BY "id"), '')) AS fp
    INTO after_n, after_r, after_fp
    FROM "refresh_tokens"
   WHERE "token_hash" ~ '^[0-9a-f]{64}$';
  SELECT * INTO b FROM recon_digest_before;
  IF after_n <> b.n OR after_r <> b.revoked OR after_fp IS DISTINCT FROM b.fp THEN
    RAISE EXCEPTION 'refresh-token reconciliation: valid digest rows changed (before % rows / % revoked, after % / %)',
      b.n, b.revoked, after_n, after_r;
  END IF;
END $$;

COMMIT;
