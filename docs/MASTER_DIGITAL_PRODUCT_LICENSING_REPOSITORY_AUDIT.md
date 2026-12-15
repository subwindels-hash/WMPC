# Windels Marketplace Community — Master Digital Product Licensing Repository Audit

**Audit date:** 2026-12-14 (UTC)
**Repository:** `subwindels-hash/WMPC`; current working branch `arena/cdcee904-wmpc`
**Scope:** The frozen Master Digital Product Licensing Architecture & Implementation Project supplied by the user. This is the mandatory requirement-by-requirement repository map.
**Audit outcome:** The repository contains a substantial centralized managed-licensing platform integrated with marketplace commerce, product releases, support, and seller/customer interfaces. It is not yet evidenced as production-ready or as meeting the scale, recovery, financial reconciliation, security-assessment, and full end-to-end criteria in the brief. Existing systems should be extended, not duplicated. No new feature code, schema, migrations, deployment, or production operation is authorized by this audit document. Earlier uncommitted implementation work remains untouched and is not represented as approved by this document.

## 1. Classification method

- **Already Implemented** — complete, secure, integrated, and evidenced by relevant executed tests. Repository source presence alone is insufficient.
- **Needs Extension** — an existing system or meaningful source/test foundation exists, but at least one requested behavior, operational proof, security evidence, or scale/acceptance requirement remains open.
- **Missing** — no adequate implementation was identified in the inspected repository paths.
- **Requires Replacement** — an identified implementation path conflicts with a required security/property and cannot meet it through a bounded extension. Replacement must still preserve contracts and historical records.

`Needs Extension` and `Missing` are not assertions that no code exists anywhere: they mean the requirement is not established at the acceptance level asked. This audit uses path-level evidence, existing tests and documented prior source review; it does not claim a complete runtime, database, deployment, load, browser or independent security assessment.

## 2. Executive classification

| Infrastructure division | Classification | Evidence summary |
|---|---|---|
| Digital Product Marketplace Infrastructure | **Needs Extension** | Marketplace `Order`, `OrderItem`, refunds/disputes, commissions, digital products and seller/customer workflows exist. Abandonment continuity, succession, complete end-of-life policy, and post-issuance legacy file access controls are not proven end to end. |
| Centralized Software Licensing Infrastructure | **Needs Extension** | A Windels-operated central licensing service, plans/rights/agreements, activation, renewal, transfer, support and admin routes exist. Policy automation, migration portability, scale, recovery and transfer/inheritance controls need acceptance evidence and targeted extensions. |
| Digital Product Distribution and Update Infrastructure | **Needs Extension** | Signed release manifests, scan/publish checks, private managed-licensing storage, download grants and update eligibility exist. End-to-end release and direct-storage authorization, QA sandboxing, SBOM/provenance and legacy digital-product URL behavior remain incomplete. |
| Customer Support and Entitlement Infrastructure | **Needs Extension** | License support, tickets, evidence attachments, renewals and order/refund entitlement integration exist. Full lifecycle journey, expiration forecasting, policy-specific support entitlements and dispute evidence acceptance remain unverified. |

**No requirement below is classified `Already Implemented` at full acceptance level** because the brief requires functional, secure, tested, operational evidence, and the audit did not execute the full DB-backed and deployment acceptance suite. Some individual components have focused passing test evidence as recorded below and in the linked reports; that does not make the broader requirement complete.

## 3. Requirement-by-requirement audit

### A. Windels ownership, resilience and future architecture

| Requirement | Classification | Repository evidence and gap |
|---|---|---|
| Windels controls license generation, verification, databases, APIs, keys, policies and history; seller cannot control platform infrastructure | **Needs Extension** | Central services `backend/src/services/licensing.service.ts`, `licenseActivation.service.ts`, `licensePlan.service.ts`; route/API ownership in `backend/src/routes/licensing.routes.ts`; shared Prisma models in `backend/prisma/domains/04_nigerian_services_store_builder_creator.prisma`. Seller and admin routes are distinct. Need deployed key custody, privilege review, cross-tenant tests and operation ownership evidence before claiming the full control plane is Windels-controlled. |
| Multi-region recovery from infrastructure failure, corruption, admin mistakes and security incidents; tested backups and defined RPO/RTO | **Needs Extension** | `backend/src/services/backupRecovery.service.ts`, backup routes, DR configuration and backup recovery tests/docs exist. `/records/:id/test-restore` is only a metadata preflight, not a byte restore. No executed multi-region restore drill, RPO/RTO result, corruption recovery or admin-error recovery evidence was established. |
| Future-ready AI/API-subscription/cloud/mobile/enterprise/developer-marketplace/white-label licensing | **Needs Extension** | Existing plan/rights model, `LicensePlanRevision`, agreements, API routes and organization/team services provide extension points. No validated capability matrix for all named modalities or integration/contract tests for them was found. Do not create parallel license engines. |
| High-volume operation for millions of licenses, thousands of sellers and international customers | **Missing (acceptance evidence)** | Prisma models and indexes plus monitoring/reporting code exist, but no executed load, capacity, hot-key/tenant skew, regional latency, failover or cost-at-scale results were identified. No quantitative SLO/throughput targets are recorded in this request's repository evidence. |

### B. License lifecycle

| Requirement | Classification | Repository evidence and gap |
|---|---|---|
| License portability across domains, hosts, servers and environments while preserving purchase/history | **Needs Extension** | `licenseActivation.service.ts` canonicalizes target hosts and implements activation/reset/rotation/pair operations; `LicenseActivation`, `LicenseChange`, activity/history models and `/me/licenses/:id/activations` routes exist. No complete buyer-controlled old/new domain migration workflow across development/production, with concurrency and history preservation, was verified. |
| Business ownership transfer and inheritance while preserving rights/history | **Needs Extension** | `licenseTransfer.service.ts`, ownership/transfer migrations and customer/admin licensing routes exist. General controlled inheritance and legal business ownership succession authorization, evidence and acceptance cases were not established. |
| Configurable policy automation for activations, seller permissions, renewals, refunds, support, transfers, suspension/reinstatement | **Needs Extension** | Plan revision/rights and services `licensePlan.service.ts`, `licenseRenewal.service.ts`, `licenseSupport.service.ts`, `licenseTransfer.service.ts`, plus refund/dispute integration and admin action routes exist. Need policy completeness/versioning, cross-policy precedence, and table-driven lifecycle tests for all requested conditions. |
| Expiration forecasting and advance notices/dashboards for customers and sellers | **Needs Extension** | `licenseNotice.service.ts`, `LicenseNotice`, renewal and notification queue/job services exist; customer, seller and admin UI surfaces are present. Delivery schedule, horizon guarantees, failure/retry behavior and dashboards were not executed/verified end to end. |

### C. Product and seller management

| Requirement | Classification | Repository evidence and gap |
|---|---|---|
| Product abandonment detection, notices, preserved entitlement/version, documented continuity | **Needs Extension** | Seller lifecycle, product states, license history/release services and notification foundations exist. No complete inactive-product detection and customer continuity workflow was found. Approved existing policy: purchased version access survives seller exit; support/newer updates stay purchase-term-bound; lawful/security/fraud revocation remains applicable. Seller-exit DB scenario in `backend/tests/licenseActivation.test.ts` is gated and has not been run against disposable PostgreSQL/Redis. |
| End-of-life dates, final release, notices, download policy and migration guidance | **Needs Extension** | `ProductVersion` status/channel, withdrawal and release workflows plus licensing notices exist. No full end-of-life lifecycle model/workflow including date, last release, customer notifications and migration recommendations was demonstrated. |
| Product ownership succession after sale/reorganization/closure | **Needs Extension** | License and seller ownership/transfer foundations exist, but seller business transfer is not the same as customer license transfer. No authenticated evidence-based administrator succession workflow with authorization/contract checks and audited history was established. |
| Seller reputation scoring based on maintenance/support/activation/complaints/updates/disputes | **Needs Extension** | Seller reputation/trust and analytics services exist elsewhere in the repository, and license activity/reporting data exists. No validated licensing-specific metric definition, source reconciliation, manipulation controls or seller-facing explanation was found. |

### D. Protection and verification

| Requirement | Classification | Repository evidence and gap |
|---|---|---|
| Optional DRM: signed releases, integrity, secure authorization, license-bound updates, authenticity and controlled redistribution | **Needs Extension** | `productVersion.service.ts`, `licenseDownload.service.ts`, `licensing.routes.ts`, signed manifests, hashes, scan state and download grants are present. DRM limits are understood: source presence does not prevent copying. Direct URL ACL/revocation and all release delivery paths need tests; scanner isolation and artifact provenance remain open. |
| Public license verification without exposing customer data or full keys | **Needs Extension** | Owner verification API and license UI already existed. A new public verifier now uses HMAC digest lookup, per-IP Redis rate limiting, constant-shape invalid responses, no-store headers, and a strict response omitting owner, key, activation targets, rights details and purchase history; UI is at `frontend/src/app/license/verify/page.tsx`, API at `POST /api/v1/licensing/public/verify`. Fifteen mocked/OpenAPI contract tests pass. A DB-gated HTTP test now covers a valid managed key and minimal invalid response but was skipped because PostgreSQL/Redis are unavailable. The platform database/RLS/API integration, proxy/IP rate-limit behavior and browser flow remain unverified, so the requirement remains `Needs Extension`. |
| Legacy digital download authorization, post-issuance revocation and download limits | **Requires Replacement for new digital artifact delivery; legacy behavior grandfathered by user decision** | `digitalProduct.service.ts::resolveDownload` checks access/revocation/expiry/download cap, then returns durable `file_url`. `backend/src/index.ts` serves `/uploads/:filename` without entitlement auth (local static or S3 proxy). Thus disclosed public links outlive revocation and bypass subsequent caps. User approved future-only change: old links remain valid; implement private entitlement-bound delivery for future files, do not bulk-migrate historical files. New private upload/content endpoints were added in existing uncommitted work, but normal URL-based creation still permits public URLs and DB-backed end-to-end tests are absent. See sections 6–7. |

### E. Financial and operational management

| Requirement | Classification | Repository evidence and gap |
|---|---|---|
| Licensing revenue, renewals/upgrades, commission, refund adjustments, subscription reconciliation and tax reporting | **Needs Extension** | Existing order, wallet/commission, refund, subscription and tax services are reused; `licenseRenewal.service.ts` integrates commission/tax hooks. No complete licensing-specific reconciliation report proven against authoritative transactions and tax records. No real financial operations were run in this audit. |
| Automated reconciliation of orders, licenses, refunds, renewal and seller revenue | **Needs Extension** | `licenseReport.service.ts`, `licenseCompliance.service.ts`, analytics and order/refund models exist. No scheduled discrepancy detector with authoritative join/reconciliation fixtures, durable case workflow and verified alert handling was established. |
| API usage monitoring and commercial billing policies | **Needs Extension** | Developer API keys, scopes, rate limits, usage/analytics and account controls exist (`developerPlatform.service.ts`, `developerApiAuth.middleware.ts`, `giftCardPublicApi.service.ts`, `DeveloperAccount`/`ApiKey`). Licensing verification cost attribution and commercial usage billing are not established. |
| Cost/capacity monitoring for verification, storage, API traffic, bandwidth, jobs, utilization and projections | **Needs Extension** | Generic analytics/observability, license monitoring/metrics/alerts and usage services exist. No measured per-tenant licensing unit cost, capacity forecasts or production dashboards tied to objectives were verified. |

### F. Compliance, evidence and security

| Requirement | Classification | Repository evidence and gap |
|---|---|---|
| Automated checks for seller access, ownership, tenant isolation, audit records, entitlements, admin changes and API weaknesses | **Needs Extension** | RBAC, tenant context/RLS, audit services, license compliance/reporting and a wide test inventory exist. No scheduled full compliance auditor with coverage for each listed invariant and verified remediation workflow was identified. Existing tests do not replace production configuration review. |
| Reliable dispute evidence for purchases, terms, activation, seller decisions, refunds and admin intervention | **Needs Extension** | Orders, accepted agreement/terms, license activity/change, support, refund/dispute and audit models/services exist. End-to-end evidence completeness, tamper/retention guarantees, export and legal hold behavior were not proven. |
| Periodic independent assessment of APIs, auth, tenant isolation, activations, distribution and admin controls | **Missing** | Repository contains security tests, audit docs and dependency review, but no independent assessor report/cadence or external security sign-off was found. |
| Secret handling, signing-key rotation and operational custody | **Needs Extension** | Existing secret/key management and signing services exist. No external KMS/HSM custody proof, rotation drill, incident compromise simulation or independent key-management assessment was performed in this audit. |

### G. Engineering controls

| Engineering control | Classification | Repository evidence and gap |
|---|---|---|
| Feature dependency mapping | **Needs Extension** | `docs/WMPC_ADVANCED_CAPABILITIES_IMPLEMENTATION_ROADMAP.md` and architecture/database/security blueprints map dependencies; the frozen master project needs these entries reconciled with this audit and acceptance status. |
| Backward compatibility | **Needs Extension** | Compatibility/conformance suites and immutable purchase/plan snapshots exist. Complete regression evidence across old marketplace products, API versions, all SDKs and historical data was not run. |
| Safe migration with rollback/data-loss prevention | **Needs Extension** | Prisma migration history and migration-specific tests exist. New private delivery uses existing storage helpers and no migration; complete migration-chain/rollback rehearsal and backup restoration were not performed. Avoid speculative migrations. |
| Automated regression testing | **Needs Extension** | Extensive test suites exist. Current verification is targeted; DB-dependent suites are skipped without disposable services. No full CI acceptance run covering the complete requested journey was evidenced. |
| Production readiness review | **Missing** | Explicit project status remains `NOT_PRODUCTION_CERTIFIED`. No complete readiness dossier, RPO/RTO drill, production observability review or release approval exists in this work. |
| Independent security review | **Missing** | No independent review report identified. |
| Post-deployment monitoring and incident detection | **Needs Extension** | Monitoring/health/alert and incident service foundations exist. No deployed alert-delivery/incident tabletop or operational ownership evidence was established. |
| Technical/API version documentation | **Needs Extension** | OpenAPI and versioned routes/SDK contracts exist. Documentation freshness, compatibility policy and all four lifecycle/support contract paths need conformance checks. |
| Measurable performance targets | **Missing** | No accepted latency, throughput, availability, recovery, storage, API usage or cost targets were found in the supplied scope evidence. |
| Known limitations and progress register | **Needs Extension** | Audit/blueprint/roadmap/security acceptance docs exist; this file adds the master requirement classification. Statuses must be updated only with executed evidence. |
| Keep existing marketplace functionality operational | **Needs Extension** | Existing system integration and many regression suites exist. No full marketplace regression or production-like lifecycle test was run as part of this audit. |

### H. Non-negotiable acceptance controls

| Non-negotiable | Classification | Evidence and remaining proof |
|---|---|---|
| Windels retains licensing infrastructure control | **Needs Extension** | Central Windels services and APIs exist; verify role, key and infrastructure custody in deployment. |
| Sellers cannot access another seller's licensing data | **Needs Extension** | Authenticated vendor-scoped routes, tenant/RLS foundations and tests exist. Need DB-backed cross-tenant negatives for every vendor route and attachment/download path. |
| Legitimate customer entitlements persist | **Needs Extension** | Order/rights snapshots, release history and policy logic exist. Seller-exit test is DB-gated; cover close/suspension/abandonment/refund/dispute/security revocation separately. |
| Existing purchases traceable | **Needs Extension** | Orders, licenses, agreements, `LicenseChange`, activities and audit records exist. Legacy data migration/import was explicitly deferred in prior decisions; historical traceability coverage needs inventory. |
| Sensitive operations auditable | **Needs Extension** | Audit/log services and licensing activity/change records exist; verify all sensitive paths and failure modes through route-to-DB tests. |
| Financial operations reconcile to marketplace transactions | **Needs Extension** | Shared marketplace order/commission/wallet/refund systems are used. Reconciliation evidence is missing. |
| Disaster recovery tested | **Missing** | No actual restore drill or regional recovery evidence. |
| Licensing APIs documented and versioned | **Needs Extension** | OpenAPI/route versioning and SDK docs exist; full API compatibility/conformance check is not complete. |
| Security controls independently tested | **Missing** | Internal tests exist; independent assessment is absent. |
| Integrate rather than duplicate | **Already Implemented (architecture constraint/source design)** | Existing licensing uses shared order, commission, refund, notification, support and product/release services; the repository has no second licensing ledger introduced by this project. This is a source-level architecture finding, not runtime acceptance. |
| Entitlement/purchase/financial/license histories stay consistent | **Needs Extension** | Shared transaction and audit models exist, but complete reconciliation and failure-injection scenarios are unverified. |
| Long-term maintainability/international expansion/high volume | **Needs Extension** | Shared localization/currency, tenant and domain models exist; performance, regional failover and operational support evidence are missing. |

## 4. Repository evidence map — where requirements live

### Backend routes/services

- Central managed licensing: `backend/src/routes/licensing.routes.ts`; `backend/src/services/licensing.service.ts`, `licenseActivation.service.ts`, `publicLicenseVerification.service.ts`, `licensePlan.service.ts`, `licenseAgreement.service.ts`, `licenseMandate.service.ts`, `licenseCompliance.service.ts`. Public verifier UI: `frontend/src/app/license/verify/page.tsx`.
- Releases/distribution: `backend/src/services/productVersion.service.ts`, `licenseDownload.service.ts`; upload/private storage in `backend/src/middleware/upload.middleware.ts`; route wiring in `licensing.routes.ts`.
- Renewal/support/transfer: `licenseRenewal.service.ts`, `licenseNotice.service.ts`, `licenseSupport.service.ts`, `licenseTransfer.service.ts`, `licenseTeam.service.ts`.
- Commerce/financials/disputes: `order.service.ts`, `checkoutEntitlement.service.ts`, `refund.service.ts`, `dispute.service.ts`, `commission.service.ts`, `wallet.service.ts`, `subscriptionCommerce.service.ts`.
- Seller/buyer delivery: legacy digital product service `backend/src/services/digitalProduct.service.ts`; customer endpoints in `backend/src/routes/creator.routes.ts`, `backend/src/controllers/creator.controller.ts`; general upload serving `backend/src/index.ts` and upload middleware.
- API platform: `developerPlatform.service.ts`, `giftCardPublicApi.service.ts`, `developerApiAuth.middleware.ts`, developer routes/controllers.
- Backup/security/audit: `backupRecovery.service.ts`, backup routes, `auditLog.service.ts`, RBAC/tenant middleware and health/observability modules.

### Data model

Prisma schemas are split across `backend/prisma/domains/*.prisma`. Relevant models include `DigitalProduct`, `DigitalAccess`, `LicenseKey`, `LicensePlanRevision`, `LicenseLine`, `LicenseRight`, `LicenseChange`, `LicenseActivation`, `LicenseRequest`, `ProductVersion`, `LicenseNotice`, `LicenseAgreement`, webhook/delivery records, `Order`, `OrderItem`, `Refund`, `Dispute`, `CommissionRecord`, `WalletLedger`, `EscrowLedger`, `DeveloperAccount`, `ApiKey`, `SupportTicket` and attachment records. This is an inventory, not proof of all foreign-key/RLS/retention guarantees.

### Frontend surfaces

Customer library and license workspace: `frontend/src/app/library/` and `frontend/src/app/library/licenses/`. Seller release/plan/onboarding: `frontend/src/app/vendor/products/licensing/`, `frontend/src/app/vendor/onboarding/`, creator dashboard/library surfaces. Developer API: `frontend/src/app/developer/licensing/`. Administrator surfaces: `frontend/src/app/dashboard/admin/licensing/`. Screens are not counted as workflow completion absent backend and browser verification.

### Test evidence inventory

Relevant test files include `backend/tests/licenseActivation.test.ts`, `licenseRollback.test.ts`, `licenseOfflineLease.test.ts`, `licenseCompatibility.test.ts`, `licenseConformance.test.ts`, `licenseEnterprise.test.ts`, `licenseMonitoring.test.ts`, `licenseMetrics.test.ts`, `licenseAlerts.test.ts`, `licenseWebhook.test.ts`, `licensing.test.ts`, refund/dispute/tenant/RLS suites, `backupRecoveryAuthorization.test.ts`, `localUploadMalwareGate.test.ts`, and `session19Expanded.test.ts`. The current work has executed focused tests; database-dependent cases remain skipped without the disposable PostgreSQL/Redis harness. See the implementation roadmap for the specific recent counts and commands. A passing unit/helper test does not establish DB transaction, RLS, HTTP, browser, regional failover or deployment behavior.

## 5. Integrations and security obligations

- Continue to use authoritative marketplace orders, refunds/disputes, commission and wallet records; do not introduce another ledger, payment path, entitlement engine or product version catalog.
- Preserve historical purchases and terms. New rights policies may only change through existing explicit, audited transitions; do not infer license rights from seller availability.
- Seller exit does not transfer IP or redistribution rights. Escrow possession only supports approved continuity. Complaint/disclosure workflows remain deferred pending formal policy.
- QA runners, if later authorized, must be ephemeral/isolated, secretless, and outbound-deny by default; no submitted package receives host mounts or unrestricted credentials.
- Partner access begins read-only, explicitly scoped, conservative-rate and tenant-owned. Current developer gift-card scopes include write/redeem/refund scopes; that service cannot be assumed to meet read-only licensing partner policy without a distinct reviewed scope/authorization map.
- Webhook signing-secret encryption was added to existing create/rotation paths using the existing vault key; historical plaintext rows remain compatible and have not been backfilled.
- General local multipart uploads now scan before write, but production scanner isolation, complete route coverage, SBOM, dependency assessment and provenance remain incomplete. Dependency audit findings are recorded in `docs/WMPC_ADVANCED_CAPABILITIES_SECURITY_ACCEPTANCE_PLAN.md`; no automated dependency upgrades were applied.

## 6. Recent in-flight work relevant to this audit (not certified)

The worktree contains earlier, uncommitted slices in licensing SDKs/UI, seller continuity tests, release rollback/restore, offline lease validation, backup preflight authorization, upload malware gating, webhook-secret encryption and private digital file delivery. Do not discard or overwrite unrelated changes. Specifically, future digital-file delivery code now offers an authenticated private-first create/upload endpoint and authenticated byte retrieval; the creator UI submits multipart files to the private-first endpoint. Existing URL-based API creation remains for backward compatibility and still accepts public URLs, and a separate authenticated upload endpoint can replace an existing record's artifact. Backend typecheck passes, focused unit/helper suites pass, `backend/tests/licenseDependencies.test.ts` now exercises S3 private `digital` namespace scan/store/read integrity (11 tests total in that suite), and `backend/tests/digitalPrivateDeliveryPolicy.test.ts` covers seven mocked authorization/download policy cases. These mocks are not database/RLS or route E2E evidence. A DB-gated HTTP scenario has now been added to `backend/tests/licenseActivation.test.ts` for multipart private-first creation, authenticated/tenant-scoped content access and the byte-download cap, but it was skipped because the disposable PostgreSQL/Redis harness is unavailable. Expiry/revocation/cross-tenant/direct-object DB tests and full browser acceptance remain outstanding; historical links intentionally remain public per the user-selected future-only policy. This is a partial extension—not a completed feature, security review, or production acceptance.

## 7. Phase 1 end-to-end acceptance evidence required before a production claim

A disposable PostgreSQL/Redis integration environment and browser/API harness must exercise the complete route → auth/RBAC/tenant → service → database/storage/queue path. Required scenarios:

1. Seller owns a product, publishes a clean signed release, buyer purchases through marketplace checkout, payment confirmation triggers exactly one license, and authoritative order/commission/refund records reconcile.
2. Buyer activates within policy; another seller/tenant cannot inspect or mutate license, activation, support thread, attachment, or release data.
3. Buyer receives support only during the purchased support term; seller exit preserves purchased-version access but does not grant newer updates/support; lawful refund/fraud/security revocation still follows the approved policy.
4. Updates, renewal, expiry notice, domain migration, seat changes, transfer and seller succession preserve immutable purchase/history records and emit audited transitions.
5. Private-first digital file upload scans and persists outside public storage; anonymous/cross-tenant/no-entitlement access fails; expired/revoked access fails; parallel downloads cannot exceed cap; direct private object URL is unavailable; old public links remain unaffected by the future-only migration policy.
6. Refund/dispute/reconciliation paths agree with the authoritative financial records; no activation or seller-exit flow silently creates a second financial event.
7. Admin override requires role, purpose/reason, step-up where required and produces audit record; audit/report output excludes full license keys and sensitive customer data.
8. Backup restore rehearsal proves bytes/data recovery, integrity, tenant isolation and measured RPO/RTO on a disposable environment. A preflight HTTP 200 is not a restore test.
9. Load/capacity tests meet owner-approved SLOs at target scale and include failure, throttling, queue backlog and regional recovery.
10. Independent security assessment, documented findings/remediation, alert delivery, incident tabletop, production deployment plan and rollback are approved before any production launch.

## 8. Deliverables and status

- This file: requirement-by-requirement classification and repository evidence map.
- `docs/REPOSITORY_FIRST_LICENSING_INFRASTRUCTURE_AUDIT.md`: earlier broader repo audit and existing implementation history.
- `docs/WMPC_ADVANCED_CAPABILITIES_ARCHITECTURE_BLUEPRINT.md`: ten-area architecture, policies and known gaps.
- `docs/WMPC_ADVANCED_CAPABILITIES_DATABASE_API_BLUEPRINT.md`: data/API reuse map and contract intentions.
- `docs/WMPC_ADVANCED_CAPABILITIES_IMPLEMENTATION_ROADMAP.md`: phased slices, dependencies, verification and acceptance status.
- `docs/WMPC_ADVANCED_CAPABILITIES_SECURITY_ACCEPTANCE_PLAN.md`: threat model, security test gates and dependency findings.

**Current status:** audit/blueprint deliverables are present; feature implementation and end-to-end acceptance are partial. No production certification, deployment, push or merge is implied or performed. Update each classification only when linked acceptance evidence is executed and reviewed.
