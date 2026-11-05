# Refresh-token migration: recorded-checksum consistency and reconciliation — 2026-11-05

**Status: PROPOSAL + rehearsal evidence. Nothing here has been applied to any shared, staging, or production database.**
NOT_PRODUCTION_CERTIFIED stands. Approval is requested in §6.

Migration: `backend/prisma/migrations/20261105100000_refresh_token_sha256_lookup/migration.sql`
(committed HEAD version, sha256 `8882a840c4b5f007…`, introduced in `002d724a`).
Superseded version: `2eb5f44b` (sha256 `b3b7bccaa65d986f…`, unguarded UPDATE).

## 1. Summary

- A database that recorded the superseded version (`b3b7…`) and a database that recorded HEAD (`8882…`) disagree about the same migration name. Data state can still be correct; the record is what differs.
- The two repository runners treat that disagreement differently. The CI runner (`backend/scripts/pg-evidence/apply-migrations.mjs`) skips by name and exits 0. The Dockerfile runner (`backend/scripts/apply-migrations.mjs`) throws on checksum mismatch. The Helm pre-deploy job runs `npx prisma migrate deploy`, whose checksum behaviour was **not verified** (see §5).
- Local `wmpc`: data is final (0 live legacy rows), record is stale (`b3b7…`).
- Reconciliation procedure (`docs/ops/refresh-token-migration-reconciliation-2026-11-05.sql`) was tested on a synthetic copy that held 629,135 live legacy rows under the stale record. It revoked them, updated the record to `8882…`, left digest rows byte-identical, was a clean no-op on re-run, and was accepted by the checksum-checking runner.
- Recommendation: **Option C (reconciliation SQL, §4) for environments that already recorded `b3b7…`, plus the pre-deployment check in §3.** Option A (a new recheck migration) is the fallback if the owner rejects a data-touching manual step. Option B (editing the record without the data step) is rejected.

## 2. Corrected finding: what the old form does under FORCE RLS

An earlier draft said the old form "reported success while legacy rows stayed live" under FORCE RLS. Testing this session (rolled back, synthetic copy) refines that:

| Scenario (FORCE RLS, no tenant GUC) | `2eb5f44b` UPDATE (no guard) | `002d724a` committed (guarded) |
|---|---|---|
| Legacy rows are NULL-tenant (visible to the owner, fail the policy's WITH CHECK) | **Raises** `new row violates row-level security policy` | Raises `query would be affected by row-level security policy` |
| Legacy rows carry a tenant ID (hidden by USING when no tenant is set) | **Silent**: `rowCount = 0`, no error, all 629,135 legacy rows stay live | Raises (same as above) |

Cause: policy `tenant_isolation` has `USING` with a NULL-tenant branch but `WITH CHECK` without one. In both rows of the table, the committed version fails loud. The silent case is the one the guard exists for, and it is reproduced here (`force-silent.mjs`, rolled back).

Current production exposure is not measured here: the DB is `ENABLE` (not `FORCE`) RLS in local and rehearsal. Under ENABLE, the owner bypasses RLS and both versions work. The guard matters only if FORCE is applied later (`force-rls-cutover-plan.md`).

## 3. Pre-deployment check (read-only, run first, in every environment)

Run as the migration role. Record the output in the change ticket.

```sql
SELECT migration_name, checksum, finished_at IS NOT NULL AS finished
  FROM _prisma_migrations
 WHERE migration_name = '20261105100000_refresh_token_sha256_lookup';

SELECT count(*) AS live_legacy_rows
  FROM refresh_tokens
 WHERE is_revoked = false AND token_hash !~ '^[0-9a-f]{64}$';

SELECT relname, relrowsecurity, relforcerowsecurity
  FROM pg_class WHERE relname = 'refresh_tokens';
```

Decision table:

| Recorded checksum | Live legacy rows | Action |
|---|---|---|
| `8882a840…` | 0 | Nothing to do. |
| `8882a840…` | > 0 | Stop. Investigate: someone wrote legacy rows after the migration. |
| `b3b7bccaa65d…` | 0 | Data correct, record stale. Run reconciliation (§4) with approval. |
| `b3b7bccaa65d…` | > 0 | Run reconciliation (§4). Expect the revoke count in the approval. |
| none (not applied) | any | Normal deployment (§7 of the deployment plan). |

The live-legacy row count in §4 step 1 is the impact figure to show users before the one-time re-login.

## 4. Reconciliation procedure (for `b3b7…` records only; not run in production)

File: `docs/ops/refresh-token-migration-reconciliation-2026-11-05-v2.sql` (**v2, recommended**; v1 `refresh-token-migration-reconciliation-2026-11-05.sql` is kept for audit). Independent review and matrix: `reconciliation-script-review-2026-11-05.md`. v2 adds preconditions before any data change, a 5 s `lock_timeout`, an explicit FORCE/role check and a digest-row invariant. Single transaction:

- **A. Data step**: identical to the committed migration body (the guarded block). Raises if any live legacy row remains.
- **B. Record step**: changes `checksum` from `b3b7…` to `8882…` only for the exact stale row. Raises if zero or more than one row matches and the record is in neither state.
- **C. Postcondition**: 0 live legacy rows, checked before commit.

Steps (each needs the owner's written approval for that environment):

1. Run §3 and record the numbers.
2. Backup: `COPY refresh_tokens TO … WITH (FORMAT binary)` and `COPY _prisma_migrations TO … CSV HEADER`. Record row count and an `md5(string_agg(...))` fingerprint of `id || token_hash || is_revoked` ordered by `id`.
3. Run the SQL as the table owner (not the runtime role) in a session with a statement timeout suited to the table size. Expected: seconds per million rows, with all touched legacy rows locked for the transaction (see the deployment rehearsal).
4. Verify: §3 query 1 returns `8882…`; query 2 returns 0; digest-row fingerprint (`token_hash ~ '^[0-9a-f]{64}$'`) equals the step 2 value for those rows.
5. Run the checksum-checking runner (`backend/scripts/apply-migrations.mjs`) against the environment: expected "already applied, checksum verified" for all migrations.

Rollback of reconciliation: the record step can be reverted (`checksum` back to `b3b7…`) but this does not restore revoked rows. Data rollback is restore-from-backup only, with the trade-off in the deployment plan §5.2.

### 4.1 Rehearsal evidence (synthetic `wmpc_rehearsal`, 200,000 users, 1,000,000 refresh tokens)

| Check | Before | After |
|---|---|---|
| Recorded checksum | `b3b7bccaa65d` | `8882a840c4b5` |
| Live legacy rows | 629,135 | 0 |
| Digest rows (`300,665` total, `30,229` revoked) fingerprint | `cb69cc8e873d58de…` (backup) | `cb69cc8e873d58de…` (identical) |
| Reconciliation transaction | — | committed, 20.1 s wall (includes backups) |
| Re-run of reconciliation | — | committed, no-op, 7.8 s |
| Checksum-checking runner (`apply-migrations.mjs`, HEAD) | exit 1, checksum mismatch (before reconciliation, earlier step) | exit 0, all migrations "already applied, checksum verified" |
| FORCE-RLS probe, unguarded `2eb5f44b` UPDATE (rolled back) | silent 0 rows with tenant rows hidden; raises with NULL-tenant rows | — |
| FORCE-RLS probe, committed guarded UPDATE (rolled back) | raises in both cases | — |

Backups used: `/tmp/rehearsal/backup/recon-2026-11-05T09-56-00-331Z-refresh_tokens.copy` (1,000,000 rows, fingerprint `e5d8da4c…` over all rows before reconciliation).

Not tested: a production-size table; FORCE RLS applied before reconciliation (the procedure refuses to pass the data step under FORCE and must be run by a bypass role instead, per the header of the SQL file); a concurrent write load during the transaction (see deployment rehearsal §3, lock behaviour).

## 5. What is not verified here

- **Prisma `migrate deploy` checksum behaviour (now tested, on the WASM engine plus a scratch adapter patch).** On a disposable database holding the `b3b7…` record with 300 live legacy rows, the real `prisma migrate deploy` (CLI 6.19.3) exits 0 with "No pending migrations to apply", and `migrate status` reports "Database schema is up to date!". It does not compare checksums of applied migrations. The native engine could not be run here, so this is evidence for the WASM path only. Full record: `prisma-migrate-deploy-verification-2026-11-05.md`. Consequence: a deploy-only rollout would silently leave the superseded install unreconciled. §4 must run before deploy, and the checked runner (exit 1 on this record) is the only one of the three runners that would stop a rollout.
- Production runner choice: which runner the production pre-deploy job uses (`migrate-job.yaml` runs `prisma migrate deploy`; the Dockerfile uses the checksum-checking runner) has not been confirmed for the production image.

## 6. Options and decision requested

| Option | What it does | Risk | Recommendation |
|---|---|---|---|
| **C. Reconciliation (§4)** | One audited transaction; data step + record update; verified | Touches revocations and tracking record in that environment | **Recommended** for any environment with the `b3b7…` record |
| A. New recheck migration `20261105110000_refresh_token_legacy_revocation_recheck` | Idempotent data step committed as a migration; environments with the old record run it | Adds a pending migration to the deploy set; does not fix the record | Fallback if C is rejected |
| B. Edit the record only | Set `8882…` without the data step | Records a state that was not verified | **Rejected** |

Approval requested (not granted):
1. Use Option C for each environment that has the `b3b7…` record, after §3 is run and recorded.
2. Confirm that the owner accepts the revocations in §4 step 3 as part of the one-time re-login (deployment plan §3.2).

## 7. Local dev database state (not changed in this phase)

Local `wmpc`: data final (0 live legacy), record `b3b7…`. Not reconciled. Running §4 here is a metadata-plus-no-op change and can be done on request; it was not done so the shared test database stays as it was.
