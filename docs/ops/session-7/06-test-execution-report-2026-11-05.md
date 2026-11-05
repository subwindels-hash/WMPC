# Session 7 — Test execution report

**Date:** 2026-11-05 (Africa/Lagos) · **Branch:** `arena/bc854844-wmpc` · **HEAD:** `c5444309`
**Environment:** Linux sandbox. Disposable PostgreSQL clone `t_s5_head` on `127.0.0.1:5433` (trust auth, loopback only). The shared local server on `5432` (`wmpc`) was **not** used for any run in this session. No production system was touched.
**Status:** Local and disposable evidence only. This report does not establish production certification.

Result labels: **PASS** and **FAIL** are the tool's exit status and counts. **EXPECTED-FAIL** means the failure is already recorded and classified, and the test was not altered. Counts are copied from the raw logs.

---

## 1. Summary

| Area | Command (abridged) | Exit | Result | Raw evidence | Verification status |
|---|---|---|---|---|---|
| Git state | `git status`, `rev-parse`, `fetch origin --prune`, `fetch '+refs/heads/*:refs/remotes/origin/*'` | 0 | Clean tree; `origin/main` at `0ce18adc` | Session log; `03` §1 | VERIFIED-S7 |
| Merge dry run | `git merge-tree --write-tree HEAD origin/main` | 1 | Conflicts in 4 files (expected for a dry run) | `docs/ops/evidence/session7/mergetree_s7.txt` | VERIFIED-S7 |
| Frontend unit tests, branch HEAD | `npx vitest run` (frontend) | 1 | **15 failed / 1568 passed / 1583; 7 failed files of 175** | `docs/ops/evidence/session7/frontend-unit-HEAD-c5444309-failures.txt` | VERIFIED-S7 · EXPECTED-FAIL (classified in `02`) |
| Frontend unit tests, `origin/main` `0ce18adc` (full export) | `npx vitest run` in `/tmp/full_main_0ce` | 1 | **15 failed / 1568 passed / 1583; 7 failed files of 175**; identical failing set | `docs/ops/evidence/session7/frontend-unit-origin-main-0ce18adc-failures.txt` | VERIFIED-S7 (baseline) |
| Frontend unit tests, partial `origin/main` export | `npx vitest run` in `/tmp/fe_s7_main/frontend` | 1 | 21 failed / 14 files. **Invalid baseline** (omitted `packages/wmpc-ui`) | Not committed; described in `01` §11 | SUPERSEDED |
| VendorCatalog alone, HEAD | `npx vitest run tests/components/VendorCatalog.test.tsx` | 1 | 3 failed / 3 | `/tmp/pcli/fe_s7_vendorcatalog_alone.log` (not committed) | VERIFIED-S7 · EXPECTED-FAIL |
| Frontend typecheck, HEAD | `tsc --noEmit` | 0 | Pass (empty output) | `docs/ops/evidence/session7/frontend-typecheck-HEAD-c5444309.log` | VERIFIED-S7 |
| Frontend lint, HEAD | ESLint | 0 | 0 errors, 1 warning (pre-existing, `vendor/products/page.tsx:59`) | `docs/ops/evidence/session7/frontend-lint-HEAD-c5444309.log` | VERIFIED-S7 |
| Five security-relevant DB files, `t_s5_head` | `WMPC_RUN_DB_TESTS=1 npx vitest run` (5 files) | 1 | **37 passed / 5 skipped / 1 failed**; the failure is SEC-02, expected | `docs/ops/evidence/session7/security5-t_s5_head-run1.log` | VERIFIED-S7 · EXPECTED-FAIL |
| Queue-using DB group ×10, `t_s5_head` | `/tmp/pcli/s7/run_queue_group.sh N` (6 files) | 0 ×10 | 10 of 10 runs passed; each 6/6 files, 40/40 tests | `docs/ops/evidence/session7/queue-group/` | VERIFIED-S7 |
| Queue mechanism probe | `docs/ops/evidence/session7/queue_interference.mjs` | 0 | Drain and cross-file consumption confirmed | `docs/ops/evidence/session7/queue_interference.json` | VERIFIED-S7 |
| Documentation and status tests (10 files) | `npx vitest run` (backend) | 1 | **57 passed / 3 failed / 60**; the 3 failures are EXPECTED-FAIL (see §3) | `docs/ops/evidence/session7/docs-status-tests-final-run.log` (final run after the last document edit; an earlier identical run is `/tmp/pcli/s7/status_tests_s7_run1.clean.log`) | VERIFIED-S7 · EXPECTED-FAIL |
| Docs portal generate | `npm run docs-portal:generate` (backend) | 0 | 189 documents · 9 sections · 12 artifacts | `/tmp/pcli/s7/portal_generate.log` | VERIFIED-S7 |
| Docs portal check (final) | `npm run docs-portal:check` (backend) | 0 | CHECK PASSED: 189 documents · 9 sections · 12 artifacts | `/tmp/pcli/s7/portal_check4.log` | VERIFIED-S7 |

Not executed in this session: the full backend suite on HEAD (last run on the same code: Session 5, `e035fadc`, see §5); `next build`; Playwright; native Prisma `migrate deploy`; hosted CI; any staging, sandbox, shared-database or production test.

## 2. Frontend — per-file detail

The failing set is identical between HEAD and `origin/main` `0ce18adc`. Seven test files fail in both.

| File | Failing tests | Failure type (from `02`) |
|---|---|---|
| `tests/components/FoodQuickOrder.test.tsx` | 1 | Stale expectation; demo vendors shown with "· DEMO" label (FE-01, D-06) |
| `tests/components/GlobalFooter.test.tsx` | 1 | Application gap: 4 footer labels not in `src/lib/uiCopy/en.ts` (FE-02, D-09) |
| `tests/components/ProductManagement.test.tsx` | 5 | Stale: PHYSICAL/DIGITAL route to ProductWizard since `56b954d2` (FE-03–07, D-08) |
| `tests/components/ProfessionalServices.test.tsx` | 1 | Stale: `entityType=service` is intentional (FE-08) |
| `tests/components/ProfessionalServicesDirectory.test.tsx` | 3 | Stale mock: `department:'services'` (FE-09–11) |
| `tests/components/ServiceCardLinks.test.tsx` | 1 | Intent conflict: enterprise card link target (FE-12, D-07) |
| `tests/components/VendorCatalog.test.tsx` | 3 | Test defect (catch-all mock) plus application defect (page crashes on partial stats at `page.tsx:111`) (FE-13–15, SEC-13) |

Sum: 1 + 1 + 5 + 1 + 3 + 1 + 3 = 15. ✓

## 3. Documentation and status tests — per file

| File | Passed | Failed | Notes |
|---|---|---|---|
| `tests/productionDocumentationStatus.test.ts` | 7 | 0 | |
| `tests/productionLaunchApprovalSession7.test.ts` | 2 | 0 | BL-05/07/08/09/10 remain BLOCKED |
| `tests/providerCertificationNigeria.test.ts` | 8 | 0 | |
| `tests/documentationPortal.test.ts` | 8 | 0 | |
| `tests/documentationAccess.test.ts` | 7 | 0 | |
| `tests/featureFreezeGovernance.test.ts` | 2 | **1** | "every task defines all 6 mandatory governance fields": `Backlog item "Multi-Tenant RLS, Runtime Least-Privilege Role & Financial Security Verification" must use canonical status enum` (BL-08/09/13 vocabulary; D-10). EXPECTED-FAIL |
| `tests/publicApiReference.test.ts` | 4 | **2** | Both: six fingerprint pins differ from HEAD sources (`Expected …01cb21e0…` vs `Received …ebf1f28d…`); generated drift check exits non-zero. EXPECTED-FAIL (D-03) |
| `tests/providerCertification.test.ts` | 12 | 0 | |
| `tests/providerCertificationEvidence.test.ts` | 2 | 0 | |
| `tests/providerCertificationPriorityMatrix.test.ts` | 5 | 0 | |

Total: 57 passed, 3 failed, 60 tests in 10 files.

## 4. Documentation portal

- Generated with `npm run docs-portal:generate` after all Session 7 top-level document edits: exit 0; 189 documents, 9 sections, 12 artifacts.
- `npm run docs-portal:check`: exit 0; CHECK PASSED. Final regeneration and check were run after the last top-level document edit (`docs/ops/session-7-index-2026-11-05.md`); the documentation tests in §3 were re-run after that regeneration.
- `docs/portal/index.html` and `index.json` were not edited by hand. The changed files are regenerated outputs only.
- The Session 7 subfolder `docs/ops/session-7/` is not scanned by the generator (only top-level `docs/ops/*.md`). The top-level index `docs/ops/session-7-index-2026-11-05.md` is scanned and therefore appears in the portal.
- Documents in the portal remain internal. Nothing is published to the website.

## 5. Backend full-suite reference (not re-run in Session 7)

- Last full backend run on the same code: Session 5, commit `e035fadc` on disposable clone `t_s5_head`. Source: `docs/ops/backend-test-results-2026-11-05.md`; raw log `/tmp/pcli/s5_head_clean.log` (**not committed**).
- Result: 5988 tests in 483 files: **4 failed, 5970 passed, 14 skipped**. Failing: `featureFreezeGovernance` (1), `publicApiReference` (2), `securityAndDisasterRecoverySession5` ledger grant (1).
- Code between `e035fadc` and HEAD `c5444309`: backend, frontend and Prisma sources and tests are unchanged; the later commits are documentation only. Session 5 results therefore apply to the current code, but this has not been freshly re-run.
- Intermittent backend failures recorded in earlier runs and not reproduced in Session 7 (`vendorPayoutFundingDb` `:158`; `vendorPayoutEngineDb` `:780`; `notificationQueueDeliveryRlsDb` `:434`) remain UNEXPLAINED.

## 6. Queue-group runs (`docs/ops/evidence/session7/queue-group/`)

- 10 runs of six DB files that share the notification queue, on `t_s5_head`.
- Every run exited 0 with 6/6 files and 40/40 tests.
- Durations: 42–53 s for nine runs; run 8 took 140 s with the same exit status. The cause of the longer run is not investigated. It is recorded here because it is a timing outlier in a shared-queue group.
- Limitations: the queue is the in-repo emulator (`scripts/miniredis.mjs`, SEC-09), not Redis or Valkey. Ten passes do not show that the intermittent failures cannot recur, and they must not be reported as a fix.

## 7. Limitations

- All runs are local and disposable. None is hosted CI, staging, sandbox or production evidence. Hosted run `41482020932` is blocked by GitHub Actions billing.
- The Session 7 security run used the disposable clone's trust authentication on loopback; it says nothing about the shared server's authentication.
- The frontend `origin/main` baseline was made by exporting the tree with `git archive` and symlinking `frontend/node_modules`. Node module versions match the branch lockfile because the same `node_modules` was used.
- Several raw logs remain in `/tmp` (not committed). Where a result is cited from one of them, the report says so.
- Passing tests in this report do not establish production readiness, Prisma migration compatibility or any BL status change.

## 8. Commands that must not be repeated without authorisation

- Any run of `scripts/reconciliation*` or `refresh-token-migration-reconciliation-*.sql` against `wmpc` on `5432` or any production database.
- `--accept-source-changes` with the pin tool.
- Any pin approval or change to `backend/docs/api-reference-review.json`.
- Any native-engine attempt that fetches Prisma binaries from `binaries.prisma.sh` (blocked; do not retry).
