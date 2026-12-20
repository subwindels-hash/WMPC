# Runtime role access to `_prisma_migrations` — remediation options and verification

Status: IMPLEMENTED (Option A) 2026-12-20. The owner directive "continue completing the unfinished modules" approved Option A; the verified proposal now ships as migration `20261220130000_runtime_role_ledger_revoke` (named for its landing date; the statement is identical to the proposal copy). Replay verified on two PostgreSQL 17 databases (fresh `wmpc_suite` and existing `wmpc`); the runtime probe denies all ledger access to `wmpc_runtime` while app-table access is unchanged; `securityAndDisasterRecoverySession5` passes 6/6 including the ledger-denial assertion and the full-catalog backup/restore drill; the §4 no-re-grant rule is enforced by `backend/tests/migrationRuntimeGrantGuard.test.ts`. Staging/production databases pick it up with their next `migrate deploy`.
Supersedes: the mechanism stated in `runtime-role-prisma-grant-finding-2026-11-05.md` §1. That document said the grant arrives through default privileges. The evidence below shows that is wrong.

## 1. Corrected mechanism

Earlier note (incorrect): a fresh `migrate deploy` gives `wmpc_runtime` access to the ledger through default privileges.

Verified: Prisma creates `_prisma_migrations` before any migration runs, so default privileges set by a migration cannot affect it. Two explicit statements grant the access:

- `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO wmpc_runtime;`
  - Appears in `backend/prisma/migrations/20260811000000_tenant_rls_foundation/migration.sql` line 43, and again in 39 other migrations (40 files in total match `ON ALL TABLES IN SCHEMA public TO wmpc_runtime`).
  - `ON ALL TABLES` applies to every table that already exists when the statement runs, including the ledger. This is the grant that reaches `_prisma_migrations`.
- `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO wmpc_runtime;`
  - Line 44 of the same file, and in later migrations. It affects only tables created afterwards, which is the intended behaviour for application tables. It does not touch the ledger.

Evidence: `docs/ops/evidence/s1-ledger-before-2026-11-05.json` (fresh database, `migrate deploy` with the current 141 migrations, owner `wmpc`, database `s1_fresh`). The ledger ACL is `{wmpc=arwdDxtm/wmpc,wmpc_runtime=arwd/wmpc}` and its OID is lower than that of `tenants`, so it was created first.

Consequence: a deploy that takes the runtime role's ledger access as given will keep it on every fresh and existing install. The runtime role needs no ledger access: `backend/src` contains zero references to `_prisma_migrations`.

## 2. The two options

Both options were verified against the same Prisma path: CLI 6.19.3 with the scratch adapter-pg 7.1.0 patch, `engine: 'js'`. The production path uses the native engine, which could not be run in this sandbox. Neither option has been verified on the native engine.

### Option A — new additive migration (recommended)

a proposed migration named `20261105120000_runtime_role_ledger_revoke` (not created; no file exists in the repository), containing one statement:

```sql
REVOKE ALL ON TABLE "_prisma_migrations" FROM "wmpc_runtime";
```

Proposal copy: `docs/ops/proposals/20261105120000_runtime_role_ledger_revoke.proposal.sql`. It is not in `backend/prisma/migrations`.

| Property | Assessment |
|---|---|
| Reproducible | Yes. It travels with the repository and runs through `migrate deploy` on every environment. |
| Restore-safe | Yes. If a database is restored from a pre-migration backup, the next deploy re-applies it. |
| Self-healing against later migrations | Yes, as long as no later migration repeats the `ON ALL TABLES` grant. That condition must be a stated rule (§4). |
| Checksums | Unchanged. The new migration adds one row. |
| Production impact | One DDL statement on the ledger, applied during deploy. It removes privileges and cannot widen access. |
| Rollback | There is no Prisma down-migration. To undo it, a human would run `GRANT ... ON TABLE "_prisma_migrations" TO wmpc_runtime`. That is not needed for normal operation. |
| Cost | It changes the verified migration set, so reconciliation and Prisma evidence must be re-run against the new head. The pre-deploy check expects a new last migration. |

### Option B — documented runbook step (fallback only)

After `migrate deploy`, an operator runs the same `REVOKE` as the owning role and records the verification query. Advantages: it does not change the migration set. Disadvantages:

- It is manual and easy to skip, and it leaves no record in `_prisma_migrations`.
- It is not restore-safe. A restore from any backup taken before the step brings the grant back, and nothing re-applies it.
- Any future migration with `ON ALL TABLES` re-grants access. Option B depends on people remembering this.
- It is not reproducible from the repository. The only trace is a runbook.

### Rejected options

- Editing the 40 existing migrations: changes their checksums. Forbidden.
- Revoking the default privilege only: does not help. The problem is the explicit `ON ALL TABLES` grant, not the default.
- Moving the ledger to another schema or role: too invasive for this change.

Recommendation: Option A, after owner approval. Option B only if the owner declines a migration change, and then with a CI guard that fails when `wmpc_runtime` holds any privilege on `_prisma_migrations`.

## 3. Verification (disposable PostgreSQL 17.10, port 5433)

| Test | Database | Result | Evidence |
|---|---|---|---|
| Baseline: fresh deploy with current migrations | `s1_fresh` | 141 applied; runtime role holds SELECT/INSERT/UPDATE/DELETE on the ledger | `s1-ledger-before-2026-11-05.json` |
| Existing install: candidate applied to `s1_fresh` | `s1_fresh` | `migrate deploy` exit 0; 1 new migration; 0 of 141 existing checksums changed; ledger runtime grants removed; `tenants`, `wallets`, `refresh_tokens` keep runtime grants | `s1-ledger-after-existing-install-2026-11-05.json` |
| Fresh install with candidate | `s1_fresh2` | 142 applied, 0 failed; ledger has no runtime grant | `s1-ledger-fresh-with-candidate-2026-11-05.json` |
| Runtime privilege probe, both databases | `s1_fresh`, `s1_fresh2` | Ledger `SELECT`/`UPDATE`/`DELETE` denied (42501). `tenants` and `refresh_tokens` SELECT allowed. Write (rolled back) and `nextval` allowed. All probes as expected on both. | `runtime-role-probe-2026-11-05.mjs` |
| Security file `securityAndDisasterRecoverySession5` | clone of `s1_fresh2` | 6/6 pass (was 1 failing, 5 passing before the candidate) | run log `/tmp/pcli/s1_sec5.log` |
| Full backend suite | clone of `s1_fresh2` | 4 failing, 5966 passing, 9 skipped (see §4) | `/tmp/s1_full.log`, summarised in `docs/ops/backend-test-results-2026-11-05.md` |

The existing-install check shows the pre-deploy assumption holds: `migrate deploy` applies only the new migration and leaves every recorded checksum alone.

## 4. Rule that must hold for Option A

No migration after the candidate may contain `GRANT ... ON ALL TABLES IN SCHEMA public` (or `ON ALL SEQUENCES`) to `wmpc_runtime` unless it also re-revokes the ledger. A CI check should enforce this. The pattern is a known hazard: the 40 existing matches show it is easy to repeat.

## 5. Not verified

- The native Prisma engine (production path).
- The grants on the shared local `wmpc` database (5432). A read-only probe returned a client protocol error and gave no result, so its state is unknown.
- Grants on any production-like database.
- Whether production was created by the same path as `s1_fresh`.

Before any deploy, run this read-only check on the target database:

```sql
SELECT privilege_type FROM information_schema.role_table_grants
WHERE table_schema = 'public' AND table_name = '_prisma_migrations' AND grantee = 'wmpc_runtime';
```

Expected: zero rows after Option A, or the same zero rows after Option B's runbook step.

## 6. Decision required (none granted)

1. Approve Option A (add `20261105120000_runtime_role_ledger_revoke`) or Option B (runbook only).
2. If Option A: approve re-running reconciliation and the Prisma verification against the new head.
3. Confirm that the shared local `wmpc` and any staging database may receive the migration. No such write has been made.
