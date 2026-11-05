# Test failure classification — 2026-11-05

**Branch:** `arena/bc854844-wmpc` (HEAD `8af16127`; code changes in this window are `2ebfca0`, `f884a9c`, `55905644`)
**Scope:** full backend Vitest run on a fresh embedded PostgreSQL (`wmpc` DB, 140 migrations) with miniredis.
**Result of last full run (`f884a9c`):** 476 files, 25 failing files; 5,938 tests, 28 failing, 5,760 passing, 150 skipped.
**Pre-existing check:** the same 25 files were run serially against the original base `6de6645` (archive `/tmp/fullbase`, log `/tmp/base25.log`): 25 files and 28 tests fail there too. Compared by test name, the current tree has no newly introduced failure. The only name difference, `platformSbom`, is fixed by `55905644`. (The earlier full-suite base run had 30 failing files and 42 failing tests; that count was a different run.)

> This is a classification of test failures. It is **not** a certification. Production status remains **NOT_PRODUCTION_CERTIFIED**.

## 1. Security-relevant failures (confirmed defects)

### 1.1 Refresh-token revocation can revoke the wrong session — **confirmed defect, FIXED in `2eb5f44b`**
- **Test:** `tests/authPortalDb.test.ts` › "logout revokes the refresh token (revoked sessions cannot rotate)". Fails when run after `allows every role through its own portal with a real session`; passes alone. Reproduced 3/3 in the combined run.
- **Root cause (verified):** `src/services/auth.service.ts` stores refresh tokens with `bcrypt.hash(refreshToken, 10)` and finds the row by comparing each non-revoked row with `bcrypt.compare`.
  - bcrypt only uses the first 72 bytes of input. A refresh JWT's header is 36 characters, and the payload begins `{"userId":<id>,"tokenId":"...`. For a userId of 5 or more digits (`{"userId":910542,"tokenId"` is exactly 26 bytes), the window ends before the `tokenId` (random UUID) starts. **Every refresh token of that user is indistinguishable to bcrypt.** Verified with a standalone check: tokens for userId 12345 and 910542 with different `tokenId`s match each other's hash; userId 3 does not (its window includes a few UUID characters).
  - `logout(userId, token)` revokes the **first** matching non-revoked row, which may be a different session. `refreshTokens` accepts a presented token if **any** active row of that user matches.
  - Observed: after logging out token B, row 141 (B) stayed `is_revoked: false` and row 136 (A) was revoked. Refresh with B still succeeded.
- **Impact:** for users with ids ≥ 10,000 (which is every user in a large system once ids pass that size), logout of one session may not revoke that session, and the wrong session may be revoked. A logged-out refresh token can rotate while the user has another active session. Access tokens are short-lived, but refresh-token revocation is the control that ends a session.
- **Why order-dependent in the suite:** the earlier test leaves a second live vendor refresh row, so logout hits the wrong one. Alone there is only one row, so it passes.
- **Fixed.** SHA-256 digest lookup, exact-token logout, compare-and-set rotation, and a data migration that revokes legacy rows (one re-login per user). See `docs/ops/security-remediation-refresh-token-2026-11-05.md`. The original recommendation was:
  1. Look up refresh rows by a non-secret identifier (store `tokenId`/jti in a column, or the SHA-256 of the token) instead of scanning bcrypt hashes. Alternatively, pre-hash with SHA-256 and then bcrypt (64 hex characters, under the 72-byte limit).
  2. In `refreshTokens` and `logout`, require exactly one matching row and reject if it is revoked.
  3. Regression test: two sessions for one user with a 6-digit id; logout session A; session A must fail to refresh and session B must still refresh.

### 1.2 Customer can write into another customer's assistant conversation — **confirmed defect, FIXED in `30f117a8`**
- **Test:** `tests/assistantKnowledgeDb.test.ts:126` — "refuses another customer's conversation history and follow-up turn". History read at line 125 correctly returns 404. The follow-up turn at line 126 **resolves** instead of returning 404.
- **Root cause (verified by code reading):** `src/services/aiPlatformAssistant.service.ts`, `assistantTurn` (line 1696).
  - Line ~1706: if `sessionHistory(input.sessionId, input.userId)` fails with 404/409, `conversationSessionId` is set to `null` and the turn continues in a "fresh thread".
  - Line ~1842: `const id = conversationSessionId ?? input.sessionId ?? createSession(...)`. Because `input.sessionId` is still the foreign id, the foreign session is used as the write target.
  - The user's message and the AI reply are then written into the **victim's** session with `aiCopilotMessage.createMany`, and the response returns the foreign `sessionId`.
- **Impact:** cross-customer write (transcript injection) and session-id disclosure. Reading the victim's history is still blocked (404), and the turn's answer is generated without the victim's prior messages, so this is **not a read leak of conversation content**. It is still an authorization bug.
- **Fixed.** The original recommendation was: when `sessionHistory` rejects a *supplied* session id, return the same 404 to the caller instead of falling back; never use `input.sessionId` as a write target after the reset. This is a small, targeted change and can be done on request.

### 1.3 Draft-content echo test — **test over-broad; leak not established**
- **Test:** `tests/websiteContentDiscoveryDb.test.ts:506` — "blocks drafts/scheduled/private content…". Assertion: the answer must not contain the query string `draftsecret<key>nevershow`.
- **Observed:** `contentResults` is empty (the draft is not returned). The failing answer is "I couldn't find a published WMPC page…", which **echoes the user's own query**, including the search token the user typed.
- **Classification:** assertion too broad. Echoing the user's own input is not a leak of draft content. The test does **not** check the draft's title or body, so the absence of draft content is **not verified by this test**. Recommended: assert on the draft's title and body text, and assert that the query echo is not a draft-content match. Do not weaken the test to suppress this without that check.

## 2. Pre-existing content and governance gates (failing on the base too)

| Test | Failure | Classification |
|---|---|---|
| `documentationPortal.test.ts` `--check` | generated documentation out of sync | Derived artifact drift; regenerate and review, not a code defect. |
| `publicApiReference.test.ts` (2 tests) | fingerprint pins: 5 mismatched; generated drift | Reviewed in `docs/ops/api-reference-fingerprint-review-2026-11-05.md`. All five changes runtime-equivalent or type-only. **Pins not updated — needs human approval.** |
| `featureFreezeGovernance.test.ts` | BL-04 lacks Verification Evidence (`docs/ops/production-stabilization-backlog.md`) | Pre-existing backlog-text gate. Needs evidence written, not a test change. |
| `queueOperations.test.ts` | `stopTimeout = 60` expectation | Infra-text gate; check `d4ec75f5` changes before any edit. |
| `stagingIsolationGuard.test.ts` | `storage_encrypted = true` expectation | Infra-text gate; not verified against current Terraform in this window. |
| `platformSbom.test.ts` | SBOM out of date | **Fixed** by `55905644` (regenerated from lockfiles). |

## 3. Suite-level harness defect (12 files)

- **Error:** `permission denied for sequence <table>_id_seq` (SQLSTATE 42501) from `setval` inside the runtime-role transaction in `beforeAll`/`seedFixtures`.
- **Files:** `aiProductDiscovery`, `applause`, `checkoutEntitlement`, `deliveryWorkflow.db` (`products_id_seq`), `e2eCommerceMatrix`, `externalGiftCardMarketplace`, `productTypeEngine`, `smmPanelDb`, `smmPanelDeletionDb`, `telegramCommerceBridge`, `visualBuilderDb`, `whatsAppCommerceBridge`.
- **Classification:** test-harness defect. `dbGate.ts` `SEQUENCE_SYNC_TABLES` fixed identity collisions for 4 files, but these seeders still call `setval` as the runtime role.
- **Not fixed.** Options: run those seeders with the owner/migration role, or pre-sync sequences during migration setup. Either way the tests' behaviour is **not yet verified**; their failures hide any functional regression in those files.

## 4. Behavioural failures in DB-backed suites (not yet root-caused)

| File | Failure | Status |
|---|---|---|
| `aiKnowledgeVisibility.test.ts:77` | precondition count 0 (no live-discovered page to test against) | Fixture/index precondition; not investigated further. Note the test asserts "no staff page is customer-visible", so it should not be dismissed. |
| `giftCardDiscoveryDb.test.ts` (7) | discovery expectations (denomination, source, help-from-docs) | Not investigated. Functional (search/index), not security-classified. |
| `nameResolutionDb.test.ts` (7) | name-resolution expectations over the live index | Not investigated. Functional. |
| `websiteContentDiscoveryDb.test.ts` (1) (5) | page discovery and category/subcategory indexing returns 0 | Not investigated. Functional. |
| `designSystemPackage.test.ts` | `tsc --noEmit` on package and app | **Environment:** `frontend`, `wmpc-ui`, `mobile` `node_modules` are not installed here. Not a code result. |

## 5. What this does and does not establish

- Established: the two confirmed authorization/authentication defects (1.1, 1.2) are real, pre-existing, and reproduced. The draft-echo result (1.3) is a test-assertion issue, not a confirmed leak.
- Not established: that the 12 harness-blocked files pass once the harness is fixed; the root cause of the Section 4 discovery failures; anything about production.
- No production readiness is claimed. Auth and assistant defects must be fixed and regression-tested before any pilot.

## 6. Recommended order

1. Approve the refresh-token fix design (1.1), including the re-login impact. Then fix with the regression test.
2. Fix the assistant session fallback (1.2); the existing test at line 126 is the regression test.
3. Tighten the draft test (1.3) to check draft title/body.
4. Fix the seeding privilege problem (Section 3) so the 12 files actually run.
5. Root-cause Section 4.

## 7. Results after this review pass (2026-11-05)

Commands: `npx vitest run` from `backend/`, with `WMPC_RUN_DB_TESTS=1` and `DATABASE_URL` for the local `wmpc` database (embedded PostgreSQL 17). The repository's own instructions (`tests/dbGate.ts`) require the flag for the DB-backed suites.

**Comparison caveat.** The earlier baseline (`/tmp/full-after-security.clean.log`, 478 files) was run without `WMPC_RUN_DB_TESTS=1`, so its 150 skipped tests are the DB-gated suites. The final run enabled them (480 files, 0 skipped). Compare the failing sets, not the totals.

| Metric | Baseline (before this pass) | After this pass |
|---|---|---|
| Test files | 478 (22 failed, 456 passed) | 480 (3 failed, 477 passed) |
| Tests | 5957 (25 failed, 150 skipped) | 5969 (9 failed, 5960 passed, 0 skipped) |

Root causes and fixes for the failing files (commits on the local branch, not pushed):

| File | Root cause | Result |
|---|---|---|
| 12 sequence-harness files (Section 3) | `setval` run as the runtime role (42501) | Fixed `ca0c191e`: owner-connection helper `advanceFixtureSequence` (GREATEST, identifier check). Grants were not widened. |
| `aiKnowledgeVisibility` | Super-admin coverage depended on the overlay's extra pages, which were empty | Fixed `6233bffa`; mutation check fails 3 tests. |
| `giftCardDiscoveryDb` | Site-classifier precedence captured gift-card purchase and browse requests | Fixed `7853cad7`; 17/17. |
| `websiteContentDiscoveryDb` (3 failing) | About Us resolved to "All pages"; category questions and category detail returned no cards | Fixed in `6a824648` (9/9). |
| `websiteContentDiscoveryDb` draft echo (1.3) | Assertion checked for the echoed query, which is user input | Fixed `4c48f2ce`: the draft's body text and draft results are checked. |
| `stagingIsolationGuard` | Literal string with alignment padding (`storage_encrypted      = true`) | Fixed `e3ded404`: same values as HCL attributes; mutation-checked. |
| `queueOperations` | Literal `stopTimeout = 60` with padding | Fixed `70390a53`; value 30 is rejected by the new pattern. |
| `documentationPortal` | Portal not regenerated after later docs and artifacts | Fixed `8e9c041d` (generator output, deterministic). |
| `featureFreezeGovernance` (1 test) | Dated label `**Verification Evidence (2026-11-04):**` vs exact string | Partly fixed `0369bcd6`: the label is accepted. Three non-canonical statuses remain (below). |
| `designSystemPackage` | Previously recorded as "node_modules missing". The package is `packages/wmpc-ui`, not `frontend/wmpc-ui/mobile`; the test typechecks it without its own `node_modules`. | 6/6 pass. |

Remaining failures, all waiting on a decision by the owner. None is changed in this pass.

1. `featureFreezeGovernance.test.ts` (1 test). Three backlog items use status values outside the canonical set that the test (and §1 rule 3) allow: BL-08 `BLOCKED_CURRENT_DB_REVALIDATION`, BL-09 `BLOCKED_CURRENT_LOCAL_DB_RUNTIME`, BL-13 `IN_PROGRESS_SEPARATE_NON_BREAKING_WORKSTREAM`. Options: map each to a canonical state and keep the qualifier in the text, or extend the enum by governance decision. The owner must choose; a status change was tried and reverted.
2. `nameResolutionDb.test.ts` (6 tests). Fixture precondition: the test assumes 652 categories, 84 products, and 47 vendor stores; the local DB has 0, 0, and 3. Options: owner-approved catalogue seeding into the shared test DB, or a self-seeding fixture. Not done without approval.
3. `publicApiReference.test.ts` (2 tests). Six API fingerprint pins mismatch (five older pins and `auth.service.ts`). No pin has been updated; the review is in `docs/ops/api-reference-fingerprint-review-2026-11-05.md` and `docs/ops/api-reference-fingerprint-auth-service-review-2026-11-05.md`. Owner approval required.

## 8. Addendum after the deployment rehearsal (2026-11-05, later pass)

**Database caveat for this run.** The full run below used the synthetic rehearsal copy `wmpc_fresh` (HEAD migrations, empty data), not the shared local `wmpc` database used for §7. DB-fixture suites therefore fail on different fixture counts than the baseline. Compare failing files, not counts.

Run: `WMPC_RUN_DB_TESTS=1 DATABASE_URL=…:5433/wmpc_fresh npx vitest run` from `backend/`. Log: `/tmp/full-after-rehearsal.log`. Run 1 result: 480 files, 475 passed, 5 failed; 5970 tests, 5956 passed, 14 failed (includes the added one-time re-login check). Run 2 (repeat, same command and DB): 480 files, 477 passed, 3 failed; 5970 tests, 5961 passed, 9 failed. Run 2's failing set equals the earlier baseline set (`featureFreezeGovernance` 1, `nameResolutionDb` 6, `publicApiReference` 2). Log: `/tmp/full-repeat-clean.log`.

| File | Failing tests | Status and reason |
|---|---|---|
| `featureFreezeGovernance` | 1 | Unchanged: owner decision on BL-08/09/13 (§7 item 1). |
| `nameResolutionDb` | 8 in run 1, 6 in run 2 | Fixture precondition (no categories/products/stores on `wmpc_fresh`). Tests 5 and 6 (page nickname, vendor abbreviation) passed in run 2, so their outcome depends on data other files write in parallel to the same DB. Unchanged: owner decision on seeding (§7 item 2). Not seeded. |
| `publicApiReference` | 2 | Six pins: per-pin review in `api-fingerprint-pin-review-2026-11-05.md`. Unchanged: owner decision. |
| `documentationPortal` | 1 in run 1 | Failed in run 1 because the portal was stale after the new ops documents. Regenerated (`docs-portal:generate`); check passes (178 documents) and the test passes in run 2. |
| `retailOmnichannelDb` | 2 (tests 8, 9) in run 1; 0 in run 2 | **Intermittent; not reproduced; cause not established.** Alone against `wmpc_fresh`: 12/12 (two runs). Test 8's assertion (every movement with `reference_id = retB.id` is `DAMAGED`) can be affected by other rows, since `reference_id` is not unique. Parallel files on one DB are a candidate, not a confirmed cause. Not changed: no test edit has been made. Open: capture the failing rows if it recurs. |

Commits in this pass (local, unpushed): `97759324` and `b500aefa` (test timeouts for the migration checks), `cc1d27d3` (one-time re-login regression), reconciliation and rehearsal documents, pin review, and the regenerated portal. See `deployment-rehearsal-2026-11-05.md` §8 and `refresh-token-migration-consistency-2026-11-05.md`.
