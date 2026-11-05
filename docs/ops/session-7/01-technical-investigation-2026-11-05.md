# Session 7 — Technical investigation report

**Date:** 2026-11-05 (Africa/Lagos) · **Branch:** `arena/bc854844-wmpc` (status active) · **HEAD:** `c5444309`
**Release status:** NOT_PRODUCTION_CERTIFIED. Unchanged. DRAFT. Local, disposable evidence only.
**Restrictions held:** no push; no production deployment or database change; no financial transaction; no fingerprint approved; runtime-role migration not applied; no shared-database write (5432 never targeted); no test expectation changed; no historical document overwritten.

Companion documents (same folder): `02` frontend classification, `03` evidence reconciliation, `04` security register, `05` decision register, `06` test execution report, `07` production blocker register.

---

## 1. Repository state (recorded at start of Session 7)

| Item | Value |
|---|---|
| Current branch | `arena/bc854844-wmpc` (not renamed; not switched) |
| HEAD | `c5444309a1dd1393dd83642bd931dd4efc2704da` |
| Working tree | Clean before this session's new files (`git status` empty at start) |
| Local `origin/main` (after `git fetch origin --prune`) | `0ce18adc7c08e282bfa69cca4b29c42febb6ffe1` (was stale at `6de6645d`) |
| Branch base (merge-base with origin/main) | `6de6645d0f839a9860afe3f2fea2113bed568f26` |
| Branch vs `origin/main` | **54 ahead, 11 behind** (`git rev-list --count origin/main..HEAD` = 54; `HEAD..origin/main` = 11) |
| Remote branch `origin/arena/bc854844-wmpc` | `f884a9c8`, an ancestor of HEAD |
| Commits on HEAD not on remote branch | **52** (`git rev-list --count f884a9c8..HEAD`) |
| Commits already on remote branch (of the 54) | **2**: `2ebfca0f` (audit-log admin auth), `f884a9c8` (test sequence fix) |

Other remote branches (fetched with `git fetch origin '+refs/heads/*:refs/remotes/origin/*'`):

| Branch | Tip | Relationship to `origin/main` |
|---|---|---|
| `arena/a2b3fc0c-wmpc` | `c641e1e5` | Merged (PR #168 is `0ce18adc`) |
| `arena/b11e69a9-wmpc` | `91ad1a5e` | Merged (PR #167 is `7e291d00`) |
| `arena/492ee2b2-wmpc` | `84f4e483` (2026-11-01) | 1 commit ahead, 18 behind `main`; not reviewed in depth (outside this branch) |
| `arena/bc854844-wmpc` | `f884a9c8` | 2 ahead, 11 behind `main` |

**Correction recorded.** The blocker record (`production-blockers-2026-11-05.md` §5) said "Nothing has been pushed". The remote branch already held `2ebfca0f` and `f884a9c8`. This was corrected in `bc3dd11f` (Session 6). This session did not push anything.

## 2. Reconciliation of the 54 commits

Full table: `docs/ops/evidence/session7/commit_reconciliation.psv` (sha, date, author, on-remote, code-or-config paths, docs-only, subject).

- **Docs-only commits:** 32. **Commits touching code, tests, config or scripts:** 22 (listed in `03-evidence-reconciliation` §3).
- **Two commits are on the remote branch:** `2ebfca0f` (security: admin auth on audit-log API; removes DELETE; parks ledger immutability) and `f884a9c8`.
- **SBOM commit `55905644`** is in the branch. The standing instruction keeps SBOM work separate. It is not part of any Session 7 conclusion.

**Divergence from `origin/main` (11 commits, not merged into this branch):**

- `origin/main` contains PR #167 and PR #168 merges, plus commits that rewrote `docs/ops/production-status.json` (931 changed lines), `docs/ops/WMPC_PRODUCTION_CERTIFICATION_REPORT.md`, `backend/tests/productionDocumentationStatus.test.ts`, `backend/tests/stagingIsolationGuard.test.ts` and the portal.
- `git merge-tree --write-tree HEAD origin/main` (read-only dry run, output `docs/ops/evidence/session7/mergetree_s7.txt`) reports **conflicts in 4 files**: `docs/ops/production-status.json`, `docs/portal/index.html`, `docs/portal/index.json`, `backend/tests/stagingIsolationGuard.test.ts`.
- `origin/main`'s `production-status.json` has 11 release blockers and different status values (for example BL-04 `IN_PROGRESS`, BL-08 and BL-09 `BLOCKED`). This branch uses different vocabulary for BL-08, BL-09 and BL-13. Both are recorded, neither normalised (standing instruction).
- **Decision:** no merge was performed. Merging changes the release-gate file and must be an owner decision (`05` D-14).

## 3. Frontend (15 unit-test failures)

Full classification: `02-frontend-failure-classification-2026-11-05.md`.

- Branch HEAD: 15 failed / 1568 passed / 1583 total, in 7 files.
- Complete `origin/main` export (`0ce18adc`): **identical** 15 failing tests (`diff` of the failure lists is empty).
- Therefore all 15 are **pre-existing on `origin/main`**, and none is introduced by this branch.
- Classes: 13 stale tests, 1 application defect (footer copy registry), 1 unresolved product-intent conflict (enterprise service link). No environment failures.
- Session 5 claimed the failure set matched `main` using a frontend-only export that lacked `packages/wmpc-ui`. That method was invalid. The conclusion now stands on a valid comparison (§10).

Frontend typecheck (`tsc --noEmit`): **PASS** (exit 0). Lint: **0 errors, 1 warning** (exit 0; same pre-existing warning). `next build` was not rerun this session; the Session 5 result stands and is labelled as such.

## 4. Backend status

- Backend and frontend code are unchanged between `e035fadc` and HEAD (`git diff --name-only e035fadc HEAD -- backend frontend` is empty). The eight later commits are docs only. The Session 5 full-suite results therefore still describe the current code.
- Session 5 full run: 483 files (3 failed, 1 skipped); 5988 tests (4 failed, 5970 passed, 14 skipped). Failing: `featureFreezeGovernance` (BL-08/09/13 vocabulary), `publicApiReference` ×2 (six pins), `securityAndDisasterRecoverySession5` (ledger grant).
- Session 7 re-run of the five security-relevant DB files on `t_s5_head`: 37 passed, 5 pending (family-policy specifications, skipped by design), **1 failed** (the ledger grant test, SEC-02). Log summary: `docs/ops/evidence/session7/security-files-t_s5_head-summary.txt`.

## 5. Vendor payout and notification queue failures

### 5.1 Observed failures (earlier runs; logs under `/tmp`, extracts quoted in `01` §5.4)

| Run | File | Test | Assertion |
|---|---|---|---|
| Full run 3 | `vendorPayoutEngineDb.test.ts` | "notifies the vendor once per payout event — and never claims payment early" | `expected null not to be null` at line 780 (`tracked.match`) |
| Candidate full run | `vendorPayoutFundingDb.test.ts` | "an under-funded source keeps the settlement pending, alerts finance, and pays once funded" | `expected 0 to be greater than 0` at line 158 (`alerts.length`) |
| Concurrent trio, run 3 | `notificationQueueDeliveryRlsDb.test.ts` | "deduplicates duplicate notification events at both queue jobId and worker _dedupeKey layers" | `expected [ …(2) ] to have a length of 1 but got 2` at line 434 |

Each failed test passed when run alone in earlier sessions (`vendorPayoutEngineDb` 19/19; `vendorPayoutFundingDb` 8/8; `notificationQueueDeliveryRlsDb` 3/3).

### 5.2 Wait budgets (read from source)

- `vendorPayoutEngineDb.test.ts` `waitForVendorNotification`: 40 attempts × 100 ms = **4 s**.
- `vendorPayoutTestKit.ts` `financeNotifications`: 150 attempts × 200 ms = **30 s**.
- `notificationQueueDeliveryRlsDb.test.ts` `waitForCondition`: **8 s** default.

The budgets differ by a factor of seven without a stated reason.

### 5.3 Shared-queue mechanism (source)

- Every test process runs with `WMPC_QUEUE_NAMESPACE=test` (`backend/vitest.config.ts` line 23), so all DB test files use the **same** queue, `test-wmpc-notifications`.
- `tests/dbGate.ts` `startTestNotificationWorker()` (lines 305–315) calls `getNotificationQueue().drain(true)` and then starts a worker. Five DB test files call this helper (`notificationDiscardDb`, `payoutProtectionDb`, `vendorPayoutEngineDb`, `vendorPayoutFundingDb`, `vendorPayoutSandboxDemo`). `notificationQueueDeliveryRlsDb.test.ts` drains and starts a worker itself in `beforeAllDb`. That is six test files that drain the same queue.
- `assertTestQueueNamespace()` (`src/queue/queueNames.ts`) only permits the exact namespace `test`. Per-file isolation therefore needs a change to the guard.
- The notification test's own comment says the drain exists to clear "jobs left in miniredis by unrelated test suites that called notify() without a worker". Some other suites enqueue without a worker, so leftover jobs are expected in larger runs.

### 5.4 Experiment: mechanism demonstration (`docs/ops/evidence/session7/queue_interference.json`)

Run against the Redis-compatible emulator on port 6379 (the same one CI uses), queue name `test-wmpc-notifications`:

- **Experiment 1:** file A enqueues one job (`waitingBeforeDrain: 3` including leftovers). File B calls `drain(true)`. Result: `waitingAfterDrain: 0`, `fileAJobStillExists: false`. **A pending job from another producer is deleted.**
- **Experiment 2:** two workers, belonging to files B and C, consume 10 jobs produced by file A. Result: `consumed: 10`, split 5 and 5. **A worker consumes another file's jobs.**

**What this does and does not show:** it demonstrates the mechanism. It does not prove that the mechanism caused any of the three observed failures. The most direct candidate is Experiment 1: a job enqueued by one file is removed by another file's `beforeAll` drain, so the first file's notification row is never written and its wait expires. That is consistent with the evidence, not proven by it.

### 5.5 Reproduction attempt (this session)

- Group: the six test files that drain the shared queue (`notificationDiscardDb`, `notificationQueueDeliveryRlsDb`, `payoutProtectionDb`, `vendorPayoutEngineDb`, `vendorPayoutFundingDb`, `vendorPayoutSandboxDemo`), run concurrently in one vitest process on disposable clone `t_s5_head`, with `WMPC_RUN_DB_TESTS=1`. Script: `docs/ops/evidence/session7/queue-group/run_queue_group.sh`.
- **Result: 10 of 10 runs passed**, 40 tests each (`docs/ops/evidence/session7/queue-group/`). Durations 42–140 s (run 8 took 140 s; the cause is not known).
- **Conclusion:** the failures did **not** reproduce in this smaller group. Earlier failures came from larger or mixed runs (full suite, trio with other suites). That is a limitation, and it means the earlier failures are still **unexplained**, not resolved.

### 5.6 Assessment and recommendation

- Root-cause class: **test-infrastructure defect** (shared mutable queue across parallel test files, destructive drain, inconsistent wait budgets), compounded by **environment**: the queue tests run against an in-repo emulator, not real Redis or Valkey (SEC-09).
- Not an application defect has been shown. The application queue code was not changed or exercised outside these tests.
- **Recommended next action (needs owner approval, D-12):**
  1. Give each DB test file its own queue namespace, and change `assertTestQueueNamespace` to accept a documented per-file pattern. Separate commit, with its own test.
  2. Remove the destructive drain from file setup, or drain only the file's own job IDs.
  3. Unify wait budgets and document them.
  4. Record at least ten consecutive full-suite runs after the change.
  5. Separately, obtain a real Redis or Valkey run (SEC-09).
- Until 1–4 are done, vendor-payout and notification **delivery** claims stay **unverified** under concurrency.

## 6. Runtime-role permissions

Findings: `04-security-findings-register` SEC-01 (broad DML: 866 relations), SEC-02 (`_prisma_migrations` grant; test fails), SEC-03 (super-admin GUC escalation, 21 → 1135 audit rows, rolled back), SEC-04 (ledger immutability parked).

- The ledger-grant fix (Option A, candidate `20261105120000_runtime_role_ledger_revoke`) is **not applied**. It needs approval and must remain the last grant-related statement.
- Per-environment grant state (production, staging, shared local) is **unknown** and was not checked. Only disposable clones were inspected.

## 7. Refresh-token security

- Evidence: `refresh-token-family-revocation-analysis-2026-11-05.md` (gap T2), `refresh-token-implementation-proposal-2026-11-05.md` (§9 owner decisions; §10 migration; §11 tests).
- Fresh run this session (`t_s5_head`): `refreshTokenSessionDb` passes; `refreshTokenFamilyPolicyDb`: 4 active pass, 5 pending.
- Concurrency race (`refreshTokenSessionDb.test.ts` line ~121) remains the hard case for any reuse rule. Line 113 (newer token works after reuse) must not change without approval.
- **Recommendation:** owner approves the §9 policy, then a flagged, additive migration. **No implementation was started.**

## 8. Six fingerprint pins

- All six pins remain mismatched against HEAD. Pinned sources and the pin file are **unchanged** between `6de6645d` and `origin/main` (checked: 0 changes), so the same six mismatches apply to `main`.
- Per-pin analysis: `fingerprint-approval-register-2026-11-05.md`. Pin 3 (`event.service.ts`) breaks at runtime in the pinned blob (`ReferenceError`, 0 of 2) and is correct at HEAD (2 of 2). Pin 6 (`auth.service.ts`) reflects the intended refresh-token fix.
- `publicApiReference` checks all six together. Approving one pin cannot make that test pass.
- **Recommendation:** six individual owner decisions (`05` D-03). **No pin was changed or approved.**

## 9. Prisma compatibility

- Still **not verified** with the native engine. The sandbox cannot reach the Prisma binary host.
- Session 7 check: the installed CLI (`prisma` 6.19.3) expects engines commit `c2990dca…`; the matching WASM schema engine `@prisma/schema-engine-wasm@7.1.1-3.c2990dca…` is published on npm (checked with `npm view`). The CLI routes `migrate` through a driver adapter when `engine: 'js'`. Earlier sessions tried that path (adapter 6.19.3 fails on the `name` column; adapter 7.1.0 needs a patched statement splitter). The patched route is scratch-only and is **not** production evidence.
- **Recommendation:** native `prisma migrate deploy` on a runner with the binary host, against a disposable database, with the result recorded. Until then the claim stays unverified.

## 10. Reconciliation v2

- Disposable evidence (unchanged this session): matrix 21 of 21 rows reproduced (`docs/ops/evidence/reconciliation-matrix-2026-11-05.json`); psql `ON_ERROR_STOP=1` path, 6 of 6 cases (`reconciliation-verification-report-2026-11-05.md`).
- Not run on any shared or production database. Shared local `wmpc` (5432) was not touched in Session 7.
- **Recommendation:** read-only pre-check per named environment; owner authorisation for each run (`05` D-05).

## 11. Corrections to earlier records

| Earlier statement | Status now |
|---|---|
| Session 5: frontend failures "identical to `origin/main`" (export lacked `packages/`) | Method was invalid. Conclusion re-verified on a complete export: identical 15 failing tests. Corrected. |
| Blocker record: "Nothing has been pushed" | Corrected in `bc3dd11f` (Session 6). |
| Session 1 note: a fresh install grants ledger DML | Wrong for empty DBs; corrected earlier (`s1_fresh`). Still true for upgraded installs (explicit `GRANT ... ON ALL TABLES` in 40 migrations). |
| Session 6 certification addendum §12.2 (frontend unit failures pre-existing on `origin/main`) | Conclusion confirmed by the valid comparison in this session. No wording change needed. |

## 12. Test-database safety observed this session

- `backend/tests/setup.ts` defaults `DATABASE_URL` to the shared 5432 server (SEC-08). Every DB run in Session 7 set `DATABASE_URL` explicitly to the 5433 clone `t_s5_head`.
- The 5433 cluster accepts loopback connections as `wmpc` **without a password** (trust auth; a deliberately wrong password was accepted). This is a property of the disposable sandbox, not of any shared environment. No password is recorded in the repository.

## 13. Limits of this investigation

- Passing local tests do not establish production certification.
- Frontend: unit tests and typecheck/lint only. No Playwright run. `next build` not rerun.
- Backend: no full-suite rerun in Session 7; the Session 5 full run is the reference, plus this session's five-file run.
- Vendor and notification: intermittent failures not reproduced in 10 focused runs; not resolved.
- Queue: emulator only (SEC-09).
- Runtime privileges: one disposable clone. Other environments unknown.
