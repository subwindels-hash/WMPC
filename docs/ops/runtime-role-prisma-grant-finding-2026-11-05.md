# Finding: `wmpc_runtime` inherits privileges on `_prisma_migrations` after a fresh `migrate deploy`

**Status:** DRAFT. Finding and proposal only. No migration committed, no production change, no pin change.
**Environment:** disposable PostgreSQL 17.10 on port 5433 only. Shared local `wmpc` (5432) was not written to. A read-only probe of its grants returned a protocol error from the client, so its grants are **unverified** and must be checked before any deploy.
**Relevant tests:** `backend/tests/securityAndDisasterRecoverySession5.test.ts`, test "verifies wmpc_runtime role attributes and denies … `_prisma_migrations` access …".

## 1. What was observed

| Database | How created | `wmpc_runtime` privileges on `_prisma_migrations` | Security test |
|---|---|---|---|
| `pcli_a7p` | fresh, `migrate deploy` as owner `wmpc` (all 141 migrations) | `SELECT, INSERT, UPDATE, DELETE` | not run |
| `t_full_final` (clone of `pcli_a7p`) | clone | same | **FAILS** (run 3): `SELECT count(*) FROM "_prisma_migrations"` as `wmpc_runtime` succeeds where 42501 is required |
| `t_rev` (clone of `pcli_a7p`) | clone, then `REVOKE ALL ON TABLE "_prisma_migrations" FROM wmpc_runtime` | none | **6/6 PASS** |
| `wmpc_fresh`, `wmpc_pre`, `wmpc_rehearsal`, `pcli_sup` | earlier setups | none on `wmpc_fresh`, `wmpc_pre`, `wmpc_rehearsal`; present on `pcli_sup` | passed in run 1 on `wmpc_fresh` |

Mechanism: migration `backend/prisma/migrations/20260811000000_tenant_rls_foundation/migration.sql` contains
`ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO wmpc_runtime;`
(and sequence usage). Any table the owner role creates after that statement inherits those grants.
**Correction (2026-11-05, Session 1):** the default-privilege statements above do **not** grant access to the ledger. Prisma creates `_prisma_migrations` before any migration runs, so default privileges cannot apply to it. The grant comes from the explicit `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO wmpc_runtime;` in `20260811000000_tenant_rls_foundation` (line 43) and in 39 later migrations. See `runtime-role-ledger-remediation-2026-11-05.md` §1 for the evidence.
The `wmpc_fresh` database instead has default privileges defined for role `postgres`, so the grant does not arrive there. Which path production took is **unknown** and must be checked read-only.

Backend `src/` does not reference `_prisma_migrations` (grep: 0 files), so the runtime does not need this access.

## 2. Why it matters

- `wmpc_runtime` could `UPDATE` or `DELETE` migration history rows (for example to change a recorded checksum). That undermines exactly the checksum controls being verified for `20261105100000_refresh_token_sha256_lookup`.
- It contradicts the test's stated least-privilege policy. The test is correct; the database state is not.
- It is not a tenant-data leak, but it is a privilege the runtime should not have.

## 3. Proposed fix (NOT applied, NOT committed)

Add one new, additive migration after the current head, e.g.
`REVOKE ALL ON TABLE "_prisma_migrations" FROM wmpc_runtime;` (idempotent; `REVOKE` of a non-granted privilege is a no-op).

Why a new migration and not an edit: editing an applied migration changes its checksum (forbidden). A new migration is the only in-repo mechanism that reaches existing installs.

Consequences that need a decision:
- It adds a pending migration to the production set. `migrate deploy` would apply it on any database that has the grant. That is a production change and needs explicit authorisation.
- It changes the migration set against which the Prisma verification (`docs/ops/prisma-migrate-deploy-verification-2026-11-05.md`) and reconciliation matrix were produced. Those results would need re-running with the new head.
- A one-line REVOKE in an operations runbook is an alternative, but it is not reproducible from the repo, so it is weaker.

Verified on disposable clone `t_rev` only, running `securityAndDisasterRecoverySession5.test.ts` alone: before the REVOKE, 1 failed and 5 passed; after the REVOKE, 6 of 6 passed. No other change was made to that clone.

## 4. Required before any production deploy

1. Read-only: `_prisma_migrations` grants and `pg_default_acl` on the production-like database (not run; needs access).
2. Decision: new migration (recommended, after approval) versus runbook REVOKE.
3. If a migration is chosen: separate commit, Prisma `migrate deploy` run on a fresh DB and on a superseded-record DB, security test full pass, and re-run of the reconciliation matrix at the new head.

No pin, checksum or production change is requested by this finding.
