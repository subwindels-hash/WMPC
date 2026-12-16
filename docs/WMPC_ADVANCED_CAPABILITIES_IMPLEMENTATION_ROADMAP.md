# WMPC Advanced Capabilities — Phased Implementation Roadmap

**Status: phased implementation is authorized and in progress; the ten capability areas are not complete.** This roadmap records evidence and remaining phase gates. Existing uncommitted work is preserved; no push, merge, deployment, or production action is authorized. Individual slices still require a safe implementation path and any unresolved policy decision must remain a blocker.

## Prioritization principles

Foundation and policy precede feature work. Preserve existing services and immutable records. Add no duplicate payment/refund/license/escrow/audit systems. A phase may be split or deferred based on evidence; the order below is a dependency proposal, not a delivery commitment.

## Phase 0 — Baseline evidence and owner decisions (completed as planning, decisions partially resolved)

**State after user direction:** Ten-area build authorized to proceed in gated slices. The seller continuity, limited escrow, policy-first complaint/vulnerability, conservative QA, and read-only partner defaults are recorded in the architecture blueprint. Remaining policy decisions stay explicit blockers; approval does not authorize financial transactions, production deployments, broad redistribution or speculative schema.

- **Reuse:** all existing marketplace, licensing, identity, storage, security, API, analytics, audit, RBAC and financial infrastructure.
- **New functionality:** none.
- **Dependencies:** owner review of this blueprint set; identify the exact requirements and product/legal policy owners.
- **Likely files/modules:** four `docs/WMPC_ADVANCED_CAPABILITIES_*.md` files; existing licensing audit.
- **Database/API:** none.
- **Security:** classify evidence, document unverified execution paths and production restrictions.
- **Testing:** establish which existing test commands require DB/services, collect baseline results only with safe local/disposable resources.
- **Deliverables:** repository inventory, ten-area matrix, architecture and data/API map, policy decision log, current branch/worktree record.
- **Acceptance:** owner explicitly approves scope and records unresolved decisions; no feature is called verified on source presence alone.

## Phase 1 — Baseline end-to-end verification and threat models

- **Reuse:** existing tests for seller lifecycle, license entitlements/downloads, refunds/disputes, escrow, malware scanning, APIs/webhooks, analytics, audit/RBAC and disaster recovery.
- **New functionality:** test-only fixtures or harness gaps may be proposed, but must be reviewed before implementation.
- **Dependencies:** Phase 0 approval; available disposable PostgreSQL/Redis and safe test adapters; no production credentials.
- **Likely files:** relevant `backend/tests/*`, test infrastructure; no production service changes by default.
- **Database/API:** verify generated schema, migration chain, RLS and test data ownership.
- **Security:** threat-model direct download bypass, cross-tenant access, admin overreach, artifact escape, partner-key leakage and audit tampering.
- **Testing:** existing tests executed; integration/API authorization tests; migration/rollback tests on disposable DB; UI workflow smoke tests where browser harness exists.
- **Deliverables:** pass/fail evidence register, gap findings, threat models, coverage map and revised work estimates.
- **Acceptance:** every assertion tied to executed test/evidence; no unresolved destructive/production operation; exact status for each criterion.

## Phase 2 — Policy and data-governance decisions

- **Reuse:** current license terms, seller lifecycle, KYC/moderation, support, security incident, retention, audit and notification policy owners.
- **New functionality:** policy artifacts/decision records, not systems unless genuinely needed.
- **Dependencies:** legal/compliance and operations decisions for seller exit, IP complaints, product escrow, vulnerability disclosure, data retention, API partner approval and BI metric definitions.
- **Likely files:** approved policy documentation and existing route/service design docs.
- **Database/API:** determine whether current model fields/events suffice; no speculative schema.
- **Security:** least-privilege admin purpose, evidence privacy, researcher safe harbor, key custody, incident notification and legal hold.
- **Testing:** policy-derived acceptance scenarios and negative cases authored/reviewed.
- **Deliverables:** signed-off policy matrix, data classification/retention schedule, financial definitions and escalation ownership.
- **Acceptance:** all blocking decisions resolved or feature explicitly marked blocked/deferred.

## Phase 3 — Foundational controls, only where gaps are proven

**Approved narrow slices implemented:** (1) restricted backup restore-preflight endpoint to ADMIN/SUPER_ADMIN with an HTTP role regression test; it remains a metadata preflight, not a restore. (2) replaced local multipart direct-to-disk storage with malware-scanned storage that scans before persistence, maintains the existing size cap, and writes files with restrictive mode. (3) new/rotated developer webhook signing secrets use authenticated encryption via the centralized secrets master key; legacy plaintext rows remain readable and have not been backfilled. `tests/backupRecoveryAuthorization.test.ts` passes (1 test); local upload/scanner suites passed (19 tests); API/webhook and helper suites passed (66 tests; 40 database-gated tests skipped). Backend single-project TypeScript check passed after the digital private-delivery slice; frontend file-level typecheck was not run because frontend dependencies are absent. These do not complete backup recovery, supply-chain security (isolated scanning, SBOM/dependency checks and provenance remain open), or partner API readiness.

**Baseline attempted:** installed backend lockfile dependencies with `npm ci` and generated Prisma client with repository offline generator; 19 schema files validated (904 models, 115 enums). Selected existing API/security/analytics suites then reported 25 passing tests across 3 passing files and 4 DB-dependent files skipped (74 tests total, 49 skipped); the existing D-25 API-key test emitted expected audit-mock warnings while passing. The production dependency audit reports 14 advisories (8 high, 6 moderate); full install audit reports 24 total including one critical. No automated dependency fix was applied because remediation may require major-version updates.

- **Reuse:** RBAC, tenant context/RLS, audit log, idempotency, notification queue, private storage, scanner, API gateway, existing licensing and financial ledgers.
- **New functionality:** smallest approved extension, such as stronger scan/publish gates, scoped API-key checks or audited seller lifecycle transition—only where Phase 1 proves absence.
- **Dependencies:** Phases 1–2; a reviewable migration/API design for any schema or contract change.
- **Likely files/modules:** the existing route/service/test that owns the capability; no parallel service by default.
- **Database/API:** additive/backward-compatible change only with explicit reason, relationships, indexes, RLS, retention and rollback plan.
- **Security:** fail-closed behavior, security review, secrets handling, audit coverage and tenant-negative tests.
- **Testing:** unit + API auth + DB/RLS + idempotency + regression + failure-mode testing; review migration up/down on disposable DB.
- **Deliverables:** one approved narrow slice, design ADR, tests and operations notes.
- **Acceptance:** all slice-specific criteria pass; no historical entitlement/ledger mutation; independent review sign-off.

**Legacy-download gap and approved future-only slice:** `resolveDownload` returns durable `file_url`; shared `/uploads/:filename` is unauthenticated. User approved leaving already-issued public links valid while protecting future files. Added authenticated private-first multipart creation and artifact replacement endpoints, capped at 16 MiB and scanned before storage in the private `digital` namespace; private byte delivery rechecks access/revocation/expiry and consumes download allowance at byte-fetch time. The creator UI now uses the private-first create endpoint; customer library fetches protected bytes through the authenticated API client. Backend single-project typecheck passed; frontend typecheck and ESLint passed for the private-first creator/library UI. Focused runs: creator/session9/local-scan tests passed (19); backup/API helper run passed (60 passed, 18 DB-gated skipped); later combined helper run passed (74); private object-storage dependency suite passed (11 tests, including `digital` namespace round-trip/integrity checks); `digitalPrivateDeliveryPolicy.test.ts` passed 7 mocked policy cases. Added a DB-gated HTTP scenario to `licenseActivation.test.ts` for private multipart creation, authenticated/tenant-scoped byte delivery and the download cap; the test file passes its non-DB case, but this scenario was among 67 skipped tests because the disposable PostgreSQL/Redis harness is not configured. Mock tests are not DB/RLS or E2E evidence. **Not complete:** backward-compatible URL-based API creation still permits public URLs; no DB-backed end-to-end test has exercised private create/upload/content paths; old public objects remain accessible per the approved link-preservation policy. Next verification: disposable-DB auth, tenant, limit, expiry, revocation and direct-object-denial tests, then browser acceptance.

**Public license verification slice:** Added `POST /api/v1/licensing/public/verify` and `/license/verify`. The endpoint validates managed-license key format, uses the existing HMAC lookup digest, performs a tenant-scoped authoritative license-state check after digest lookup, rate-limits at 20 requests/IP/minute through existing Redis budgeting, and returns only verified/status/product name/check time. It never returns owner, full key, activation targets, rights or history; invalid keys have a minimal constant-shape response. OpenAPI generation documents the contract. Service/privacy and OpenAPI tests pass (15 tests total); backend/frontend typechecks and frontend lint passed. Added a DB-gated public verification scenario to `licenseActivation.test.ts` for a valid managed license and the minimal invalid-key response; it was skipped because the disposable database/Redis harness is unavailable. **Unverified:** real database/RLS lookup, proxy-derived IP behavior, deployed Redis behavior and browser flow. Do not market as independently security-reviewed until these pass.

## Phase 4 — Customer/seller operational workflows

**Current step:** added a DB-gated seller-exit continuity regression in `backend/tests/licenseActivation.test.ts` for the approved rule (seller deactivation preserves exact purchased version; newer version remains denied without update coverage). TypeScript typecheck passes, but the PostgreSQL/Redis integration case was skipped because the required test environment is unavailable. No lifecycle service was added because current license evaluation does not directly use seller account status; first prove the test and determine whether a minimal extension is needed.

- **Reuse:** existing seller onboarding/lifecycle, central license rights, support ticket, order/download/refund/dispute, moderation/security case and notification flows.
- **New functionality:** only approved seller-exit continuity, IP evidence/appeal, vulnerability case, product-recovery authorization or purchase-recovery steps that remain missing after earlier phases.
- **Dependencies:** policy decisions, audited roles, established foundational controls.
- **Likely files/modules:** existing `creatorOnboarding`, `vendorProduct`, licensing, support, dispute/refund and security services/routes plus corresponding UI surfaces.
- **Database/API:** extend existing entity/workflow where safe; never create another entitlement/refund/payment/escrow ledger.
- **Security:** seller/customer separation, evidence access controls, manual intervention purpose/reason, no implicit IP transfer.
- **Testing:** buyer/seller/admin full workflows and denied/appeal/edge cases; test customer entitlement preservation after seller closure and unauthorized update denial.
- **Deliverables:** validated workflows, user-facing limits/caveats, operator runbooks.
- **Acceptance:** tested end-to-end against stated policy using non-production fixtures; no UI-only completion claim.

## Phase 5 — Product supply-chain and optional QA automation

- **Reuse:** current upload/storage, quarantine/scanner, product version/signature, publish, download entitlement and job queue.
- **New functionality:** missing SBOM/dependency assessment, provenance, isolated install/download/update test jobs, durable result display—only after threat-model approval.
- **Dependencies:** artifact isolation design, infrastructure sandbox and resource budget; no unrestricted network/secret access by submitted packages.
- **Likely files/modules:** `malwareScanner.service.ts`, upload middleware, `productVersion.service.ts`, job/queue and product publishing UI.
- **Database/API:** job/result persistence only if existing `ProductImportJob`/other run records cannot fit; show schema justification.
- **Security:** ephemeral isolated runner, no host mounts, constrained CPU/memory/time/network, quarantine, signed input/output provenance, abuse monitoring.
- **Testing:** malicious archive/path traversal, malware-positive, scanner unavailable, timeout/resource exhaustion, corrupted signatures, dependency resolution and false-positive/negative handling.
- **Deliverables:** safe pipeline, reproducible result record, clear status labels (not a security guarantee).
- **Acceptance:** all required gates enforced at backend publish/download; no upload becomes public merely because a UI says passed.

## Phase 6 — Governed licensing intelligence and API partner operations

- **Reuse:** authoritative order, commission, refund, license, settlement and analytics records; existing API key/gateway/usage/webhook services.
- **New functionality:** narrowly scoped metric views, partner registration/scopes/quota/rotation/usage and audited webhook management only if existing path demonstrably lacks it.
- **Dependencies:** approved metric definitions, reconciliation and privacy scope; approved partner trust and quota model.
- **Likely files/modules:** `analytics.service.ts`, `licenseReport.service.ts`, `apiKey.service.ts`, `apiGateway.service.ts`, lifecycle/usage/webhook routes and tests.
- **Database/API:** prefer existing event/usage data and read models; no new ledger. Include scopes, idempotency, rate limit, webhook signature/replay contracts.
- **Security:** credential secrecy/rotation/revocation, tenant scope, abuse limits, webhook HMAC/public-key validation and audit trail.
- **Testing:** reconcile gross/commission/refund/net/liability against fixtures; cross-tenant/scope-denial tests; over-quota, revoked key, replayed/invalid webhook and rotation tests.
- **Deliverables:** documented metric catalogue, access model, partner lifecycle and audit/report exports.
- **Acceptance:** totals reconcile to authoritative records; no invented/incomplete metrics presented as final; every scope is enforced server-side.

## Phase 7 — Recovery, governance, readiness and operational acceptance

- **Reuse:** backup/recovery, incident response, security audit, release controls, monitoring and existing tenant-isolation foundations.
- **New functionality:** approved operational runbooks, DR evidence, deprecation/change approvals and monitoring gaps only.
- **Dependencies:** all earlier phases and operations/security/legal sign-off.
- **Likely files:** backup/incident/governance docs, existing admin controls, alerting and readiness evidence.
- **Database/API:** no changes unless separately approved.
- **Security:** prove least privilege, audit integrity, restoration authorization and data minimization.
- **Testing:** restore rehearsal on disposable environment, incident tabletop, migration rollback, backup integrity, alert delivery and complete regression suite.
- **Deliverables:** acceptance dossier, runbooks, residual risk register, monitoring/SLO plan, certification evidence (without changing status absent separate authorization).
- **Acceptance:** independent review and owner approval. `NOT_PRODUCTION_CERTIFIED` remains unchanged unless the existing formal certification process is completed through its authorized governance path.

## Change-control gates

- Architecture acceptance is not implementation approval. Each phase/slice requires explicit scope approval.
- No push, merge, production deploy, real payment activation or production data changes under this roadmap.
- Preserve current branch and uncommitted state; do not revert or rewrite earlier work as part of this planning task.
- No capability marked complete without tests of its backend execution path, authorization and relevant failure modes.
