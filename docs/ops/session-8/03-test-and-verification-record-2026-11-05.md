# Session 8 — Test and verification record (2026-11-05)

**Branch:** `arena/bc854844-wmpc` · **Base HEAD:** `25c9d5da` · **Release status:** NOT_PRODUCTION_CERTIFIED (unchanged) · DRAFT

This record lists every command that was run in Session 8 that produced a result, with its outcome, and every check that was not run. Results are quoted from saved logs or JSON in `docs/ops/evidence/session8/`. Where a command was a probe against the disposable clone, that is stated.

Environment: disposable clone `t_s5_head` on 127.0.0.1:5433 (owner login). Shared database 5432: **not used**. Production: **not used**.

---

## 1. Completed — with evidence

| # | Check | Command or script | Result | Evidence |
|---|---|---|---|---|
| 1 | Policy, function, view, role and FORCE inventory | `docs/ops/evidence/session8/authz/inventory.mjs` (read-only) | 839 policies; 837 tables reference `app_is_super_admin`; 141 FORCE, 696 not FORCE; 0 SECURITY DEFINER in `public`; `wmpc_runtime` not superuser, not BYPASSRLS, no memberships; `pg_db_role_setting` empty | `docs/ops/evidence/session8/authz/inventory.json` |
| 2 | Runtime role forgery probe S1–S6 (rolled back) | `docs/ops/evidence/session8/authz/forgery_probe.mjs` | S1 no context: 21 rows, 0 tenant-scoped. S2 forged platform role: 1,145 rows across 326 tenants, 1,124 tenant-scoped. S3 forged tenant 42: 5 rows visible; control without setting: 0. S4 cross-tenant update: 1 row. S5/S5b ledger update and delete in-tenant: 1 row each. S6 forged-tenant update: 5 rows | `docs/ops/evidence/session8/authz/forgery_probe.json` |
| 3 | Owner escape (`RESET ROLE`, `DISABLE ROW LEVEL SECURITY`, rolled back) | `docs/ops/evidence/session8/authz/owner_escape_probe.mjs` | Owner sees all 1,145 rows; RLS state restored after rollback | `docs/ops/evidence/session8/authz/owner_escape_probe.json` |
| 4 | Pooling: transaction-local vs session-level setting | `docs/ops/evidence/session8/authz/pooling_probe.mjs` | Transaction-local does not persist to next transaction (A); session-level persists (B) | `docs/ops/evidence/session8/authz/pooling_probe.json` |
| 5 | Whether a privilege restricts `SET` of the placeholder `app.platform_role` | `docs/ops/evidence/session8/authz/param_revoke_probe.mjs` (rolled back) | `REVOKE SET ON PARAMETER` accepted; subsequent `SET` as runtime role **allowed** | `docs/ops/evidence/session8/authz/param_revoke_probe.json` |
| 6 | Cross-check: non-FORCE tables equal the out-of-band cutover script | Set comparison in the session (696 vs 696) | Equal. Migrations contain 72 FORCE statements over 64 tables | Recorded in report 01 (AUTHZ-03) |
| 7 | Regression test file, default suite | `backend/tests/authzBoundarySession8.test.ts` without `WMPC_RUN_DB_TESTS` | 10 skipped | — |
| 8 | Regression test file, DB mode, active tests | `WMPC_RUN_DB_TESTS=1 npx vitest run tests/authzBoundarySession8.test.ts` on the clone | **3 passed, 7 skipped** | `docs/ops/evidence/session8/authz/authz_boundary_test_run1.log` |
| 9 | Pending tests forced on, to confirm they fail for the right reason | Temporary copy with `it.skip` → `it`, deleted afterwards (repository unchanged) | **7 failed, 3 passed.** Failure messages: `expected 1124 to be 0`; `expected 5 to be 0` (×2); `expected 696 to be 0`; ledger UPDATE succeeded; two `expect.fail` placeholders for unimplemented design | `docs/ops/evidence/session8/authz/authz_pending_enabled_FAILS_EXPECTED.log` |
| 10 | Existing tests that touch the same modules | `npx vitest run tests/drIntegrity.test.ts tests/superAdminConfiguration.registry.test.ts` | **2 files, 50 tests passed** | Console output (this record) |
| 11 | SEC-15 ratchet guard, real repository | `node scripts/audit/check-dev-credential-literal.mjs` | Exit 0; 21 of 21 tracked files in baseline | `sec15/guard-run-real-repo.txt` |
| 12 | SEC-15 ratchet guard, canary (new file with token in temp tree) | Temp tree with baseline and a new file | Exit 1, lists the new file | Console output (this record) |
| 13 | SEC-15 ratchet guard, clean temp tree | Temp tree | Exit 0 | Console output (this record) |
| 14 | CI workflow YAML parse after adding the guard step | `yaml` package from `backend/node_modules`, parsed `.github/workflows/ci.yml` | Parsed; `secret-scan` steps: checkout, gitleaks, SEC-15 guard | Console output (this record) |
| 15 | detect-secrets scan of current files and Session 7 evidence | detect-secrets 1.5.0 (`/tmp` venv) | 23 findings (6 Basic Auth in current files, 1 Secret Keyword in `docker-compose.yml`, 16 hex digests in Session 7 evidence). Values and hashes omitted from the saved summary | `sec15/detect-secrets-summary.tsv` |
| 16 | Literal absent from Session 8 evidence and reports | `grep -rIl` on `docs/ops/evidence/session8` | No match | — |

---

## 2. Failed — reproduced, expected

| # | What failed | Why it matters | Status |
|---|---|---|---|
| F1 | Pending tests 1–5 and 7, when enabled (item 9 above) | These are the acceptance tests for AUTHZ-01, 02, 03, 11 and AUTHZ-08. Failing is the correct state until the design is approved and implemented | Intentionally skipped in the repository |
| F2 | Gitleaks binary download | `EOF` from the release-asset host; not a repository failure | Blocked (see section 3) |

Failing tests are not reported as passing. No expected value was changed to make a test pass.

---

## 3. Blocked

| Check | Blocker | Needed to unblock |
|---|---|---|
| Run gitleaks locally, including a planted canary | Release-asset download blocked in this sandbox | Owner-run hosted CI with a synthetic canary (D-22e) |
| Hosted CI run of the new guard step | CI billing blocked (Session 7 record) | Hosted CI run after billing is restored |
| Production RLS, role and login census | Not authorised | Written authorisation (D-23) |
| Shared-database (5432) credential validity | Not authorised | Written authorisation naming the server (D-22a) |
| Prisma migration compatibility check | Native engine download blocked (Session 3–6 record); patched adapter is diagnostic only | Unchanged from Session 6 |

---

## 4. Awaiting approval

| Item | Reference |
|---|---|
| Authorization design (Option A tenant binding, Option B platform login) and threat model | D-21 (report 01, section 5) |
| Credential rotation, history handling, severity re-rating | D-22a–e (report 02, section 8) |
| Non-owner application login role in each environment | D-24 (report 01, section 9) |
| Any migration that changes the RLS functions or policies | Requires approval and checksum review. No migration written |
| Any fingerprint pin change | Not requested in this session. Each pin change needs its own approval |
| Runtime-role grant (Option A or B from Session 5/6) | Not approved; the brief forbids approving it to pass a test |

---

## 5. Not tested

- Whole-project backend TypeScript typecheck (`tsc --noEmit`). The new test file was run by vitest only. Typecheck of the backend is listed for the next session.
- Full backend suite (5,988 tests in Session 5 HEAD). Not re-run in Session 8 because the only product-adjacent change is the new test file (skipped by default) and the CI step. The suite must be re-run before any certification claim.
- Frontend tests (Session 7 baseline: 15 failing in 7 files, identical on `origin/main`). Not re-run; unchanged.
- Normal tenant access under the proposed design (no design exists yet). Listed as "Open" in report 01, section 7.
- Legitimate super-admin access through a trusted mechanism (no mechanism exists yet).
- The 46 `$queryRawUnsafe` / `$executeRawUnsafe` call sites (AUTHZ-12). Not audited, not exploited.
- Public storefront exposure beyond the homepage. Only the homepage path was read.
- Production or staging database state of any kind.
- Whether the authorisation probes are affected by data changes on the clone between runs (the 21 NULL-tenant rows are stable; the tenant-scoped counts were re-measured and recorded).

---

## 6. Changes made in Session 8 (with commit references)

| Path | Change | Commit intent |
|---|---|---|
| `backend/tests/authzBoundarySession8.test.ts` | New test file: 3 active, 7 pending | `1380dd22` (test-only) |
| `docs/ops/evidence/session8/authz/*` | New probes and JSON/log outputs | `2a440cde` (evidence) |
| `docs/ops/evidence/session8/sec15/*` | Guard run, detect-secrets summary | `2a440cde`, `fbd1bf6d` |
| `docs/ops/session-8/01–03-*.md` | Investigation, SEC-15 report, this record | `1e15b59e`, `77fa94f6` |
| `docs/ops/session-8-index-2026-11-05.md` | Index (top-level, scanned by the portal generator) | `1e15b59e`; portal regenerated by generator in the same commit |
| `docs/ops/session-7/04-security-findings-register-2026-11-05.md` | Credential literal removed from SEC-15 evidence line; dated correction and status update added | `0c24cbea` |
| `scripts/audit/check-dev-credential-literal.mjs`, `scripts/audit/dev-credential-baseline.txt` | SEC-15 ratchet guard and baseline (plain text; `*.json` is ignored in `scripts/audit/`) | `fbd1bf6d` |
| `.github/workflows/ci.yml` | One added step in `secret-scan` running the guard | `fbd1bf6d`; hosted run unverified |
| `docs/portal/index.{html,json}` | Regenerated by generator only | `1e15b59e` |

No migration, policy, function, role, grant, FORCE state, fingerprint pin, release-gate status or backlog status was changed on any database or in any document. Commits on `arena/bc854844-wmpc`: `1380dd22`, `2a440cde`, `0c24cbea`, `fbd1bf6d`, `1e15b59e`, `77fa94f6`, and this commit. Nothing pushed.
