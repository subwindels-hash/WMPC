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
