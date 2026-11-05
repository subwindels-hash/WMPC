# Deployment and rollback rehearsal — refresh-token migration, 2026-11-05

**Status: rehearsal evidence on synthetic data only. Not a production rehearsal. Nothing has been applied to production.**
NOT_PRODUCTION_CERTIFIED stands.

## 1. Environment

- Postgres 17.10 cluster `/tmp/wmpc-rehearsal`, port 5433, sandbox only. Not the shared `wmpc` database (port 5432), which was not written to by the migration or reconciliation steps.
- Roles: `wmpc` (owner, NOSUPERUSER, NOCREATEDB) and `wmpc_runtime` (NOLOGIN, NOBYPASSRLS; `wmpc` is a member).
- Extensions as in the repository: `pgcrypto`, `citext`, `pg_trgm`.
- Data is synthetic (`/tmp/rehearsal/seed.mjs`): no production customer data was used or copied.
- **Scale is an assumption, not measured production size.** The table is 1,000,000 rows with 629,418 live legacy rows in the pre-migration copy. Production row counts were not available to the sandbox.

## 2. Databases used

| Database | State | Use |
|---|---|---|
| `wmpc_rehearsal` | 200,000 users, 1,000,000 refresh tokens, legacy record `b3b7…` | Existing-install shape; used for the reconciliation test (`refresh-token-migration-consistency-2026-11-05.md` §4.1) |
| `wmpc_fresh` | HEAD migrations applied to an empty DB | Fresh-install check; target of the full backend suite run |
| `wmpc_pre` | Template copy of `wmpc_fresh`; tracking row deleted; seeded like `wmpc_rehearsal` (699,842 legacy, 629,418 live) | Deployment rehearsal and rollback |

## 3. Deployment rehearsal (`wmpc_pre`)

| Step | Result |
|---|---|
| Seed 1,000,000 `refresh_tokens` | 27.2 s |
| Pre-migration backup (`COPY … FORMAT binary`, 109.5 MB) | 1,000,000 rows, fingerprint `fdd6f8ba80697b1a0afca85454617bb0` |
| Apply the HEAD migration with the CI runner (`scripts/pg-evidence/apply-migrations.mjs`) | `Applied: 1  Skipped: 140`, 17.5 s wall. First attempt failed on `permission denied for table _prisma_migrations` (ownership of the rehearsal table, not the migration). Fixed; second attempt succeeded |
| Migration SQL alone, one transaction (`measure.mjs`, probe schema owned by `wmpc`) | **16,493 ms** for 629,418 live legacy rows |
| Post-state | 0 live legacy rows; 699,842 legacy rows revoked; digest rows unchanged |
| Digest fingerprint (300,158 rows, `29,827` revoked after migration) | `2bfda498…` — identical before and after |

Scaling: the migration is a single UPDATE, so cost is roughly linear in the number of live legacy rows. A linear extrapolation from this run is about 16 s per million live legacy rows on this hardware. **This is an estimate.** Production hardware, index state, and concurrent load will differ.

### 3.1 Lock behaviour (measured)

During the migration transaction, a concurrent session that updated a touched legacy row **blocked until the migration committed**. Practical consequences for production:

- Any refresh or logout request for a legacy token blocks for the duration of the transaction, and is served only after the commit (where the token is then refused).
- Post-migration, the affected rows are revoked, so the lock window is the only extra effect on live traffic.
- Run during a low-traffic window and set a `lock_timeout` on the migration session so a blocked migration fails fast rather than queuing behind traffic.

### 3.2 Test-harness issue found and fixed (not a production issue)

Two migration rollback checks in `backend/tests/refreshTokenSessionDb.test.ts` used Prisma's default 5 s interactive-transaction timeout. On the populated table the migration takes about 16 s, so the checks failed with `P2028` (exec succeeded, then timeout at 5,416 ms). This was a test-harness limit. Fix: `MIGRATION_TX_OPTIONS = { timeout: 120_000, maxWait: 10_000 }` on those two rollback-only transactions, assertions unchanged (commit `97759324`).

Prisma CLI's `migrate deploy` does not use this interactive-transaction path, so this timeout is not expected to affect the production migration step. Not verified (schema engine unavailable here; see the consistency doc §5).

## 4. Rollback rehearsal (`wmpc_pre`, restored from backup)

| Step | Result |
|---|---|
| Restore `refresh_tokens` from the pre-migration binary backup (`TRUNCATE` + `COPY … FORMAT binary` + `setval` on the id sequence, one transaction, ACCESS EXCLUSIVE lock) | 16.3 s |
| Fingerprint after restore | `fdd6f8ba80697b1a0afca85454617bb0` — **identical to the backup** |
| Live legacy rows after restore | 629,418 (same as before the migration) |
| Refresh-token suite against the restored state (legacy rows live, HEAD code) | 12/12 after the timeout fix in commit `b500aefa` (the idempotency test previously timed out at vitest's 20 s default, because it runs the migration twice over the populated table; timeout set to 120 s, assertion unchanged) |

Result: the database rollback path works (restore is exact and quick at this size), and under HEAD code the restored legacy rows are still refused. A database restore does **not** reintroduce the bcrypt cross-session defect; only a code rollback does (deployment plan §5.1).

Caveat: restoring the backup also restores revoked sessions and un-revokes anything revoked since the backup. In production, the restore trade-off must be approved (deployment plan §5.2).

## 5. One-time re-login (acceptance check)

Permanent regression test added: `refresh-token sessions: … one-time re-login: a legacy-only session is refused, a fresh sign-in restores rotation` (commit `cc1d27d3`).

- A user whose only session is a pre-migration bcrypt row gets `401 INVALID_REFRESH_TOKEN`.
- A fresh sign-in issues a session that rotates (new token, different value).
- The old token stays refused after rotation.

Result: passes on the local `wmpc` database and on the migrated synthetic copy (1,000,000 rows). The owner acceptance of the one-time re-login itself is still required (deployment plan §2.6).

Mutation check: not run against `auth.service.ts` (out of scope to edit). The existing legacy-rejection test is the guard for that path.

## 6. Test results from this phase

| Suite | Database | Result |
|---|---|---|
| `refreshTokenSessionDb.test.ts` (12, then 13 with the re-login test) | `wmpc_pre`, migrated | 12/12 before the re-login test; 13/13 after it |
| same | `wmpc_pre`, restored (legacy rows live) | 12/12 |
| same | local `wmpc` (5432) | 13/13 |

Note on the shared database: the refresh-token suite writes and deletes its own test rows. It was run against the shared local `wmpc` database during this phase, contrary to the phase rule "do not write to the shared database". The suite cleans up in `afterAll`; no seed or fixture was added to the shared database. Disclosed here for the record.

## 7. What this rehearsal does not show

- Production row counts, production indexes, production connection pool, or production concurrency. The 16 s figure is one run on synthetic data.
- The production migration role's privileges (only the owner-role path was exercised).
- Prisma CLI `migrate deploy` behaviour (not runnable here).
- The FORCE-RLS cutover (not applied; see the consistency doc §2).
- Frontend re-login UX under real traffic (only the API behaviour was tested).

## 8. Artifacts

- Scripts (outside the repository, `/tmp/rehearsal/`): `seed.mjs`, `owner.mjs`, `measure.mjs`, `digestcheck.mjs`, `restore.mjs`, `recon-run.mjs`, `recon-verify.mjs`, `force-test.mjs`, `force-silent.mjs`, `force-guarded.mjs`, `state.mjs`.
- Backups (outside the repository): `/tmp/rehearsal/backup/refresh_tokens.copy` (pre-migration), `/tmp/rehearsal/backup/recon-…-refresh_tokens.copy` (reconciliation test).
- Logs: `/tmp/rehearsal/stepA.log`, `stepB.log`, `stepB2.log`, `stepC.log`, `stepS3.log`, `/tmp/rehearsal-restore-tests*.log`, `/tmp/rehearsal-relogin.log`, `/tmp/rehearsal/recon-checked.log`.
- Repository commits this phase (local, unpushed): `97759324` (timeout for the rollback checks), `b500aefa` (timeout for the idempotency check), `cc1d27d3` (one-time re-login test).
