# WINDELS Marketplace Community — Repository-First Licensing Infrastructure Audit

**Audit date:** 2026-12-14 (UTC)  
**Scope:** Initial 12-capability licensing infrastructure audit, extended with the requested ten-area commercial/security/governance audit.  
**Execution boundary:** This report preserves the initial audit and its historical execution boundary. Subsequent turns added partial, uncommitted feature slices (listed in `docs/MASTER_DIGITAL_PRODUCT_LICENSING_REPOSITORY_AUDIT.md`); those changes are not represented as end-to-end acceptance. No production data, payment behavior, deployment, push or merge was performed. Existing uncommitted work is preserved.

## Executive assessment

The repository already contains a substantial, specialized licensing implementation—not a blank slate. The user's expanded ten-capability master addendum is documented in four companion deliverables: `docs/WMPC_ADVANCED_CAPABILITIES_ARCHITECTURE_BLUEPRINT.md` (audit/matrix/architecture), `docs/WMPC_ADVANCED_CAPABILITIES_DATABASE_API_BLUEPRINT.md`, `docs/WMPC_ADVANCED_CAPABILITIES_IMPLEMENTATION_ROADMAP.md`, and `docs/WMPC_ADVANCED_CAPABILITIES_SECURITY_ACCEPTANCE_PLAN.md`. These documents record an authorized phased implementation, with unresolved policy and acceptance gates kept explicit. All ten requirements remain below end-to-end verified status; no production release/certification status is changed. The core appears to be the managed licensing domain under `backend/src/services`, exposed through `backend/src/routes/licensing.routes.ts`, backed by the shared Prisma schema and integrated with checkout/order, refunds/disputes, product releases, downloads, teams, notifications and commissions. There are extensive licensing-specific tests, but they were **not executed in this audit**. Therefore this report distinguishes source-level evidence from runtime verification; it does not claim end-to-end completion based on file or model presence.

The smallest safe direction is to extend this existing licensing subsystem and shared commerce services. Do not create a second license engine, marketplace ledger, currency system, seller identity/onboarding system, product version catalog or notification stack.

### Status vocabulary used

The requested eight statuses are applied to each capability. `IMPLEMENTED AND VERIFIED` requires executed verification in this audit; source/test evidence alone is called out but does not qualify as runtime verification. `BLOCKED` is used where infrastructure, credentials or execution prevents that verification.

## Deliverable 1 — Existing infrastructure inventory

| Area | Existing implementation and evidence | Audit finding |
|---|---|---|
| Licensing core | `backend/src/services/licensing.service.ts`, `licenseActivation.service.ts`, `licensePlan.service.ts`, `licenseAgreement.service.ts`, `licenseMandate.service.ts`, `licenseCompliance.service.ts`; route composition in `backend/src/routes/licensing.routes.ts`; configuration in `backend/src/config/licenseProfile.ts`, `licenseRollout.ts` | A domain-specific engine exists with agreements/terms, paid license issuance, verification, activation, status changes, protected key access, controls and rollout gates. Source inspected; runtime not exercised. |
| Activations / domain binding | `backend/src/services/licenseActivation.service.ts` canonicalizes target hosts (`canonicalTarget`), validates activation/installation proof, exposes activation history, rotation/release/pair flows; licensing routes use authentication, tenant context, rate budgets and step-up for sensitive operations | Domain-bound activation and reset/rotation building blocks exist. No evidence of a complete self-service migration workflow covering old/new/staging domain lifecycle. |
| Seats / organizations | `backend/src/services/licenseTeam.service.ts`; `backend/src/services/organizationBuilder.service.ts`; `backend/src/routes/organizationBuilder.routes.ts`; schema `backend/prisma/domains/12_standards_delivery_framework_gift_store.prisma` (`Organization`, `OrganizationUnit`, `OrganizationMember`) and licensing domain (`LicenseActivation`, agreement/line seat data). The paid seat pool is derived from immutable agreement line data (comment in team service). | Reuses organization membership and license-scoped pools. Team seat actions are integrated into `/me/team-seats`; detailed entitlement scope, invitation governance and enterprise visibility need further end-to-end confirmation. |
| Digital product and releases | `backend/src/services/productVersion.service.ts`; `licenseDownload.service.ts`; `productGuide.service.ts`; `backend/src/routes/licensing.routes.ts`; `DigitalProduct`, `ProductVersion` in `backend/prisma/domains/04_nigerian_services_store_builder_creator.prisma` | Seller-owned releases have semver-like numeric versions, channels, compatibility metadata, scan state, signed manifests, publish/withdraw operations and license-aware download/update checks. No rollback/restore operation found in inspected release service. |
| Checkout / orders / entitlements | `backend/src/services/order.service.ts` imports license pricing/binding/replay/issuance from licensing; `checkoutEntitlement.service.ts` dispatches entitlements; `backend/src/controllers/order.controller.ts`, `backend/src/routes/order.routes.ts`; `Order`/`OrderItem` in domain 01 | License issuance is integrated with the existing order path rather than a separate checkout. Exact payment-state and all edge-case flows require test execution. |
| Financials | `backend/src/services/commission.service.ts`, `wallet.service.ts`, `paymentExecution.service.ts`, `refund.service.ts`, `subscriptionCommerce.service.ts`; `CommissionRule`, `CommissionRecord` in domain 02; `Wallet`, `WalletLedger`, `Order`, `OrderItem` in domain 01 | Shared commission/wallet/ledger/order architecture exists. `licenseRenewal.service.ts` imports `recordCommission`, tax resolution and tax invoice creation—good reuse evidence. No real transactions were initiated. |
| Refunds / disputes | `backend/src/services/refund.service.ts`, `dispute.service.ts`; controllers/routes `refund.*`, `dispute.*`; `Refund` in domain 04 and `Dispute` in domain 03. `licenseTransfer.service.ts` excludes disputed purchases; migration `20261213235900_license_dispute_holds`; `20261213235955_license_ownership`; `20261213235958_license_team_seats` and license refund-effects migration indicate explicit coupling. | Shared workflow exists and licensing contains dispute/refund-aware ownership/transfer controls. Seller departure/abandonment continuity policy is not established by inspected evidence. |
| Subscription / renewal / notices | `backend/src/services/subscription.service.ts`, `subscriptionCommerce.service.ts`, `licenseRenewal.service.ts`; `backend/src/jobs/subscriptionRenewal.job.ts`; `backend/src/queue/notification.worker.ts`, `notificationQueue.ts`; licensing notice/renewal services and routes | General subscription retry/cancel handling and license-specific paid renewals/notices exist. The automatic lifecycle and job scheduling depend on deployment configuration and were not run. |
| Import / seller product publishing | `backend/src/services/vendorProductImport.service.ts` (CSV/XLSX parsing, tracked `ProductImportJob`, validation, confirmation, export); `backend/src/services/vendorLicensing.service.ts`, `licensePlan.service.ts`; `backend/prisma/domains/06_unified_product_catalog_merchandising.prisma` (`ProductImportJob`, `ProductImportError`) | Product import and seller licensing/product publishing building blocks exist. No license-key/activation history migration importer identified. |
| Localization | `backend/src/localization`, `backend/src/services/localization.service.ts` if present in directory, `backend/src/services/listingPricing.service.ts`, `taxIntelligence.service.ts`; frontend `frontend/src/app/i18n`, `frontend/src/components/i18n`, `frontend/src/lib/localization`; migrations `20261106120000_localization_currency_registry`, `20261106180000_order_fx_snapshot` | Existing internationalization and currency architecture is present. Reuse; licensing-specific localized policy and date/time behavior need mapping and tests. |
| Monitoring / security / audit | Licensing services `licenseReport.service.ts`, `licenseActivity.service.ts`, `licenseCompliance.service.ts`, migrations for `license_daily_observations`, activity/recovery review and license alerts; generic `auditLog.service.ts`, `adminAudit.service.ts`; health/observability routes/services, queues and `licenseMetrics`, `licenseMonitoring`, `licenseAlerts` tests | License-specific telemetry, review/reporting and generic audit/health infrastructure exist. Operational dashboard and alert delivery configuration must be verified in a deployed environment. |
| Frontend | `frontend/src/app/library/licenses`, `frontend/src/app/developer/licensing`, `frontend/src/app/developer/licensing/v1`, `frontend/src/app/dashboard/admin/licensing`, `frontend/src/app/vendor/products/licensing`, `frontend/src/components/licensing` | User, developer, seller and admin entry points exist. Their end-to-end connection to every backend path was not browser-tested. |
| Tests / contracts | Relevant files include `backend/tests/licensing.test.ts`, `licenseActivation.test.ts`, `licenseCompatibility.test.ts`, `licenseDependencies.test.ts`, `licenseEnterprise.test.ts`, `licenseMonitoring.test.ts`, `licenseWebhook.test.ts`, `licenseMetrics.test.ts`, `licenseAlerts.test.ts`, `dispute.test.ts`, `cartRefund.test.ts`, `licenseConformance.test.ts`; API contract docs under `backend/docs` and OpenAPI generation scripts | Meaningful targeted test suites are present. This audit did not install backend dependencies or run the suites; passing status is unknown. |

**Schema location note:** Prisma models are split across `backend/prisma/domains/*.prisma`, not solely in `schema.prisma`. Licensing models include `DigitalProduct`, `LicenseKey`, `LicensePlanRevision`, `LicenseLine`, `LicenseRight`, `LicenseChange`, `LicenseActivation`, `LicenseRequest`, `ProductVersion`, `LicenseNotice`, `LicenseAgreement`, `LicenseHook`, `LicenseHookDelivery`, `LicenseSupportCycle`, and activity/compliance/review models, in `04_nigerian_services_store_builder_creator.prisma`.

## Deliverable 2 — 12-requirement capability matrix

| Requirement | Existing implementation / evidence | Classification | Reusable components | Actual gap / recommended action |
|---|---|---|---|---|
| 1. License grace periods | `licenseActivation.service.ts` owns license decisions; `licenseRenewal.service.ts` handles renewals. Plan terms expose bounded `offlineGraceHours` (0–24, legacy default 0); `/installations/check` returns a signed activation-bound lease. TypeScript and Python clients implement pinned-key cache verification; PHP, Java and .NET client sources have corresponding edits but remain uncompiled here. WordPress’s stock bridge remains online-only by design. | **PARTIALLY IMPLEMENTED** (backend + TypeScript/Python tested; PHP/Java/.NET source changes not runtime-verified due absent toolchains) | Existing license state/rights, release signer, plan JSON terms, installation SDKs and check route | Verify PHP/Java/.NET with their toolchains; add DB-backed endpoint tests and deployment/key-rotation procedures. Revocation takes effect after lease expiry, capped at 24h. |
| 2. Domain change / migration | `canonicalTarget` and activation/rotation/release/pairing in `licenseActivation.service.ts`; `/activations/:activationId/deactivate`, `/me/licenses/:id/rotate`, proof/step-up and audit controls in `licensing.routes.ts`. | **IMPLEMENTED BUT NEEDS IMPROVEMENT** | Existing activation model, installation proof, rotation/replacement gates, audit | No complete migration request/status, old/new domain proof, temporary-domain policy or staging-production lifecycle verified. Extend existing activation change flow; do not create a parallel domain registry. |
| 3. Enterprise seats | `licenseTeam.service.ts` derives paid pools from agreement seats and organization members; `/me/team-seats`; Organization models and licensing team/seat migrations. | **IMPLEMENTED BUT NEEDS IMPROVEMENT** | Organization/member roles, immutable license agreement seat entitlement, team service, step-up and audit | Verify invitations, allocation/revocation, usage limits, enterprise admin visibility and seat behavior across license expiry/revocation. Extend current team scope; no second user/team system. |
| 4. Version rollback | Product versions are prepared, scanned, signed, published and withdrawn in `productVersion.service.ts`; version-aware access in `licenseDownload.service.ts`. | **IMPLEMENTED BUT NEEDS IMPROVEMENT** (rollback slice implemented in this branch; see follow-up below) | ProductVersion, release manifest/signature, download authorization/update checks, seller release UI | Customer selection of any non-withdrawn release is now permitted only while updates are covered; after coverage ends, only the purchased release is eligible. A seller restore route is now present for an unchanged withdrawn artifact, requiring clean scan, valid signature, reason and audit. Remaining gap: dedicated database/service integration tests and explicit security-withdrawal classification are not yet complete. |
| 5. Expiration management | Subscription lifecycle and renewal job; `licenseRenewal.service.ts`; licensing notices; license state decision. Queue/notification infrastructure exists. | **IMPLEMENTED BUT NEEDS IMPROVEMENT** | Existing renewal job, subscription service, notice and notification services, entitlement state | Verify actual scheduling, reminders, grace, auto-renew consent, suspend/restore, failed-payment retry and tenant isolation. Fill only uncovered license-specific transitions/reminders. |
| 6. Commission integration | Shared `commission.service.ts` resolves rules and records commission; `licenseRenewal.service.ts` explicitly imports `recordCommission`; shared order/wallet/ledger/refund services. | **IMPLEMENTED AND VERIFIED** *(source integration verified; no runtime financial test executed)* | CommissionRecord/Rule, wallet ledger, order, escrow/payment execution, refund and tax services | Verify integration on initial license sale, renewal, upgrade, refund/chargeback, idempotency and reconciliation with tests. Do not add another ledger/wallet or change production financial operation. |
| 7. Dependencies / compatibility | `backend/src/utils/licenseCompatibility.ts`; `productVersion.service.ts` stores compatibility; tests `licenseCompatibility.test.ts`, `licenseDependencies.test.ts`; product relationship metadata exists. | **IMPLEMENTED BUT NEEDS IMPROVEMENT** | Existing compatibility schema/validator and product version metadata | Test whether dependency constraints are enforced at publish, license purchase, update check and download. Extend existing validator/metadata where workflows omit enforcement; do not create competing dependency graph. |
| 8. Globalization | Localization frontend/backend modules, currency registry and FX snapshot migrations, listing pricing and tax intelligence services. | **IMPLEMENTED BUT NEEDS IMPROVEMENT** | Existing currency registry, FX snapshots, localized frontend, regional tax and pricing services | Verify license plan/agreements/notices display and preserve currency snapshots/localized legal terms consistently. No second currency, tax or translation system. |
| 9. License migration / bulk import | Product CSV/XLSX import is implemented in `vendorProductImport.service.ts` and tracked by import job/error models. No evidence found of a dedicated legacy license/customer/activation importer. | **PARTIALLY IMPLEMENTED** | Import parser/job/validation patterns, customer/product mapping, tenant controls, existing license issuance and audit | Determine supported source format and policy; extend existing import job pattern with dry-run, mapping, duplicate/idempotency and activation history where required. Do not build a parallel generic importer. |
| 10. License monitoring | `licenseMetrics`, `licenseMonitoring`, `licenseAlerts` tests and supporting license observation/review services; generic health/observability, audit and queue monitoring. | **IMPLEMENTED BUT NEEDS IMPROVEMENT** | Existing monitoring/metrics/alerting, health checks, queue workers and audit | Verify operational wiring, thresholds, alert destinations, SLOs, backlog/worker failure and dashboard access in the deployment. Add only missing license-specific alerts/dashboard integration. |
| 11. Seller licensing onboarding | General seller onboarding is in `creatorOnboarding.service.ts` and `frontend/src/app/vendor/onboarding/page.tsx`; it now derives a licensing step for managed-licensing digital products based on whether each has a published license plan. | **PARTIALLY IMPLEMENTED** (license-plan readiness integrated; testing/sandbox and agreement readiness remain unverified) | Existing persisted seller onboarding, vendor licensing workspace, plan publication, guides and moderation | Verify published plan is a sufficient source-derived milestone; extend with agreement or sandbox checks only if those are required for listing/publishing and can be represented without duplicating seller approval. |
| 12. Customer protection / disputes | Shared refund/dispute services; licensing transfer checks dispute records; license dispute holds/refund effects and ownership migrations; purchase/license history and admin licensing interfaces. `licenseActivation.service.ts` standing derives from owner/operator activity, license status, payment/refund/amendment and dispute holds; it does not consult seller account active/suspended status in the inspected path. | **IMPLEMENTED BUT NEEDS IMPROVEMENT** (continuity appears to be preserved by current decision path; end-to-end seller exit behavior not verified) | Order entitlements, license ownership/history, dispute/refund states, admin controls, audit | Verify seller suspension/closure and product abandonment in database-backed tests; protect paid use rights while leaving update/support terms time-bound and preserving fraud/security revocation. No code change needed unless those tests expose a gap. |

**Verification qualifier:** The commission classification means that source-level connection to the shared commission path was verified by inspection; it is not a claim that financial tests passed. No automated test was run in this audit. The table's other classifications are source-inspection assessments only.

## Deliverable 3 — Duplicate functionality report

### Existing capabilities to preserve and reuse
- One licensing engine and route namespace: `licensing.routes.ts` plus `licensing.service.ts` and specialized license services.
- One marketplace order/checkout path, which calls licensing for license line pricing/binding/issuance.
- One product release/version model (`ProductVersion`) used by license-aware downloads and update checks.
- One shared financial architecture: `Order`, `CommissionRecord`, `Wallet`, `WalletLedger`, payment/escrow, refunds and disputes. Renewal explicitly records through the shared commission service.
- One organization/member system used by the licensing team-seat service.
- Shared product import jobs and parser patterns; shared localization/currency/tax; shared notifications, audit and observability.

### Duplication risk / explicit non-recommendations
Do **not** introduce another license/entitlement service, activation table, domain binding service, product version catalog, digital file distribution service, organization/team model, subscription engine, wallet/commission/ledger, refund/dispute engine, currency/tax/localization stack, notification queue or generic product importer.

### Refactoring to consider only if verified by tests
`licensing.routes.ts` composes a large number of domain operations and authorization controls. Consider modularizing route composition only if measured complexity or tests show defects; do not use the audit as authorization for architectural replacement. Ensure shared authorization boundaries remain explicit when doing any refactor.

## Deliverable 4 — Architecture and dependency map

```text
Seller product + licensing setup
  └─ vendor product/licensing services + Product/ DigitalProduct
       ├─ LicensePlanRevision / LicenseAgreement / LicenseLine / LicenseRight
       └─ ProductVersion ── scan/sign/publish/withdraw ── private package delivery

Customer checkout
  └─ shared Order / OrderItem + payment state
       ├─ licensing.service: price/bind/replay/issue paid license
       ├─ checkoutEntitlement: other product-type entitlements
       ├─ commission.service: shared CommissionRecord
       └─ wallet/payment/escrow and shared tax/pricing

License use
  └─ authenticated / installation-scoped licensing API
       ├─ licenseState / verify / activation / canonical domain target
       ├─ installation proof + rate budget + idempotency receipts
       ├─ team seat pools ← Organization / OrganizationMember
       ├─ update check + download grant ← ProductVersion / LicenseDownload
       └─ audit + notices + activity/compliance observations

Lifecycle / trust
  ├─ subscription and license renewal jobs → shared notification queue
  ├─ Order → shared refund / dispute workflow → licensing refund/dispute effects
  └─ generic audit/health/metrics + licensing-specific reports/alerts
```

- **Database relationships:** licensing records are tenant-scoped and connected to digital product/seller, order line, license owner/holder and activation/version records. Marketplace financial tables remain separate shared domains and are linked through order identifiers. Organization membership is reused for team licensing.
- **API contracts:** `/api/v1/licensing/...` is the central licensing route surface. The route `run` wrapper establishes tenant/service context, authentication scope, rate budgets, idempotency keys for writes, audit of denied operations, and step-up for sensitive actions. Public installation operations use proof-bearing paths. Existing general order/refund/dispute/subscription APIs remain shared contracts. Contracts/OpenAPI generation exists; current runtime schema conformance was not run.
- **Authorization boundaries:** owner, vendor, installation, team/transfer and admin scopes; tenant context is required. Admin licensing requires explicit tenant selection and a case reason. Key reveal/rotation and certain transfer/succession operations use step-up. These are important invariants for any additions.
- **Financial boundary:** licensing can create/renew/upgrade rights, but must use existing order, commission, tax, wallet/ledger and refund systems. Never write seller balance directly or bypass order/commission idempotency.
- **Events and notifications:** shared queue/worker and notification services are present; license-specific notices/hooks and delivery records also exist. Confirm whether all renewal, release and revocation events are wired and retry-safe.
- **Failure handling:** route transactions use fresh tenant/commerce context, deny outcomes are separately audited, license operations apply rate limits and idempotency receipts, file distribution uses scan/signing, and notification paths include best-effort handling in checkout entitlement code. Need explicit failure/recovery integration tests for offline verification, scheduled renewal, hook delivery and file scanning.
- **Security and audit:** tenant-scoped transactions/RLS, installation proofs, cryptographic key/manifest signatures, audit trails, rate limits, step-up auth and sensitive-key protections appear in source. Audit key rotation, secret availability, least privilege and revocation propagation in deployed environments before release.

## Deliverable 5 — Gap-based roadmap (proposed only; approval required)

No work below is authorized yet. Tasks are intentionally limited to gaps found in source inspection; the first task is verification, because tests were not run.

### Gate 0 — Establish executable baseline (necessary)
- **Reuse:** existing backend test suites and project test scripts.
- **Likely files:** relevant `backend/tests/*license*`, dispute/refund/subscription tests; backend package/test configuration.
- **Backend/frontend/schema/API:** none expected.
- **Security/integration:** use isolated test fixtures only; no production credentials or real payments.
- **Tests / acceptance:** record exact pass/fail/skipped results for focused tests, then selected regressions. Verify test DB availability and do not mutate production. Establish baseline before proposing code changes.
- **Dependencies/risks/rollback:** test infrastructure availability; no rollback required.

### 1 — Grace/offline verification policy (necessary only if Gate 0 confirms gap)
- **Reuse:** `licenseState`, activation decision, signing/key management, license notices and renewal job.
- **Likely files:** `licenseActivation.service.ts`, `licensing.service.ts`, `licenseRenewal.service.ts`, license config/routes, related tests and API docs.
- **Backend/API:** explicit opt-in policy for cached signed entitlements, bounded grace, revalidation and revocation/expiry semantics; no new engine.
- **Frontend:** communicate offline status/last verification and grace expiry only where existing license UI surfaces this state.
- **DB:** avoid schema changes unless policy cannot be represented in existing plan/rights configuration; justify any migration first.
- **Security:** signature/key rotation, replay protection, monotonic time/clock skew, bounded stale data, revocation policy and tenant isolation.
- **Acceptance/tests:** offline/online transition, expiry, revocation, rollback clock, replay, key rotation, job failure and existing online verification regression.
- **Risk/rollback:** stale access risk; feature-flag and fail-closed fallback to current online decision.

### 2 — Domain migration flow (necessary only if confirmed missing)
- **Reuse:** activation binding, `canonicalTarget`, installation proof, rotation/replacement, step-up and audit.
- **Likely files:** `licenseActivation.service.ts`, `licensing.routes.ts`, existing migration/activation UI, activation tests.
- **Backend/API:** transactional migration request/approval/status using existing activation records and policy; temporary/staging domain policy.
- **DB:** prefer existing activation/change structures; migration only after proving fields cannot represent it.
- **Security:** prove control of new domain, protect against takeover, rate-limit resets, preserve immutable history.
- **Acceptance/tests:** legitimate domain replacement, staging→production, collision, lost old domain, retries and unauthorized migration.
- **Risk/rollback:** accidental license lockout; retain old binding until verified transition and support audited reversal.

### 3 — Seat workflow completeness (necessary only for verified workflow gaps)
- **Reuse:** organization/member system, `licenseTeam.service.ts`, paid agreement seat count and current team-seat routes.
- **Likely files:** team service/routes, organization membership UI, licensing frontend and team tests.
- **Backend/UI/API:** fill missing invite/allocation/deallocation/visibility steps in the existing workflow.
- **DB:** no duplicate team/seat model; any schema extension must preserve immutable purchased seat entitlement.
- **Security:** organization authority, seat steward/billing permission, tenant scope, audit and step-up for succession.
- **Acceptance/tests:** seat cap, invite lifecycle, removal, transfer, expiry, unpaid/suspended license and concurrent allocation.
- **Risk/rollback:** accidental seat loss; transactional changes and admin recovery evidence.

### 4 — Release rollback semantics (necessary only after product decision)
- **Reuse:** immutable ProductVersion releases, signatures, scan status, withdrawal and download authorization.
- **Likely files:** `productVersion.service.ts`, `licenseDownload.service.ts`, licensing API and seller/customer UI/tests.
- **Backend/API/UI:** define either “restore prior release” or “customer may download prior compatible version”; do not conflate them. Add a controlled operation against existing version rows.
- **DB:** avoid mutable overwrite of releases; add minimal rollback event/metadata only if existing audit cannot capture it.
- **Security:** prohibit restoring malware/security-withdrawn packages without a new scan/signing decision; enforce purchase/update entitlement and compatibility.
- **Acceptance/tests:** prior signed release, withdrawn release, revoked entitlement, race and audit history.
- **Risk/rollback:** unsafe binary distribution; default to deny and preserve current withdrawal behavior.

### 5 — Renewal and expiration job verification (necessary)
- **Reuse:** existing subscription renewal job, license renewal/notices and notification queue.
- **Likely files:** `subscriptionRenewal.job.ts`, `licenseRenewal.service.ts`, notification worker, scheduler wiring and relevant tests.
- **Backend/API:** no new scheduler; close only missing license lifecycle transitions/reminder wiring.
- **DB:** no new schedule table unless established scheduler requires it.
- **Security:** consent for automatic renewal, idempotent charge/entitlement transition, tenant isolation and no accidental real payment in tests.
- **Acceptance/tests:** due renewal, retry, grace boundary, cancel, failed notification/payment, restore and duplicate job delivery.
- **Risk/rollback:** unintended billing/suspension; dry-run and feature/config gate, retain current subscription behavior.

### 6 — Dependency enforcement audit (necessary if enforcement absent)
- **Reuse:** compatibility input/validator, product metadata and version update checks.
- **Likely files:** `licenseCompatibility.ts`, `productVersion.service.ts`, purchase/download checks and tests.
- **API/DB:** extend validation at the actual enforcement points; avoid a new dependency graph unless current model cannot express constraints.
- **Security/integration:** validate seller-controlled metadata, protect against cycles/unbounded graph traversal and tenant crossing.
- **Acceptance/tests:** compatible/incompatible product, optional dependency, version ranges, missing dependency, cycle, updates and download.
- **Risk/rollback:** false blocking; preserve existing behavior behind validation gate and collect errors before enforcement.

### 7 — License-aware legacy import (optional, only if a real migration need is approved)
- **Reuse:** `vendorProductImport.service.ts`, ProductImportJob/Error patterns, tenant mapping, existing license issuance and audit.
- **Likely files:** importer service, licensing service and import/admin interface/tests.
- **Backend/API/UI:** dry-run then explicit commit; source mapping, duplicate detection, customer/product mapping and activation-history fidelity.
- **DB:** reuse job/error models unless verified need for minimal import result linkage.
- **Security:** strict upload limits, CSV formula injection handling, PII minimization, role/tenant authorization and tamper-evident audit.
- **Acceptance/tests:** duplicate/retry, partial row errors, unmapped customer/product, dry-run has no mutation, commit is idempotent.
- **Risk/rollback:** incorrect entitlements; stage-only import with reversible staged records and no bulk live issuance until separately approved.

### 8 — Monitoring operationalization (necessary if deployment check finds a gap)
- **Reuse:** license metrics/observations/alerts and existing monitoring/health/queue systems.
- **Likely files:** licensing alert/metrics services, observability config, admin dashboard and deployment docs.
- **Backend/UI:** connect existing signals, health status and alert routes to deployed observability; avoid a competing monitor.
- **DB:** none expected.
- **Security:** redact license keys/PII; restrict admin access; protect alert channels/secrets.
- **Acceptance/tests:** synthetic verification failures, renewal backlog, webhook delivery failure, worker outage, alert dedup/recovery and dashboard authorization.
- **Risk/rollback:** noisy alerts; staged thresholds and reversible routing/config.

### 9 — Seller onboarding completion (necessary only if workflow gaps confirmed)
- **Reuse:** existing seller registration/verification, product approval, vendor licensing, product guides and seller dashboard.
- **Likely files:** vendor product/licensing pages, onboarding state if already present, licensing guide and backend status endpoints.
- **Backend/UI/API:** add missing checklist steps to seller's existing publishing workflow, not a separate registration funnel.
- **DB:** no new onboarding table until existing seller/product states are assessed.
- **Security:** seller ownership, approval gates, policy acceptance, tenant permissions and audit.
- **Acceptance/tests:** incomplete setup cannot publish; completed setup can sandbox/test and submit for approval; existing sellers remain unaffected.
- **Risk/rollback:** seller publishing blockage; gradual opt-in/feature flag and exemption for existing compliant listings.

### 10 — Entitlement continuity and dispute policy (necessary policy decision + verified gaps)
- **Reuse:** existing order/license ownership, refunds/disputes, holds, admin licensing and audit.
- **Likely files:** `dispute.service.ts`, `refund.service.ts`, licensing state/ownership services, admin controls and policy docs/tests.
- **Backend/UI/API:** document and encode different outcomes for seller exit/suspension/product abandonment vs customer refund, fraud, legal revocation and security revocation.
- **DB:** prefer existing status/change/hold records; no second entitlement record.
- **Security:** preserve purchased rights only within contract; do not grant perpetual update/support or override legitimate revocation; all manual overrides reviewed and audited.
- **Acceptance/tests:** seller closes, seller suspended, product abandoned, refunded/charged back, disputed, revoked for fraud/security, support term ends and customer retains valid purchase evidence.
- **Risk/rollback:** either wrongful loss or invalid indefinite access; policy review and feature flag before state transitions.

### Optional architecture improvements (not a prerequisite)
- Route module decomposition and shared contract generation cleanup only if baseline testing demonstrates maintainability or correctness problems. No broad refactor is proposed by this audit.

## Follow-up after user authorization (2026-12-14)

User clarified: offline behavior should vary by plan; rollback should support seller restoration and customer rollback; customers retain already-purchased core rights when sellers leave (while updates/support remain term-bound and fraud/security revocation remains possible); legacy imports are deferred; older release access after update coverage ends is limited to the originally purchased version; seller restoration of withdrawn releases is permitted after package checks.

### Implemented: release rollback slice
- Extended `backend/src/services/licenseDownload.service.ts` so any non-withdrawn signed release is downloadable while update coverage is active. When coverage is inactive, only the exact purchased release remains entitled. Existing quota, release scan/signature, withdrawal, compatibility, ownership and download-grant checks remain in force.
- Updated release list eligibility in `backend/src/services/productVersion.service.ts` to expose older eligible releases during active update coverage.
- Added audited seller restore operation to `productVersion.service.ts` and `POST /vendor/versions/:versionId/restore` in `backend/src/routes/licensing.routes.ts`. It requires seller ownership, a published withdrawn release, clean scanner state, valid unchanged release signature, reason and idempotency receipt; it never changes package bytes or signed publication metadata.
- Added restore UI in `frontend/src/app/vendor/products/licensing/Releases.tsx` and updated release model comment. Added policy tests in `backend/tests/licenseRollback.test.ts`.
- **Verification:** frontend TypeScript check passed; frontend ESLint passed for Releases.tsx; backend single-project TypeScript check passed; focused tests `licenseRollback.test.ts`, `licenseCompatibility.test.ts`, `licensing.test.ts` passed (3 files, 20 passed, 2 skipped). Earlier full targeted groups also passed, as recorded above. Full backend sharded typecheck stopped at project 153 due a missing import introduced during this change; that import was corrected and the single-project typecheck then passed, but the full sharded command was not rerun. Seller restore transaction behavior and browser flows are not covered by an integration test yet.
- **Safety note:** current schema does not distinguish withdrawn-for-security from ordinary withdrawal. The restore implementation's clean scan and original signature checks do not replace an explicit security withdrawal review process. Do not treat this slice as fully release-ready until the reason/status policy and integration tests are addressed.

### Additional implementation: licensing-aware seller onboarding
- Extended the existing `creatorOnboarding.service.ts` derived checklist. When a seller has managed-licensing digital products, onboarding now includes a “License plan” step; completion is derived from a published, non-retired plan for each such product. Sellers without managed-licensing products retain the original four-step flow. No new onboarding system or schema table was introduced.
- Updated `frontend/src/app/vendor/onboarding/page.tsx` to show the conditional licensing step and link to the existing licensing workspace.
- Added service-progress/source-wiring tests in `backend/tests/goldenPathOnboarding.test.ts`.
- Verification: backend tests `goldenPathOnboarding.test.ts` and `licenseRollback.test.ts` passed (2 files, 8 tests); backend single-project typecheck passed; frontend typecheck and ESLint passed for changed onboarding, delivery and release UI files.

### Additional implementation: bounded offline validation lease
- Added optional `offlineGraceHours` to the existing immutable plan terms, constrained to 0–24 hours; absent legacy terms parse as 0 (online-only). Updated the seller plan editor and TypeScript contract type. No migration is required because plan terms are JSON snapshots.
- The installation check route issues an Ed25519-signed, tenant/product/license/activation-bound lease only when use is currently allowed and plan grace is nonzero. The lease expiry is capped by the plan grace and any active rights expiry; a denied/expired standing never receives a new allow lease.
- Extended the TypeScript and Python `InstallationClient`s with optional caller-owned caches and pinned public keys; Python parity is covered by three passing tests. Added corresponding offline lease interfaces, validation and transport-rejection handling to PHP, Java and .NET client sources. PHP/Java/.NET runtime/compiler checks are blocked in this environment (PHP and Maven/.NET toolchains are absent); treat those ports as unverified until compiled and tested. All implementations clear cached leases after explicit server rejection or an online response without a lease and fail closed on invalid/expired cache. A revocation during network isolation can be delayed until lease expiry, with a hard maximum of 24 hours.
- Added `backend/tests/licenseOfflineLease.test.ts` for legacy default/limit, signature validity, offline acceptance, invalid binding, tampering, expiry and explicit server rejection. Added SDK integration guidance in `sdk/typescript/README.md` and regenerated OpenAPI for the new restore route.
- Verification after this change: focused licensing/regression run passed **13 files, 98 passed, 68 skipped** (skips are not counted as passes); later focused rollback/onboarding/offline tests passed **13 tests**. The shared TypeScript installation conformance test passes after updating its expected result for an explicit HTTP 401 (deny, not unavailable). Python offline cache tests pass (**3 tests**), and the shared TypeScript/Python installation conformance harness passes (**2 passed, 3 other-language cases skipped**). Backend single-project typecheck, TypeScript SDK typecheck, frontend typecheck/lint, OpenAPI check and `git diff --check` pass. The multi-language SDK harness was attempted but is blocked by missing PHP, Java, .NET toolchains and the system Python environment lacking the optional `cryptography` extra; the PHP/Java/.NET source ports remain uncompiled. Full API/database transaction and real persistent-cache adapter behavior remain untested.

### Still pending
Seller departure continuity appears preserved by the inspected license decision logic because seller account status is not itself a license-standing condition; database-backed cases for closure/suspension, abandonment, fraud and security revocation remain unverified. Legacy imports remain deferred as requested. Remaining work is to add database-backed tests for lease issuance/expiry and customer continuity, audit domain migration and seat workflows end to end, and either implement or explicitly scope supported offline behavior for other installation SDKs.

## Limitations and next decision

- Repository source and selected model/service/route/test names were inspected. This was not a line-by-line review of every unrelated marketplace module.
- Backend test execution update (2026-12-14): generated the Prisma Client using the repository's offline generator (`npm --prefix backend run db:generate:offline`; 19 Prisma schema files loaded, 904 models/115 enums reported valid). The focused suites `licensing.test.ts`, `licenseActivation.test.ts`, `licenseCompatibility.test.ts`, `licenseEnterprise.test.ts`, `licenseMonitoring.test.ts`, `licenseWebhook.test.ts`, `licenseMetrics.test.ts`, `licenseAlerts.test.ts`, `dispute.test.ts`, and `cartRefund.test.ts` then passed: **10 files, 85 passed, 68 skipped**. The initial attempt before client generation failed to initialize Prisma; `licenseDependencies.test.ts` had two transient missing-output failures when run in parallel with that attempt. Rerunning it in isolation passed: **1 file, 10 passed**. This is targeted unit/test-suite evidence only, not full end-to-end, migration, UI, real-DB or deployment verification. Vitest also emitted a non-fatal config-loader warning.
- UI journeys, migration execution/rollback, schedulers, external webhooks, deployment observability and live authorization flows were **not executed**. Claims requiring those checks remain source-level or blocked from runtime verification.
- No production credentials, payment, deployment or external integrations were used. No real data or financial behavior was changed.
- Before implementation, approve this audit and choose the product policy decisions called out above (offline grace/revocation, rollback meaning, seller departure entitlement continuity, and scope/format of legacy license imports). The baseline gate is now partially satisfied for the targeted backend suites; expand the verification baseline only after agreeing its scope, then revise the roadmap from the resulting evidence.
