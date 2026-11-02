# WMPC Central Production-Readiness & Stabilization Backlog

**Effective Date:** 2026-11-02  
**Governance Policy:** `FEATURE_FREEZE_ACTIVE` (enforced by `scripts/verify-feature-freeze.mjs` via `npm run freeze:check`)  
**Machine-Readable Release Truth:** `docs/ops/production-status.json`  
**Generated Capability Surface:** `docs/CAPABILITY_MATRIX.md`

---

## 1. Feature Freeze & Scope Governance Rules

1. **Freeze on New Business Verticals:** All new business verticals are frozen until the agreed production launch scope is certified (`docs/ROADMAP.md`).
2. **Surface Ceiling & No-Removal Floor:** No additional Prisma models (`864`), Prisma enums (`114`), backend service modules (`497`), backend route modules (`236`), OpenAPI paths/operations (`1,929` / `2,392`), or frontend pages (`324`) may be added unless required to fix an existing feature or satisfy a production requirement and explicitly recorded in `docs/ops/feature-freeze-baseline.json`. Existing working functionality may never be removed simply to reduce complexity.
3. **Truthful Status Separation:** Every workstream distinguishes **Code-Complete (`VERIFIED` locally)**, **Externally Blocked (`BLOCKED` awaiting real cloud/provider credentials or external human audit)**, and **Production-Approved (`APPROVED`)**. No capability is marked production-certified merely because a build or ping succeeds.
4. **Sequential Execution:** Dependent stabilization slices execute strictly in dependency order across Sessions 1–7.

---

## 2. Central Production-Readiness Backlog

Every task below specifies exact module/file locations, current implementation status, dependencies, acceptance criteria, automated tests, and verification evidence.

### BL-01 — Documentation Reference & Drift Gate Repair

- **Module & File Locations:** `docs/AI_KNOWLEDGE_SYSTEM.md`, `frontend/src/lib/pageRoutes.json`, `frontend/scripts/generate-page-routes.mjs`, `backend/src/data/assistantPublicSources.json`, `docs/CAPABILITY_MATRIX.md`, `docs/portal/index.json`, `docs/portal/index.html`
- **Current Implementation Status:** `VERIFIED`
- **Dependencies:** None (Session 1 prerequisite)
- **Acceptance Criteria:** Zero broken repository path citations, npm script references, or relative links across all markdown files; synchronized frontend route map, assistant public sources, capability matrix, and internal documentation portal.
- **Automated Tests:** `backend/tests/featureFreezeGovernance.test.ts`
- **Verification Evidence:** `npm run docs:check`, `npm --prefix frontend run routes:check`, `npm --prefix backend run assistant:sources:check`, `npm --prefix backend run docs-portal:check`, and `npm run capability:check` exit `0`.

### BL-02 — Mechanical Feature Freeze & Scope Governance Enforcement

- **Module & File Locations:** `scripts/verify-feature-freeze.mjs`, `docs/ops/feature-freeze-baseline.json`, `package.json`, `.github/workflows/ci.yml`, `docs/ROADMAP.md`
- **Current Implementation Status:** `VERIFIED`
- **Dependencies:** `BL-01`
- **Acceptance Criteria:** Automated CI and local gate (`npm run freeze:check`) verifies exact baseline counts across Prisma models/enums, backend services/routes, OpenAPI paths/operations, and frontend pages, failing closed on unapproved additions or removals.
- **Automated Tests:** `backend/tests/featureFreezeGovernance.test.ts`
- **Verification Evidence:** `npm run freeze:check` and `npx vitest run tests/featureFreezeGovernance.test.ts` exit `0`.

### BL-03 — Multi-File Domain-Organized Prisma Schema Architecture

- **Module & File Locations:** `backend/prisma/schema.prisma`, `backend/prisma/domains/README.md`, `backend/prisma/migrations/000000000000_baseline/migration.sql`, `backend/package.json`, `backend/scripts/prisma-schema-loader.mjs`, `backend/scripts/validate-prisma-domains.mjs`, `backend/scripts/generate-client.mjs`, `backend/scripts/prisma-generate-offline.cjs`, `backend/scripts/generate-baseline-migration.ts`, `backend/scripts/generate-graphql.mjs`, `backend/scripts/generate-diagrams.mjs`, `backend/scripts/generate-event-catalog.mjs`, `backend/scripts/generate-public-api-reference.mjs`, `backend/scripts/validate-personal-data-registry.mjs`, `backend/scripts/verify-inventory.mjs`, `scripts/generate-capability-matrix.mjs`, `scripts/release-gate.mjs`
- **Current Implementation Status:** `VERIFIED`
- **Dependencies:** `BL-01`, `BL-02`
- **Acceptance Criteria:** Oversized Prisma schema refactored into `16` logical domain `.prisma` files under `backend/prisma/domains/` without destructive database redesign; all `864` models, `114` enums, `9,876` columns, `550` unique indexes, `1,868` indexes, `430` foreign keys, relations, constraints, existing DB records, and `141` migration directories preserved intact; byte-identical baseline DDL (`backend/prisma/migrations/000000000000_baseline/migration.sql`); full Prisma Client, generator script, test suite, and CI compatibility.
- **Automated Tests:** `backend/tests/prismaDomainSchema.test.ts`, `backend/tests/graphqlSchema.test.ts`, `backend/tests/architectureDiagrams.test.ts`, `backend/tests/tenantRlsMigrationIntegrity.test.ts`, `backend/tests/schemaDriftDb.test.ts`
- **Verification Evidence:** `npm --prefix backend run db:schema:check`, `npm --prefix backend run db:generate:offline`, `npm --prefix backend run db:migrate:baseline:check`, `npm --prefix backend run graphql:check`, `npm --prefix backend run diagrams:check`, `npm --prefix backend run privacy:check`, and `232/232` schema/generator Vitest tests exit `0`.

### BL-04 — AWS Staging IaC Hardening & Financial Isolation Guards

- **Module & File Locations:** `infra/terraform/aws/variables.tf`, `infra/terraform/aws/database.tf`, `infra/terraform/aws/app.tf`, `infra/terraform/aws/secrets.tf`, `infra/terraform/aws/staging.tfvars.example`, `infra/helm/wmpc/values.yaml`, `infra/helm/wmpc/templates/configmap.yaml`, `scripts/staging-preflight.mjs`, `backend/src/config/env.ts`, `backend/scripts/validate-infra.mjs`
- **Current Implementation Status:** `VERIFIED`
- **Dependencies:** `BL-03`
- **Acceptance Criteria:** Strict fail-closed staging isolation across Terraform, Helm, `scripts/staging-preflight.mjs`, and runtime `backend/src/config/env.ts` (`DEPLOYMENT_ENV=staging` refuses live Paystack `sk_live_`, Stripe `sk_live_`/`rk_live_`, live Flutterwave `FLWSECK-`, `PAYPAL_MODE=live`, gift-card live trading, production apex domains, and `/prod/` or `/production/` or `/live/` SSM parameter ARNs); Helm `TRUST_PROXY_HOPS` fixed to integer `"1"`; RDS PostgreSQL 17 engine alignment (`postgres17`); all Docker/Helm/Terraform/observability structural validations pass.
- **Automated Tests:** `backend/tests/stagingIsolationGuard.test.ts`, `backend/tests/infrastructureAsCode.test.ts`, `backend/tests/stagingPreflight.test.ts`
- **Verification Evidence:** `npm --prefix backend run infra:check`, `npm --prefix backend run observability:check`, and `13/13` tests in `backend/tests/stagingIsolationGuard.test.ts` exit `0`.

### BL-05 — Live AWS Staging Account Provisioning & Smoke Verification

- **Module & File Locations:** `.github/workflows/staging.yml`, `infra/bootstrap/aws-staging-state.yaml`, `infra/terraform/aws/main.tf`, `docs/ops/staging-runbook.md`, `docs/ops/production-status.json`
- **Current Implementation Status:** `BLOCKED`
- **Dependencies:** `BL-04` + external AWS staging account credentials (`STAGING_AWS_ROLE_ARN`, `STAGING_TF_STATE_BUCKET`, `STAGING_TF_LOCK_TABLE`, `STAGING_ACM_CERTIFICATE_ARN`, `STAGING_DOMAIN`)
- **Acceptance Criteria:** `terraform init && terraform plan && terraform apply` executed in isolated AWS staging account; ECS Fargate API/worker/frontend tasks healthy; RDS Multi-AZ/backup retention >= 7 days verified; Playwright `E2E_MODE=staging` smoke suite green.
- **Automated Tests:** `frontend/e2e/journeys.spec.ts`
- **Verification Evidence:** Retained GitHub Actions artifact `staging-preflight-<sha>` + live staging smoke report (truthfully recorded as `BLOCKED` in sandbox due to absence of AWS credentials and restricted outbound network).

### BL-06 — Priority 1–8 External Provider Fail-Closed Contract, Webhook & Chaos Verification

- **Module & File Locations:** `backend/scripts/provider-certification.ts`, `backend/scripts/provider-certification-nigeria.ts`, `backend/src/services/gateways/flutterwave.gateway.ts`, `backend/src/services/gateways/paystack.gateway.ts`, `backend/src/services/paymentExecution.service.ts`, `backend/src/services/paymentGateway.service.ts`, `backend/src/services/paymentIntentEngine.service.ts`, `backend/src/services/payments/paymentVerification.ts`, `backend/src/services/payoutReconciliation.service.ts`, `backend/src/services/payouts/flutterwavePayout.provider.ts`, `backend/src/services/payouts/paystackPayout.provider.ts`, `backend/src/services/nigeria-providers/vtpass.provider.ts`, `backend/src/services/nigeria-providers/twilio.provider.ts`, `backend/src/services/nigeria-providers/vonage.provider.ts`, `backend/src/services/nigeria-providers/airalo.provider.ts`, `backend/src/services/nigeria-providers/truphone.provider.ts`, `backend/src/middleware/upload.middleware.ts`, `backend/src/services/malwareScanner.service.ts`
- **Current Implementation Status:** `VERIFIED`
- **Dependencies:** `BL-03`, `BL-04`
- **Acceptance Criteria:** Priority providers (1. Flutterwave, 2. Paystack, 3. VTPass, 4. Twilio, 5. Vonage, 6. Airalo, 7. 1GLOBAL/Truphone, 8. S3 & ClamAV malware scanning) verified in automated contract + fault-injection suites for transaction/request initiation, HMAC/signature verification, idempotency keys, duplicate webhook rejection, reconciliation on ambiguous outcomes, provider downtime/timeout handling, failed-transaction state transitions, and live-credential refusal (`productionCertified: false`) during certification.
- **Automated Tests:** `backend/tests/providerCertificationPriorityMatrix.test.ts`, `backend/tests/paymentAdapterVerification.test.ts`, `backend/tests/paymentVerification.test.ts`, `backend/tests/nigerianServiceGateway.test.ts`, `backend/tests/nigerianServiceWebhook.test.ts`
- **Verification Evidence:** `10/10` provider suites (`113/113` tests) exit `0` and uncredentialed harness reports `productionCertified: false`.

### BL-07 — Live External Provider Sandbox Credential Execution (Priority 1–8)

- **Module & File Locations:** `.github/workflows/provider-certification.yml`, `backend/scripts/provider-certification.ts`, `backend/scripts/provider-certification-nigeria.ts`, `docs/ops/provider-certification-runbook.md`, `docs/ops/production-status.json`
- **Current Implementation Status:** `BLOCKED`
- **Dependencies:** `BL-06` + external vendor sandbox credentials in GitHub `provider-certification` environment (`FLUTTERWAVE_SECRET_KEY`, `PAYSTACK_SECRET_KEY`, `NG_CERT_VTPASS_*`, `NG_CERT_TWILIO_*`, `NG_CERT_VONAGE_*`, `NG_CERT_AIRALO_*`, `NG_CERT_TRUPHONE_*`, `CERTIFICATION_S3_BUCKET`, `CERTIFICATION_MALWARE_SCAN_HOST`)
- **Acceptance Criteria:** Live sandbox execution (`CERTIFICATION_LEVEL=full`) completed with redacted evidence JSON artifacts archived for each of the 8 priority integrations; zero live money moved.
- **Automated Tests:** `.github/workflows/provider-certification.yml`
- **Verification Evidence:** Redacted `provider-certification-<provider>-<run_id>` artifacts (truthfully recorded as `BLOCKED` until external sandbox accounts/secrets are supplied).

### BL-08 — Multi-Tenant RLS, Runtime Least-Privilege Role & Financial Security Verification

- **Module & File Locations:** `backend/scripts/apply-migrations.mjs`, `backend/scripts/pg-evidence/apply-migrations.mjs`, `backend/scripts/force-rls-cutover.sql`, `backend/scripts/pg-evidence/two-tenant-negative-tests.mjs`, `backend/scripts/pg-evidence/rfq-negative-tests.mjs`, `backend/scripts/pg-evidence/verify-rls.mjs`, `backend/scripts/validate-security.mjs`, `backend/src/config/database.ts`, `backend/src/services/wallet.service.ts`, `backend/src/services/escrow.service.ts`, `backend/src/services/paymentIntentEngine.service.ts`, `backend/src/services/secretsKeyManagement.service.ts`, `backend/src/services/giftCardSecrets.ts`
- **Current Implementation Status:** `VERIFIED`
- **Dependencies:** `BL-03`
- **Acceptance Criteria:** Real PostgreSQL 17 verification proves all `837` tenant tables have `ENABLE` + `FORCE ROW LEVEL SECURITY`, `wmpc_runtime` has `NOBYPASSRLS` / `NOSUPERUSER` / DML-only privileges (blocking `TRUNCATE`, DDL, `_prisma_migrations`, and `setval`), cross-tenant reads/writes are denied, wallet double-entry ledger & escrow lifecycles remain balanced and fail-closed, concurrent `'VERIFIED'` and `'PROCESSED'` webhook replays are blocked (`409 DUPLICATE_WEBHOOK`), and AES-256-GCM `{ authTagLength: 16 }` envelope encryption + key rotation verify cleanly.
- **Automated Tests:** `backend/tests/securityAndDisasterRecoverySession5.test.ts`, `backend/tests/tenantRlsMigrationIntegrity.test.ts`, `backend/tests/tenantIsolationEscrowLifecycle.test.ts`, `backend/tests/paymentWebhookRlsDb.test.ts`, `backend/tests/securityHardening.test.ts`, `backend/tests/securityIdentityDb.test.ts`
- **Verification Evidence:** `npm --prefix backend run security:check` (`11/11` rules across `1,032` source files) and `378/378` live-PG security/RLS/DR tests exit `0`.

### BL-09 — Local Full-Catalog Backup/Restore, Business Invariants & Incident Response Drills

- **Module & File Locations:** `backend/scripts/pg-evidence/dr-restore-drill.mjs`, `backend/scripts/pg-evidence/dr-business-invariants.mjs`, `backend/scripts/dr-invariants.mjs`, `backend/scripts/observability-incident-drill.mjs`, `docs/ops/disaster-recovery-runbook.md`
- **Current Implementation Status:** `VERIFIED`
- **Dependencies:** `BL-08`
- **Acceptance Criteria:** Full-catalog PostgreSQL 17 backup -> clean restore -> per-table row/checksum verification across all `864` public tables passes with zero drift; post-restore business integrity invariants (wallet/ledger balance, settlement arithmetic, paid-order backing, `837/837` `FORCE RLS` retention) pass; observability & incident response drill passes all synthetic alert scenarios.
- **Automated Tests:** `backend/tests/securityAndDisasterRecoverySession5.test.ts`, `backend/tests/drIntegrity.test.ts`, `backend/tests/drRestoreDrillScript.test.ts`, `backend/tests/observability.test.ts`
- **Verification Evidence:** Full `864/864`-table SHA-256 restore + `DR_INVARIANTS_RESULT=PASS` completed in `14.61s` (`0` mismatches) and `npm --prefix backend run observability:drill` exited `0`.

### BL-10 — Hosted AWS RDS Snapshot & Point-in-Time Recovery (PITR) Execution

- **Module & File Locations:** `.github/workflows/disaster-recovery.yml`, `backend/scripts/dr-hosted-verify.mjs`, `infra/terraform/aws/disaster-recovery.tf`, `docs/ops/disaster-recovery-runbook.md`
- **Current Implementation Status:** `BLOCKED`
- **Dependencies:** `BL-05`, `BL-09` + hosted AWS RDS instance & `DR_AWS_ROLE_ARN`
- **Acceptance Criteria:** Live AWS RDS snapshot restore + PITR restore executed into isolated DB instance, `backend/scripts/dr-hosted-verify.mjs` passes inside VPC, and measured hosted RTO/RPO archived to S3 (`DR_EVIDENCE_BUCKET`).
- **Automated Tests:** `backend/tests/drIntegrity.test.ts`
- **Verification Evidence:** Archived S3 `dr-evidence/<run_id>.json` report (truthfully recorded as `BLOCKED` pending AWS staging/DR account provisioning).

### BL-11 — In-Memory Redis (`miniredis.mjs`) RESP2/RESP3 Pub/Sub Compatibility Fix

- **Module & File Locations:** `backend/scripts/miniredis.mjs`, `backend/src/socket/index.ts`
- **Current Implementation Status:** `VERIFIED`
- **Dependencies:** `BL-01`
- **Acceptance Criteria:** `backend/scripts/miniredis.mjs` returns standard `-NOPROTO unsupported protocol version` when `HELLO` requests protocol > 2 so `ioredis` negotiates RESP2 cleanly instead of misparsing RESP2 push frames as unsolicited command replies; subscriber-mode `PING` returns RESP2 `['pong', payload]` push array.
- **Automated Tests:** `backend/tests/performanceMaintainabilitySession6.test.ts`
- **Verification Evidence:** Live `miniredis` process restarted cleanly on `127.0.0.1:6379` and `backend/tests/performanceMaintainabilitySession6.test.ts` verified `-NOPROTO` + subscribed `['pong', 'keepalive']` wire replies (`exit 0`).

### BL-12 — Offline-Safe Self-Hosted Font Loading in Next.js Root Layout

- **Module & File Locations:** `frontend/src/app/layout.tsx`, `frontend/src/app/fonts/inter-latin-400.woff2`, `frontend/src/app/fonts/inter-latin-600.woff2`, `frontend/src/app/globals.css`
- **Current Implementation Status:** `VERIFIED`
- **Dependencies:** `BL-01`
- **Acceptance Criteria:** Remove build/runtime outbound Google Fonts dependency (`next/font/google` + `fonts.gstatic.com` DNS prefetch) in favour of offline-safe self-hosted font configuration (`next/font/local` with committed `35 KB` WOFF2 assets + metric-matched system fallback).
- **Automated Tests:** `backend/tests/performanceMaintainabilitySession6.test.ts`
- **Verification Evidence:** Live Next.js 15 server on `0.0.0.0:3000` responds `200 OK` with self-hosted `/_next/static/media/*.woff2` preload headers and zero external font requests; `npm --prefix frontend run tokens:check` and `npm --prefix frontend run typecheck` exit `0`.

### BL-13 — Build, Prisma Generation, Memory & Bundle Performance Optimization

- **Module & File Locations:** `backend/scripts/generate-client.mjs`, `backend/scripts/run-typescript.mjs`, `backend/scripts/typecheck.mjs`, `backend/tsconfig.json`, `frontend/next.config.mjs`, `frontend/package.json`
- **Current Implementation Status:** `VERIFIED`
- **Dependencies:** `BL-03`, `BL-12`
- **Acceptance Criteria:** Measure baseline vs post-change wall-clock time and compiler/build output footprint; apply only optimizations backed by measurable before/after improvements without weakening strictness or introducing microservices.
- **Automated Tests:** `backend/tests/typescriptRunner.test.ts`, `backend/tests/performanceMaintainabilitySession6.test.ts`
- **Verification Evidence:** Prisma offline client generation reduced from mean `16,162 ms` to `13,142 ms` (`-18.7%`); backend `tsconfig.json` eliminated `2,064` unnecessary `.d.ts`/`.d.ts.map` outputs (`incremental: true`, `strict: true` preserved); frontend warm incremental typecheck verified at `5,137 ms` (`10.66x` vs `54,757 ms` cold) with `webpackMemoryOptimizations: true` active.

### BL-14 — Repository Root Documentation Clutter Consolidation

- **Module & File Locations:** `README.md`, `docs/archive/SPECIFICATION_V49_HISTORY.md`, `backend/scripts/generate-docs-portal.mjs`, `scripts/docs-reference-check.mjs`, `scripts/release-gate.mjs`
- **Current Implementation Status:** `VERIFIED`
- **Dependencies:** `BL-01`
- **Acceptance Criteria:** Relocate non-gated historical/vertical root markdown dumps (including `271 KB` duplicate relocated to `docs/archive/SPECIFICATION_V49_HISTORY.md`) into organized `docs/archive/` and `docs/modules/` subdirectories while preserving all `scripts/release-gate.mjs`-mandated root governance documents, updating every internal reference, and keeping `npm run docs:check` and `npm --prefix backend run docs-portal:check` green.
- **Automated Tests:** `backend/tests/performanceMaintainabilitySession6.test.ts`, `backend/tests/featureFreezeGovernance.test.ts`
- **Verification Evidence:** Root `.md` file count measurably reduced from `46` to `24` (`-47.8%`), `168` internal portal docs preserved, and `npm run docs:check` + `npm --prefix backend run docs-portal:check` exit `0`.

### BL-15 — Machine-Readable Production Status & Certification Report Finalization

- **Module & File Locations:** `docs/ops/production-status.json`, `docs/ops/WMPC_PRODUCTION_CERTIFICATION_REPORT.md`, `docs/CAPABILITY_MATRIX.md`, `backend/scripts/verify-inventory.mjs`, `scripts/release-gate.mjs`
- **Current Implementation Status:** `VERIFIED`
- **Dependencies:** `BL-01` through `BL-14`
- **Acceptance Criteria:** `docs/ops/production-status.json` updated with explicit `NOT_STARTED` / `IN_PROGRESS` / `BLOCKED` / `VERIFIED` / `APPROVED` status matrix clearly separating code-complete (`VERIFIED`), staging-verified (`BLOCKED` until AWS/sandbox secrets supplied), and production-approved (`BLOCKED`), while keeping `releaseStatus: "NOT_PRODUCTION_CERTIFIED"`; comprehensive **WMPC Production Certification Report** published in `docs/ops/WMPC_PRODUCTION_CERTIFICATION_REPORT.md`.
- **Automated Tests:** `backend/tests/productionLaunchApprovalSession7.test.ts`, `backend/tests/productionDocumentationStatus.test.ts`, `backend/tests/featureFreezeGovernance.test.ts`
- **Verification Evidence:** `npm run capability:check`, `npm run docs:check`, `npm run freeze:check`, `npm --prefix backend run inventory:check`, and all Session 1–7 Vitest suites exit `0`.
