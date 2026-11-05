# Reconciliation v2 — verification report (2026-11-05)

**Status:** DRAFT. Verification on disposable PostgreSQL 17.10 databases only. **No run against the shared local `wmpc` database (5432) or any production database.** Production execution requires owner authorisation and a read-only pre-check (§6).
**Script under test:** `docs/ops/refresh-token-migration-reconciliation-2026-11-05-v2.sql` (unchanged in this phase). The v1 script `docs/ops/refresh-token-migration-reconciliation-2026-11-05.sql` is also re-run for comparison.
**Evidence:** `docs/ops/evidence/reconciliation/` (scripts, raw JSON). Result files: `matrix-results-2026-11-05.json` (21 rows), `psql-path-results-2026-11-05.json` (6 rows).

## 1. What the script does (summary)

Preconditions before any data change: the migration ledger has exactly one row for `20261105100000_refresh_token_sha256_lookup`; its checksum is one of the two known states (superseded `b3b7bccaa65d…`, or current `8882a840c4b5…`); the caller is the table owner or a BYPASSRLS role; `refresh_tokens` is not `FORCE ROW LEVEL SECURITY`, or the caller can bypass it. Then `SET LOCAL lock_timeout = '5s'`, a snapshot of valid digest rows is taken, the legacy rows are revoked, the record is set to the current checksum, the digest snapshot is compared, and postconditions are checked. Any failure raises an exception, and the single transaction rolls back.

## 2. Matrix re-run (21 rows, all reproduced identically)

The matrix was re-run in full in this session. The result set is identical to the previous run (21 of 21 rows match on result, legacy counts and digest fingerprint). Clones come from `pcli_a7p`, a fresh `migrate deploy` database.

| Scenario | v1 | v2 | v2 behaviour |
|---|---|---|---|
| S1 superseded record, 300 live legacy | COMMITTED, 300→0, digest unchanged | COMMITTED, 300→0, digest unchanged | Commits |
| S2 committed record, no legacy | COMMITTED no-op | COMMITTED no-op | Commits as no-op |
| S3 committed, 40 legacy written after migration | COMMITTED, 40→0 | COMMITTED, 40→0 | Commits |
| S4 migration record absent | REFUSED after data step, rolled back | **REFUSED early**: "expected 1 tracking row, found 0" | Refuses before data change |
| S5 unknown checksum | REFUSED after data step | **REFUSED early**: "tracking checksum is neither known state" | Refuses before data change |
| S6 FORCE RLS, owner runs, mixed tenant rows | REFUSED (RLS error) | **REFUSED early**: "FORCE ROW LEVEL SECURITY is on" | Refuses before data change |
| S7 FORCE RLS, BYPASSRLS role | COMMITTED, 60→0, digest unchanged | COMMITTED, 60→0, digest unchanged | Commits |
| S8 runtime role (NOBYPASSRLS) | REFUSED (RLS error) | **REFUSED early**: "run as the table owner (wmpc)…" | Refuses before data change |
| S9 writer holds a legacy row lock | REFUSED on external 8 s statement timeout | **REFUSED** after 5.0 s, own `lock_timeout`: "canceling statement due to lock timeout" | Refuses, bounded |
| S10 trigger revokes a valid digest row during the run | **COMMITTED**, digest **changed** (40→41 revoked) | **REFUSED**: "valid digest rows changed (before 80 rows / 40 revoked, after 80 / 41…)" | Refuses, rolls back |
| S11 v2 run twice on superseded | — | COMMITTED, then COMMITTED no-op | Repeat-safe |

Digest fingerprint (`md5` over valid SHA-256 rows, id, hash and revoked flag) is unchanged in every committed v2 scenario. The only changed digest row occurs in **S10 under v1**, and v2 refuses that case.

## 3. `psql` execution path (`ON_ERROR_STOP=1`)

Client: `psql` 16.2 extracted from the `pgserver` 0.1.4 wheel (PyPI), run against PostgreSQL 17.10. Command: `psql -X -q -v ON_ERROR_STOP=1 -f <v2 script> <disposable URL>`.

| Case | psql exit | Legacy before → after | Digest unchanged | Record checksum after | Result |
|---|---|---|---|---|---|
| P1 superseded, 300 live legacy | 0 | 300 → 0 | yes | `8882a840c4b5` | PASS |
| P2 repeat after success | 0 | 0 → 0 | yes | `8882a840c4b5` | PASS (no-op) |
| P3 record absent | **3** | 50 → 50 | yes | (none, unchanged) | PASS (refused, rolled back) |
| P4 unknown checksum | **3** | 25 → 25 | yes | `deadbeef0000` (unchanged) | PASS (refused) |
| P5 writer holds a legacy row (lock) | **3** | 60 → 60 | yes | `b3b7bccaa65d` (unchanged) | PASS (lock timeout at 5.0 s) |
| P6 same DB after writer releases | 0 | 60 → 0 | yes | `8882a840c4b5` | PASS |

With `ON_ERROR_STOP=1`, each refusal produces a non-zero exit code, so a wrapping pipeline would stop. P5 and P6 show that a refusal leaves no open transaction behind: the next run on the same database commits normally.

The `psql` path was tested only against the disposable cluster. It was not tested in the production deployment wrapper, which has not been inspected.

## 4. Rollback behaviour

- Every refusal (P3, P4, P5, S4–S10) leaves the legacy count, the record checksum and the digest fingerprint exactly as before the run.
- After a v2 refusal, a clean re-run on the same database succeeds once the cause is removed (P5→P6).
- v1 rolls back on its own errors but commits on S10, which changes a valid digest row. v1 must not be used.

## 5. Valid digest rows cannot be overwritten

- Preconditions check the record state before any change.
- The digest snapshot is taken before the change and compared after it. Any change to a valid digest row, including a revocation by a concurrent actor, raises an exception and rolls back (S10).
- Limit: the check runs at the end of the transaction. It detects and refuses a change, so the commit does not happen. It does not prevent the change from being attempted, and the mechanism relies on a single transaction.

## 6. Production use — pre-check and authorisation

The following read-only checks must be run on the target database before any reconciliation is authorised. None has been run on production.

```sql
-- 1. Ledger record state (expect exactly one row; checksum must be b3b7bccaa65d… or 8882a840c4b5…)
SELECT migration_name, left(checksum, 12) FROM "_prisma_migrations"
WHERE migration_name = '20261105100000_refresh_token_sha256_lookup';

-- 2. FORCE RLS status (expect false, or the caller must bypass RLS)
SELECT relforcerowsecurity FROM pg_class WHERE relname = 'refresh_tokens';

-- 3. Live legacy rows (count only)
SELECT count(*) FROM refresh_tokens WHERE is_revoked = false AND token_hash !~ '^[0-9a-f]{64}$';
```

Then the owner must authorise a specific run. The shared local `wmpc` (5432) is in the same state as the reconciliation's superseded scenario, but its grants and checksum were **not verified** in this session (see `runtime-role-ledger-remediation-2026-11-05.md` §5).

## 7. Limits of this verification

- Disposable PostgreSQL 17.10 only. Synthetic data (up to 300 legacy rows in the matrix; the 1M-row timing is in `deployment-rehearsal-2026-11-05.md`).
- The migration ledger and checksums are reproduced from a `migrate deploy` run through the **scratch** adapter-pg 7.1.0 path. The native Prisma engine was not runnable here, so the native path is not verified.
- Concurrency: one blocking writer (S9, P5). Other race shapes were not tested.
- `psql` version 16.2 client against a 17.10 server. Production client version is unknown.
- The v1 script is retained only for comparison; it is not recommended.

## 8. Conclusion

The v2 script refuses every unsafe state in the matrix, and it refuses before changing data in S4–S8. v1 also refuses those states, but only after the data step has run inside the transaction. In S9 v2 enforces its own 5 s lock timeout, while v1 relied on an external timeout. In S10 v2 refuses a change to a valid digest row, while v1 committed it. Valid digest rows are preserved in every committed case of v2. The `psql` path behaves the same, with a clear non-zero exit on refusal. Owner authorisation and the production pre-check (§6) are still required before any run.
