# Independent review of the refresh-token reconciliation script, 2026-11-05

**Status: review record. NOT_PRODUCTION_CERTIFIED. Nothing has been run against the shared local database or any production database.**

Scripts reviewed:
- **v1** `docs/ops/refresh-token-migration-reconciliation-2026-11-05.sql` (committed earlier, unchanged).
- **v2** `docs/ops/refresh-token-migration-reconciliation-2026-11-05-v2.sql` (new; proposed replacement; uncommitted at the time of writing, see §6).

Test harness: `/tmp/pcli/matrix.mjs`. Each scenario ran on its own database cloned from a fresh migrated database (`pcli_a7p`), with synthetic rows from `seed-small.mjs`. Every run connected as the owner role `wmpc` unless the scenario names another role. Results: `docs/ops/evidence/reconciliation-matrix-2026-11-05.json`.

## 1. Findings on v1

| # | Severity | Finding | Evidence |
|---|---|---|---|
| F1 | Medium | **Preconditions run after the data change.** A refusal on an unknown record state happens only after the legacy rows were revoked inside the transaction; the refusal relies on rollback alone. Correct end state, but it takes row locks and changes data first. | S4, S5: refused and rolled back; legacy rows unchanged afterwards. |
| F2 | Medium | **No `lock_timeout`.** A reconciliation that meets a live refresh-token lock waits without a bound. The script has no bound of its own, so the wait is only as long as the caller's timeout. | S9: v1 waited 8.0 s and was stopped only by an external `statement_timeout` prefix. v2 refuses after 5.0 s with `55P03`. |
| F3 | High | **No digest-row invariant.** Nothing in v1 checks that valid SHA-256 digest rows are unchanged. v1 is correct today by construction (its UPDATE filter excludes digest rows), but a trigger, a later edit, or a future version would not be caught. | S10: a statement trigger revoked one digest row during the run. **v1 committed** with the digest fingerprint changed (40 → 41 revoked). |
| F4 | Low | **FORCE RLS is detected only as a side effect.** Under FORCE, the owner's UPDATE raises an RLS error, which is safe but unclear to an operator. | S6, S6b: refused with `query would be affected by row-level security policy`. Safe; the message does not say why. |
| F5 | Low | **Role check is implicit.** The runtime role is refused only because RLS hides rows and the UPDATE fails. | S8: refused with the RLS error. Safe; not explicit. |

Points verified as correct in v1 (no change needed):
- **Exact record matching**: the tracking UPDATE matches migration name, superseded checksum and `finished_at IS NOT NULL` (S1, S3).
- **Refusal of unknown states**: unapplied record (S4) and unknown checksum (S5) both refuse and roll back; legacy rows stay live.
- **Idempotency**: re-run on a committed database is a no-op (S2); v2 run twice is a no-op (S11).
- **Converges legacy writes after the migration**: 40 legacy rows written after the migration are revoked on a committed record (S3).
- **Owner and BYPASSRLS roles work under FORCE**: a BYPASSRLS role revokes all 60 rows (S7).
- **Digest rows are unchanged by the normal path** in every committed run (`digestFpSame` true in S1, S3, S6, S7, S11).

## 2. What v2 changes

1. **Preconditions first (F1).** Role check (owner, superuser or BYPASSRLS), explicit FORCE check, exactly one tracking row, finished, checksum in one of the two known states. Nothing is changed until these pass.
2. **Bounded lock wait (F2).** `SET LOCAL lock_timeout = '5s'`. A blocked run fails and rolls back; the caller retries in a quieter window. This bounds the wait for locks, not the duration of a statement that has the locks.
3. **Digest-row invariant (F3).** Count, revoked count and an md5 fingerprint over `id:token_hash:is_revoked` of every valid digest row are captured before the data step and compared after the postconditions. Any difference raises and rolls back.
4. **Explicit FORCE and role messages (F4, F5).**
5. Data step, tracking update and postconditions are otherwise the same as v1.

## 3. Matrix results

Columns: legacy rows before → after; record before → after; `digest same` = valid digest fingerprint unchanged.

| Scenario | v1 | v2 | Legacy before→after (v2) | Digest same (v2) | Record (v2) |
|---|---|---|---|---|---|
| S1 superseded record + live legacy | COMMITTED | COMMITTED | 300 → 0 | yes | b3b7 → 8882 |
| S2 committed record, clean | COMMITTED (no-op) | COMMITTED (no-op) | 0 → 0 | yes | 8882 → 8882 |
| S3 committed record + legacy written after migration | COMMITTED | COMMITTED | 40 → 0 | yes | 8882 → 8882 |
| S4 migration record absent | REFUSED (after data step, rolled back) | REFUSED (precondition: "expected 1 tracking row, found 0") | 50 → 50 | yes | none |
| S5 unknown checksum | REFUSED (after data step, rolled back) | REFUSED (precondition) | 25 → 25 | yes | unchanged |
| S6 FORCE RLS, owner | REFUSED (RLS error) | REFUSED (precondition: run as BYPASSRLS) | 60 → 60 | yes | unchanged |
| S6b FORCE RLS, owner, all legacy rows tenant-scoped | REFUSED (RLS error) | REFUSED (precondition) | 60 → 60 | yes | unchanged |
| S7 FORCE RLS, BYPASSRLS role | COMMITTED | COMMITTED | 60 → 0 | yes | b3b7 → 8882 |
| S8 runtime role (NOBYPASSRLS) | REFUSED (RLS error) | REFUSED (precondition: run as owner or BYPASSRLS) | 60 → 60 | yes | unchanged |
| S9 lock held by a writer | REFUSED after 8.0 s (external statement_timeout) | REFUSED after 5.0 s (`55P03`, lock_timeout) | 60 → 60 | yes | unchanged |
| S10 tamper: a trigger changes a digest row | **COMMITTED, digest changed** (40 → 41 revoked) | **REFUSED** ("valid digest rows changed (before 80 rows / 40 revoked, after 80 / 41)") | 60 → 60 (v2) | **no (v1)** / yes (v2) | unchanged (v2) |
| S11 v2 run twice | — | COMMITTED then COMMITTED | 60 → 0 | yes | b3b7 → 8882 |

Notes on the matrix:
- The first matrix run connected as `postgres` (a superuser, which bypasses RLS). That run was discarded: superusers bypass FORCE, so S6 committed by mistake. The published matrix is the second run, in which every non-role scenario connects as the owner `wmpc`.
- An earlier state-preparation step used a faulty string substitution and set up the wrong states. Those results were discarded, and the states were rebuilt before the matrix ran.

## 4. Operational notes (not verified here)

- **`psql` path.** `psql` is not installed in the sandbox. The matrix ran the script through the `pg` client as one multi-statement query. For the operator, run with `psql -v ON_ERROR_STOP=1 -f <file>` so the first error stops the script. Without `ON_ERROR_STOP`, `psql` continues past an error and the trailing `COMMIT` then ends the transaction as a rollback. That is safe, but the operator may not notice. This must be tested with `psql` before use.
- **Timing.** The earlier 1M-row rehearsal measured about 16–20 s for the data step. The 5 s `lock_timeout` applies to waiting for locks, not to the statement's runtime. Production timing is an extrapolation.
- **Lock contention.** A refresh-token request that holds a row lock for longer than 5 s will make the reconciliation refuse. That is the intended outcome: retry in a quiet window.

## 5. Recommendation

1. Use **v2** in place of v1 for any approved run. v1 is correct on the paths tested, but it fails open on F3 (digest invariant) and waits without a bound (F2).
2. Test v2 with `psql -v ON_ERROR_STOP=1` on a disposable copy before any approval request.
3. Run v2 only per environment, after owner approval, a verified backup and the read-only checks in the consistency document §4.
4. The deployment step must not depend on `prisma migrate deploy` to detect the superseded checksum (see `prisma-migrate-deploy-verification-2026-11-05.md`).

## 6. Status of files

- v1 is unchanged. v2 is a new file, kept beside v1 for audit. Both are documentation artifacts; neither has been executed against a shared or production database.
- v2 is not yet committed at the time of writing. Commit it separately, after this review is committed.
