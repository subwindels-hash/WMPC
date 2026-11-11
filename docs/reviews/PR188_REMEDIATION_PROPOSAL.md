# PR #188 — Remediation Proposal and Evidence Validation

**Target reviewed:** commit `e54c83c40ccb033d01f59aa233fb449c40f9c04b`  
**Purpose:** controlled remediation planning only; no implementation authorization  
**Release state:** **OPEN, UNMERGED, UNDEPLOYED — NO GO**  
**Sign Up:** mandatory exclusion; do not execute Sign Up conversion verification.

## A. Commit and change-boundary verification

| Check | Reproducible evidence | Result |
|---|---|---|
| Review commit exists and is PR head | `gh pr view 188 --json headRefOid,commits` returned head `e54c83c40ccb…` and commits `91fb48b…`, `e54c83c…` | **PASS** |
| Only intended review document added | `git diff --name-status 91fb48b..e54c83c` returned only `A docs/reviews/PR188_INDEPENDENT_REVIEW_AND_EXTERNAL_VERIFICATION.md` | **PASS** |
| No implementation/migration change in review commit | `git show --stat e54c83c` reports one new Markdown file, 269 lines | **PASS** |
| PR open/unmerged | GitHub returned `state: OPEN`, `mergedAt: null` | **PASS** |
| Planning boundary | Before this proposal, `git status --short` was empty; no source/migration/test/config file is changed by this proposal | **PASS** |

## B. Finding-by-finding source validation

Line references are to the reviewed head. `nl -ba <file> | sed -n '<range>'` reproduces each citation. “Confirmed” means directly established by control/data flow, not externally exploited.

| ID | Classification/severity | Exact implementation evidence | Reproducible consequence and severity rationale |
|---|---|---|---|
| GA-01 | Confirmed defect — **HIGH** | `googleAds.worker.ts:20-48` checks global active/test mode at 22, then resource/attribution/value at 41-43 and uploads at 44-48. No `eventSetting.enabled` or `consentRecord` check occurs. `googleAds.conversions.ts:179-181` checks consent only during browser claim. | Once attribution exists, withdrawal/disablement after claim does not prevent a later worker call. This violates a privacy release invariant, justifying HIGH. |
| GA-02 | Confirmed defect — **HIGH** | `googleAds.worker.ts:41-42,56-67`: local missing-prerequisite 422 is non-retryable and becomes dead-letter on first attempt. `googleAds.worker.test.ts:62-65` explicitly expects `dead_letter` for missing attribution. | Deterministic permanent loss before normal late attribution/configuration; undermines reliable delivery. HIGH because a routine ordering causes unrecoverable conversion loss. |
| GA-03 | Confirmed defect — **HIGH** | `googleAds.conversions.ts:129-140` caps orders at 200 (maximum 500 at 132), sorts newest-first at 139 without a cursor/missing-row predicate. Travel repeats newest-first at 146-147. | Every sweep can select the same newest rows while an older missed row never enters the batch under sustained volume. HIGH because reconciliation does not guarantee eventual recovery. |
| GA-04 | Confirmed defect — **HIGH** | `googleAds.conversions.ts:184-205` sets `browser_claimed_at` at 190 before returning events. `frontend/src/lib/googleAds/sync.ts:44-56` can catch a failure and return zero; dispatch at 50-53 has no acknowledgement/requeue call. | Claim consumption precedes dispatch success; script/parser/offline failures can permanently lose the event. HIGH because the primary browser conversion path is not durable. |
| GA-05 | Confirmed defect — **HIGH** | Google migration `migration.sql:54-67` only ENABLEs RLS and creates policies without FORCE, role audience or WITH CHECK. Baseline contrast: `20260811000000_tenant_rls_foundation/migration.sql:70-82` uses FORCE, `TO wmpc_runtime`, USING and WITH CHECK. | PostgreSQL table owners bypass ordinary RLS. A tenant-security migration that diverges from the established defense boundary is HIGH even though no migration has been applied. |
| GA-06 | Confirmed defect — **HIGH** | `googleAds.oauth.ts:55-71` verifies only self-contained HMAC state. `85-96` generates but does not persist nonce. `119-134` exchanges and upserts using state admin/customer without current role/session/settings lookup. | Demotion/account changes during the valid flow are not reauthorized; state replay has no WMPC consumption record. HIGH because OAuth credential administration depends on stale authorization. |
| GA-07 | Confirmed defect — **MEDIUM** | `googleAds.oauth.ts:152-160`: `openGoogleAdsTokens` precedes best-effort revoke and deletion. | A thrown decrypt/parse error exits before `deleteMany`. Recovery is blocked but no cross-tenant impact was established; MEDIUM. |
| GA-08 | Confirmed scope/privacy defect — **HIGH** | `RegisterForm.tsx:91-95` emits `sign_up` and sets enhanced identifiers. `privacy/page.tsx:28` includes account creation. `frontend/src/lib/googleAds/tag.ts:78-82` exposes sign_up. | Directly contradicts the mandatory approved exclusion. HIGH because implementation and notice exceed approved processing scope, regardless of whether external delivery was observed. |
| GA-09 | Confirmed defect — **MEDIUM** | `frontend/src/lib/googleAds/tag.ts:18-39` withdrawal clears selected cookies only; `125-135` sets persistent gtag `user_data`; no clearing call exists. Sole registration call is `RegisterForm.tsx:95`. | Hashed state is not actively cleared and eligible purchase flow is absent. MEDIUM: Google enforcement must be externally checked, but lifecycle design is incomplete. |
| GA-10 | Confirmed defect — **HIGH** | `MetaPixel.tsx:49-56,108-110` loads Meta config and suppresses prompt when Meta is off. `MarketingMeasurementPreference.tsx:48-56,73-74` also hides on Meta-off and labels copy Meta-only at 88-92. | Google-only configuration cannot independently acquire/manage consent through these controls. HIGH because independent configuration and lawful consent management are core requirements; fail-closed behavior limits unauthorized sending but does not cure the defect. |
| GA-11 | Confirmed privacy risk — **MEDIUM** | `frontend/src/components/search/UnifiedSearchResults.tsx:130-131` forwards raw query; `frontend/src/lib/googleAds/tag.ts:90` copies up to 200 characters. | Arbitrary sensitive free text can leave WMPC. MEDIUM because user consent/disclosure exists, but sensitive-data minimization is not enforced. |
| GA-12 | Confirmed defect — **MEDIUM** | `frontend/src/lib/googleAds/tag.ts:40-42` matches any gtag/GTM script; `64` treats it as the required script and resolves via `57-62`. | A different container can suppress configured loading while reporting success. MEDIUM: configuration-specific delivery failure, not a security boundary bypass. |
| GA-13 | Confirmed defect — **MEDIUM** | Worker uses `settings.accountCustomerId` at `googleAds.worker.ts:44-47`; upload path uses that input at `googleAds.oauth.ts:272-285`; OAuth bearer credential belongs to `credential().customer_id` at `137-145,188-196`. | Settings and credential account can diverge, producing unauthorized/wrong-account attempts. MEDIUM because Google authorization should reject mismatch, but correctness and auditability are compromised. |
| GA-14 | Confirmed operational/privacy gap — **MEDIUM** | DSR registry includes events at `backend/src/services/dataSubjectRights.service.ts:234-237`, but `backend/src/services/googleAds/` contains no retention/purge implementation. `docs/GOOGLE_ADS_INTEGRATION.md:115` delegates a policy without schedule/evidence. | No executable retention commitment exists for click IDs/payloads/backups. MEDIUM: requires policy and operations before approval, not evidence of unlawful deletion failure. |
| GA-15 | Confirmed defect — **LOW** | `googleAds.oauth.ts:231` maps any nonnumeric value to 0; used for all metrics at `250`. | Malformed responses can be presented as real zeros. LOW because official responses are normally typed and no incorrect actual response was observed. |
| GA-16 | Confirmed scalability/operations risk — **LOW** | `googleAds.worker.ts:71-80` processes at most 25 sequentially; `96-100` runs every 60 seconds. No lag metric/replay control appears in the module. | Maximum nominal new attempts/minute and dead-letter recovery are operationally limited. LOW until volume/SLO evidence shows impact; not a current correctness failure. |

### Validation boundaries

- No finding is promoted from “potential risk” to “externally confirmed behavior.” Actual Google cookie processing, token rotation, API-version compatibility, partial-failure behavior and third-party log/backups remain external risks, not confirmed defects.
- GA-01, GA-02, GA-03, GA-04, GA-05, GA-06, GA-08 and GA-10 remain the eight HIGH findings. Their priority is justified by consent/privacy/tenant/OAuth/scope invariants or deterministic conversion loss, not by claimed production impact.
- No production system, real Google account or database was used to establish these findings.

## C. Approved remediation sequence requested for authorization

Implementation must not start until the sequence and per-finding scope are approved.

| Order | Package | Findings | Dependency rationale |
|---|---|---|---|
| 1 | Send-time consent enforcement | GA-01 | Establishes the non-negotiable advertising eligibility gate before delivery-path changes. |
| 2 | Approved scope and notice correction | GA-08 | Removes excluded Sign Up behavior before any browser verification; narrows notice/data scope. |
| 3 | Durable browser dispatch | GA-04 | Introduces claim leases/acknowledgement that later attribution behavior must respect. |
| 4 | Attribution/dead-letter handling | GA-02 | Depends on the new claim/lease model to avoid conflicting consumption semantics. |
| 5 | Reconciliation completeness | GA-03 | Runs after outbox states stabilize; validates recovery into the corrected state machine. |
| 6 | Migration/tenant hardening | GA-05 | Must gate every staging migration and any new claim/OAuth tables/indexes. |
| 7 | OAuth callback, recovery and account binding | GA-06, GA-07, GA-13 | Depends on hardened RLS for persistent one-time state; binds all later delivery to the authorized customer. |
| 8 | Independent consent controls and identifier cleanup | GA-10, GA-09 | Uses shared consent helpers from package 1; privacy approval required for final copy/enhanced flow. |
| 9 | Remaining privacy/config/reporting/operations | GA-11, GA-12, GA-14, GA-15, GA-16 | Search/GTM changes precede browser verification; retention precedes privacy sign-off; strict parsing precedes GAQL acceptance; scale work follows correctness. |

**Migration gate:** packages 3, 5 (if indexed), 6 and 7 require the migration assessments below. No migration is authorized by this document.

## D. Per-finding remediation specification

Each entry includes root cause, correction, affected files/migrations, security/privacy effect, tests, rollback and acceptance. External = actual Google/browser evidence required; Privacy = explicit privacy approval required.

### 1. GA-01 — send-time consent enforcement

- **Root cause:** eligibility is checked at claim time but not at API delivery time.
- **Correction:** create one shared advertising-eligibility evaluator used by claims and worker; immediately before lease/upload, require active event, current account/device-grant evidence and consent on/after activation. Transition withdrawn/disabled rows to `SUPPRESSED` with sanitized reason; renewed consent must not revive historical rows.
- **Files:** `googleAds.worker.ts`, `googleAds.conversions.ts`, `advertisingMeasurement.shared.ts`, consent service/tests, admin outbox projection. No schema change expected; use existing `SUPPRESSED`.
- **Security/privacy:** prevents post-withdrawal processing and configuration-disable delivery; does not alter paid-order financial evidence.
- **Regression tests:** withdrawal before PENDING/RETRY/expired PROCESSING; event disable; global disable; expired/outdated consent; grant-after-event floor; account switch; no backfill after regrant; Google spy always zero when ineligible.
- **Rollback:** disable API uploads/test mode and restore previous worker image; retained SUPPRESSED rows remain non-deliverable and auditable. No down migration.
- **Acceptance:** every ineligible transition produces zero external calls and an auditable state; eligible consent still permits exactly-once delivery. **External + Privacy required.**

### 2. GA-08 — Sign Up exclusion/privacy correction

- **Root cause:** prior 13-event implementation was not narrowed when Sign Up became excluded.
- **Correction:** remove registration instrumentation and enhanced-registration call; remove Sign Up from active admin/public event configuration while handling old stored settings compatibly as disabled. Remove account-creation wording from Google disclosure; retain Meta behavior only if separately approved. Do not execute Sign Up Google verification.
- **Files:** `RegisterForm.tsx`, Google events/settings/tag modules, admin page, privacy/consent copy and tests. No DB migration; normalize legacy stored `sign_up` to disabled.
- **Security/privacy:** reduces processing and raw first-party identifier exposure to approved scope.
- **Regression tests:** registration success/failure produces no Google call; old stored sign_up cannot activate; all remaining event keys work; notice no longer offers account creation.
- **Rollback:** restore code only; legacy settings remain safely disabled under the older code's normal activation floors. Privacy reviewer decides whether the narrowed scope keeps notice version 2.
- **Acceptance:** source/runtime prove Sign Up absent and no verification script includes it. **Privacy required; no Google Sign Up test permitted.**

### 3. GA-04 — browser conversion acknowledgement

- **Root cause:** `browser_claimed_at` is permanent consumption rather than a lease.
- **Correction:** implement short-lived claim leases with random single-use acknowledgement tokens stored only as hashes, explicit dispatch acknowledgement, and lease expiry/reclaim. Claim/ack requires authenticated subject and current consent. Ack means “submitted to gtag,” not “accepted by Google”; external diagnostics remains necessary.
- **Files:** conversions service/controller/routes, `frontend/src/lib/googleAds/sync.ts`, Prisma `GoogleAdsEvent`, new additive migration, tests/OpenAPI/GraphQL generated contracts.
- **Migration M2 (proposed):** nullable `browser_claim_token_hash`, `browser_claim_expires_at`, `browser_dispatched_at`; partial index for expired/unacked claims. No existing financial rows changed.
- **Security/privacy:** prevents loss while bounded tokens/leases avoid replay and indefinite retention; revoke pending claims on withdrawal.
- **Regression tests:** script blocked, parser rejection, offline before/after dispatch, ack replay/wrong user/wrong token, two tabs, lease crash/expiry, withdrawal before ack, duplicate dispatch keyed by stable transaction ID.
- **Rollback:** stop claims/new worker, preserve rows, deploy prior code only after resetting unexpired leases through a reviewed staging data procedure. M2 rollback drops only new fields/index after backup; never rewrite orders.
- **Acceptance:** no failure consumes an event permanently; retries do not create duplicate accepted conversions. **External required.**

### 4. GA-02 — attribution and dead-letter handling

- **Root cause:** missing local prerequisites are treated as permanent provider rejection and attempts increment before validation.
- **Correction:** validate prerequisites before delivery lease/attempt increment; keep row PENDING/waiting with bounded sanitized reason and next check. Re-evaluate when attribution/configuration arrives. Dead-letter only permanent Google rejection or exhausted genuine attempts.
- **Files:** worker, conversions claim/attribution enrichment, settings update hooks, worker/admin tests. No mandatory schema change; M2 may add index supporting waiting states.
- **Security/privacy:** prevents irreversible loss while GA-01 ensures waiting rows cannot send after withdrawal; attribution remains bounded identifiers only.
- **Regression tests:** missing click/action/value, late attribution, late configuration, consent withdrawal while waiting, retry exhaustion, partialFailure rejection, no attempt increment for waiting.
- **Rollback:** pause worker; waiting rows are forward-compatible with old schema. Do not automatically dead-letter waiting rows during rollback.
- **Acceptance:** late-but-timely prerequisites recover exactly once; no prerequisite wait consumes delivery attempts. **External required.**

### 5. GA-03 — reconciliation starvation

- **Root cause:** repeated newest-first limited scans lack missing-row selection/cursor.
- **Correction:** select eligible paid records missing required outbox keys using anti-join/missing-set semantics with deterministic `(paid_at,id)` pagination until caught up; separately reconcile enabled specialist/travel keys. Add lag metrics.
- **Files:** conversions service, worker/tests, Prisma indexes and generated baseline. Migration M2b optional but recommended for scale: `(transaction_id,event_key)` index and any query-proven order/travel indexes.
- **Security/privacy:** still derives only persisted eligible orders after activation/consent floors; no backfill expansion.
- **Regression tests:** 1,000 missing orders while new payments arrive, duplicates/races, mixed refunds/currencies/specialists, travel, cursor tie values, query-plan review and lag eventual-zero.
- **Rollback:** stop reconciler; unique constraints preserve dedupe. M2b rollback drops only new indexes after confirming no deployment dependency.
- **Acceptance:** oldest eligible missing record is eventually enqueued exactly once under continuous load. **External reconciliation/diagnostic required.**

### 6. GA-05 — migration RLS/tenant isolation

- **Root cause:** new policies omitted the repository’s FORCE/role/write-check baseline.
- **Correction:** because the migration is unapplied, amend it with `FORCE ROW LEVEL SECURITY`, policies `TO wmpc_runtime`, explicit USING/WITH CHECK and approved service identities; remove unintended null-tenant write access. Regenerate baseline only after review.
- **Files:** Google migration, Prisma domain if context helpers require it, real RLS tests/documentation. If any environment later applies it, use a new corrective migration instead of rewriting history.
- **Migration M1:** same additive tables, hardened policies. Rehearse in isolated staging as runtime role and table owner.
- **Security/privacy:** enforces tenant isolation even for table-owner connections and explicit write invariants; OAuth remains Super Admin/service-only.
- **Regression tests:** runtime/table-owner cross-tenant SELECT/INSERT/UPDATE/DELETE, null/global records, each googleAds service identity, non-Google service denial, OAuth non-admin denial.
- **Rollback:** disable integration, backup evidence, drop only Google policies/tables/type in an isolated rehearsal; never run destructive rollback in production under this proposal. Forward-fix preferred.
- **Acceptance:** real FORCE-RLS suite passes for every actor and no unrelated table changes. **Independent DB/security approval required; no Google call needed.**

### 7. GA-06/GA-07/GA-13 — OAuth authorization, recovery and account binding

- **Root causes:** self-contained unconsumed state, stale admin/customer trust, decrypt-before-delete, and settings/credential account divergence.
- **Correction:** persist one-time state as a keyed hash with admin/session/customer/expiry/consumed timestamp; atomically consume and revalidate current Super Admin/session/saved customer before exchange. Add failure audits. Disconnect deletes locally regardless of decrypt/revoke outcome. Upload resolves customer from stored credential and rejects conversion-action/customer mismatch.
- **Files:** OAuth service/controller, Prisma new `GoogleAdsOAuthState` model/migration M3, worker/upload, DSR registry, routes/tests/OpenAPI/GraphQL.
- **Migration M3:** additive state table with keyed hash (not raw state), expiry/consumed indexes, RLS `googleAds.oauth` only; scheduled deletion of expired state. No token/plaintext code storage.
- **Security/privacy:** closes stale/replay OAuth authorization, restores revocation control and prevents cross-account upload.
- **Regression tests:** tamper/expiry/replay/wrong session/demotion/customer change, exchange failure restart, corrupt envelope/wrong key/offline revoke, refresh concurrency, action/customer mismatch, no secrets in audits/logs.
- **Rollback:** revoke/disable OAuth and API uploads, delete local credentials using corrected disconnect, preserve audit metadata. M3 rollback drops only expired unconsumed state table after backup; existing credential table untouched.
- **Acceptance:** only a current initiating Super Admin can connect the selected account; invalid credentials can always be disconnected; upload account equals authorized account. **External OAuth/GAQL required.**

### 8. GA-10/GA-09 — independent consent controls and enhanced-data lifecycle

- **Root cause:** shared consent UI is gated by Meta config; enhanced state lacks clear/eligible lifecycle.
- **Correction:** create a shared advertising-consent component driven by Meta OR Google active config, with accurate joint labels. On withdrawal/disable/account switch, deny signals, clear approved Google cookies and clear gtag user-data state using a Tag-Assistant-verified method. Keep enhanced conversions unavailable until a privacy-approved eligible purchase identifier source exists.
- **Files:** Meta/Google marketing components, shared consent modules, `GoogleAds.tsx`, `tag.ts`, privacy page and tests.
- **Security/privacy:** restores independent choice and removes residual partner state; no implied legal approval from technical controls.
- **Regression tests:** Meta/Google on/off matrix, version renewal, account switch, withdrawal, cookie/domain variants, user_data cleared, raw email/phone never logged/persisted.
- **Rollback:** disable enhanced/remarketing and Google tags; shared consent record format remains compatible. No DB migration.
- **Acceptance:** every integration combination can acquire/withdraw consent independently; no old identifier state survives subject change. **External + Privacy required.**

### 9. GA-11 — raw search content

- **Root cause:** free-text search query is treated as event metadata.
- **Correction:** emit only `search` lifecycle with no query text; optionally add a separately approved bounded non-content category later.
- **Files:** `frontend/src/components/search/UnifiedSearchResults.tsx`, Google events/tag types/tests/privacy inventory. No migration.
- **Security/privacy:** eliminates direct sensitive-query exfiltration path.
- **Regression tests:** email/health/personal/query strings absent from dataLayer and network while search event remains once per successful first page.
- **Rollback:** restoring code would reintroduce privacy risk; rollback must disable search event instead unless privacy approves otherwise.
- **Acceptance:** no free-text search content leaves WMPC. **External + Privacy required.**

### 10. GA-12 — exact GTM/tag loading

- **Root cause:** any Google script is mistaken for the configured destination.
- **Correction:** match exact normalized container/tag ID in script URL; define supported shared-GTM topology, avoid duplicate loads and never equate script load with conversion success.
- **Files:** `tag.ts`, Google component/tests and operator documentation.
- **Security/privacy:** prevents unexpected third-party container trust/configuration ambiguity; consent still precedes loading.
- **Regression tests:** same/different GTM, multiple configured destinations, existing gtag, blocked script, destination change and StrictMode.
- **Rollback:** disable GTM field/use direct configured tag while preserving disabled default; no DB migration.
- **Acceptance:** exact authorized container loads once or fails closed with visible unverified state. **External required.**

### 11. GA-14 — retention/deletion

- **Root cause:** rights registration exists without an approved executable lifecycle.
- **Correction:** after DPO assigns durations/legal holds, implement least-privilege scheduled deletion/anonymization for expired events/click IDs/OAuth state and operational logs; document backup deletion/restore behavior and already-exported Google limitations.
- **Files:** new retention job/worker wiring, Prisma only if approved expiry metadata is necessary, DSR service, docs/tests/alerts. Migration M4 optional and separately reviewed.
- **Security/privacy:** enforces data minimization and measurable DSR behavior without deleting financial evidence.
- **Regression tests:** age/status/legal-hold boundaries, tenant batches, DSR export/erasure, backup restore re-deletion, no order/payment deletion.
- **Rollback:** stop retention job before any destructive run; backup/restore rehearsal mandatory. M4 rollback drops only new metadata after evidence export.
- **Acceptance:** approved schedule executes with auditable counts and no unauthorized financial deletion. **Privacy + operations approval required.**

### 12. GA-15 — strict GAQL response parsing

- **Root cause:** permissive numeric coercion treats malformed data as zero.
- **Correction:** validate response batches/results and numeric strings/numbers; require valid campaign/date/currency shapes; any unexpected source value makes affected report unavailable with sanitized error.
- **Files:** OAuth report service/tests/admin error handling. No migration.
- **Security/privacy:** prevents fabricated-looking metrics and avoids displaying partial data as complete.
- **Regression tests:** empty valid response, numeric strings, null/missing/nonnumeric/overflow metrics, mixed batches, currency consistency and zero denominators.
- **Rollback:** previous parser can be restored only with malformed responses rejected at UI boundary; no data migration.
- **Acceptance:** valid Google responses reconcile exactly; malformed values never become genuine zero. **External GAQL + mocked malformed fixtures required.**

### 13. GA-16 — worker scale/replay/observability

- **Root cause:** fixed sequential batch/timer and no explicit lag/replay SLO.
- **Correction:** after correctness packages, define measured SLO; add bounded concurrency using existing atomic leases, oldest-first backlog/lag metrics, and audited Super Admin dead-letter replay that preserves transaction dedupe.
- **Files:** worker/admin routes/controller/page/tests/metrics/runbook; optional index migration only if query plans justify it.
- **Security/privacy:** replay rechecks GA-01 eligibility and GA-13 account binding; no arbitrary payload editing.
- **Regression tests:** concurrency races, crash recovery, replay authorization/audit/consent, high-volume soak, no duplicate accepted conversion and alert thresholds.
- **Rollback:** set concurrency to one/pause worker; replay remains disabled; optional indexes can be dropped separately.
- **Acceptance:** agreed recovery SLO is demonstrated without duplicates or consent bypass. **External load/diagnostic + operations approval required.**

## E. Consolidated migration and rollback assessment

| Migration | Content | Required by | Safety prerequisites | Rehearsed rollback strategy | Status |
|---|---|---|---|---|---|
| M1 | Harden unapplied Google RLS policies/FORCE/role/write checks | GA-05 | Confirm still unapplied everywhere; isolated DB; runtime/table-owner tests; backup | Disable integration and drop only new Google objects in isolated rehearsal; forward-fix if ever applied | **PROPOSED — NOT RUN** |
| M2 | Nullable browser lease/ack fields and claim index | GA-04 | M1 first; additive/nullable; backup; concurrency tests | Pause claims; preserve/reset leases through reviewed staging procedure; drop only new fields/index after backup | **PROPOSED — NOT RUN** |
| M2b | Reconciliation indexes if query plans justify | GA-03/GA-16 | EXPLAIN at representative volume; online index strategy; lock assessment | Drop only added indexes; unique dedupe remains | **PROPOSED — NOT RUN** |
| M3 | Hashed one-time OAuth state table/RLS/expiry indexes | GA-06 | M1; no raw state/codes; DSR/retention classification | Disable OAuth; expire state; drop only state table after audit backup | **PROPOSED — NOT RUN** |
| M4 | Optional retention metadata | GA-14 | Approved schedule/legal holds; backup/restore evidence | Stop retention before rollback; retain evidence; drop only new metadata | **PROPOSED — NOT RUN** |

Prisma baseline, OpenAPI, GraphQL and generated inventories must be updated only with their corresponding approved code/migration package. No down/destructive migration is approved for production.

## F. External verification and privacy dependencies

- **Must precede any real OAuth/GAQL test:** M1, GA-06/GA-07/GA-13, dedicated test account, staging credentials and independent security approval.
- **Must precede browser/conversion diagnostics:** GA-01/02/03/04/08/09/10/11/12, corrected staging migration and test conversion actions.
- **Must precede privacy approval:** final field inventory, Sign Up exclusion, independent controls, send-time withdrawal, enhanced-data cleanup, retention schedule, third-party/transfer review.
- **Must precede production:** every external gate, privacy/security/operations approval and explicit release-manager GO for the exact new SHA. Automated tests alone remain insufficient.

## G. Approval requested

Approve, reject or reorder this proposal by package and identify any finding intentionally deferred with written risk acceptance. Recommended authorization is **planning approval only**, followed by one small correction package at a time with independent regression review.

Until then: **NO IMPLEMENTATION — NO MIGRATION — NO MERGE — NO DEPLOY — NO PRODUCTION ACTIVATION.**
