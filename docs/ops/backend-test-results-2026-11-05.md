# Backend test results — 2026-11-05 (verification phase, Session 5)

**Status:** DRAFT. Local, disposable PostgreSQL 17.10 databases on port 5433. These results are not production certification. Production status remains NOT_PRODUCTION_CERTIFIED.
**Command:** `WMPC_RUN_DB_TESTS=1 DATABASE_URL=postgresql://wmpc@127.0.0.1:5433/<db> npx vitest run` in `backend/`. Logs are in `/tmp` and summarised here; clean logs were produced with ANSI codes removed.

## 1. Full-suite runs

| Run | Code | Database (template) | Files | Tests | Failing tests |
|---|---|---|---|---|---|
| Run 3 | HEAD before the docs-portal regeneration (`10036e0e`) | clone of `pcli_a7p` (fresh `migrate deploy`) | 482: 5 failed | 5979: 6 failed, 9 skipped | docs portal; featureFreeze; publicApi ×2; security5 (ledger grant); vendorPayoutEngine (intermittent) |
| Run 4 | same | clone of `pcli_a7p` | 482: 4 failed | 5979: 5 failed, 9 skipped | docs portal; featureFreeze; publicApi ×2; security5 |
| Candidate | same, plus the **unapplied** `20261105120000_runtime_role_ledger_revoke` proposal | clone of `s1_fresh2` | 482: 3 failed | 5979: 4 failed, 9 skipped | featureFreeze; publicApi ×2; vendorPayoutFunding (intermittent, §3) |
| **Run 5 (current HEAD)** | `e035fadc` | clone of `pcli_a7p` | 483: 3 failed, 1 skipped | 5988: **4 failed, 5970 passed, 14 skipped** | featureFreeze; publicApi ×2; security5 |

Run 5 counts: the 14 skipped include the 5 PENDING specifications in `refreshTokenFamilyPolicyDb.test.ts`, which are deliberately `it.skip` until the owner approves the refresh-token policy. The other 9 skipped tests are unchanged from earlier runs.

The candidate run is the only one in which the runtime-role security file passes on the full suite (6 of 6 tests), and that database is not the repository's HEAD. It shows the migration candidate does not break other suites. It is not evidence for the current HEAD.

## 2. The five failures from run 4, investigated one at a time

Each file was re-run alone against `t_s5_head` (current HEAD) on the same date.

| # | Test file | Alone (current HEAD) | Cause (evidence) | Resolved? |
|---|---|---|---|---|
| 1 | `documentationPortal.test.ts` — "is regenerable and in sync" | **8/8 pass** | The docs set changed after the portal was last generated. Regenerated with `npm run docs-portal:generate` (commits `c6d1c337`, `677adc9d`, `10036e0e`, `e035fadc`). `--check` passes: 187 documents. | **Yes**, with fresh evidence. Re-check after any future documentation change. |
| 2 | `featureFreezeGovernance.test.ts` — "every task defines all 6 mandatory governance fields" | 1 failed, 2 passed | Three backlog items use statuses outside the canonical enum (`NOT_STARTED`, `IN_PROGRESS`, `BLOCKED`, `VERIFIED`, `APPROVED`): **BL-08** `BLOCKED_CURRENT_DB_REVALIDATION`; **BL-09** `BLOCKED_CURRENT_LOCAL_DB_RUNTIME`; **BL-13** `IN_PROGRESS_SEPARATE_NON_BREAKING_WORKSTREAM`. The test stops at the first item, so fixing one would reveal the others. | **No.** Changing these values would normalise backlog statuses, which is forbidden without owner approval. Owner vocabulary decision required. |
| 3–4 | `publicApiReference.test.ts` — "pins the actual reviewed source bytes" and "validates … generated drift" | 2 failed, 4 passed | Six fingerprint pins differ from the HEAD source (`config/database.ts`, `developerApiAuth.middleware.ts`, `event.service.ts`, `order.service.ts`, `product.service.ts`, `auth.service.ts`). `generate-public-api-reference.mjs --check` reports "Reviewed API sources changed". The check is read-only; the working tree stayed clean. | **No.** Each pin needs its own approval (`docs/ops/fingerprint-approval-register-2026-11-05.md`). In a scratch copy with all six pins set to HEAD, the check passes (29 operations). |
| 5 | `securityAndDisasterRecoverySession5.test.ts` — "verifies wmpc_runtime role attributes and denies … `_prisma_migrations` access" | 1 failed, 5 passed | `wmpc_runtime` holds SELECT/INSERT/UPDATE/DELETE on `_prisma_migrations`, granted by the `GRANT … ON ALL TABLES` statements in the RLS migrations (see `runtime-role-ledger-remediation-2026-11-05.md`). | **Not in the repository.** The candidate revoke migration makes the file pass 6/6 on a disposable copy (`s1_fresh2`, fresh run this session). Approval required to add it to the migration set. |

## 3. Intermittent failures: vendor payout and notification-queue tests

Three different tests failed once each in full or concurrent runs. None has failed when run alone in this session.

| Test | Failed in | Alone | Concurrent runs |
|---|---|---|---|
| `vendorPayoutEngineDb.test.ts` — "notifies the vendor once per payout event" | Run 3 | 19/19 pass (earlier); passed in run 4 and run 5 | — |
| `vendorPayoutFundingDb.test.ts` — "an under-funded source … alerts finance" | Candidate full run | 8/8 pass ×2 | — |
| `notificationQueueDeliveryRlsDb.test.ts` — "deduplicates duplicate notification events" (expected 1 row, got 2) | Trio run 3 | 3/3 pass | 1 failure in 6 runs of the three-file set |

**Probable mechanism (not proven):** the notification queue uses one shared `test` namespace (`src/queue/queueNames.ts`), and `dbGate.startTestNotificationWorker()` (`tests/dbGate.ts:309`) and `notificationQueueDeliveryRlsDb.test.ts:132` call `drain(true)`. A file that starts while another file is waiting for its notification can remove that job. This would explain the missing alert and the wrong row count. It is consistent with the data but has not been demonstrated.

**Status:** open. No test is marked resolved. Next step: give each test file its own queue namespace, or remove the destructive drain, and run the three-file set at least 10 times concurrently with zero failures. That change needs its own commit and tests.

## 4. Test-count notes

- The number of files changed between runs 3 and 5 (482 → 483) because the new `refreshTokenFamilyPolicyDb.test.ts` was added.
- Total tests changed from 5979 to 5988 for the same reason. The 5 new tests are all skipped.

## 5. Reproduction

```bash
cd /tmp/pcli && node clone.mjs pcli_a7p t_check        # disposable copy; requires the local scratch cluster
cd backend && WMPC_RUN_DB_TESTS=1 DATABASE_URL='postgresql://wmpc@127.0.0.1:5433/t_check' npx vitest run
```

The clone helper and the scratch cluster are not part of the repository. They are described in `docs/ops/prisma-migrate-deploy-verification-2026-11-05.md`.

## 6. Frontend results on current HEAD (`e035fadc`, Session 5)

| Check | Command | Result | Pre-existing or introduced? |
|---|---|---|---|
| Typecheck | `npm run typecheck` (`tsc --noEmit`) | **Exit 0** | — |
| Lint | `npx eslint src/ tests/ e2e/ playwright.config.ts` | **0 errors, 1 warning**: `src/app/vendor/products/page.tsx:59` (`react-hooks/exhaustive-deps`) | **Pre-existing.** The same warning appears on `origin/main` (exported copy). |
| Build | `npx next build` | **Exit 0** | — |
| Unit tests | `npx vitest run` | **7 files failed, 168 passed (175); 15 tests failed, 1568 passed (1583)** | **Pre-existing.** The identical set of 15 failing tests fails on `origin/main`, checked by running the same 7 files there. |

Failing files (identical on HEAD and `origin/main`): `FoodQuickOrder`, `GlobalFooter`, `ProductManagement` (5), `ProfessionalServices`, `ProfessionalServicesDirectory` (3), `ServiceCardLinks`, `VendorCatalog` (3). The failures are assertions on rendered text and headings, and `toLocaleString` on undefined. Causes have not been investigated individually in this session, so none is marked resolved.

The one frontend file this branch changed since `origin/main` is `frontend/src/components/search/PlatformAssistantPanel.tsx` (commit `30f117a8`). Its own test file passes.
