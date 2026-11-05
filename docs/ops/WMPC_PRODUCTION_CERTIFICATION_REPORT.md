# WMPC Production Certification Report

**Assessment date:** 2026-11-04
**Branch:** `arena/b62d3414-wmpc`
**Base commit:** `41d1e83020d7fdef9ad5af622e1224f34c9433a5`
**Status:** **NOT READY** — `NOT_PRODUCTION_CERTIFIED`
**Machine-readable ledger:** [`production-status.json`](production-status.json)
**Scope reference:** [`production-stabilization-backlog.md`](production-stabilization-backlog.md)

> This assessment includes the current worktree on top of the listed base commit. Strict backend typecheck passed locally. No provider credentials were used; no AWS deployment, provider request, financial transaction, staging smoke test, hosted restore, or production approval was performed. Local/static evidence is explicitly not treated as sandbox, AWS staging, DR, or production evidence.

## 1. Executive disposition

WMPC is **NOT READY** for a controlled pilot or production. The platform-wide feature freeze remains active. No capability was activated or certified in this assessment, `certifiedCapabilities` remains empty, and live payments remain disabled. The approved *target* launch scope is marketplace; vendor registration/management; catalogue; cart; checkout; Paystack/Flutterwave; wallet/escrow; verified vendor payouts; orders/delivery. That scope is not a certification or commercial approval.

The three requested evidence gates remain open:

- **BL-05 — AWS staging:** the current staging workflow was skipped before any job step. OpenTofu formatting and source scans ran, but provider initialization could not reach the OpenTofu registry; validation failed because providers were unavailable. There is no validated configuration, plan/apply, deployed AWS evidence, or staging smoke report.
- **BL-07 — external providers:** the latest visible provider workflow failed before runner assignment because GitHub Actions billing/spending limits prevented jobs from starting. There are no credentialed sandbox reports for Paystack, Flutterwave, Nigerian providers, S3/ClamAV, email, or AI.
- **BL-10 — hosted AWS RDS PITR:** no hosted DR run or restore evidence was found. Local PostgreSQL could not start in this sandbox; historical local restore notes are not AWS DR certification.

### Readiness by evidence tier

| Tier | Current status | What the evidence supports |
|---|---|---|
| Code complete | **PARTIAL** | Certification evidence partitioning and AWS IAM/network/RDS/S3/KMS hardening are in the worktree. Five Terraform Checkov findings and one CloudFormation log-sink finding remain; AWS policy simulation and provider-backed Terraform validation are blocked. |
| Locally verified | **PARTIAL** | Strict backend typecheck passed across 1,040 source files and 252 projects; a targeted Vitest run passed 114 tests with 10 DB-gated flight-booking tests skipped. Infrastructure contract tests, structural validation, OpenTofu formatting, Checkov scans and CloudFormation lint ran locally. |
| Provider sandbox certified | **NOT RUN** | No provider secrets or sandbox calls; the no-credential run below proves only fail-closed report generation. |
| AWS staging verified | **NOT RUN** | No AWS CLI/credentials or hosted runner execution; staging workflow jobs were skipped. |
| Hosted disaster recovery verified | **NOT RUN** | No RDS snapshot/PITR restore, RTO/RPO measurement, or AWS evidence artifact. |
| Production approved | **NOT APPROVED** | No business, security, compliance, accessibility, operations, or production release approvals were supplied. |

## 2. Feature freeze and launch scope

`node scripts/verify-feature-freeze.mjs` passed against the repository baseline: **864 Prisma models, 114 enums, 497 backend services, 236 routes, 1,929 OpenAPI paths, 2,392 operations, and 324 frontend pages**. The capability matrix contains **23 capabilities** and **236 route groups**. The freeze and capability gates are local checks, not hosted evidence.

No schema, migration, feature flag, or business-vertical activation was made. The initial launch scope is recorded as a target only; commercial approval and technical certification are still required before enabling individual capabilities. Gift-card buyback and any other uncontracted or uncertified vertical remain disabled and are deferred rather than treated as launch scope. No real payment keys or live financial actions were used.

## 3. BL-05 — AWS staging assessment

### Hosted evidence and GitHub Actions availability

- CI run [`41482020932`](https://github.com/subwindels-hash/WMPC/actions/runs/41482020932), created 2026-11-02, ran on `main` at the base commit above. All substantive jobs ended with **zero steps and no assigned runner**. GitHub check annotation `125402545981` says jobs were not started because recent account payments failed or the spending limit needs to be increased. The release-gate job was skipped. This is an account/billing block, not a passing or code-level CI result.
- Staging run [`41482054198`](https://github.com/subwindels-hash/WMPC/actions/runs/41482054198) had both “Validate staging configuration” and “Migrate and deploy staging” **skipped with zero steps** after the upstream release-artifacts workflow failed. It provides no staging evidence.
- The latest visible provider run [`40484022059`](https://github.com/subwindels-hash/WMPC/actions/runs/40484022059), from 2026-10-27, failed before runner assignment for all seven provider jobs. Annotation `122121171421` reports the same payment/spending-limit restriction. It contains no provider checks or artifacts.
- No hosted disaster-recovery run was found in the inspected workflow history. The only GitHub environment visible to the integration was `provider-certification`; `staging` and `disaster-recovery` were not present in that listing. Actions variables, secret values, permissions, and self-hosted runner inventory could not be inspected because the GitHub API returned 403. **Do not infer that a secret exists or is absent from that denial.**
- The account owner must restore Actions billing/spending capacity and rerun workflows on the current branch. No hosted check has tested this worktree.

### Source hardening completed — not an AWS deployment

- **Deployment IAM:** removed the bootstrap `AdministratorAccess` attachment. The GitHub deploy role remains OIDC-trusted only for the protected `staging` environment and now uses an explicit inline action allowlist with staging-name scopes for state, IAM, S3, SSM, logs, ECR and ECS. Some EC2 and AWS service APIs still require `Resource: "*"` and are region/action constrained; the policy has **not** been IAM-simulated or approved. Treat it as a review candidate, not verified least privilege.
- **Terraform state:** the bootstrap now creates a retained, versioned, public-access-blocked state bucket encrypted by a rotating customer-managed KMS key, enables access logging to a separate private bucket, and enables point-in-time recovery plus CMK encryption for the DynamoDB lock table. The terminal access-log bucket cannot log to itself and remains a Checkov finding; an approved central archive or documented approval is still required. Bootstrap changes are not applied.
- **Runtime secrets:** database URL, Redis URL, and JWT SecureStrings now use a dedicated rotating KMS key. ECS task-execution access is explicit for ECR pulls, CloudWatch logs, environment-scoped SSM reads and the runtime-secret key; the AWS-managed broad ECS execution policy was removed. External provider parameters must use the emitted `runtime_secrets_kms_key_arn`. No secret values were added to source.
- **RDS:** the `db_multi_az` default and staging example now enable Multi-AZ. Source also enables PostgreSQL TLS enforcement (`rds.force_ssl`), PostgreSQL/upgrade log exports, enhanced monitoring, IAM database authentication, Performance Insights, CMK storage encryption and seven-plus-day PITR retention. This raises staging cost and needs cost-owner approval; none of it is live evidence.
- **Network segmentation:** VPC Flow Logs are encrypted and retained; the default security group is managed without allow rules; public subnets no longer auto-assign public IPs; security groups have descriptions; ALB egress is limited to app target ports; app egress is limited to PostgreSQL, Redis, HTTPS, and SMTP submission ports. DB and Redis ingress are separate source-SG rules from the ECS tier. These are source definitions, not observed AWS rules.
- **Edge and containers:** ALB access logging, deletion protection, invalid-header dropping, TLS 1.2/1.3 policy, WAFv2 association, managed common/known-bad/anonymous-IP rules, per-IP rate limiting and redacted WAF logs were added. ECS task containers now set read-only root filesystems with explicit ephemeral writable mounts. WAF false-positive behaviour, ClamAV writes, frontend cache writes, log redaction and service startup still require staging smoke tests before use.
- **S3/ECR/Redis:** uploads use a dedicated CMK, public-access blocks, ownership controls, TLS-only bucket policy, versioning and server-access logging; ECR repositories use CMK encryption; Redis has TLS/auth and a seven-day snapshot window. S3 replication and the terminal log-bucket encryption/retention disposition remain open.

### Actual local validation results

- **Strict TypeScript:** `WMPC_TSC_KEEP_CACHE=true npm run typecheck` passed with exit code `0` across **1,040 source files / 252 projects**. Strict compiler settings were preserved; no diagnostics were suppressed.
- **Targeted local tests:** 114 passed, 0 failed; 10 database-gated `flightBooking.test.ts` tests were skipped. After the IaC edits, `npx vitest run --maxWorkers=1 tests/stagingInfrastructure.test.ts tests/providerCertification.test.ts` passed **17/17** tests.
- **Structural IaC check:** `npm run infra:check` passed. This parses the repo's YAML/Helm templates and checks Terraform structure; it is not provider-schema validation.
- **OpenTofu formatting:** OpenTofu v1.6.2 (temporary `opentofu-dist-linux-x64@1.6.2-4` npm distribution) passed `tofu fmt -check -recursive infra/terraform/aws`.
- **CloudFormation lint:** `cfn-lint` v1.59.0 passed on `infra/bootstrap/aws-staging-state.yaml` with no lint findings.
- **Checkov 3.4.3 offline scan (rescanned 2026-11-04 after the bootstrap IAM-action corrections):** Terraform parsed **135 resources**, with **379 passed / 5 failed / 0 skipped / 0 parser errors**. The bootstrap template parsed **8 resources**, with **39 passed / 1 failed / 0 skipped / 0 parser errors**. These are static policy results only.
- **Remaining Terraform Checkov findings:** `CKV_AWS_260` public port 80 is retained for the existing HTTP-to-HTTPS redirect; removing it would change behaviour and needs an owner decision. `CKV_AWS_378` is the private ALB-to-backend HTTP hop; the backend does not currently terminate target-side TLS and no application change or exception was approved. `CKV_AWS_144` cross-region replication is not configured for the uploads and audit-log buckets pending DR/data-residency and cost approval. `CKV_AWS_145` remains on the audit-log bucket because ALB/S3 access-log delivery requires SSE-S3 rather than SSE-KMS. The bootstrap's single `CKV_AWS_18` finding is the terminal state-access-log bucket, which cannot log to itself; an approved central log archive is needed to clear it. No findings were suppressed.
- **OpenTofu initialization and validation:** `tofu init -backend=false -input=false -lockfile=readonly` failed resolving both `hashicorp/aws` and `hashicorp/random` because the runner could not connect to `registry.opentofu.org` (EOF). `tofu validate` then failed with “Missing required provider.” No `terraform` binary is available. **Terraform/OpenTofu validation has not passed.** A plan was not run because validation failed; no AWS API call, plan, apply or deployment occurred.

### Disposition and approvals

**BL-04: IN PROGRESS. BL-05: BLOCKED.** The largest source blockers were reduced, but infrastructure is not validated or ready to deploy. Required before any apply: (1) restore GitHub Actions billing and configure/review protected staging variables; (2) AWS account/security review plus IAM permission simulation of the scoped deployment role; (3) cost-owner approval for Multi-AZ RDS, NAT, Redis, KMS, WAF and log retention; (4) owner disposition for the five remaining Terraform and one CloudFormation Checkov findings, including the terminal log sink; (5) obtain provider-registry access or an approved runner/cache and successfully run `init`, `validate`, then generate and independently review a plan; (6) only after those gates pass, deploy isolated staging and collect ECS/RDS/Redis/workers/storage/monitoring/smoke/rollback evidence. No approval is inferred from the source changes.

## 4. BL-07 — external provider certification

### What was locally verified

The runner still writes the combined Nigeria reports and now also writes individual JSON/Markdown slices for **VTPass, Twilio, Vonage, Airalo, 1GLOBAL, and Reloadly**. The 1GLOBAL report maps the existing legacy `truphone` check prefix to `1global`; the shared capability-registry check appears in every slice. Tests cover provider isolation, the mapping, shared evidence, and provider-local skips.

A safe report-generation exercise was run with an empty environment, only a synthetic loopback `DATABASE_URL`, Nigeria connectivity mode, and mutations disabled. No provider credentials were supplied. The runner made no provider certification call, wrote all six individual JSON/Markdown pairs plus the existing combined report, recorded six missing-credential failures and the shared registry pass, and exited non-zero as designed. This validates fail-closed reporting only; it is **not** a credentialed provider result.

### Per-integration disposition

| Integration | Local test evidence | Sandbox/live outcome |
|---|---|---|
| Paystack | Adapter/payment verification and webhook contract tests pass locally. | **Not run.** No approved sandbox key, completed sandbox checkout, or provider report. Do not use live keys. |
| Flutterwave | Adapter/payment verification and webhook contract tests pass locally. | **Not run.** No approved sandbox key or completed sandbox checkout/report. Do not use live keys. |
| VTPass | 15 adapter tests pass; certification runner refuses missing sandbox configuration. | **Not run.** No authenticated sandbox call or top-up; mutation path was not invoked. |
| Twilio | 16 adapter tests pass; configured number-provision/release operation remains a permanent skip. | **Not run.** No sandbox account call or number provisioning. |
| Vonage | 14 adapter tests pass; configured number-provision/release operation remains a permanent skip. | **Not run.** No sandbox account call or number provisioning. |
| Airalo | 7 adapter tests pass; eSIM order issue remains a permanent skip. | **Not run.** No sandbox call, eSIM issue, or purchase. |
| 1GLOBAL (legacy Truphone) | 7 adapter tests pass; report mapping is covered locally. | **Not run.** No sandbox credentials or subscription usage evidence. |
| Reloadly | 4 adapter tests pass; top-up remains a permanent skip. | **Not run.** No authenticated API call or top-up. |
| S3 / ClamAV | Local S3/ClamAV contract tests pass, including EICAR rejection and fail-closed scanner behavior. | **Not run.** No AWS role, bucket round-trip, or hosted malware endpoint was exercised. |
| Email / AI | Only repository contract/unit evidence is available. | **Not run.** No credentialed SMTP delivery, bounce evidence, or hosted AI endpoint result. |

The adapter tests are mocked/local tests, not provider certification. The Nigerian dry run intentionally failed configuration checks, so it cannot be counted as a pass for any integration. No sandbox mutations, refunds, top-ups, number provisioning, eSIM issuance, real financial transactions, or production credentials were used. `full` mode and any sandbox mutation require an explicit approved fixture and protected-environment reviewer approval.

**BL-07 status: BLOCKED.** Dependencies: GitHub Actions billing fixed; protected provider environment with reviewer rules; approved sandbox credentials provisioned only in GitHub environment secrets; `CERTIFICATION_AWS_ROLE_ARN` and matching S3 bucket/region configured; malware and AI private endpoints reachable through an approved runner; per-provider sandbox fixtures and reports archived. Provider owners must separately confirm commercial authorization/contracts before any capability is enabled.

## 5. BL-10 — hosted AWS RDS snapshot/PITR

`hostedDisasterRecovery.test.ts` (5 tests), `drIntegrity.test.ts` (19), and `drRestoreDrillScript.test.ts` (12) passed as local workflow/script contract tests. They do not restore an AWS database.

The embedded PostgreSQL startup attempt exited before the server initialized: bundled `libpq.so.5` and `libicuuc.so.60` runtime dependencies were unresolved. As a result, the four database-gated security/DR tests in `securityAndDisasterRecoverySession5.test.ts` and the payment webhook DB integration test were skipped in the current targeted run. No local DB-backed restore was executed in this assessment. Repository documentation records an earlier local 864-table restore result, but that historical local result was not rerun here and is not hosted AWS evidence.

No RDS snapshot restore, point-in-time restore, isolated restore instance, in-VPC verifier, S3 artifact, measured RTO, or measured RPO exists for this assessment. The Terraform DR configuration and workflow are source only.

**BL-10 status: BLOCKED.** Dependencies: BL-05 staging and a protected DR environment/role; RDS PITR/backup configuration; isolated restore target; DB operations reviewer. Required evidence: snapshot and PITR restore URLs/identifiers/timestamps, `dr-hosted-verify` checksums/invariants, RTO/RPO measurements, and retained redacted AWS artifact. Do not substitute local backup evidence.

## 6. Tenant, financial, webhook, withdrawal, and secrets controls

| Control | Current local evidence | Current limit / disposition |
|---|---|---|
| Tenant context / FORCE RLS | `forceRlsCutoverScript.test.ts` (7) and `tenantIsolation.test.ts` (21) passed; structural security scan passed. | Real PostgreSQL RLS read/write probes and runtime-role attributes were not observed in this assessment. DB-gated tests were skipped because embedded PostgreSQL could not start. |
| Runtime `wmpc_runtime` least privilege | Source guard and security posture checks pass; task-execution SSM access is environment-scoped and the duplicate task-role grant was removed. The bootstrap deployment role no longer attaches `AdministratorAccess`; an explicit action allowlist is in source. | No live PostgreSQL role inspection, deployed AWS IAM policy evaluation, or IAM simulation. Some deployment actions still use region-scoped `Resource: "*"`; account/security approval remains required. |
| Ledger / wallet / escrow | Local payment, tenant/escrow contract tests pass; `tenantIsolationEscrowLifecycle.test.ts` (3) passed. | The DB-backed session-5 financial invariant test was skipped; no live double-entry reconciliation, wallet settlement, or escrow lifecycle was executed. |
| Payment webhooks / replay | Local payment adapter/verification and signature tests passed, including provider HMAC/timestamp contracts. | One payment webhook DB integration test was skipped. No provider-originated webhook or DB-backed replay/settlement check was performed. |
| Withdrawal / vendor payout approval | `giftCardInstantWithdrawalPolicy.test.ts` (8) and `vendorPayoutPolicy.test.ts` (29) passed. | Policy tests are not live payout evidence. No bank/provider payout or real financial transaction was executed. Keep payout approval gates enabled. |
| Secret encryption | Offline AES-256-GCM/key/tamper tests and `security:check` passed. | No production key was read or rotated. Terraform state includes generated DB/JWT values; bucket IAM/TLS and KMS policy are not AWS-verified. |
| Staging financial isolation | `stagingIsolationGuard.test.ts` (4) and `stagingPreflight.test.ts` (4) passed. | No real staging environment/key set was loaded. Runtime isolation is not hosted evidence. |

Overall, deterministic source/unit checks support the intended controls, but the **database-backed isolation, ledger, escrow, and replay controls remain unverified for this release assessment** until run against an approved non-production PostgreSQL environment. No control is marked production-approved.

## 7. Local verification summary

The following results were observed locally on this worktree; overlapping test runs are not added together:

- **Strict backend TypeScript:** `WMPC_TSC_KEEP_CACHE=true npm run typecheck` passed with exit code `0` across **1,040 non-declaration source files / 252 dependency-aware projects**. Original strict compiler settings were retained; all selected files were covered and no diagnostics were suppressed. The runner implementation and strict source fixes are in this worktree, not covered by hosted CI.
- **Latest targeted local tests:** 114 tests passed, 0 failed; 10 database-gated `flightBooking.test.ts` tests were skipped. These are not provider certification or a full DB-backed financial/marketplace journey.
- **IaC-specific tests after edits:** `npx vitest run --maxWorkers=1 tests/stagingInfrastructure.test.ts tests/providerCertification.test.ts` passed **17/17** tests. This is structural contract evidence only.
- **Certification-ledger/typecheck-runner regression:** six targeted test files (production documentation/status, staging infrastructure, provider report generation, TypeScript graph and compiler runner) passed **49/49** tests after the final JSON/report updates. No AWS or external-provider calls were made.
- **Provider-adapter-specific run:** 8 files, 101 tests passed, 0 failed, 0 skipped (Paystack/Flutterwave verification plus VTPass, Twilio, Vonage, Airalo, 1GLOBAL/Truphone and Reloadly adapter contracts). These use unit/mocked transport, not external accounts.
- **Infrastructure structure:** `npm run infra:check` passed; CloudFormation YAML, Helm templates, Dockerfile and Terraform structural checks ran. `cfn-lint` v1.59.0 passed on the bootstrap template. OpenTofu `fmt -check` passed. Checkov 3.4.3 reported Terraform **379 pass / 5 fail** and CloudFormation **39 pass / 1 fail**, with no parser errors; the exact remaining policy findings and their required owner decisions are recorded in BL-05 above.
- **Terraform-compatible initialization/validation:** OpenTofu v1.6.2 `init` failed because the runner could not connect to `registry.opentofu.org` to download the AWS and Random providers. `tofu validate` consequently failed with missing providers. No `terraform` executable is present. No plan was generated because validation did not succeed. No AWS apply or resource inspection occurred.
- `npm run security:check` previously passed across **1,032 backend source files and 11 rules**; `npm run observability:check` passed (33 panels, 25 alerts, 6 services, 4 exporters). These static checks do not establish live AWS controls.
- Offline Prisma generation and schema/baseline checks passed: 17 schema files (root plus 16 domain modules), **864 models / 114 enums**, generated client in about 10.8 seconds; baseline comparison has 864 tables, 9,876 columns, 550 unique indexes, 1,868 indexes, 430 foreign keys and 1 partial unique index. No generator, schema, migration or application contract change was made for the typecheck work.
- Embedded PostgreSQL did not start in the earlier local attempt because `libpq.so.5` and `libicuuc.so.60` were unresolved. The latest targeted run skipped ten DB-gated `flightBooking.test.ts` tests. No local DB-backed restore, live ledger reconciliation, hosted provider call or real financial transaction was performed.
- Documentation, capability matrix, feature-freeze, and generated artifacts have local checks, but are not hosted evidence. `git diff --check` is rerun at the end of this worktree assessment.

## 8. Separate Prisma performance workstream (non-breaking)

This workstream remains separate from production certification. The generated Prisma client occupies about **73 MiB** under `node_modules`; `index.d.ts` is **62,043,653 bytes**. The locked Prisma version is 6.19.3. No schema, generator, projection, migration or application-contract change was made. Preserve all **864 models, 16 domain modules, migrations, and contracts**; any generator/projection alternative remains a separately reviewed, non-breaking POC.

**Strict TypeScript memory investigation and resolution (2026-11-04):** the effective cgroup limit is **3,997,061,120 bytes (~3.72 GiB)** with no swap. Earlier single-program runs at 2,048/3,072 MiB and the old byte-balanced eight-shard runner OOMed without diagnostics. An AST import-graph analysis of the earlier 1,032 non-declaration source files found 4,082 local import edges; 267 source files (228 services) were shared by all eight byte-balanced shards. Their source closures were 498, 479, 459, **1,028**, 507, 479, 441, and 447 files; the shard containing `src/index.ts` reached 1,026 files and `src/routes/index.ts` reached 1,015. Each shard could reach 196–344 Prisma-client importers. The analyzed graph had 917 SCCs, three multi-file cycles, and a largest SCC of 114 files. These results explain why byte-balanced roots did not bound the actual compiler Program.

The recovery is implemented in `backend/scripts/typecheck.mjs`: it resolves local TypeScript imports, groups SCCs without splitting cycles, creates dependency-aware declaration-only reference projects, and compiles one project at a time so compiler memory can be reclaimed. The completed graph selected **1,040 source files**, 1 global declaration file and 2 global-support sources across **252 projects**, with at most 9 assigned source files in a project. A source-coverage audit requires each selected source file to be assigned exactly once; global declarations are included; original strict compiler options remain in force. The measured high-cost entrypoints (`vendorSettlement.service.ts` and `order.service.ts`) receive the larger 2,560 MiB heap when available; `queue/queue.ts`, affiliate query projections, and payout/settlement type units are isolated rather than inflating neighboring projects. The three affiliate query helpers now live under `src/queries/affiliateSettings` rather than increasing the frozen service-module inventory; no feature or application contract changed.

`WMPC_TSC_KEEP_CACHE=true npm run typecheck` completed successfully on **1,040 source files / 252 projects**, exit `0`, before the three query helpers were relocated from `src/services/` to `src/queries/` to preserve the frozen 497-service inventory. A follow-up full run after that path-only relocation was started; the shell wait limit expired at project 116/252 and the remaining run was stopped, so it is **not** counted as a second full-pass result. The changed query/affiliate projects are in the completed portion of that follow-up, and the post-relocation project-graph/typecheck-runner test suite passed. The original full pass remains the completed full-check evidence; this is not hosted CI, DB-backed verification, or production approval.

A separate benchmark of alternate Prisma generators or bounded-context type projections has **not** run; keep it non-breaking and outside certification until separately approved.

## 9. Required interventions and approvals

1. **GitHub account owner:** resolve payment/spending-limit restriction, verify Actions runner availability, then rerun CI, release artifacts, staging, provider certification, and DR workflows against the current branch. Confirm each job receives a runner and produces steps/artifacts.
2. **AWS account owner / security:** establish a dedicated non-production account, approve budget, review and IAM-simulate the new explicit staging deployment policy, create protected `staging` and DR environments, and approve state-bucket IAM/TLS/KMS plus terminal log-archive requirements. Apply the separate prefix-scoped provider-certification S3 role only in its protected environment.
3. **Platform/database operations:** decide and fund RDS Multi-AZ; run actual Terraform validate/plan/apply with review; verify network rules, runtime IAM, SSM resolution, migrations, service health, staging smoke, and rollback.
4. **Provider owners / commercial approver:** supply approved sandbox-only credentials through protected GitHub environment secrets (never chat), signed contracts/authorization for initial-launch providers, and safe sandbox fixtures. Require a reviewer before any mutation. Do not use production keys or execute live money movement.
5. **Database operations:** restore an approved non-production PostgreSQL test environment and rerun tenant RLS, runtime-role, ledger, wallet/escrow, webhook replay, withdrawal/payout integration, and local DR checks. Then complete a distinct hosted RDS snapshot/PITR drill and record RTO/RPO.
6. **Governance and product owner:** complete independent security, privacy/compliance/legal, accessibility, provider-commercial, and launch-scope approvals. Enable only individually approved and technically certified capabilities; leave all other verticals disabled.
7. **Performance owner (separate workstream):** the strict backend check now passes locally via the dependency-aware project-reference runner. Separately benchmark the existing Prisma generator against candidate alternatives and bounded-context type projections without changing production contracts; no generator optimization or schema change is authorized by this certification work.

## Final recommendation

**NOT READY.** Keep production traffic and live payments disabled. Continue the feature freeze. BL-05, BL-07, and BL-10 remain blocked; database-backed security and financial controls need a fresh non-production run; commercial, governance, and production approvals remain outstanding. A successful local test, generated report, or historical local restore must not be represented as provider sandbox certification, AWS staging verification, hosted DR, or production approval.

## 10. Stabilization update — 2026-11-05 (branch `arena/bc854844-wmpc`)

**Status: unchanged — NOT READY / `NOT_PRODUCTION_CERTIFIED`.** Nothing in this section certifies a capability, activates a provider, or approves production. Live payments and transfers remain disabled.

Work in this window (commits on `arena/bc854844-wmpc`):

- **Audit-log access (`2ebfca0`):** the audit-log router requires `ADMIN`/`SUPER_ADMIN`; the DELETE route is removed; the POST actor comes from the authenticated user. Verified by `auditLog.test.ts` and `auditLogAccessDb.test.ts` (33/33).
- **Fresh-DB test baseline (`f884a9c`):** identity-sequence realignment in `tests/dbGate.ts` (`SEQUENCE_SYNC_TABLES`); generated OpenAPI, GraphQL and SDK artefacts regenerated after the DELETE removal; `inventory` count fixed. Last full run: 476 files, 25 failing; 5,938 tests, 28 failing, 5,760 passing, 150 skipped.
- **SBOM (`55905644`):** regenerated from the four npm lockfiles; `--check` passes; component set equals the lockfile set. Known limitations are listed in the commit message and not fixed (106 duplicate workspace/purl pairs; root and SDK lockfiles not covered).
- **Feature-freeze exception (`8af16127`):** the audit-log exception links to `docs/ops/owner-tickets/FF-2026-11-05-audit-log-delete.md`. GitHub issue creation was refused for the integration token, so the in-repo ticket is the record. **Owner sign-off is pending.**
- **API reference fingerprints:** five pins are mismatched. Analysis in `docs/ops/api-reference-fingerprint-review-2026-11-05.md` finds them runtime-equivalent or type-only. **Pins not updated; approval pending.**
- **Ledger immutability:** parked in `backend/prisma/pending/` and **not applied**. Applying its triggers to the shared test database breaks 19 finance suites until test isolation is redesigned.

Test classification (`docs/ops/test-failure-classification-2026-11-05.md`) and blockers that matter for any pilot:

- **Confirmed authentication defect — fixed in `2eb5f44b` (see Section 11).**
- **Confirmed authorization defect — fixed in `30f117a8` (see Section 11).**
- **Test-harness defect:** 12 DB suites fail in `beforeAll` because the runtime role cannot `setval` on identity sequences. Their functional coverage is therefore not verified.
- **Content and governance gates:** documentation drift, fingerprint pins, the BL-04 verification-evidence gap, and two infrastructure-text gates remain open.
- **Environment:** frontend, `wmpc-ui` and mobile dependencies are not installed in this sandbox, so `designSystemPackage` cannot run here. The full-project typecheck was not completed in this window; the earlier per-project run is not repeated here.

Approvals still required before any readiness claim: owner sign-off on the audit-log feature-freeze exception; approval of the fingerprint review; approval of the refresh-token and assistant-session fixes; a passing DB-backed auth and assistant suite on a fresh database; the Section 9 items above (GitHub runners, AWS staging, RDS PITR, provider sandboxes, governance approvals).

## 11. Security remediation — 2026-11-05 (branch `arena/bc854844-wmpc`)

**Status: unchanged — NOT READY / `NOT_PRODUCTION_CERTIFIED`.** The two confirmed defects below are fixed and regression-tested. Fixes are local-only until pushed. Nothing here certifies a provider, AWS, DR, or production readiness. No live payment or transfer was activated.

### 11.1 Refresh-token identity — `2eb5f44b`

- **Root cause:** refresh JWTs were stored as bcrypt hashes and matched by scanning. bcrypt reads only the first 72 bytes, and for user ids of five or more digits those bytes contain no `tokenId`. Sessions of one user compared equal, so logout could revoke the wrong session and a logged-out token could still rotate.
- **Design:** SHA-256 digest of the exact token string in the existing `UNIQUE` `token_hash` column. Lookup by equality, scoped to the JWT's user, not revoked, not expired. Logout revokes exactly the presented digest. Rotation is a compare-and-set, so a token is redeemed once even under concurrency. No plaintext refresh token is stored. Authentication is not weakened.
- **Migration:** `backend/prisma/migrations/20261105100000_refresh_token_sha256_lookup` (data-only, idempotent, no DDL). It revokes legacy bcrypt rows. A bcrypt match cannot prove which token was presented, so legacy rows cannot be safely accepted or upgraded. **Deployment requirement:** every user signs in once more after deployment. The frontend already redirects to `/login` on refresh failure.
- **Tests:** `tests/refreshTokenSessionDb.test.ts`, 10 tests. Eight fail on the pre-fix code. All pass after the fix. The 8-file auth run: 326 passed.

### 11.2 Assistant session ownership — `30f117a8`

- **Root cause:** the marketplace turn caught the ownership 404, cleared the session, and wrote the transcript to the caller's unverified `input.sessionId`. That id was the victim's session.
- **Design:** ownership requires `id`, `user_id` and `tenant_id` to match the caller. The tenant is the owner's tenant from the database, not the request header. Foreign, cross-tenant, and unknown ids return `404 AGENT_SESSION_NOT_FOUND` with nothing written. Only the caller's own closed session starts a fresh thread. New `appendOwnedTranscript` enforces ownership at the write, inside one transaction. The frontend panel retries once without a stale session id.
- **Tests:** `tests/assistantSessionOwnershipDb.test.ts`, 9 tests. Five fail on the pre-fix code. `assistantKnowledgeDb` 'refuses another customer's conversation…' now passes.
- **Compatibility note:** sessions created before this change with a `tenant_id` different from their owner's tenant are now unreachable (fail closed).

### 11.3 Verification

- **Full backend typecheck:** `WMPC_TSC_KEEP_CACHE=true node scripts/typecheck.mjs` — **exit 0**, all **1,040** source files across **252** projects, run after both fixes (`/tmp/typecheck-full.log`).
- **Full backend test suite** (`vitest run --no-file-parallelism`, DB `wmpc`, after both fixes): **478 files — 456 passed, 22 failed; 5,957 tests — 5,782 passed, 25 failed, 150 skipped.** Previous full run: 476 files / 25 failing; 5,938 tests / 28 failing. The two new test files pass. Three files that were failing now pass (`authPortalDb`, `assistantKnowledgeDb`, `platformSbom`). No file is newly failing. The 22 remaining failures are the pre-existing set in `docs/ops/test-failure-classification-2026-11-05.md` (harness, discovery, content and governance gates, and environment).
- **Frontend:** `frontend/` dependencies are not installed in this sandbox, so the frontend was not type-checked. `PlatformAssistantPanel.tsx` parses cleanly (TypeScript transpile, 0 diagnostics).

### 11.4 API fingerprints — not updated

`backend/docs/api-reference-review.json` now has **6 mismatched pins of 74**. The five pre-existing ones are unchanged (`src/config/database.ts`, `src/middleware/developerApiAuth.middleware.ts`, `src/services/event.service.ts`, `src/services/order.service.ts`, `src/services/product.service.ts`). The sixth is `src/services/auth.service.ts`, which this fix changed. **No pin was updated.** Formal review acceptance is required before any pin is refreshed.

### 11.5 Remaining risks

- Access tokens issued before deployment stay valid until their own expiry (short-lived).
- No refresh-token family revocation on reuse: a replayed rotated token is rejected, but the sibling sessions of that user are not revoked.
- Assistant sessions with a tenant mismatch from before this change are unreachable; they are purged by retention anyway.
- Discovery, name-resolution, and content tests still fail. Twelve DB suites cannot run their fixtures under the runtime role (sequence privilege), so their coverage is not verified.
- The draft-content test asserts that the query is not echoed back; it does not check the draft's body. It needs tightening before it can be relied on.
- Live payments, transfers, and provider calls: unchanged and still disabled. No provider, AWS, DR, or staging evidence was produced.

### 11.6 Production certification status

**NOT READY — `NOT_PRODUCTION_CERTIFIED`.** Both confirmed security defects are fixed and tested. Sections 1 to 9 of this report still apply. Before any readiness claim: owner review of the fingerprint pin, frontend typecheck in an environment with dependencies, the 12 harness-blocked suites, the discovery and content failures, the Section 9 infrastructure and provider items, and the approvals listed in Section 9.


## 12. Verification addendum — 2026-11-05 (branch `arena/bc854844-wmpc`)

**Status:** **NOT READY — `NOT_PRODUCTION_CERTIFIED`** (unchanged). **DRAFT.** Sections 1 to 11 still apply except where this addendum states otherwise.

Passing local tests do not establish production certification. Everything below is local, on disposable databases, or read-only. No shared or production database was written to, nothing was pushed or deployed, no production migration was run, and no production session was revoked.

### 12.1 What changed in this phase

| Item | Result | Evidence |
|---|---|---|
| Blocker record | Rewritten as current record (DRAFT). Lists unpushed commits by count taken from git. | `docs/ops/production-blockers-2026-11-05.md` |
| Machine-readable status | Verification block and six open items added. `asOf` set to 2026-11-05. BL-05, BL-07, BL-10 remain `BLOCKED`. BL-08, BL-09, BL-13 unchanged. `lastVerifiedCommit` (hosted CI commit) unchanged. | `docs/ops/production-status.json`; `productionDocumentationStatus` and `productionLaunchApprovalSession7` pass (17/17, with `providerCertificationNigeria`). |
| Runtime-role ledger grant | Finding confirmed. Candidate revoke migration proven on disposable PostgreSQL 17 only. **Not** added to the migration set. | `docs/ops/runtime-role-ledger-remediation-2026-11-05.md`; `docs/ops/proposals/20261105120000_runtime_role_ledger_revoke.proposal.sql` |
| Fingerprint pins | Six pins reviewed individually. **No pin changed.** | `docs/ops/fingerprint-approval-register-2026-11-05.md` |
| Reconciliation | v2 script verified on a disposable matrix (21 rows) and a `psql ON_ERROR_STOP=1` path (6 cases). Not run on any shared or production database. | `docs/ops/reconciliation-verification-report-2026-11-05.md` |
| Refresh-token family policy | Proposal and pending specifications only. No implementation. | `docs/ops/refresh-token-implementation-proposal-2026-11-05.md` |

### 12.2 Test results on current HEAD

- **Backend full suite** (`e035fadc` code, disposable clone): 483 files (3 failed, 1 skipped); 5988 tests (4 failed, 5970 passed, 14 skipped, which include 5 pending family-policy specifications). Failing: `featureFreezeGovernance` (three non-canonical statuses), `publicApiReference` (two tests; six pins), `securityAndDisasterRecoverySession5` (runtime role holds ledger grant; fixed only by the unapplied candidate). Log: `docs/ops/backend-test-results-2026-11-05.md`.
- **Intermittent, not reproduced in isolation:** `vendorPayoutFundingDb`, `vendorPayoutEngineDb`, `notificationQueueDeliveryRlsDb`. Each passed alone. The probable cause (shared queue drain) is not demonstrated.
- **Frontend** (`c735c436`): typecheck PASS; lint 0 errors (1 warning pre-existing on `origin/main`); `next build` PASS; unit tests 15 failing in 7 files, the same set as `origin/main` (pre-existing).

### 12.3 What is not claimed

- Prisma migration compatibility is **not** claimed. The native Prisma engine could not be run here. Verification used a patched scratch adapter, and the production configuration was not verified.
- No API fingerprint is approved.
- No refresh-token policy is approved or implemented.
- No external evidence was supplied for BL-05 (AWS staging), BL-07 (provider sandbox) or BL-10 (hosted RDS snapshot/PITR). All three remain **BLOCKED**.
- Hosted CI run `41482020932` remains blocked by GitHub Actions billing; it is not a code result.

### 12.4 Owner decisions outstanding (none granted)

1. Runtime-role grant: Option A (migration) or Option B (runbook), per environment; confirm which environments hold the grant.
2. Six fingerprint pins, each individually (pin 3 only as a repair with regression test).
3. Reconciliation: which environments, and the local `wmpc` database (v1 or v2).
4. Refresh-token family policy, grace window, migration approval, and the change to the test at line 113.
5. Backlog status vocabulary (BL-08, BL-09, BL-13); feature-freeze exception `FF-2026-11-05`; acceptance of one-time re-login.
6. Frontend pre-existing unit-test failures: accept or fix separately.
7. Push of the local unpushed commits (**not authorised**); production migration and session revocation (**not requested**).

### 12.5 Deployment approval

**Not requested.** Verification tasks are not complete. Deployment approval will not be requested until they are.
