# PR #188 — Phase 1 Implementation Authorization Package

**Milestone:** Approved Remediation Phase 1: Consent, Privacy and Conversion Integrity  
**Prepared:** 2026-11-10  
**Proposal baseline:** `517084a`; proposal-only approval recorded at `c75d6df`  
**Decision required:** separate explicit implementation authorization  
**Current status:** **PREPARED FOR REVIEW — NOT APPROVED — DO NOT IMPLEMENT**  
**Release:** **NO GO — DO NOT MERGE OR DEPLOY**

## 1. Decision requested

Approve or reject this exact Phase 1 scope. Approval, if granted, would authorize only the five finding packages and prerequisite artifacts explicitly listed below. It would not approve later findings, unrestricted refactoring, external Google operations, production migration, merge, deployment or tracking activation.

Proposed implementation order:

| Package | Finding | Deliverable | Required gate before next package |
|---|---|---|---|
| 1A | GA-01 | Shared advertising eligibility and worker send-time enforcement | Focused backend tests and independent code/privacy review |
| 1B | GA-08 | Complete Sign Up exclusion and corrected public/admin scope | Focused backend/frontend tests and privacy-copy review; no Sign Up Google verification |
| 1C | GA-05 prerequisite + GA-04 | M1 RLS hardening, M2 browser lease fields, acknowledgement endpoint and reclaimable claims | Isolated migration/RLS rehearsal, focused tests and independent security review |
| 1D | GA-02 | Recoverable prerequisite waits before attempts/dead-letter | Worker state-machine tests and independent reliability review |
| 1E | GA-03 | Missing-row reconciliation without newest-first starvation | Adversarial reconciliation tests/query-plan evidence and independent review |

Each package must be a separately reviewable commit or commit set. A failure stops subsequent dependent packages; it does not justify broadening scope.

## 2. Exact proposed change inventory

Paths are relative to the repository root. New files are marked **NEW**. Functions listed are the permitted implementation surface; helpers may be added only within the stated modules to avoid duplicated security logic.

### 2.1 Package 1A — GA-01: send-time consent enforcement

**Root cause:** `deliverGoogleAdsEvent` checks global activation but not current event enablement or current account consent before upload.

| File | Exact function/section | Proposed correction |
|---|---|---|
| `backend/src/services/advertisingMeasurement.shared.ts` | existing consent constants and `isValidAdvertisingDeviceConsent`; **new pure eligibility result/helper** | Define shared bounded eligibility reasons and activation/consent floor semantics without financial or payload mutation. |
| `backend/src/services/googleAds/googleAds.conversions.ts` | `claimGoogleAdsConversions` | Use the same eligibility evaluator as delivery; retain authenticated device-consent and notice-version checks. |
| `backend/src/services/googleAds/googleAds.worker.ts` | `deliverGoogleAdsEvent`; worker-only eligibility/transition helper | Recheck active integration, current event enablement/activation and current valid consent immediately before delivery lease and upload. Suppress ineligible rows; never revive them after renewed consent. |
| `backend/src/services/googleAds/googleAds.settings.ts` | `eventFloor` consumers via existing settings types only | No new settings behavior unless a type import is needed; do not alter OAuth, reporting or account binding. |
| `backend/tests/googleAds.worker.test.ts` | `Google Ads conversion delivery` suite | Add withdrawal/disablement/floor/no-upload tests and update result-state expectations. |
| `backend/tests/googleAds.service.test.ts` | verified conversion/consent tests | Add shared eligibility and historical-event suppression tests. |

**Expected state semantics:** introduce `suppressed` and `waiting` return outcomes only where needed; use existing `SUPPRESSED` persistence for ineligible rows. Eligibility requires current consent of the required notice version and `occurred_at >= max(consent.granted_at, event.activatedAt)`. A re-grant must not make a historically suppressed row eligible.

**Security/privacy effect:** consent withdrawal and event disablement become fail-closed at the final WMPC-controlled delivery point. No order/payment facts are changed. No new identifier is collected.

**Acceptance:** every ineligible case results in zero calls to `uploadGoogleAdsClickConversion`; eligible rows retain existing dedupe and retry semantics; consent re-grant does not resurrect historical rows.

### 2.2 Package 1B — GA-08: Sign Up exclusion and notice correction

**Root cause:** registration emits an excluded Google `sign_up` event and enhanced identifiers; admin/public copy still advertises account creation.

| File | Exact function/section | Proposed correction |
|---|---|---|
| `frontend/src/components/auth/RegisterForm.tsx` | registration success handler at current lines 91–95; Google imports | Remove `trackGoogleAdsEvent('sign_up', …)` and `setGoogleAdsEnhancedUserData(...)`; preserve account creation and unrelated approved Meta behavior. |
| `backend/src/services/googleAds/googleAds.settings.ts` | `GOOGLE_ADS_EVENTS`, `GOOGLE_ADS_STANDARD_EVENT`, `defaultEvents`, `normalizeGoogleAdsSettings`, `buildNextGoogleAdsSettings`, `toPublicGoogleAdsConfig`, `getGoogleAdsAdminView` | Remove Sign Up as a supported active event and normalize legacy stored `sign_up` safely as disabled/ignored without destructive settings migration. |
| `frontend/src/lib/googleAds/events.ts` | `GOOGLE_ADS_EVENTS`, event types, `normalizeGoogleAdsConfig` | Remove Sign Up from accepted active configuration and safely ignore legacy responses containing it. |
| `frontend/src/lib/googleAds/tag.ts` | `trackGoogleAdsEvent` event mapping only | Remove Sign Up mapping; do not change enhanced-data lifecycle, search or GTM behavior in Phase 1. |
| `frontend/src/app/dashboard/admin/marketing/google-ads/page.tsx` | event labels/configuration mapping | Remove Sign Up from active administration and explain that legacy values are ignored if needed. |
| `frontend/src/app/privacy/page.tsx` | Google advertising measurement paragraph | Remove account-creation processing from the notice; keep all other processing descriptions unchanged pending later findings. |
| `backend/src/services/googleAds/googleAds.conversions.ts` | reconciliation comment referencing sign-up | Update stale comment only; no lead/registration conversion may enter the monetary outbox. |
| `backend/tests/googleAds.service.test.ts`; `backend/tests/googleAds.http.test.ts` | settings/public configuration suites | Prove legacy sign_up cannot activate or appear as supported. |
| `frontend/tests/components/RegisterForm.test.tsx`; `frontend/tests/components/CustomerRegisterPage.test.tsx`; `frontend/tests/components/VendorRegisterPage.test.tsx` | registration success/failure suites | Assert zero Google event/enhanced-data calls while preserving registration behavior. |
| `frontend/tests/lib/googleAds.test.ts` | config/event mapping tests | Assert legacy sign_up is ignored and remaining events are unchanged. |

**Explicit exclusion:** do not execute Sign Up conversion verification, including browser dataLayer/network inspection intended to observe a real Sign Up conversion. Registration unit tests may assert that Google-bound functions are never called; no real Google request is authorized.

**Security/privacy effect:** removes the unapproved registration event and registration-time enhanced identifier flow, reducing processing scope. Final notice wording requires the authorized privacy reviewer’s acceptance.

**Acceptance:** no active source/config path supports Sign Up; legacy settings fail closed; registration succeeds/fails without Google instrumentation; public/admin scope contains no account-creation offer.

### 2.3 Package 1C prerequisite — GA-05/M1: migration RLS hardening only

M1 is a **reviewed prerequisite**, not approval for the later OAuth M3 work.

| File | Exact section | Proposed correction |
|---|---|---|
| `backend/prisma/migrations/20261110120000_google_ads_integration/migration.sql` | current lines 54–67, Google credential/event policies | Because reviewed evidence says the migration is unapplied, amend only Google policies with FORCE RLS, intended runtime/service roles, and USING/WITH CHECK invariants. Reconfirm unapplied status before editing; if applied anywhere, stop and require a new corrective-migration plan. |
| `backend/prisma/migrations/000000000000_baseline/migration.sql` | generated Google table/policy section | Regenerate only through the repository’s approved Prisma baseline process after M1 review; no hand-edited unrelated schema. |
| `backend/tests/tenantRlsMigrationIntegrity.test.ts` | migration-policy assertions | Add exact Google FORCE/role/write-policy checks without changing unrelated census expectations. |
| `backend/tests/migrationPrivilegeRegression.db.test.ts` or a **NEW** googleAds RLS DB test file (not yet created) | real PostgreSQL privilege tests | Exercise table-owner/runtime/service identities and null/global rows in isolated staging. |
| `backend/prisma/domains/03_storefront_food_marketing_governance.prisma` | Google models | M1 requires no model change; include only if generation reveals a reviewed policy/service annotation requirement. Otherwise excluded. |

**Security/privacy effect:** prevents table-owner bypass and unintended writes before lease/token fields are added. OAuth tables remain Super Admin/service-only; no OAuth callback behavior changes.

**Acceptance:** isolated real-PostgreSQL tests prove tenant isolation for table owner and every declared Google service identity; non-Google identities cannot read/write; migration diff touches only Google objects.

### 2.4 Package 1C — GA-04/M2: browser dispatch acknowledgement and lease recovery

**Root cause:** `browser_claimed_at` permanently consumes a row before browser dispatch, and `syncGoogleAdsConversions` has no acknowledgement/retry path.

| File | Exact function/section | Proposed correction |
|---|---|---|
| `backend/prisma/domains/03_storefront_food_marketing_governance.prisma` | `GoogleAdsEvent` model | Add nullable hashed claim token, lease expiry and browser-dispatched timestamp fields; add only the reviewed expired/unacknowledged claim index. |
| **NEW** timestamped migration under `backend/prisma/migrations/` | M2 additive GoogleEvent changes | Add nullable columns/index only after M1; no financial-table or existing-order updates. Exact timestamp assigned only when authorized. |
| `backend/prisma/migrations/000000000000_baseline/migration.sql` | generated GoogleEvent section | Regenerate after M2 approval/review using the standard process. |
| `backend/src/services/googleAds/googleAds.conversions.ts` | `claimGoogleAdsConversions`; **new** `acknowledgeGoogleAdsConversions`; lease helper | Issue short leases and single-use random tokens, persist keyed hashes only, return claim IDs/tokens, atomically acknowledge dispatched rows, and permit reclaim after expiry. Recheck consent/settings at claim and acknowledgement. |
| `backend/src/controllers/googleAds.controller.ts` | `claimSchema`, `claimGoogleAdsConversions`; **new** acknowledgement schema/controller | Validate bounded event IDs/tokens and authenticated actor; no payload/value/client-declared purchase input. |
| `backend/src/routes/analytics.routes.ts` | Google conversion route section | Add authenticated, no-store acknowledgement endpoint with the existing analytics abuse controls; no anonymous or admin credential route. |
| `frontend/src/lib/googleAds/events.ts` | `ClaimedGoogleAdsConversion`, `parseClaimedGoogleAdsConversion` | Parse bounded claim ID/token separately from conversion parameters; never place the token in dataLayer/gtag payloads. |
| `frontend/src/lib/googleAds/sync.ts` | `syncGoogleAdsConversions` | Acknowledge only after `dispatchClaimedGoogleAdsConversion` returns success; parse/dispatch failures remain unacknowledged and reclaimable; batch acknowledgement without exposing tokens to Google. |
| `backend/tests/googleAds.service.test.ts`; `backend/tests/googleAds.http.test.ts`; `backend/tests/googleAds.worker.test.ts` | claim/auth/worker suites | Add lease, replay, subject, consent and worker-interaction cases. |
| `frontend/tests/lib/googleAds.test.ts` | claim parsing/sync tests | Add blocked script, malformed row, offline, partial acknowledgement and retry cases. |
| `backend/docs/windels.openapi.yaml`; `backend/docs/windels-platform.openapi.yaml`; `backend/docs/windels-platform.graphql` | generated Google conversion contracts | Regenerate through repository scripts if the existing generation inventory includes this endpoint; review no unrelated output. |

**Token/lease constraints:** raw tokens exist only in the claim response and browser memory; store only a keyed hash; acknowledgement means submitted to gtag, not accepted by Google. Consent withdrawal must prevent claim/ack and worker delivery. Stable transaction/event IDs remain the dedupe boundary.

**Security/privacy effect:** prevents silent loss while avoiding bearer-token persistence, cross-user acknowledgement and indefinite claim retention. No real Tag Assistant or conversion network test is included.

**Acceptance:** every pre-dispatch failure is reclaimable; replay/wrong-user/wrong-token acknowledgement fails; two tabs cannot both permanently consume a row; withdrawal wins over pending delivery; no token appears in logs, URLs, dataLayer or Google parameters.

### 2.5 Package 1D — GA-02: recoverable missing prerequisites

**Root cause:** local attribution/configuration/value prerequisites throw non-retryable 422 errors after the attempt lease increments, causing first-attempt dead-letter.

| File | Exact function/section | Proposed correction |
|---|---|---|
| `backend/src/services/googleAds/googleAds.worker.ts` | `deliverGoogleAdsEvent`, prerequisite validation before claim/attempt increment; catch/state transition | Distinguish locally recoverable waiting from provider rejection; do not increment attempts for missing prerequisites; retain bounded next-check and sanitized reason. |
| `backend/src/services/googleAds/googleAds.conversions.ts` | `claimGoogleAdsConversions` attribution enrichment and any helper needed by reconciliation | Preserve late attribution on verified existing rows and allow worker re-evaluation without creating/revaluing orders. |
| `backend/src/services/googleAds/googleAds.settings.ts` | `updateGoogleAdsSettings` only if needed to wake waiting rows | Optional earliest-next-check update only; no automatic historical backfill, consent bypass or new settings field. |
| `backend/tests/googleAds.worker.test.ts` | replace current missing-attribution dead-letter expectation | Test waiting, late recovery, no attempt consumption and genuine permanent rejection/exhaustion. |
| `backend/tests/googleAds.service.test.ts` | attribution/configuration tests | Test late attribution and event configuration without changing verified financial evidence. |

**Security/privacy effect:** recovery operates only on existing verified events and remains subordinate to GA-01 suppression. Error strings remain bounded and free of payloads, click IDs, OAuth data and PII.

**Acceptance:** late-but-timely attribution/configuration can deliver exactly once; local waits consume no delivery attempt; genuine Google permanent rejection/exhausted attempts still dead-letter; withdrawn/disabled rows never recover into delivery.

### 2.6 Package 1E — GA-03: starvation-free reconciliation

**Root cause:** repeated newest-first limited order/travel scans can select the same rows while older missing rows never enter the batch.

| File | Exact function/section | Proposed correction |
|---|---|---|
| `backend/src/services/googleAds/googleAds.conversions.ts` | `reconcileGoogleAdsConversions`; `insertEnvelopes`; query helpers for missing order/travel rows | Select eligible rows missing enabled event keys with deterministic `(paid_at,id)` or equivalent stable cursor/anti-join semantics; continue bounded pages until caught up; retain activation floors and dedupe. |
| `backend/src/services/googleAds/googleAds.worker.ts` | `runGoogleAdsMaintenance` only if return counts/cursor metrics require adaptation | Preserve single-runner guard and maintenance order; no concurrency/throughput expansion under GA-16. |
| `backend/tests/googleAds.service.test.ts`; `backend/tests/googleAds.worker.test.ts` | reconciliation suites | Add continuous-insert, large-backlog, cursor-tie, travel, duplicate/race and eventual-completeness tests. |
| `backend/docs/windels.openapi.yaml`; GraphQL artifacts | no direct change expected | Exclude unless a reviewed maintenance/admin response contract actually changes. |

**Security/privacy effect:** reconciles only existing eligible verified records after activation and consent floors; no pre-activation backfill, arbitrary client event, financial mutation or expanded identifier set.

**Acceptance:** under continuous new payments, the oldest eligible missing event is eventually enqueued exactly once; duplicate/race runs preserve uniqueness; travel/specialist/gift-card/refund/currency behavior remains correct.

**Index stop condition:** M2b is not included. If representative `EXPLAIN` evidence shows an additional index is necessary, stop Package 1E and request separate M2b authorization with query plans, lock/online-index strategy and rollback.

## 3. Migration request and execution boundary

| Migration | Requested Phase 1 role | Authorized activity if Phase 1 is approved | Still prohibited |
|---|---|---|---|
| M1 | Mandatory prerequisite for M2 | Amend unapplied Google RLS migration and regenerate reviewed baseline; rehearse only in isolated staging after independent SQL review | Production execution; rewriting history if already applied; unrelated policy changes |
| M2 | Required for GA-04 | Add nullable claim lease/hash/dispatch fields and one reviewed index; regenerate baseline; isolated forward/rollback rehearsal | Financial-table changes; raw-token storage; production execution |
| M2b | **Excluded** | Query-plan inspection only; stop and request approval if an index is needed | Creating/applying an index under Phase 1 |
| M3 | **Excluded** | None | OAuth state table/callback work |
| M4 | **Excluded** | None | Retention metadata/job/deletion work |

No production migration, destructive down migration or live data rewrite is authorized by this package. Migration application requires separately identified isolated staging credentials and independent database/security review; no credentials may be pasted into chat, source or logs.

## 4. Regression evidence required per package

### Package 1A

- Withdrawal before PENDING, RETRY and expired PROCESSING delivery.
- Event/global disablement, outdated consent and activation/consent floor.
- Consent re-grant does not revive suppressed history.
- Eligible conversion still delivers once; Google upload spy count is exact.

### Package 1B

- Customer/vendor registration success and failure invoke no Google event/enhanced-data function.
- Legacy stored sign_up cannot activate, appear publicly or appear as supported admin configuration.
- All remaining event keys preserve existing behavior.
- Public notice contains no account-creation advertising purpose.

### Package 1C

- Real RLS matrix for table owner, runtime role and each Google service identity.
- Script blocked, malformed conversion, offline before/after dispatch and partial batch acknowledgement.
- Acknowledgement replay, wrong subject/token, expired lease, two tabs and worker crash/reclaim.
- Withdrawal before acknowledgement; token/log/dataLayer secret scan; stable transaction dedupe.
- OpenAPI/GraphQL/inventory checks and isolated migration forward/rollback evidence.

### Package 1D

- Missing click/action/value waits without attempt increment or upload.
- Late attribution/configuration recovery; genuine temporary retry, permanent rejection and exhaustion.
- Partial-failure rejection, sanitized bounded errors and withdrawal while waiting.

### Package 1E

- At least 1,000 missing orders with continuous inserts; eventual oldest-row recovery.
- Cursor ties, mixed refund/cancellation/currency/specialist/gift-card/travel states.
- Duplicate and concurrent reconciler runs; no pre-activation backfill or revaluation.
- Representative query-plan and runtime evidence; stop if M2b is needed.

### Required quality gates

Run focused backend/frontend tests after each package, then the affected backend/frontend suites, frontend typecheck/build and repository contract/security checks. Record commands, counts, failures and environment. Existing unrelated baseline failures must be identified as such, never hidden or “fixed” outside scope. No mocks may be described as external verification.

## 5. Rollback procedures

| Package | Code/state rollback | Migration/data rollback | Safety condition |
|---|---|---|---|
| 1A | Disable API uploads/test mode and restore prior worker/conversion modules after stopping the worker | None; preserve SUPPRESSED rows as non-deliverable audit evidence | Never resurrect suppressed rows automatically |
| 1B | Restore registration/admin/tag modules only if privacy approves; otherwise keep Google sign_up disabled | Legacy settings remain safely disabled/ignored | Do not restore Sign Up instrumentation as an operational rollback shortcut |
| M1/1C | Stop claims/worker and restore prior application modules after migration compatibility review | Isolated rehearsal only: drop added M2 lease objects after backup; M1 forward-fix preferred; if unapplied everywhere, restore reviewed migration files | No destructive production rollback; preserve event evidence and RLS |
| 1D | Pause worker and restore prior state transitions only with a reviewed mapping for waiting rows | No schema rollback; waiting rows must not be converted wholesale to dead-letter | No attempt fabrication or automatic replay after withdrawal |
| 1E | Stop reconciler and restore prior query implementation; unique constraints preserve dedupe | No M2b objects exist under this authorization | Do not delete/revalue financial or conversion evidence |

Any rollback requires a recorded decision, backup/evidence preservation and independent review. Application rollback does not establish release approval.

## 6. Independent verification requirements

Before Phase 1 acceptance:

1. **Independent implementation reviewer:** inspect every diff against the five findings and this exact inventory; reject unrelated OAuth, search, GTM, retention or scale changes.
2. **Privacy reviewer:** accept GA-01 enforcement, Sign Up removal and final notice scope. WMPC engineering cannot grant this approval.
3. **Database/security reviewer:** approve M1/M2 SQL, real RLS matrix, token hashing, subject binding, lease races and isolated rollback rehearsal.
4. **Reliability reviewer:** accept worker state-machine, late-attribution and starvation tests, including attempt/dedupe evidence.
5. **External verifier:** remains blocked unless separately authorized. If later authorized, use a dedicated test account and approved administrative settings; real OAuth/GAQL/Tag Assistant/conversion diagnostics are not part of this request.

A green local suite is necessary but not sufficient for production approval. Every external gate remains BLOCKED/NOT RUN until separately authorized and independently evidenced.

## 7. Explicit exclusions

- **No Sign Up instrumentation or Sign Up conversion verification.** Removal unit tests are permitted only after implementation approval; no real Google Sign Up request is permitted.
- No GA-06/GA-07/GA-13 OAuth callback, disconnect, account-binding or M3 work.
- No GA-09/GA-10 enhanced-data lifecycle or independent consent UI work beyond the shared eligibility calls required by GA-01/GA-04.
- No GA-11 raw-search change, GA-12 GTM loader change, GA-14 retention/M4 work, GA-15 GAQL parsing or GA-16 throughput/replay expansion.
- No unrelated baseline type errors, tenant census, vendor catalog, localization, SMS, market preference, hero banner or dependency remediation.
- No production migration, deployment, tracking activation, conversion delivery, merge or release approval.
- No secrets in chat, source, tests, artifacts, logs or PR comments.

## 8. Approval record to complete only after explicit decision

**Decision:** PENDING  
**Authorized finding IDs:** PENDING  
**M1/M2 isolated staging authorization:** PENDING  
**External Google authorization:** NOT REQUESTED / REMAINS BLOCKED  
**Required independent reviewers:** PENDING  
**Conditions or rejected scope:** PENDING

Until a separate explicit approval is recorded: **NO IMPLEMENTATION — NO MIGRATION AUTHORING OR EXECUTION — NO MERGE — NO DEPLOY.**
