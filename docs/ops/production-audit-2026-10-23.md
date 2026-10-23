# WMPC production-readiness audit — 2026-10-23

## Decision

**NO-GO for production and NO-GO for a real-vendor/customer pilot.** The initial audit snapshot at base commit `7fc3689` had failed hosted checks and six backend test failures; see the integration-validation addendum below for refreshed local results on the PR merge tree. The current integrated tree still has no current hosted CI/staging deployment, provider certification, real-vendor/customer pilot, hosted backup-restore evidence, or governance sign-off. Proceed only with isolated synthetic-data sandbox testing. No customer funds were used and no pilot was run.

**Original audit scope.** Repository `subwindels-hash/WMPC`, branch `arena/805620ae-wmpc`, base commit `7fc3689ff145e3ed2ac47ff1a753556cbb41da6e` (then `origin/main`). The original hosted check metadata and baseline test results in the sections below refer to that snapshot. After the initial audit, PR #96 was integrated with `origin/main` commit `f4728e2e3107e9a0763af876be0817a5af39d910` in merge commit `422178d9aa2a3ff9007635563d9213c73ac83bed` on the same PR branch. Updated local test evidence is recorded in the addendum. The hosted check run on PR head `48a6ea2` failed before any runner started because GitHub reported an account-payment/spending-limit issue; no hosted code test results were produced, and no hosted deployment of this tree is established.

## Executive summary

| Area | Current finding | Release impact |
|---|---|---|
| Repository / inventory | 748 Prisma models, 96 enums, 1,420 OpenAPI paths / 1,823 operations, and 794 GraphQL queries / 1,029 mutations. Inventory source checks confirm the structural counts and 724 RLS tables. | Counts are not evidence that every capability is production-operational. |
| Backend | Typecheck passes. Full suite: **3,160 passed, 6 failed, 371 skipped** (330 test files; 4,051 total). Failures include generated-doc/API-reference drift and a health-status assertion mismatch. | Release gate fails. |
| Database / tenant isolation | Clean embedded PostgreSQL 17: all 105 migrations applied. Census: 724 RLS-enabled tables, 724 tenant policies, 51 FORCE-RLS tables. Two-tenant negative tests: **24/24 passed**, including the new idempotency/webhook-delivery tables. Audit-file coverage: **724/724** with no gaps/phantoms. | Strong local evidence only; not a hosted database certification. |
| Financial services | DB-backed payment, webhook, reconciliation, dispute, settlement/API suites: **17/17 tests passed** across 12 files. Product-type commerce matrix: **19/19 passed**, including distinct physical and digital cases; gift-card/idempotency/refund-source subset: 21 passed, 32 DB-gated tests skipped. | Synthetic wallet/database exercises only; no credentialed provider confirmation, refund mutation, payout, or real-funds test. |
| Frontend / mobile | Frontend typecheck passes. Latest frontend test rerun had 816 passes and two worker-start timeouts (test run failed/inconclusive); an earlier run on this checkout passed 823 tests / 109 files. Build had previously succeeded at 271 static pages; it was not rerun in this audit. Mobile typecheck previously passed; prior mobile suite had two failures. | Current browser/mobile release evidence is incomplete. |
| Hosted CI and deployment | At the current base SHA, backend, frontend, mobile, dependency/security audit, secret scanning, tenant-isolation evidence, and browser E2E jobs failed. Release gate, artifact publishing, staging preflight, and staging deploy were skipped. | No hosted staging version or successful current-revision deployment is verified. |
| External services / governance | Credentialed provider certification, approved gift-card buyback provider, independent security/accessibility review, privacy/legal sign-off, and hosted backup restore evidence were not available. | Blocking. |
| Pilot | No controlled real-vendor/customer pilot was executed. Metrics/results are unavailable. | Pilot plan only; do not invite customers or vendors yet. |

**Snapshot note:** this table records the original audit baseline at `7fc3689`. The following addendum supersedes its local test/inventory rows for the PR #96 integration tree; it does not supersede the external-evidence gaps or the NO-GO decision.

## Integration validation addendum — 2026-10-23

After the initial audit, the PR branch was integrated with `origin/main` (`f4728e2e3107e9a0763af876be0817a5af39d910`) to resolve PR #96's merge conflicts; the merge commit is `422178d9aa2a3ff9007635563d9213c73ac83bed`. Current local evidence on that integrated tree:

- **Backend:** TypeScript typecheck passes. Full Vitest suite: **3,170 passed, 0 failed, 377 skipped** across 331 files (4,061 tests). Skips include tests gated on external services/databases; separately enabled local PostgreSQL evidence is listed below. The RLS/migration/docs/API/health-focused set passes **49/49**.
- **Frontend:** typecheck passes; Vitest passes **828/828** across 110 files. This is unit/component evidence, not a hosted browser-to-backend transaction journey. Frontend build was not rerun here.
- **Schema and generated artifacts:** the source inventory verifies 748 Prisma models, 96 enums, 1,422 OpenAPI paths, 1,826 operations, 796 GraphQL queries, 1,030 mutations and 724 RLS tables. GraphQL schema, five platform SDKs, docs portal and production inventory checks are in sync. The adoption census was updated to source-observed counts (1,084 wrappers; B2B service count 9), not weakened to bypass a security assertion.
- **Dependency security:** current `npm audit --omit=dev` reports zero frontend production vulnerabilities, but **one high-severity backend production vulnerability**: `zod@3.25.76`, advisory GHSA-mrhx-c7xc-m3w5 (CVSS 7.5, affected `<4.6.6`). npm offers `zod@4.6.7` as a major-version fix; it was not applied because compatibility and migration require review. The full frontend audit also reports three moderate dev-dependency findings in the Tailwind/PostCSS chain; the suggested Tailwind fix is also a major upgrade. These are active remediation/review items, not claims of production readiness.
- **Database:** embedded PostgreSQL 17 applied all **105/105** migrations, including `20261023183000_gift_card_api_tenant_rls`. Census: 724 tables ENABLE RLS, 51 FORCE RLS, 724 tenant policies. `verify-rls.mjs` returned 13 result sets (870 rows); two-tenant negative suite passed **24/24**, including idempotency and webhook-delivery isolation. A current DB-gated product-type/payment/webhook subset passed **33/33** tests across 10 files. Redis connections were refused during tests, so queue delivery was not validated. This is still disposable local-database evidence, not hosted certification.
- **Hosted status:** PR #96 head `48a6ea281c1208af7b6500df0b0e2bda5320a678` triggered CI run [40023458726](https://github.com/subwindels-hash/WMPC/actions/runs/40023458726). All seven hosted jobs concluded before starting: runner names and job steps are empty, and GitHub annotations state that recent account payments failed or the spending limit needs to be increased. The production release gate was skipped. This is an account-billing infrastructure blocker, not evidence that the code jobs passed or failed; no hosted test results were produced. The run logs were not retrievable through the sandbox connection. Current hosted validation remains unverified until billing is restored and a fresh run completes.

The initial six backend failures were resolved in the integrated local suite by integrating main's source changes and regenerating its derived API/SDK/docs outputs; the full suite now passes without dropping security cases. The **NO-GO** remains because local green tests do not substitute for hosted CI/staging, provider certification, real fulfillment/settlement/notification evidence, external recovery/security review, or an approved pilot.

## 1. Repository and deployment audit

### Repository state and source evidence

- At original audit time, HEAD/base was `7fc3689ff145e3ed2ac47ff1a753556cbb41da6e`; the audit branch's local changes covered backend typing/assistant persistence, tenant RLS migration and tests/evidence scripts, backfill coverage tooling, README RLS count, and the operational inventory count.
- The current integrated tree is merge commit `422178d9aa2a3ff9007635563d9213c73ac83bed`, with parents PR audit commit `9d9974a9156b21cb4c7552daacc17bb2d424ee83` and `origin/main` commit `f4728e2e3107e9a0763af876be0817a5af39d910`. `git diff --check` passed and the working tree was clean after committing the merge.
- `node backend/scripts/verify-inventory.mjs` confirms the current generated structural counts and the README's RLS count. It does **not** validate the measured test/build fields unless fresh logs are passed.
- The production-status ledger is dated 2026-10-20 and names an older verified commit (`92faf42`); its historical measured counts and phase statuses should not be reused as current evidence. The current audit supersedes it for this revision; it does not imply that every stale narrative in older readiness documents has been reconciled.
- Current-source structural inventory is not a feature-completion count. See [feature matrix](feature-completion-matrix-2026-10-23.csv).

### Hosting and CI

GitHub check-run metadata was queried for the base SHA on 2026-10-23. [CI run 39979803945](https://github.com/subwindels-hash/WMPC/actions/runs/39979803945) reported failures for:

- Backend gates
- Frontend gates
- Mobile gates
- Dependency/security audit
- Full-history secret scanning
- Tenant-isolation PostgreSQL evidence
- Deterministic browser E2E

The production release gate was skipped. Artifact build/scan/sign/publish was skipped. In [staging workflow run 39979824746](https://github.com/subwindels-hash/WMPC/actions/runs/39979824746), both “Validate staging configuration” and “Migrate and deploy staging” were skipped. The check metadata provides statuses, but hosted logs/reasons were not retrievable in this audit; do not infer why each failed or skipped. The deployments endpoint was not accessible, so there is no independently verified staging deployment ID, domain, deployed SHA, database version, or worker/scheduler state.

Infrastructure-as-code, Docker images, Helm charts, staging workflow, provider-certification workflow, and disaster-recovery workflow are present in the repository. Their presence is **not** proof that cloud resources exist or that workflows completed. AWS CLI, Terraform, kubectl, and browser E2E runtime/cache were unavailable in this sandbox.

### Original baseline local checks (base 7fc3689)

| Check | Result | Evidence / caveat |
|---|---|---|
| Backend TypeScript | PASS | `cd backend && npm run typecheck` passed after audit edits. |
| Backend full Vitest suite | FAIL | `cd backend && npm test -- --reporter=dot`: 3,160 passed / 6 failed / 371 skipped; 330 files, 4,051 tests. Failures are detailed below. |
| Backend focused RLS/migration tests | PASS | 3 files / 17 tests passed: `tenantRlsMigrationIntegrity`, `tenantRlsBackfillAuditCoverage`, `forceRlsCutoverScript`. Earlier assistant/audit-context focused set also passed: 5 files / 274 tests. |
| Embedded PostgreSQL migrations | PASS | Clean embedded PostgreSQL 17 database; all 105 migrations applied. Census: 724 RLS tables / policies, 51 FORCE RLS. |
| Two-tenant direct SQL negative suite | PASS | 24/24. Includes isolation reads for both new tables, cross-tenant writes denied, standard cross-tenant mutation checks, FORCE posture, runtime role, and no-GUC posture. Re-run: `cd backend && DATABASE_URL=postgresql://wmpc:wmpc_dev@127.0.0.1:55434/wmpc PG_ADMIN_URL=postgresql://postgres:postgres@127.0.0.1:55434/wmpc node scripts/pg-evidence/two-tenant-negative-tests.mjs` (local disposable embedded DB only). |
| Backfill audit coverage | PASS | `cd backend && node scripts/pg-evidence/backfill-classify.mjs --check-files`: 724/724 RLS tables covered, 0 uncovered, 0 phantom, no generated-file dupes/gaps. This is file coverage, not a production-row classification. |
| Payment / settlement DB subset | PASS | 12/12 DB-gated tests across seven payment/settlement suites, then 5/5 across five webhook/settlement suites, using embedded PostgreSQL. Redis refused localhost connections; those runs do not verify queue delivery. |
| Product-type commerce matrix | PASS, bounded | `tests/e2eCommerceMatrix.test.ts`: 19/19 DB-gated tests on embedded PostgreSQL. Distinct PHYSICAL and DIGITAL journeys both passed. These use synthetic fixtures and wallet payment; they do not prove card-provider confirmation or hosted fulfillment. |
| Gift-card/idempotency/refund-source subset | PARTIAL | 21 passed; 32 DB-gated tests skipped in the selected four-file run. Unit coverage is not provider or live financial certification. |
| Frontend typecheck | PASS | `cd frontend && npm run typecheck`. |
| Frontend Vitest rerun | FAIL / INCONCLUSIVE | Latest run: 816 tests passed across 107 files, plus two worker-start timeouts for `UpcomingEventsTickets.test.tsx` and `SocialLoginButtons.test.tsx`; process exit was nonzero. It ran concurrently with typechecks, so resource contention is plausible but unconfirmed; treat the rerun as inconclusive, not a product failure or a pass. An earlier run on the unchanged frontend passed 823 tests / 109 files. No frontend source was changed by this audit. |
| Frontend build | PRIOR PASS, not rerun | Earlier local build succeeded and generated 271 static pages; not freshly rerun after this audit. |
| Mobile | PARTIAL / FAILED HISTORY | Mobile typecheck passed in the earlier checkout run; earlier mobile test run had two failures (smoke timeout and invalid element type). Not rerun during this audit. |
| Production dependency audit | PRIOR PASS | Earlier `npm audit --omit=dev` reported zero production dependency vulnerabilities for backend and frontend. The current hosted dependency/security workflow failed; the earlier local result is not a substitute for current hosted scanning. |

### Original backend failures on base 7fc3689 (resolved in integrated local tree)

The original full backend run had six failures in three files. They were not suppressed or re-pinned; following the main integration, derived files were regenerated from their source and the full integrated-tree suite now passes (see addendum):

1. `tests/documentationPortal.test.ts`: generated portal artifacts were stale; regenerated and checked in sync.
2. `tests/publicApiReference.test.ts`: main integration updated the source/API contract and the API reference tests now pass against that source.
3. `tests/systemHealthDeadline.test.ts`: the earlier assertion mismatch does not reproduce in the current full suite, and that test now passes.

The original run had 371 skipped DB-gated tests; the integrated run has 377 skips. Current explicit database-gated evidence is separately recorded in the integration addendum and does not certify hosted services.

## 2. Marketplace transaction and fulfilment evidence

### What was proved locally

- `tests/e2eCommerceMatrix.test.ts` exercises real service calls against embedded PostgreSQL and synthetic tenant fixtures. The **PHYSICAL** scenario creates/publishes a product, creates and wallet-pays an order, decrements stock from five to three, and verifies escrow is `HELD` for the expected amount.
- The separate **DIGITAL** scenario creates/publishes a digital product, creates and wallet-pays an order, runs the entitlement grant, and verifies library access is granted by that order.
- The same 19-test matrix exercises other native product types and commerce/entitlement branches. This is substantially stronger than an API mock, but it is still local service/database evidence with synthetic wallet balance.
- Frontend browser journeys are deterministic API stubs. They cover a mocked customer-registration path, vendor onboarding form persistence, multi-vendor cart/order request construction, and navigation. They do not call the audited backend transaction path or a payment provider.
- Payment/webhook database suites verify tenant/ownership behavior and exactly-once handling when the gateway adapter is mocked to return a verified result. They do not constitute provider signature certification or a full checkout-to-fulfillment run.

### Required journey still unproved

No current evidence covers the entire requested chain in one environment:

`vendor registration → listing publication → checkout → provider-confirmed payment → order → physical shipment OR digital delivery → settlement payout → notification delivery`.

Specifically missing: browser-to-real-backend journey, signed sandbox callback received from each chosen provider, separate physical courier/tracking and digital fulfillment evidence, settlement eligibility plus provider payout/reconciliation, and actual email/SMS/push delivery. The physical/digital local matrix verifies inventory/escrow and digital entitlement respectively, not carrier shipment or full external fulfillment. Hosted browser E2E failed and staging was skipped.

## 3. Financial integrity review

| Control | Evidence found | Status / gap |
|---|---|---|
| Provider-confirmed payment, not UI success | Payment-intent execution/webhook services and tests exist. DB tests used mocked gateway verification. | PARTIAL. No credentialed sandbox callback or hosted integration evidence. |
| Success and duplicate callback | Payment webhook DB tests settled test intents and verified duplicate event does not repeat the settlement side effect. | VERIFIED locally for this bounded service path. |
| Failure, cancellation, timeout, retries | Related status/retry code and unit tests exist, but no single matrix across gateways was executed in hosted sandbox. | PARTIAL / external certification blocked. |
| Authorization and tenant ownership | 12 DB-backed payment/settlement tests passed; ownership, admin RBAC, tenant-bound reconciliation/dispute/webhook cases included. | VERIFIED locally for covered routes; not a full independent security review. |
| Order idempotency | Ownership-scoped order idempotency unit tests; public gift-card API tests for key validation/body hashing. | PARTIAL. No concurrency/load replay test across deployed app instances or credentialed provider. |
| New API idempotency persistence | Two-tenant RLS checks pass for `api_idempotency_keys`; additive migration enables and forces RLS. | VERIFIED for isolation policy locally; conflict/replay/retry lifecycle still needs DB concurrency and hosted API certification. |
| Refunds | Refund-source resolver unit tests; refund workflows/services and DB test files exist. | PARTIAL. No end-to-end refund mutation against provider sandbox; no real refund. |
| Disputes / chargebacks | Payment-intent dispute and reconciliation DB suites included in the explicitly enabled 12-test subset. | VERIFIED locally for selected database path; provider dispute/chargeback intake and operator handling are not certified. |
| Wallet ledger / escrow | The product matrix validates wallet-paid test order, stock adjustment, entitlement, and escrow-held state. | PARTIAL. No full ledger invariant/reconciliation audit across success, failure, cancel, refund, dispute, payout, and retries was executed. |
| Settlement eligibility and payout | Settlement route/ownership/creation/transfer-event DB tests passed. | PARTIAL. No sandbox bank/payout provider transfer or statement reconciliation. |
| Audit trail | Financial-event and audit services/tests exist; payment/settlement DB coverage includes emitted events in selected paths. | PARTIAL. Not all financial paths and notification consumers were traced end-to-end. |
| Notifications | Notification persistence/queue tests exist. Payment test runs logged Redis connection refusal at `127.0.0.1:6379`. | BLOCKED for delivery evidence. No staging worker, schedule, email/SMS/push delivery confirmation. |
| Real funds | None used. | No customer funds used; real-money pilot requires explicit safeguards and approval. |

## 4. Security, data, operations, and governance

### Security and tenant isolation

The local PostgreSQL audit is a positive result: 105 migrations apply cleanly; 724 tables have RLS and `tenant_isolation` policies; 51 are FORCE-RLS; 24/24 direct SQL negative cases pass. Audit-file coverage is now checked across 724/724 RLS tables. The branch patch also closes an identified RLS gap for `api_idempotency_keys` and `webhook_deliveries` with an additive migration and adds backfill audit probes. The count and migration have been revalidated locally.

This does **not** establish hosted role configuration, production grants, existing-production-row ownership classification, secret isolation/rotation, penetration-test status, vulnerability remediation, or cloud network posture. Current local production-dependency audit finds one high-severity Zod advisory in the backend (details in the integration addendum); npm's proposed fix is a major upgrade not validated here. The original hosted secret-scanning and dependency/security checks failed; current hosted scans have not rerun. Independent penetration testing and security sign-off remain pending.

### Backups and disaster recovery

Runbooks, Terraform DR configuration, a protected DR workflow, and a hosted DR test harness exist. Historical repository transcripts describe local full-catalog restore evidence, but the current hosted RDS snapshot/PITR and cross-region recovery drill was not executed or independently evidenced in this audit. Current measured RTO/RPO are therefore **unavailable**. The documented targets (RPO ≤5 minutes, RTO ≤60 minutes) are goals, not achieved results.

### Operations and hosted integrations

No current deployment evidence establishes health across frontend, API, database, Redis, workers, scheduled jobs, notifications, object storage/malware scanning, provider webhooks, monitoring, or alert delivery. The code contains queues/schedulers and health/observability routes, but local tests do not show deployed uptime, backlog/retry behavior, alarms, on-call, or recovery. The Redis refusal during DB suites is a local environment limitation and is a reminder that queue delivery was not part of those passes.

### Provider certification and gift-card buyback

The provider-certification script/workflow can exercise payment providers, Nigerian services, storage, malware scanning, email, and AI when sandbox credentials/configuration are supplied. No credentialed report or successful certification workflow is evidenced. The outbound sandbox used for this audit had no production credentials and made no external charge/refund/payout. No approved gift-card buyback provider, official provider contract/approval, sandbox evidence, or settlement/reconciliation certification was identified. Existing gift-card issuance/redemption and trading capabilities must not be treated as proof of an approved buyback service.

### Accessibility, privacy, and legal

Automated accessibility tests, accessibility runbooks, data-subject-rights procedures, and legal tests exist. They are not equivalent to an independent WCAG 2.2 AA audit, assistive-technology validation, privacy impact/data-flow review, consumer-protection/gift-card terms approval, or signed legal/compliance launch approval. No current signed reports/attestations were available.

## 5. Feature-completion matrix

A row marked “verified” is explicitly bounded by its evidence scope; it does not imply hosted or production certification. Full CSV: [feature-completion-matrix-2026-10-23.csv](feature-completion-matrix-2026-10-23.csv).

Highlights:

- **Verified locally:** clean migration application; RLS/tenant isolation; DB-backed payment/webhook/settlement paths covered by the selected tests; PHYSICAL and DIGITAL product-type wallet/entitlement paths; local backend typecheck.
- **Partial:** vendor onboarding/listing and multi-vendor browser checkout (mocked frontend), provider payment confirmation, refunds/payouts, wallet accounting across all events, notifications, provider configurations, accessibility/privacy/security controls, frontend stability.
- **Blocked:** hosted staging and hosted E2E; provider certification; external DR; independent assurance; approved buyback provider; controlled real-vendor/customer pilot.
- **Blocked / unverified:** original-base hosted CI checks failed; current PR run `40023458726` failed before starting jobs due to GitHub's account-payment/spending-limit notice, and the production release gate was skipped. Integrated local backend/frontend suites pass, but no current hosted code results exist.
- **Unimplemented:** no major existing product module was classified as unimplemented solely from missing hosted evidence. Where a named buyback provider is absent, it is recorded as a blocked external dependency, not mislabeled as a completed feature.

## 6. Launch blocker register

Owners are **proposed roles**, not named approvals. Target dates are **pending confirmation**; none are fabricated. Full CSV includes status and dependencies: [launch-blockers-2026-10-23.csv](launch-blockers-2026-10-23.csv).

Priority release blockers include:

1. Push the integrated merge commit and rerun all required hosted CI/release gates; inspect any current failure logs before remediation.
2. Preserve the generated docs/API source guards and verify them in hosted CI; the integrated local checks now pass.
3. Provision approved staging AWS/GitHub environment configuration; deploy immutable SHA; verify migrations, API, frontend, Redis, workers, scheduled jobs, storage, observability, and rollback.
4. Provision sandbox credentials and complete provider certification; separately approve and certify a gift-card buyback provider.
5. Run the full physical and digital checkout-to-provider-confirmation-to-fulfillment-to-settlement-to-notification journeys in staging.
6. Reconcile wallet/escrow/ledger and provider statements through success, failure, cancel, timeout, duplicate callback, retry, refund, dispute, and payout paths.
7. Execute hosted backup restore/PITR and publish measured RTO/RPO evidence.
8. Complete independent security, WCAG/accessibility, privacy, and legal/compliance reviews.
9. Repair/re-run the previously failing mobile tests; run the frontend build and current hosted browser E2E against staging.
10. Only then obtain pilot approval and begin the limited, monitored pilot.

## 7. Controlled-pilot plan and result

**Result: not run; no pilot metrics or customer/vendor outcomes are available.** The plan is readiness guidance, not authorization to use real funds.

### Preconditions (all required)

- All current-revision CI/release gates pass with no skipped required gate; current hosted checks and staging evidence are attached.
- Staging is deployed from an immutable SHA with migrations, frontend, API, workers, queues, scheduled jobs, notification providers, storage/scanner, observability, and rollback verified.
- Provider sandbox certification succeeds for every provider enabled in the pilot. No buyback listing/flow until the provider is formally approved and certified.
- Separate physical and digital journeys pass from vendor registration/listing through order, provider-confirmed payment, fulfillment, eligible settlement, reconciliation, and notification.
- Zero unexplained ledger/settlement variance, zero duplicate financial effects under callback/retry tests, zero cross-tenant leakage, and no unresolved critical/high security or legal/privacy issue.
- Document spend/order/vendor caps, allowlisted pilot SKUs, eligibility, refund/dispute workflow, support/on-call coverage, kill switch, reconciliation owner, data retention, and incident communications. Set these with accountable owners; they are not preapproved here.
- Written approval from finance, operations, security, legal/privacy, and product before any real-money step. Until that approval, use synthetic data or provider sandboxes only.

### Proposed staged rollout

1. **Sandbox dress rehearsal:** internal users and synthetic tenants only; run repeated physical/digital scenarios, provider callbacks, duplicate/retry/failure/cancel/timeout, reconciliation, refunds in sandbox, and notification retries.
2. **Operational readiness review:** compare ledger/provider/order/fulfillment records; rehearse incident, pause, and rollback; prove backups and on-call response.
3. **Limited real-vendor pilot (only after written approval):** small, explicitly allowlisted vendor cohort and capped transaction exposure; daily finance reconciliation and same-day incident review. No gift-card buyback until separately approved.
4. **Customer expansion:** only after pre-agreed thresholds are met over an owner-approved sample/window and every gate remains green.

### Metrics to record (targets/sample size pending owner approval)

- Registration→vendor approval→listing publication funnel and time-to-first-listing.
- Checkout attempts, provider-confirmed success/failure/cancel/timeout, authorization-to-confirmation latency, retries, and callback duplicate count.
- Order/ledger/escrow totals, duplicate effects, reconciliation variance, refund/dispute rate, settlement eligibility and payout latency.
- Physical dispatch, tracking, delivery/exception rates and time; digital entitlement/delivery success and revocation/refund handling.
- Notification queued/sent/accepted/delivered/bounced, queue lag, retry count, and dead-letter volume.
- API error/availability and p50/p95 latency; worker and scheduled-job success; support contacts and incident count.
- Cross-tenant authorization failures and security/privacy incidents.

Hard safety thresholds should be zero duplicate charges/settlements, zero unexplained financial variance, zero cross-tenant disclosure, zero unresolved critical security incident, and no unapproved provider/funds usage. Commercial thresholds, sample size, pilot duration, and alert thresholds require accountable owner approval before launch.

## 8. Release gates and recommendation

**Recommendation: NO-GO.** Keep launch status `NOT_PRODUCTION_CERTIFIED`. A limited sandbox rehearsal is acceptable; no real customer money, vendor/customer pilot, or production traffic expansion is approved by this audit.

Reconsider only after: (a) required CI is green on the audited SHA; (b) staging is deployed and observed; (c) provider-certified, separate physical/digital transaction evidence exists end-to-end; (d) financial reconciliation and failure/retry/refund/dispute controls pass; (e) external backup restore, security/accessibility/privacy/legal approvals are attached; (f) gift-card buyback has a specifically approved provider or the buyback capability is explicitly excluded from any pilot under an approved product/legal decision; and (g) named owners approve pilot limits and target dates. Product modules/routes/integrations should remain intact; gate them by evidence and configuration rather than removing them.

## Reproduction commands

Start a fresh disposable embedded database in terminal A, then apply migrations and run checks in terminal B:

```bash
# Terminal A (leave running while tests execute)
cd backend
PGPORT=55434 node scripts/pg-evidence/start-embedded-pg.mjs

# Terminal B
cd backend
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:55434/wmpc node scripts/pg-evidence/apply-migrations.mjs
npm run typecheck
npm test -- --reporter=dot
node scripts/pg-evidence/backfill-classify.mjs --check-files
DATABASE_URL=postgresql://wmpc:wmpc_dev@127.0.0.1:55434/wmpc \
  PG_ADMIN_URL=postgresql://postgres:postgres@127.0.0.1:55434/wmpc \
  node scripts/pg-evidence/two-tenant-negative-tests.mjs
WMPC_RUN_DB_TESTS=1 DATABASE_URL=postgresql://wmpc:wmpc_dev@127.0.0.1:55434/wmpc \
  npx vitest run tests/e2eCommerceMatrix.test.ts --reporter=dot
```

The embedded database URLs are sandbox-only. Stop the embedded process after use. Do not point these fixtures or scripts at production. See `backend/scripts/pg-evidence/` for migration and evidence-runner details.
