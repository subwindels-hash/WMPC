# WMPC Central Production-Readiness & Stabilization Backlog

Effective Date: 2026-11-05
Governance Policy: `FEATURE_FREEZE_ACTIVE` (enforced by `scripts/verify-feature-freeze.mjs` via `npm run freeze:check`)  
Machine-Readable Release Truth: `docs/ops/production-status.json`  
Generated Capability Surface: `docs/CAPABILITY_MATRIX.md`

---

## 1. Feature Freeze & Scope Governance Rules

1. Freeze on New Business Verticals: All new business verticals are frozen until the agreed production launch scope is certified (`docs/ROADMAP.md`).
2. Surface Ceiling & No-Removal Floor: No additional Prisma models (`864`), Prisma enums (`114`), backend service modules (`497`), backend route modules (`236`), OpenAPI paths/operations (`1,929` / `2,392`), or frontend pages (`324`) may be added unless required to fix an existing feature or satisfy a production requirement and explicitly recorded in `docs/ops/feature-freeze-baseline.json`. Existing working functionality may never be removed simply to reduce complexity.
3. Truthful Status Separation: Every workstream distinguishes Code-Complete (`VERIFIED` locally), Externally Blocked (`BLOCKED` awaiting real cloud/provider credentials or external human audit), and Production-Approved (`APPROVED`). No capability is marked production-certified merely because a build or ping succeeds.
4. Sequential Execution: Dependent stabilization slices execute strictly in dependency order across Sessions 1–7.

---

## 2. Central Production-Readiness Backlog

Every task below specifies exact module/file locations, current implementation status, dependencies, acceptance criteria, automated tests, and verification evidence.

### BL-01 — Documentation Reference & Drift Gate Repair

- Module & File Locations: `docs/AI_KNOWLEDGE_SYSTEM.md`, `frontend/src/lib/pageRoutes.json`, `frontend/scripts/generate-page-routes.mjs`, `backend/src/data/assistantPublicSources.json`, `docs/CAPABILITY_MATRIX.md`, `docs/portal/index.json`, `docs/portal/index.html`
- Current Implementation Status: `VERIFIED`
- Dependencies: None (Session 1 prerequisite)
- Acceptance Criteria: Zero broken repository path citations, npm script references, or relative links across all markdown files; synchronized frontend route map, assistant public sources, capability matrix, and internal documentation portal.
- Automated Tests: `backend/tests/featureFreezeGovernance.test.ts`
- Verification Evidence: `npm run docs:check`, `npm --prefix frontend run routes:check`, `npm --prefix backend run assistant:sources:check`, `npm --prefix backend run docs-portal:check`, and `npm run capability:check` exit `0`.

### BL-02 — Mechanical Feature Freeze & Scope Governance Enforcement

- Module & File Locations: `scripts/verify-feature-freeze.mjs`, `docs/ops/feature-freeze-baseline.json`, `package.json`, `.github/workflows/ci.yml`, `docs/ROADMAP.md`
- Current Implementation Status: `VERIFIED`
- Dependencies: `BL-01`
- Acceptance Criteria: Automated CI and local gate (`npm run freeze:check`) verifies exact baseline counts across Prisma models/enums, backend services/routes, OpenAPI paths/operations, and frontend pages, failing closed on unapproved additions or removals.
- Automated Tests: `backend/tests/featureFreezeGovernance.test.ts`
- Verification Evidence: `npm run freeze:check` and `npx vitest run tests/featureFreezeGovernance.test.ts` exit `0`.

### BL-03 — Multi-File Domain-Organized Prisma Schema Architecture

- Module & File Locations: `backend/prisma/schema.prisma`, `backend/prisma/domains/README.md`, `backend/prisma/migrations/000000000000_baseline/migration.sql`, `backend/package.json`, `backend/scripts/prisma-schema-loader.mjs`, `backend/scripts/validate-prisma-domains.mjs`, `backend/scripts/generate-client.mjs`, `backend/scripts/prisma-generate-offline.cjs`, `backend/scripts/generate-baseline-migration.ts`, `backend/scripts/generate-graphql.mjs`, `backend/scripts/generate-diagrams.mjs`, `backend/scripts/generate-event-catalog.mjs`, `backend/scripts/generate-public-api-reference.mjs`, `backend/scripts/validate-personal-data-registry.mjs`, `backend/scripts/verify-inventory.mjs`, `scripts/generate-capability-matrix.mjs`, `scripts/release-gate.mjs`
- Current Implementation Status: `VERIFIED`
- Dependencies: `BL-01`, `BL-02`
- Acceptance Criteria: Oversized Prisma schema refactored into `16` logical domain `.prisma` files under `backend/prisma/domains/` without destructive database redesign; all `864` models, `114` enums, `9,876` columns, `550` unique indexes, `1,868` indexes, `430` foreign keys, relations, constraints, existing DB records, and `141` migration directories preserved intact; byte-identical baseline DDL (`backend/prisma/migrations/000000000000_baseline/migration.sql`); full Prisma Client, generator script, test suite, and CI compatibility.
- Automated Tests: `backend/tests/prismaDomainSchema.test.ts`, `backend/tests/graphqlSchema.test.ts`, `backend/tests/architectureDiagrams.test.ts`, `backend/tests/tenantRlsMigrationIntegrity.test.ts`, `backend/tests/schemaDriftDb.test.ts`
- Verification Evidence: `npm --prefix backend run db:schema:check`, `npm --prefix backend run db:generate:offline`, `npm --prefix backend run db:migrate:baseline:check`, `npm --prefix backend run graphql:check`, `npm --prefix backend run diagrams:check`, `npm --prefix backend run privacy:check`, and `232/232` schema/generator Vitest tests exit `0`.

### BL-04 — AWS Staging IaC Hardening & Financial Isolation Guards

- Module & File Locations: `infra/terraform/aws/variables.tf`, `infra/terraform/aws/database.tf`, `infra/terraform/aws/app.tf`, `infra/terraform/aws/secrets.tf`, `infra/terraform/aws/staging.tfvars.example`, `infra/terraform/aws/network.tf`, `infra/bootstrap/aws-staging-state.yaml`, `infra/helm/wmpc/values.yaml`, `infra/helm/wmpc/templates/configmap.yaml`, `scripts/staging-preflight.mjs`, `backend/src/config/env.ts`, `backend/scripts/validate-infra.mjs`
- Current Implementation Status: `IN_PROGRESS` — the public ALB is HTTPS-only in source and `CKV_AWS_260` is resolved; provider-backed validation, plan/apply, four Terraform Checkov finding instances, the CloudFormation log-sink finding, and AWS policy verification remain open.
- Dependencies: `BL-03`
- Acceptance Criteria: Strict fail-closed staging isolation across Terraform, Helm, `scripts/staging-preflight.mjs`, and runtime `backend/src/config/env.ts` (`DEPLOYMENT_ENV=staging` refuses live Paystack `sk_live_`, Stripe `sk_live_`/`rk_live_`, live Flutterwave `FLWSECK-`, `PAYPAL_MODE=live`, gift-card live trading, production apex domains, and `/prod/` or `/production/` or `/live/` SSM parameter ARNs); Helm `TRUST_PROXY_HOPS` fixed to integer `"1"`; RDS PostgreSQL 17 engine alignment (`postgres17`); all Docker/Helm/Terraform/observability structural validations pass.
- Automated Tests: `backend/tests/stagingIsolationGuard.test.ts`, `backend/tests/infrastructureAsCode.test.ts`, `backend/tests/stagingInfrastructure.test.ts`, `backend/tests/stagingPreflight.test.ts`, `backend/tests/providerCertification.test.ts`
- Verification Evidence: (2026-11-04 baseline) On merge commit `6de6645d0f839a9860afe3f2fea2113bed568f26`, Checkov 3.4.3 parsed Terraform (135 resources: 379 pass / 5 fail) and CloudFormation (8 resources: 39 pass / 1 fail). (2026-11-05 follow-up) Commit `a67cc089e715abc2c52bf4365854afd7daa2f2bd` removes public port-80 ingress and the HTTP redirect listener. `npm run infra:check`, OpenTofu v1.6.2 recursive `fmt -check`, and focused IaC Vitest passed (12/12). Checkov 3.4.3 was rerun on current assessment worktree commit `c47f8d89bb87f915dac6b261b5938e08445ddbbc`; the Terraform/CloudFormation source files are unchanged from production merge `7e291d0`: Terraform (134 resources: 377 pass / 4 fail / 0 skipped / 0 parser errors) and CloudFormation (8 resources: 39 pass / 1 fail / 0 skipped / 0 parser errors); `CKV_AWS_260` is absent without suppression. Exact instances: `CKV_AWS_378` on `aws_lb_target_group.backend` (`app.tf:533`); `CKV_AWS_144` on `aws_s3_bucket.uploads` (`storage.tf:5`) and `aws_s3_bucket.audit_logs` (`storage.tf:55`); `CKV_AWS_145` on `audit_logs` (`storage.tf:55`); and CloudFormation `CKV_AWS_18` on terminal `StateAccessLogBucket` (`aws-staging-state.yaml:48`). The evidence records architecture/cost prerequisites; no suppressions or AWS changes were made. See [tracked before/after and current findings](evidence/checkov-alb-https-remediation-2026-11-05.json). Provider-backed validation, AWS policy simulation, plan/apply, and resource inspection have not been run.
- Current Assessment (2026-11-05): Source removes the bootstrap deploy role's account-wide `AdministratorAccess`, adds an explicit staging action allowlist, enables Multi-AZ by default and in the example tfvars, and adds CMK-backed state/runtime-secret/upload encryption. Commit `a67cc089e715abc2c52bf4365854afd7daa2f2bd` removes ALB port-80 ingress and the HTTP listener; public ALB ingress is HTTPS/443 only. Commit `7b6c1f57eeb64c6d53c2c01b7641f799d603b0da` changes frontend/mobile lockfiles only and does not alter IaC. This is not applied to AWS. Before/after Checkov shows Terraform findings falling from five to four (the failed-check total drops by one; pass count drops by two because the HTTP listener resource was removed). Remaining findings are two `CKV_AWS_144` (uploads/audit-log cross-region replication), `CKV_AWS_378` (private HTTP backend hop), and `CKV_AWS_145` (audit-log bucket encryption); CloudFormation `CKV_AWS_18` is the terminal state-access-log bucket. No findings were suppressed or waived. Cross-region replication requires an approved destination region and ongoing cost; a protocol-only target-group switch is not end-to-end TLS; the current service-log bucket's SSE-S3 requirement must be preserved pending an approved KMS/log separation design; and the terminal state-access-log sink cannot self-log. Resolve through safe tested technical changes and documented security/cost-owner decisions; do not mark BL-04 verified until provider-backed validation and security/account review succeed.

### BL-05 — Live AWS Staging Account Provisioning & Smoke Verification

- Module & File Locations: `.github/workflows/staging.yml`, `infra/bootstrap/aws-staging-state.yaml`, `infra/terraform/aws/main.tf`, `docs/ops/staging-runbook.md`, `docs/ops/production-status.json`
- Current Implementation Status: `BLOCKED`
- Dependencies: `BL-04` + external AWS staging account credentials (`STAGING_AWS_ROLE_ARN`, `STAGING_TF_STATE_BUCKET`, `STAGING_TF_LOCK_TABLE`, `STAGING_ACM_CERTIFICATE_ARN`, `STAGING_DOMAIN`) + pre-created protected GitHub `staging` environment with approved reviewer and branch restrictions
- Acceptance Criteria: `terraform init && terraform plan && terraform apply` executed in isolated AWS staging account; ECS Fargate API/worker/frontend tasks healthy; RDS Multi-AZ/backup retention >= 7 days verified; Playwright `E2E_MODE=staging` smoke suite green.
- Automated Tests: `frontend/e2e/journeys.spec.ts`
- Verification Evidence: Earlier post-merge CI [`41928611485`](https://github.com/subwindels-hash/WMPC/actions/runs/41928611485) at `6de6645` had seven zero-step failures. The latest post-merge CI [`41951955661`](https://github.com/subwindels-hash/WMPC/actions/runs/41951955661) at merge commit `7e291d0` again had seven substantive jobs fail before runner assignment with zero steps and skipped the production gate; its annotation cites account payment/spending-limit restriction. Latest release-artifacts [`41951966142`](https://github.com/subwindels-hash/WMPC/actions/runs/41951966142) and staging [`41951974423`](https://github.com/subwindels-hash/WMPC/actions/runs/41951974423) were skipped with zero steps. PR #167 is merged; the source and merge commits have identical trees. Log requests returned EOF and artifact APIs were empty. GitHub CLI refused the rerun and the rerun API returned 403 `Resource not accessible by integration`. A fresh normal draft PR #168 CI event (run `41954103259`) again failed before runner assignment with seven zero-step jobs, skipped the production gate, and repeated the billing annotation; logs returned EOF and artifacts were empty. Local structural checks and OpenTofu formatting pass, but provider-backed validation/plan/apply were not run. No AWS credentials or API calls were used.
- Current Assessment (2026-11-05): RDS source uses PostgreSQL 17, private access, encrypted storage, 14-day backup retention, and `db_multi_az=true` by default and in the staging example. This only satisfies the source-level setting; no provider-backed validation or AWS resource exists. PR #167 was merged at `7e291d0`, but current post-merge CI `41951955661` still has seven zero-step billing failures and a skipped release gate; release-artifacts `41951966142` and staging `41951974423` were skipped. The latest run annotation still cites failed account payments/spending limit despite the user-reported fix. `gh run rerun` was refused and the direct rerun API returned HTTP 403 `Resource not accessible by integration`. Logs returned EOF, artifact APIs were empty. See `docs/ops/evidence/github-pr-167-ci-2026-11-05.json` and `docs/ops/evidence/github-pr-168-ci-2026-11-05.json`. Keep BL-05 blocked until billing/integration access is restored, provider-backed validation and an account-reviewed plan succeed, staging is deployed, and every required smoke/rollback check passes.

### BL-06 — Priority 1–8 External Provider Fail-Closed Contract, Webhook & Chaos Verification

- Module & File Locations: `backend/scripts/provider-certification.ts`, `backend/scripts/provider-certification-nigeria.ts`, `backend/src/services/gateways/flutterwave.gateway.ts`, `backend/src/services/gateways/paystack.gateway.ts`, `backend/src/services/paymentExecution.service.ts`, `backend/src/services/paymentGateway.service.ts`, `backend/src/services/paymentIntentEngine.service.ts`, `backend/src/services/payments/paymentVerification.ts`, `backend/src/services/payoutReconciliation.service.ts`, `backend/src/services/payouts/flutterwavePayout.provider.ts`, `backend/src/services/payouts/paystackPayout.provider.ts`, `backend/src/services/nigeria-providers/vtpass.provider.ts`, `backend/src/services/nigeria-providers/twilio.provider.ts`, `backend/src/services/nigeria-providers/vonage.provider.ts`, `backend/src/services/nigeria-providers/airalo.provider.ts`, `backend/src/services/nigeria-providers/truphone.provider.ts`, `backend/src/middleware/upload.middleware.ts`, `backend/src/services/malwareScanner.service.ts`
- Current Implementation Status: `VERIFIED`
- Dependencies: `BL-03`, `BL-04`
- Acceptance Criteria: Priority providers (1. Flutterwave, 2. Paystack, 3. VTPass, 4. Twilio, 5. Vonage, 6. Airalo, 7. 1GLOBAL/Truphone, 8. S3 & ClamAV malware scanning) verified in automated contract + fault-injection suites for transaction/request initiation, HMAC/signature verification, idempotency keys, duplicate webhook rejection, reconciliation on ambiguous outcomes, provider downtime/timeout handling, failed-transaction state transitions, and live-credential refusal (`productionCertified: false`) during certification.
- Automated Tests: `backend/tests/providerCertificationPriorityMatrix.test.ts`, `backend/tests/paymentAdapterVerification.test.ts`, `backend/tests/paymentVerification.test.ts`, `backend/tests/nigerianServiceGateway.test.ts`, `backend/tests/nigerianServiceWebhook.test.ts`
- Verification Evidence: The earlier 10-suite/113-test local record is historical. In the 2026-11-02 current worktree, the provider-adapter-specific run passed 101 tests across eight files, and the broader targeted regression passed 220 tests with five DB-gated skips. These are local/mock contract checks only; the no-credential harness remains fail-closed and does not set `productionCertified: true`.

### BL-07 — Live External Provider Sandbox Credential Execution (Priority 1–8)

- Module & File Locations: `.github/workflows/provider-certification.yml`, `backend/scripts/provider-certification.ts`, `backend/scripts/provider-certification-nigeria.ts`, `docs/ops/provider-certification-runbook.md`, `docs/ops/production-status.json`
- Current Implementation Status: `BLOCKED`
- Dependencies: `BL-06` + approved protected GitHub `provider-certification` environment (required reviewer/branch policy; admin bypass reviewed) + external vendor sandbox credentials stored only in that environment (`FLUTTERWAVE_SECRET_KEY`, `PAYSTACK_SECRET_KEY`, `NG_CERT_VTPASS_*`, `NG_CERT_TWILIO_*`, `NG_CERT_VONAGE_*`, `NG_CERT_AIRALO_*`, `NG_CERT_TRUPHONE_*`, `NG_CERT_RELOADLY_*`, `NG_CERT_HEROSMS_API_KEY`, `CERTIFICATION_S3_BUCKET`, `CERTIFICATION_MALWARE_SCAN_HOST`)
- Acceptance Criteria: Live sandbox execution (`CERTIFICATION_LEVEL=full`) completed with redacted evidence JSON artifacts archived for each of the 8 priority integrations; zero live money moved.
- Automated Tests: `.github/workflows/provider-certification.yml`, `backend/tests/providerCertification.test.ts`, `backend/tests/providerCertificationNigeria.test.ts`, `backend/tests/providerCertificationEvidence.test.ts`, `backend/tests/providerCertificationPriorityMatrix.test.ts`
- Verification Evidence: (2026-11-04) Provider workflow run [`41631995961`](https://github.com/subwindels-hash/WMPC/actions/runs/41631995961) had seven failed jobs with zero runner assignments and zero steps; its check annotation reports the GitHub payment/spending-limit restriction. No sandbox calls or credentialed artifacts were produced. The earlier no-credential Nigeria run generated its report files, failed closed on missing credentials, and made no provider calls; report generation is not provider certification.
- Current Assessment (2026-11-04): Provider adapter tests remain local/mocked only; the current hosted provider run did not start, and no sandbox artifact exists for Paystack, Flutterwave, VTPass, Twilio, Vonage, Airalo, 1GLOBAL, Reloadly, HeroSMS, storage, email, or AI. The GitHub environment listing shows only `provider-certification`, with no protection rules, admin bypass enabled, and no branch policy; it is not an approved protected environment. Staging and DR environments were not listed. The storage workflow uses `CERTIFICATION_AWS_ROLE_ARN`, not the staging deployment role; bootstrap has not been applied.

### BL-08 — Multi-Tenant RLS, Runtime Least-Privilege Role & Financial Security Verification

- Module & File Locations: `backend/scripts/apply-migrations.mjs`, `backend/scripts/pg-evidence/apply-migrations.mjs`, `backend/scripts/force-rls-cutover.sql`, `backend/scripts/pg-evidence/two-tenant-negative-tests.mjs`, `backend/scripts/pg-evidence/rfq-negative-tests.mjs`, `backend/scripts/pg-evidence/verify-rls.mjs`, `backend/scripts/validate-security.mjs`, `backend/src/config/database.ts`, `backend/src/services/wallet.service.ts`, `backend/src/services/escrow.service.ts`, `backend/src/services/paymentIntentEngine.service.ts`, `backend/src/services/secretsKeyManagement.service.ts`, `backend/src/services/giftCardSecrets.ts`
- Current Implementation Status: `BLOCKED` — static/unit controls pass, but the current assessment could not execute the database-backed acceptance tests.
- Dependencies: `BL-03`
- Acceptance Criteria: Real PostgreSQL 17 verification proves all `837` tenant tables have `ENABLE` + `FORCE ROW LEVEL SECURITY`, `wmpc_runtime` has `NOBYPASSRLS` / `NOSUPERUSER` / DML-only privileges (blocking `TRUNCATE`, DDL, `_prisma_migrations`, and `setval`), cross-tenant reads/writes are denied, wallet double-entry ledger & escrow lifecycles remain balanced and fail-closed, concurrent `'VERIFIED'` and `'PROCESSED'` webhook replays are blocked (`409 DUPLICATE_WEBHOOK`), and AES-256-GCM `{ authTagLength: 16 }` envelope encryption + key rotation verify cleanly.
- Automated Tests: `backend/tests/securityAndDisasterRecoverySession5.test.ts`, `backend/tests/tenantRlsMigrationIntegrity.test.ts`, `backend/tests/tenantIsolationEscrowLifecycle.test.ts`, `backend/tests/paymentWebhookRlsDb.test.ts`, `backend/tests/securityHardening.test.ts`, `backend/tests/securityIdentityDb.test.ts`
- Verification Evidence: (2026-11-04) `npm --prefix backend run security:check` passed 11 rules across 1,032 source files. The latest broad targeted Vitest run passed 114 tests and skipped 10 database-gated `flightBooking.test.ts` tests; a later focused staging/provider contract run passed 17/17. These are local tests only. Earlier `378/378` live-PG evidence remains historical and was not reproduced in this assessment.
- Current Assessment (2026-11-04): The latest targeted local suite skipped ten database-gated `flightBooking.test.ts` tests. A fresh approved non-production PostgreSQL run is required before treating RLS/runtime-role and database-backed financial invariants as verified for this release.

### BL-09 — Local Full-Catalog Backup/Restore, Business Invariants & Incident Response Drills

- Module & File Locations: `backend/scripts/pg-evidence/dr-restore-drill.mjs`, `backend/scripts/pg-evidence/dr-business-invariants.mjs`, `backend/scripts/dr-invariants.mjs`, `backend/scripts/observability-incident-drill.mjs`, `docs/ops/disaster-recovery-runbook.md`
- Current Implementation Status: `BLOCKED` — script/invariant tests pass, but the database-backed restore was not rerun in this assessment.
- Dependencies: `BL-08`
- Acceptance Criteria: Full-catalog PostgreSQL 17 backup -> clean restore -> per-table row/checksum verification across all `864` public tables passes with zero drift; post-restore business integrity invariants (wallet/ledger balance, settlement arithmetic, paid-order backing, `837/837` `FORCE RLS` retention) pass; observability & incident response drill passes all synthetic alert scenarios.
- Automated Tests: `backend/tests/securityAndDisasterRecoverySession5.test.ts`, `backend/tests/drIntegrity.test.ts`, `backend/tests/drRestoreDrillScript.test.ts`, `backend/tests/observability.test.ts`
- Verification Evidence: Earlier repository evidence records an 864/864-table SHA-256 local restore and invariants pass in 14.61s. Current script-contract tests pass, but the four DB-gated Session 5 tests were skipped because embedded PostgreSQL could not start (`libpq.so.5` and `libicuuc.so.60` missing). The older local result is historical and is not AWS-hosted DR certification.
- Current Assessment (2026-11-04): Re-run the local restore when an approved PostgreSQL runtime is available; keep BL-10 independently blocked until a hosted AWS RDS PITR restore is completed.

### BL-10 — Hosted AWS RDS Snapshot & Point-in-Time Recovery (PITR) Execution

- Module & File Locations: `.github/workflows/disaster-recovery.yml`, `backend/scripts/dr-hosted-verify.mjs`, `infra/terraform/aws/disaster-recovery.tf`, `docs/ops/disaster-recovery-runbook.md`
- Current Implementation Status: `BLOCKED`
- Dependencies: `BL-05`, `BL-09` + hosted AWS RDS instance & `DR_AWS_ROLE_ARN`
- Acceptance Criteria: Live AWS RDS snapshot restore + PITR restore executed into isolated DB instance, `backend/scripts/dr-hosted-verify.mjs` passes inside VPC, and measured hosted RTO/RPO archived to S3 (`DR_EVIDENCE_BUCKET`).
- Automated Tests: `backend/tests/drIntegrity.test.ts`
- Verification Evidence: No hosted S3 `dr-evidence/<run_id>.json` report exists for this assessment. Local DR script tests passed, but no AWS snapshot/PITR operation ran; the hosted requirement remains `BLOCKED` pending BL-05 and DR account/role setup.

### BL-11 — In-Memory Redis (`miniredis.mjs`) RESP2/RESP3 Pub/Sub Compatibility Fix

- Module & File Locations: `backend/scripts/miniredis.mjs`, `backend/src/socket/index.ts`
- Current Implementation Status: `VERIFIED`
- Dependencies: `BL-01`
- Acceptance Criteria: `backend/scripts/miniredis.mjs` returns standard `-NOPROTO unsupported protocol version` when `HELLO` requests protocol > 2 so `ioredis` negotiates RESP2 cleanly instead of misparsing RESP2 push frames as unsolicited command replies; subscriber-mode `PING` returns RESP2 `['pong', payload]` push array.
- Automated Tests: `backend/tests/performanceMaintainabilitySession6.test.ts`
- Verification Evidence: Live `miniredis` process restarted cleanly on `127.0.0.1:6379` and `backend/tests/performanceMaintainabilitySession6.test.ts` verified `-NOPROTO` + subscribed `['pong', 'keepalive']` wire replies (`exit 0`).

### BL-12 — Offline-Safe Self-Hosted Font Loading in Next.js Root Layout

- Module & File Locations: `frontend/src/app/layout.tsx`, `frontend/src/app/fonts/inter-latin-400.woff2`, `frontend/src/app/fonts/inter-latin-600.woff2`, `frontend/src/app/globals.css`
- Current Implementation Status: `VERIFIED`
- Dependencies: `BL-01`
- Acceptance Criteria: Remove build/runtime outbound Google Fonts dependency (`next/font/google` + `fonts.gstatic.com` DNS prefetch) in favour of offline-safe self-hosted font configuration (`next/font/local` with committed `35 KB` WOFF2 assets + metric-matched system fallback).
- Automated Tests: `backend/tests/performanceMaintainabilitySession6.test.ts`
- Verification Evidence: Live Next.js 15 server on `0.0.0.0:3000` responds `200 OK` with self-hosted `/_next/static/media/*.woff2` preload headers and zero external font requests; `npm --prefix frontend run tokens:check` and `npm --prefix frontend run typecheck` exit `0`.

### BL-13 — Build, Prisma Generation, Memory & Bundle Performance Optimization

- Module & File Locations: `backend/scripts/generate-client.mjs`, `backend/scripts/run-typescript.mjs`, `backend/scripts/typecheck.mjs`, `backend/tsconfig.json`, `frontend/next.config.mjs`, `frontend/package.json`
- Current Implementation Status: `IN_PROGRESS` — keep this separate non-breaking workstream outside the production certification slice; no generator change is authorized here.
- Dependencies: `BL-03`, `BL-12`
- Acceptance Criteria: Measure baseline vs post-change wall-clock time and compiler/build output footprint; apply only optimizations backed by measurable before/after improvements without weakening strictness or introducing microservices.
- Automated Tests: `backend/tests/typescriptRunner.test.ts`, `backend/tests/performanceMaintainabilitySession6.test.ts`
- Verification Evidence: (2026-11-04; historical/partial) An earlier strict check passed 1,040 source files / 252 projects before the query-helper path relocation; its post-relocation follow-up stopped at 116/252 and remains incomplete. (2026-11-05 current backend source) `WMPC_TSC_KEEP_CACHE=true npm run typecheck` completed all 1,040 source files / 252 dependency-aware projects, exit 0. The checked run completed on `a67cc089e715abc2c52bf4365854afd7daa2f2bd`; GitHub confirms the final merge tree at `7e291d0` matches PR head `91ad1a5`, while commits after locally checked source `7b6c1f57` changed docs/evidence/portal/tests only, leaving `backend/src` and `backend/tsconfig.json` unchanged; strictness was not weakened and no diagnostics were suppressed. This is local evidence only; PR #167 and the post-merge CI were triggered, but all substantive jobs failed before runner assignment with zero steps, so no hosted typecheck ran. Offline Prisma generation validated 17 schema files (864 models/114 enums); no schema, generator, migration, or application contract was changed. The alternate-generator/type-projection benchmark remains a separate non-breaking POC and is not part of certification.

### BL-14 — Repository Root Documentation Clutter Consolidation

- Module & File Locations: `README.md`, `docs/archive/SPECIFICATION_V49_HISTORY.md`, `backend/scripts/generate-docs-portal.mjs`, `scripts/docs-reference-check.mjs`, `scripts/release-gate.mjs`
- Current Implementation Status: `VERIFIED`
- Dependencies: `BL-01`
- Acceptance Criteria: Relocate non-gated historical/vertical root markdown dumps (including `271 KB` duplicate relocated to `docs/archive/SPECIFICATION_V49_HISTORY.md`) into organized `docs/archive/` and `docs/modules/` subdirectories while preserving all `scripts/release-gate.mjs`-mandated root governance documents, updating every internal reference, and keeping `npm run docs:check` and `npm --prefix backend run docs-portal:check` green.
- Automated Tests: `backend/tests/performanceMaintainabilitySession6.test.ts`, `backend/tests/featureFreezeGovernance.test.ts`
- Verification Evidence: Root `.md` file count measurably reduced from `46` to `24` (`-47.8%`), `168` internal portal docs preserved, and `npm run docs:check` + `npm --prefix backend run docs-portal:check` exit `0`.

### BL-15 — Machine-Readable Production Status & Certification Report Finalization

- Module & File Locations: `docs/ops/production-status.json`, `docs/ops/WMPC_PRODUCTION_CERTIFICATION_REPORT.md`, `docs/CAPABILITY_MATRIX.md`, `backend/scripts/verify-inventory.mjs`, `scripts/release-gate.mjs`
- Current Implementation Status: `VERIFIED`
- Dependencies: `BL-01` through `BL-14`
- Acceptance Criteria: `docs/ops/production-status.json` updated with explicit `NOT_STARTED` / `IN_PROGRESS` / `BLOCKED` / `VERIFIED` / `APPROVED` status matrix clearly separating code-complete (`VERIFIED`), staging-verified (`BLOCKED` until AWS/sandbox secrets supplied), and production-approved (`BLOCKED`), while keeping `releaseStatus: "NOT_PRODUCTION_CERTIFIED"`; comprehensive WMPC Production Certification Report published in `docs/ops/WMPC_PRODUCTION_CERTIFICATION_REPORT.md`.
- Automated Tests: `backend/tests/productionLaunchApprovalSession7.test.ts`, `backend/tests/productionDocumentationStatus.test.ts`, `backend/tests/featureFreezeGovernance.test.ts`
- Verification Evidence: (2026-11-04 baseline) On `6de6645d0f839a9860afe3f2fea2113bed568f26`, documentation/capability, feature-freeze, structural IaC, formatting, and focused tests passed. (local verification on source `7b6c1f57eeb64c6d53c2c01b7641f799d603b0da`; current merge commit `7e291d0` has identical source tree to PR head `91ad1a5`) `npm run docs:check` passed (215 Markdown files, 1,834 repository paths, 340 npm commands, 110 relative links); the docs portal check passed (169 docs / 9 sections / 12 artifacts); `npm run capability:check` passed (23 capabilities / 236 route groups); feature-freeze passed (864 models, 16 schema modules, 497 services, 236 routes, 1,929 OpenAPI paths, 2,392 operations, 324 pages); `npm --prefix backend run security:check`, `npm run infra:check`, and OpenTofu recursive formatting passed. Focused IaC tests passed 12/12 and the eight-file readiness regression passed 44/44. Strict backend TypeScript passed 1,040 files / 252 projects, exit 0; frontend/mobile typechecks and lockfile installs passed. Local npm audit gates passed for backend, frontend, and mobile after fixing two unregistered high advisories; the mobile `image-size` high exception remains active until 2026-11-30. Checkov before/after evidence resolves CKV_AWS_260 in source while four Terraform and one CloudFormation finding instances remain. See [dependency audit before/after evidence](evidence/npm-audit-lockfile-remediation-2026-11-05.json). These local checks do not replace hosted CI, full security closure, provider-backed validation, staging, sandbox, DR or approvals; `releaseStatus` remains `NOT_PRODUCTION_CERTIFIED`.
- Hosted PR and post-merge execution: PR #167 was merged at `2026-11-05T01:57:18Z` as `7e291d0094ce442eee5181338375b2337b73b53e`; its head was `91ad1a5ee35a2577fbec6d6d9dcd62d268f3f2b1`, with an identical tree. Four PR-head CI/frontend-preview pairs were observed across heads `e8f7ca1`, `5b0a4cc`, `3b5b29d`, and `91ad1a5`. All CI attempts had seven substantive jobs fail before runner assignment with zero steps and skipped release gates; preview builds failed with zero steps and deployments were skipped. Latest post-merge CI `41951955661` also has seven zero-step failures and a skipped release gate; its annotation still cites account payment/spending-limit restriction. Release-artifacts `41951966142` and staging `41951974423` were skipped with zero steps. Rerun CLI refused; direct API returned 403. Artifacts were empty and all 11 PR #167/post-merge log retrievals returned EOF. The draft follow-up PR #168 run `41954103259` again had seven zero-step failures and a skipped gate under the billing restriction; its logs returned EOF and artifacts were empty. See [PR #167/post-merge evidence](evidence/github-pr-167-ci-2026-11-05.json) and [PR #168 follow-up evidence](evidence/github-pr-168-ci-2026-11-05.json).
