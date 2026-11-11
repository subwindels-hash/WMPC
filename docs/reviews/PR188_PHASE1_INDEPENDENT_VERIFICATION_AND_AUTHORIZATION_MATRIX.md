# PR #188 — Phase 1 Independent Verification and Final Authorization Matrix

**Review date:** 2026-11-10  
**Reviewed package commit:** `3745e7ec0d9fd8901d9d1f69f9f5e35f7fd93737`  
**Implementation decision:** **PENDING — NOT AUTHORIZED**  
**Release:** **NO GO — DO NOT MERGE OR DEPLOY**

## 1. Commit, divergence and preservation verification

| Check | Evidence | Result |
|---|---|---|
| Exact commit identity | Local `HEAD`, fetched remote branch and requested `3745e7e` all resolve to `3745e7ec0d9fd8901d9d1f69f9f5e35f7fd93737` | **PASS** |
| Commit scope | `git show --stat 3745e7e`: one added file, `docs/reviews/PR188_PHASE1_IMPLEMENTATION_AUTHORIZATION_PACKAGE.md`, 241 lines | **PASS — documentation only** |
| Integration scope | `git diff --name-status c75d6df..3745e7e`: only the authorization package | **PASS** |
| No implementation changed by integration | Path-limited diff over `backend` and `frontend`, excluding generated backend docs, returned empty | **PASS** |
| Remote divergence | Fetched PR head reattached to session branch by ref update; index rebuilt with `git read-tree HEAD`; no checkout/reset/deletion of worktree files | **RESOLVED SAFELY** |
| Original feature preservation | `91fb48b` remains an ancestor; `cf8dd43..91fb48b` contains 56 changed files / 3,553 insertions / 60 deletions | **PASS** |
| No externally introduced feature loss | `91fb48b..3745e7e` contains only four added review/planning Markdown files, 808 insertions; no implementation file differs | **PASS** |
| Worktree/index integrity | `git status --porcelain=v1` empty; both `git diff --quiet HEAD --` and `git diff --cached --quiet HEAD --` passed | **PASS — genuinely clean** |
| PR state | GitHub reports PR #188 `OPEN`, `mergedAt: null`, head `3745e7e` | **PASS — open/unmerged** |

### Preserved implementation inventory

The complete original feature change set remains preserved in history and the clean worktree. It comprises modifications to backend environment example, generated API contracts, Prisma domain/baseline, admin/analytics routes and controller integration, application/worker startup, assistant source inventory, DSR/payment/order/gift-card/platform-setting/Meta services, Meta tests, frontend provider/checkout/privacy/registration/layout/catalog/search/cart state, Meta tests and page-route inventory.

It also preserves every added Google artifact: the Google migration, controller, shared advertising measurement service, conversions/OAuth/settings/worker services, four backend Google test suites, integration guide, admin Google page/component, five frontend Google library modules and frontend Google tests. The exact 56-path name-status inventory was reproduced with:

```bash
git diff --name-status cf8dd4350cb763f13ce73a461adb00d67c9b4de6..91fb48b
```

No implementation, test, migration or configuration file was edited or executed during this review.

## 2. Complete package-content review

The full 241-line package was read. It contains the requested finding-by-finding scope, exact files/functions, prerequisite migration boundaries, security/privacy effects, regression tests, acceptance criteria, rollback procedures, independent verification and exclusions. The following clarifications govern any later approval and do not broaden scope.

### Package 1A — GA-01: send-time consent

**Review result: COMPLETE WITH CLARIFICATION.**

- Approval would permit only shared eligibility logic, claim-path reuse and worker send-time enforcement in the listed modules/tests.
- `eventFloor` is located in `googleAds.conversions.ts`, not `googleAds.settings.ts`. The settings-module permission is limited to existing settings/type access; no new settings behavior is authorized under 1A.
- Account consent/current settings must be checked at server delivery; device consent remains enforced at browser claim/acknowledgement. No claim that the worker possesses browser-local state is permitted.
- `waiting` is primarily a 1D outcome and must not be used to bypass 1A suppression.
- Required acceptance remains zero external upload calls for every ineligible state and no revival after re-grant.

**Gate:** focused tests plus independent implementation/privacy acceptance before 1B.

### Package 1B — GA-08: Sign Up exclusion

**Review result: COMPLETE.**

- Approval would permit removal of existing legacy Sign Up instrumentation and enhanced-registration calls, legacy-config fail-closed normalization, admin/public scope correction and listed tests only.
- It would not permit creating, retaining, reactivating or operationally rolling back to Sign Up instrumentation.
- Registration tests may mock/spy Google-bound functions solely to prove non-invocation. They must not execute Sign Up conversion verification or any real Google request.
- Final privacy wording requires the authorized privacy reviewer; engineering cannot self-approve it.

**Gate:** focused backend/frontend tests and privacy-copy acceptance before 1C.

### Package 1C — GA-05/M1 prerequisite and GA-04/M2 browser acknowledgement

**Review result: COMPLETE WITH EXPLICIT ACKNOWLEDGEMENT LIMIT.**

- M1 permission is limited to the unapplied Google migration’s RLS policies, corresponding generated baseline and listed RLS tests. Reconfirm unapplied status before editing; if applied anywhere, stop and request a corrective-migration authorization.
- M2 permission is limited to nullable browser lease/hash/dispatch fields, one reviewed claim index, additive migration/baseline generation, claim/ack service/controller/route logic, browser sync/parser changes and listed contracts/tests.
- Raw claim tokens must never be persisted, logged, placed in URLs or sent in dataLayer/gtag parameters.
- Acknowledgement means **submitted to gtag**, not accepted by Google. An acknowledgement-network failure after dispatch can cause a later duplicate browser submission; stable event/transaction IDs and later external diagnostics remain necessary. Approval must not be interpreted as a guarantee of exactly-once Google acceptance.
- Real RLS/lease/concurrency evidence is required in isolated staging; production migration is not included.

**Gate:** independent SQL/security review before rehearsal; isolated RLS/migration evidence, focused tests and independent implementation/security acceptance before 1D.

### Package 1D — GA-02: recoverable prerequisites

**Review result: COMPLETE.**

- Approval would permit prerequisite validation before attempt consumption, recoverable waiting state transitions, late attribution/configuration re-evaluation and listed tests.
- Waiting must not increment delivery attempts or dead-letter solely for local missing prerequisites.
- No client-supplied value, currency, order creation or revaluation is permitted.
- GA-01 remains dominant: withdrawn/disabled events suppress rather than recover.

**Gate:** worker state-machine/reliability evidence and independent acceptance before 1E.

### Package 1E — GA-03: complete reconciliation

**Review result: COMPLETE WITH STOP CONDITION.**

- Approval would permit missing-row selection, deterministic bounded pagination/cursor logic and listed maintenance adaptations/tests.
- It would not permit pre-activation backfill, financial mutation, expanded identifiers or GA-16 concurrency/throughput work.
- Representative query-plan inspection is permitted only as evidence. If another index is needed, stop before creating it and request M2b separately.

**Gate:** continuous-insert/eventual-completeness evidence, query plans and independent reliability acceptance.

## 3. Final authorization matrix

A future explicit **“Approve Phase 1 implementation”** decision would permit only the following, in sequence and subject to each gate:

| Item | Would be permitted | Would remain prohibited | Required evidence/acceptance |
|---|---|---|---|
| 1A / GA-01 | Shared eligibility helper, claim reuse, worker consent/settings recheck, suppression and listed tests | OAuth, retention, search/GTM, financial changes, external upload | Focused backend tests; exact zero-upload assertions; independent code/privacy review |
| 1B / GA-08 | Remove Sign Up event/enhanced registration, ignore legacy config, correct admin/public scope, listed tests | Any Sign Up instrumentation or conversion verification; real Google request | Registration/config tests; independent privacy-copy acceptance |
| M1 / GA-05 prerequisite | Amend unapplied Google RLS migration, regenerate baseline, listed policy/DB tests | Production apply; unrelated policies; rewrite if already applied | Independent SQL review; isolated owner/runtime/service RLS matrix |
| 1C / GA-04 + M2 | Add nullable lease/hash/dispatch schema, claim/ack route/service/browser logic and listed tests/contracts | Raw-token persistence; anonymous ack; financial payload input; production apply | Isolated migration/rollback, RLS and concurrency evidence; independent security review |
| 1D / GA-02 | Recoverable local prerequisite waits and late re-evaluation without attempt consumption | Arbitrary replay, consent bypass, client-declared purchases/revaluation | Worker/retry/dead-letter tests; independent reliability review |
| 1E / GA-03 | Missing-row reconciliation with stable bounded progress and listed tests | M2b index creation; GA-16 scaling; pre-activation backfill | 1,000-row/continuous-insert tests, query plans, independent review |
| Local quality gates | Run approved focused/affected tests, typecheck/build and contract/security checks after packages | Hiding baseline failures or calling mocks external verification | Commands, environment, counts, failures and diff inventory recorded |
| Isolated staging | M1/M2 rehearsal only after independent SQL/security review and using separately approved staging access | Production or shared destructive operations; secrets in chat/logs | Forward/rollback and backup evidence, real DB security results |
| Independent review | Review each package and stop dependent work on failure | Self-approval of privacy/security/release gates | Named reviewer decisions for implementation/privacy/database/reliability |

## 4. Explicitly excluded regardless of Phase 1 approval

| Excluded item | Boundary |
|---|---|
| M2b | No index authoring/application; query-plan inspection only, then stop and request approval if needed |
| M3 | No OAuth state table or migration |
| M4 | No retention schema, deletion job or destructive operation |
| GA-06, GA-07, GA-13 | No OAuth callback/state/disconnect/account-binding corrections |
| GA-09, GA-10 | No enhanced-data lifecycle or independent consent UI expansion beyond GA-01/GA-04 eligibility calls |
| GA-11, GA-12 | No raw-search or GTM/script-loader corrections |
| GA-14 | No retention implementation or privacy approval by engineering |
| GA-15 | No GAQL parsing changes |
| GA-16 | No throughput, concurrency, replay or observability expansion |
| Sign Up | No instrumentation creation/retention/reactivation and no conversion verification; only removal after approval |
| External Google | No OAuth, GAQL, Tag Assistant, conversion diagnostics or real delivery |
| Production/release | No production migration, deployment, activation, conversion delivery, merge or deploy |
| Unrelated baseline work | No unrelated type/census/catalog/localization/SMS/banner/dependency fixes |

## 5. Final decision boundary

This verification confirms package completeness, commit integrity, preservation and clean state. It does **not** approve implementation.

The pending decision must explicitly state whether Phase 1 is approved, whether M1/M2 isolated staging rehearsal is included, any package-specific conditions, and the required independent reviewers. Silence, proposal approval, documentation commits or package preparation mean no authorization.

**PREPARED FOR REVIEW — NOT APPROVED — DO NOT IMPLEMENT.**  
**NO GO — DO NOT MERGE OR DEPLOY.**
