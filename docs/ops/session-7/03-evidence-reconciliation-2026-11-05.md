# Session 7 — Evidence reconciliation report

**Date:** 2026-11-05 · **Branch:** `arena/bc854844-wmpc` · **HEAD:** `c5444309`
**Purpose:** Establish which evidence exists, how it was produced, whether it can be reproduced, and what this session added. Historical records are preserved; none were overwritten.

**Verification status key**

| Status | Meaning |
|---|---|
| `VERIFIED-S7` | Executed in Session 7; raw extract or result committed under `docs/ops/evidence/session7/`. |
| `VERIFIED-EARLIER` | Executed in an earlier session; result recorded in the cited document. Not re-run now. |
| `SUMMARY-ONLY` | A result is quoted in a document, but the raw output is not in the repository. |
| `NOT-EXECUTED` | Not run. Never described as passed. |
| `SUPERSEDED` | Replaced by a later valid run; kept for history. |

---

## 1. Repository and remote state (reconciled)

| Claim | Status | Evidence |
|---|---|---|
| Branch `arena/bc854844-wmpc`, HEAD `c5444309`, working tree clean at start | VERIFIED-S7 | `git status`, `git rev-parse` at session start |
| Local `origin/main` was stale (`6de6645d`); remote is `0ce18adc` | VERIFIED-S7 | `git fetch origin --prune` (fetched `6de6645d..0ce18adc`) |
| 54 commits ahead of `origin/main`; 11 behind | VERIFIED-S7 | `git rev-list --count origin/main..HEAD`; `HEAD..origin/main` |
| 2 of the 54 are on the remote branch; 52 are local-only | VERIFIED-S7 | `git rev-list --count f884a9c8..HEAD` = 52; `commit_reconciliation.psv` |
| The "Nothing has been pushed" statement was wrong | VERIFIED-S7 (corrected `bc3dd11f`) | `git ls-remote`; blocker record §5 |
| Upstream merges PR #167 and PR #168 are not in this branch | VERIFIED-S7 | `git log --merges 6de6645d..origin/main` |
| Branch and `origin/main` conflict in 4 files | VERIFIED-S7 | `mergetree_s7.txt` (`git merge-tree --write-tree`, exit 1) |
| No merge, rebase, push or history rewrite was performed | VERIFIED-S7 | No such command in session log |

## 2. Commit inventory (54 commits)

Full list: `docs/ops/evidence/session7/commit_reconciliation.psv`.

| Group | Count | Notes |
|---|---|---|
| Docs-only | 32 | Ops evidence, reconciliation, proposals, status records |
| Code, test, config or script changes | 22 | Listed below |
| On remote branch | 2 | `2ebfca0f`, `f884a9c8` |

Code-touching commits (22):
`2ebfca0f` (audit-log admin auth, on remote) · `f884a9c8` (fresh-DB sequence fix, on remote) · `55905644` (SBOM; kept separate) · `2eb5f44b` (refresh-token exact-token lookup) · `30f117a8` (assistant session ownership) · `002d724a` (legacy revocation fails loudly under FORCE RLS) · `a34151c6` (tenant-less assistant sessions) · `ca0c191e` (fixture sequences on owner connection) · `6233bffa` (super-admin route visibility test) · `7853cad7` (gift-card assistant routing) · `6a824648` (assistant page and category routing) · `4c48f2ce` (website draft-leak test) · `e3ded404` (IaC test) · `70390a53` (queue stopTimeout test) · `0369bcd6` (governance test label) · `97759324` (refresh migration test timeout) · `b500aefa` (migration idempotency timeout) · `cc1d27d3` (one-time re-login regression) · `a669027e` (updateEvent website-sync regression) · `80d46a08` (retail DB assertions) · `da4aebd8` (name-resolution suite) · `e035fadc` (family-policy test file with 5 pending specifications; reconciliation v2 report).

## 3. Test results

| Evidence | Status | Location / reason |
|---|---|---|
| Frontend unit tests, branch HEAD (15 failed / 1568 passed / 1583) | VERIFIED-S7 | `docs/ops/evidence/session7/frontend-unit-HEAD-c5444309-failures.txt` |
| Frontend unit tests, `origin/main` `0ce18adc` complete export (15 failed / 1568 / 1583) | VERIFIED-S7 | `docs/ops/evidence/session7/frontend-unit-origin-main-0ce18adc-failures.txt`; identical failing set |
| Frontend unit tests via frontend-only `origin/main` export (14 failed files) | SUPERSEDED | Export lacked `packages/wmpc-ui`; extra failures are artefacts. Kept in `/tmp` only; described in `01` §11 |
| Frontend typecheck (`tsc --noEmit`) on HEAD | VERIFIED-S7 | `docs/ops/evidence/session7/frontend-typecheck-HEAD-c5444309.log`, exit 0 |
| Frontend lint on HEAD (0 errors, 1 warning) | VERIFIED-S7 | `docs/ops/evidence/session7/frontend-lint-HEAD-c5444309.log`, exit 0 |
| Frontend `next build` | VERIFIED-EARLIER (Session 5, HEAD `c735c436` code) | `docs/ops/backend-test-results-2026-11-05.md`; **not rerun in Session 7** |
| Backend full suite (5988 tests; 4 failed) | VERIFIED-EARLIER (Session 5, `e035fadc` code = HEAD code) | `docs/ops/backend-test-results-2026-11-05.md`; raw `/tmp/pcli/s5_head_clean.log` **not committed** → SUMMARY-ONLY in repo |
| Five security-relevant DB files on `t_s5_head` (37 passed, 5 skipped/pending, 1 failed) | VERIFIED-S7 | Raw: `docs/ops/evidence/session7/security5-t_s5_head-run1.log`; summary with per-file counts: `docs/ops/evidence/session7/security-files-t_s5_head-summary.txt` |
| Vendor/notification group ×10 (10 of 10 passed; 40 tests each) | VERIFIED-S7 | `docs/ops/evidence/session7/queue-group/` (summaries, script) |
| Queue mechanism probe (drain removes a foreign job; cross-file consumption) | VERIFIED-S7 | `docs/ops/evidence/session7/queue_interference.{mjs,json}` |
| VendorCatalog alone on HEAD (3 failed; `toLocaleString` crash, 9 occurrences) | VERIFIED-S7 | `/tmp/pcli/fe_s7_vendorcatalog_alone.log`; quoted in `02` FE-13–15; **raw log not committed** → SUMMARY-ONLY in repo |
| Status tests (`productionDocumentationStatus`, `productionLaunchApprovalSession7`, `providerCertificationNigeria`) | VERIFIED-S7 (after Session 6 edits); re-run after Session 7 doc edits — see `06` | `06-test-execution-report` |
| Docs portal `--check` | Re-run after regeneration — see `06` | `06-test-execution-report` |
| Full backend suite on HEAD | NOT-EXECUTED in Session 7 | Not required by the docs-only change set; Session 5 result is the reference |
| Playwright / `e2e/` | NOT-EXECUTED | Not part of Session 7 scope |
| Native `prisma migrate deploy` | NOT-EXECUTED (blocked: binary host unreachable) | `prisma-migrate-deploy-verification-2026-11-05.md` |

## 4. Missing evidence records — gaps and actions

| Gap found in Session 7 review | Action in Session 7 |
|---|---|
| No persisted frontend test evidence (only Session 5 summary) | Added failure extracts for HEAD and `origin/main` (`docs/ops/evidence/session7/frontend-unit-*`) |
| No record of the `origin/main` baseline export method | Recorded in `02` §2 and `01` §11 |
| No persisted typecheck or lint logs for HEAD | Added (`frontend-typecheck-*`, `frontend-lint-*`) |
| Queue-related evidence existed only in `/tmp` | Added probe script, output, group script and group summaries |
| No record of the runtime-privilege inventory beyond `_prisma_migrations` | Added (`docs/ops/evidence/session7/privilege/runtime_privileges_t_s5_head.json`, `docs/ops/evidence/session7/privilege/audit_ledger_guards_t_s5_head.json`, `docs/ops/evidence/session7/privilege/pol_detail.mjs`, `docs/ops/evidence/session7/privilege/ledger_policy_check.mjs`) |
| Super-admin GUC behaviour not evidenced | Added (`docs/ops/evidence/session7/privilege/superadmin_probe.mjs`; rolled back; 21 → 1135 rows) |
| Fingerprint pin evidence: `pin-blob-map-2026-11-05.txt` and `pin-tsc-summary-2026-11-05.txt` exist | Unchanged (VERIFIED-EARLIER, Session 2) |
| Upstream `origin/main` production status not recorded in repo | Saved as `docs/ops/evidence/session7/origin-main-production-status-0ce18adc.json` (read-only copy for comparison) |
| Commit reconciliation not persisted | Added `commit_reconciliation.psv` |
| Raw backend Session 5 full-suite log not in repo | **Still SUMMARY-ONLY.** Not recovered this session. Owner may ask for its re-run and a committed log |
| Refresh-token family-policy run and audit-log test | Re-run this session with raw log (`security5-t_s5_head-run1.log`). The earlier summary omitted `auditLogAccessDb.test.ts` and was replaced. |

## 5. Evidence that does not support any claim of production readiness

- Everything in §3 is local or disposable. None of it is production, staging, shared-database or hosted-CI evidence.
- Hosted CI run `41482020932` remains blocked by GitHub Actions billing (recorded in `production-status.json`). No hosted result exists for this branch.
- CI queue tests run against `scripts/miniredis.mjs` (SEC-09). Results are emulator results.
- The disposable 5433 cluster uses trust authentication on loopback. Results from it do not describe any shared environment's authentication.

## 6. Evidence index for Session 7 (`docs/ops/evidence/session7/`)

| Path | Contents |
|---|---|
| `frontend-unit-HEAD-c5444309-failures.txt` | Failure extract and summary, branch HEAD |
| `frontend-unit-origin-main-0ce18adc-failures.txt` | Failure extract and summary, complete `origin/main` export |
| `frontend-typecheck-HEAD-c5444309.log` | `tsc --noEmit` output (empty = pass), exit 0 |
| `frontend-lint-HEAD-c5444309.log` | ESLint output, 0 errors, 1 warning |
| `docs-status-tests-final-run.log` | Final run of the 10 documentation and status test files (57 passed, 3 expected failures) |
| `security5-t_s5_head-run1.log` | Raw verbose output (ANSI stripped), five DB files, 1 failed (SEC-02, expected) |
| `security-files-t_s5_head-summary.txt` | Per-file counts for the five DB files |
| `queue_interference.mjs`, `queue_interference.json` | Shared-queue mechanism probe |
| `docs/ops/evidence/session7/queue-group/run_queue_group.sh`, `group7_summary.txt`, `run1..10-summary.txt` | Ten concurrent runs of six queue-using DB files |
| `docs/ops/evidence/session7/privilege/runtime_privileges.mjs`, `runtime_privileges_t_s5_head.json` | Runtime-role privilege inventory |
| `docs/ops/evidence/session7/privilege/audit_ledger_guards.mjs`, `audit_ledger_guards_t_s5_head.json` | RLS and trigger guards on audit and ledger tables |
| `docs/ops/evidence/session7/privilege/pol_detail.mjs`, `docs/ops/evidence/session7/privilege/ledger_policy_check.mjs`, `docs/ops/evidence/session7/privilege/fn_def.mjs` | Policy predicates and `app_is_super_admin()` definition |
| `docs/ops/evidence/session7/privilege/superadmin_probe.mjs` | Rolled-back probe: GUC-only super-admin visibility |
| `commit_reconciliation.psv` | 54-commit table |
| `mergetree_s7.txt` | Read-only merge conflict dry run |
| `origin-main-production-status-0ce18adc.json` | Read-only copy of upstream status file for comparison |

**Redaction:** all committed scripts take the database URL from the environment or a placeholder. No password is recorded in the repository.

## 7. Verification status of this report

- Everything marked `VERIFIED-S7` was executed in this session; the commands are in `06-test-execution-report`.
- Items marked `VERIFIED-EARLIER` are cited from their original documents and were not re-run.
- `SUMMARY-ONLY` items must not be cited as reproducible until a raw log is committed.
