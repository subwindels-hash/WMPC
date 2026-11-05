-- ============================================================
-- WMPC: reconcile an existing install that recorded the superseded
-- refresh-token migration (checksum b3b7bcc…, the unguarded 2eb5f44b version)
-- with the committed migration (checksum 8882a840…, the guarded 002d724a version).
--
-- Purpose: make the data state and the tracking record match the committed
-- migration, so a later checksum-checking runner accepts the migration, and so
-- the fail-loud guard is what the database records. Nothing else changes.
--
-- Run ONLY after all of the following, each recorded in the change ticket:
--   1. Owner approval for this environment (this changes a revocation outcome
--      and a tracking record in that environment's database).
--   2. A logical backup of refresh_tokens and of _prisma_migrations was taken
--      and its row count and fingerprint were recorded (see the runbook).
--   3. The read-only checks in the runbook returned the stated values.
--
-- Run as the table owner (the migration role), NOT the runtime role. If the
-- table is FORCE ROW LEVEL SECURITY, this script raises and changes nothing;
-- a bypass role must then run it, under the same approval.
--
-- Single transaction: any error aborts everything, including the record update.
-- ============================================================
BEGIN;

-- A. Data step: identical to the committed migration body. Idempotent. Fails loudly.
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

-- B. Tracking record: change ONLY the stale checksum, and only for the exact
--    recorded row. Zero or many matched rows is an error, not a silent no-op.
DO $$
DECLARE
  affected INTEGER;
BEGIN
  UPDATE "_prisma_migrations"
     SET "checksum" = '8882a840c4b5f007a28f57d846cf6a30df2fe5ad8e4d951e3cdbca350a53780e'
   WHERE "migration_name" = '20261105100000_refresh_token_sha256_lookup'
     AND "checksum" = 'b3b7bccaa65d986fa91ea7818bc4e9ddc22f2825fdceb5b5c7709594992f1031'
     AND "finished_at" IS NOT NULL;
  GET DIAGNOSTICS affected = ROW_COUNT;
  IF affected = 0 THEN
    -- Already reconciled (checksum is the committed one) or unexpected state.
    IF NOT EXISTS (
      SELECT 1 FROM "_prisma_migrations"
       WHERE "migration_name" = '20261105100000_refresh_token_sha256_lookup'
         AND "checksum" = '8882a840c4b5f007a28f57d846cf6a30df2fe5ad8e4d951e3cdbca350a53780e'
    ) THEN
      RAISE EXCEPTION 'refresh-token reconciliation: tracking record is neither the superseded nor the committed checksum; stop and investigate';
    END IF;
  ELSIF affected <> 1 THEN
    RAISE EXCEPTION 'refresh-token reconciliation: expected 1 tracking row, updated %', affected;
  END IF;
END $$;

-- C. Postcondition, checked inside the transaction before commit.
DO $$
DECLARE
  live BIGINT;
BEGIN
  SELECT count(*) INTO live FROM "refresh_tokens"
   WHERE "is_revoked" = false AND "token_hash" !~ '^[0-9a-f]{64}$';
  IF live <> 0 THEN
    RAISE EXCEPTION 'refresh-token reconciliation postcondition failed: % legacy rows live', live;
  END IF;
END $$;

COMMIT;
