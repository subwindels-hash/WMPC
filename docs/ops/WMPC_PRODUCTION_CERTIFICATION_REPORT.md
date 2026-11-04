# WMPC Production Certification Report

**Assessment date:** 2026-11-04
**Assessment branch:** `arena/b11e69a9-wmpc`
**Production source commit assessed:** `6de6645d0f839a9860afe3f2fea2113bed568f26` (PR #166 merge commit)
**PR #166 source head:** `d4ec75f5d012d0c2bc706181ff0cb5497d124b35`; merged at `2026-11-04T22:49:29Z`
**Original PR base:** `41d1e83020d7fdef9ad5af622e1224f34c9433a5`
**Status:** **NOT READY** — `NOT_PRODUCTION_CERTIFIED`
**Machine-readable ledger:** [`production-status.json`](production-status.json)
**Scope reference:** [`production-stabilization-backlog.md`](production-stabilization-backlog.md)

> The production source baseline was PR #166 merge commit `6de6645d0f839a9860afe3f2fea2113bed568f26`; this follow-up changes only readiness documentation and the governance-test contract. The latest post-merge CI run on the source SHA had seven substantive jobs fail before runner assignment with zero steps; the release gate was skipped because of the GitHub account billing/spending-limit annotation. The full strict TypeScript pass recorded earlier predates the affiliate query-helper relocation; its follow-up stopped at project 116/252. No complete strict check ran on this merge tree. Local/static checks are not hosted CI, provider sandbox, AWS staging, DR, or production evidence. No provider credentials, AWS calls, financial transactions, deployment, hosted restore, or production approval were used/performed.

## 1. Executive disposition

WMPC is **NOT READY** for a controlled pilot or production. The platform-wide feature freeze remains active. No capability was activated or certified in this assessment, `certifiedCapabilities` remains empty, and live payments remain disabled. The approved *target* launch scope is marketplace; vendor registration/management; catalogue; cart; checkout; Paystack/Flutterwave; wallet/escrow; verified vendor payouts; orders/delivery. That scope is not a certification or commercial approval.

The three requested evidence gates remain open:

- **Mandatory CI/release gate:** PR run [`41928252629`](https://github.com/subwindels-hash/WMPC/actions/runs/41928252629) and post-merge run [`41928611485`](https://github.com/subwindels-hash/WMPC/actions/runs/41928611485) each show seven substantive jobs failed with zero steps; GitHub annotations explicitly cite failed account payments or a spending limit. The production release gate was skipped. These are account/billing failures, not code test results.
- **BL-05 — AWS staging:** release-artifacts run [`41928627534`](https://github.com/subwindels-hash/WMPC/actions/runs/41928627534) and staging run [`41928638467`](https://github.com/subwindels-hash/WMPC/actions/runs/41928638467) were skipped with zero steps. Local OpenTofu formatting, Checkov source scanning, and infrastructure structural checks ran, but there is no provider-backed validation on the merge commit, approved plan/apply, deployed AWS evidence, or staging smoke report.
- **BL-07 — external providers:** provider run [`41631995961`](https://github.com/subwindels-hash/WMPC/actions/runs/41631995961) had seven jobs fail with zero steps before runner assignment under the same billing restriction. There are no credentialed sandbox reports for Paystack, Flutterwave, Nigerian providers, S3/ClamAV, email, or AI.
- **BL-10 — hosted AWS RDS PITR:** no hosted DR run or restore evidence was found. Historical local restore notes are not AWS DR certification.

### Readiness by evidence tier

| Tier | Current status | What the evidence supports |
|---|---|---|
| Code complete | **PARTIAL** | Certification evidence partitioning and AWS IAM/network/RDS/S3/KMS hardening are in the worktree. Five Terraform Checkov findings and one CloudFormation log-sink finding remain; AWS policy simulation and provider-backed Terraform validation are blocked. |
| Locally verified | **PARTIAL** | On the assessment worktree based on the merge commit, feature-freeze, documentation/capability, infrastructure-structure, OpenTofu formatting and Checkov checks were rerun. A focused eight-file Vitest set is recorded separately. The full strict TypeScript run is not complete on this merge tree: the prior pass predates query-helper relocation and the follow-up stopped at 116/252. |
| Provider sandbox certified | **NOT RUN** | No provider secrets or sandbox calls; the no-credential run below proves only fail-closed report generation. |
| AWS staging verified | **NOT RUN** | No AWS CLI/credentials or hosted runner execution; staging workflow jobs were skipped. |
| Hosted disaster recovery verified | **NOT RUN** | No RDS snapshot/PITR restore, RTO/RPO measurement, or AWS evidence artifact. |
| Production approved | **NOT APPROVED** | No business, security, compliance, accessibility, operations, or production release approvals were supplied. |

## 2. Feature freeze and launch scope

`node scripts/verify-feature-freeze.mjs` passed on the assessment worktree based on source commit `6de6645d0f839a9860afe3f2fea2113bed568f26`, against the repository baseline: **864 Prisma models, 114 enums, 497 backend services, 236 routes, 1,929 OpenAPI paths, 2,392 operations, and 324 frontend pages**. The capability matrix contains **23 capabilities** and **236 route groups**. The freeze and capability gates are local checks, not hosted evidence.

No schema, migration, feature flag, or business-vertical activation was made. The initial launch scope is recorded as a target only; commercial approval and technical certification are still required before enabling individual capabilities. Gift-card buyback and any other uncontracted or uncertified vertical remain disabled and are deferred rather than treated as launch scope. No real payment keys or live financial actions were used.

## 3. BL-05 — AWS staging assessment

### Hosted evidence and GitHub Actions availability

- PR #166 was merged at `2026-11-04T22:49:29Z`; its source head was `d4ec75f5d012d0c2bc706181ff0cb5497d124b35`, and the merge commit is `6de6645d0f839a9860afe3f2fea2113bed568f26`.
- PR CI run [`41928252629`](https://github.com/subwindels-hash/WMPC/actions/runs/41928252629), created 2026-11-04, had seven substantive jobs fail with **zero steps** and no runner assignment. The production release gate was skipped. Its check annotation says jobs were not started because recent account payments failed or the spending limit must be increased.
- Post-merge CI run [`41928611485`](https://github.com/subwindels-hash/WMPC/actions/runs/41928611485), created 2026-11-04 on `main` at the merge SHA, had the same seven zero-step failures and a skipped production release gate. GitHub annotations explicitly cite the payment/spending-limit restriction. This is an account-availability block, **not a passing or code-level CI result**; failed-log retrieval returned EOF, but zero-step job metadata and annotations were available.
- Release-artifacts run [`41928627534`](https://github.com/subwindels-hash/WMPC/actions/runs/41928627534) was skipped with zero steps. Staging run [`41928638467`](https://github.com/subwindels-hash/WMPC/actions/runs/41928638467) skipped both configuration validation and deployment with zero steps. Neither produced deployment or smoke evidence.
- Latest inspected provider run [`41631995961`](https://github.com/subwindels-hash/WMPC/actions/runs/41631995961), created 2026-11-03, had seven failed jobs with zero steps and no runner assignment under the same billing restriction. It produced no provider checks, calls, or certification artifacts.
- No hosted disaster-recovery run was found. The GitHub environment listing returned only `provider-certification`; `staging` and DR were not listed. The listed provider environment has an empty `protection_rules` list, `can_admins_bypass: true`, and no deployment-branch policy, so it is not evidence of an approved protected environment. No Actions variables or secret values were read; permissions and runner inventory were not inspected. **Do not infer that a secret is present or absent. Configure and review environment protections before any credentialed run.**
- Account-owner remediation is required before rerunning CI, release-artifacts, staging, provider-certification, or DR workflows. Do not bypass these checks or treat skipped jobs as success.

### Source hardening completed — not an AWS deployment

- **Deployment IAM:** removed the bootstrap `AdministratorAccess` attachment. The GitHub deploy role remains OIDC-trusted only for the protected `staging` environment and now uses an explicit inline action allowlist with staging-name scopes for state, IAM, S3, SSM, logs, ECR and ECS. Some EC2 and AWS service APIs still require `Resource: "*"` and are region/action constrained; the policy has **not** been IAM-simulated or approved. Treat it as a review candidate, not verified least privilege.
- **Terraform state:** the bootstrap now creates a retained, versioned, public-access-blocked state bucket encrypted by a rotating customer-managed KMS key, enables access logging to a separate private bucket, and enables point-in-time recovery plus CMK encryption for the DynamoDB lock table. The terminal access-log bucket cannot log to itself and remains a Checkov finding; an approved central archive or documented approval is still required. Bootstrap changes are not applied.
- **Runtime secrets:** database URL, Redis URL, and JWT SecureStrings now use a dedicated rotating KMS key. ECS task-execution access is explicit for ECR pulls, CloudWatch logs, environment-scoped SSM reads and the runtime-secret key; the AWS-managed broad ECS execution policy was removed. External provider parameters must use the emitted `runtime_secrets_kms_key_arn`. No secret values were added to source.
- **RDS:** the `db_multi_az` default and staging example now enable Multi-AZ. Source also enables PostgreSQL TLS enforcement (`rds.force_ssl`), PostgreSQL/upgrade log exports, enhanced monitoring, IAM database authentication, Performance Insights, CMK storage encryption and seven-plus-day PITR retention. This raises staging cost and needs cost-owner approval; none of it is live evidence.
- **Network segmentation:** VPC Flow Logs are encrypted and retained; the default security group is managed without allow rules; public subnets no longer auto-assign public IPs; security groups have descriptions; ALB egress is limited to app target ports; app egress is limited to PostgreSQL, Redis, HTTPS, and SMTP submission ports. DB and Redis ingress are separate source-SG rules from the ECS tier. These are source definitions, not observed AWS rules.
- **Edge and containers:** ALB access logging, deletion protection, invalid-header dropping, TLS 1.2/1.3 policy, WAFv2 association, managed common/known-bad/anonymous-IP rules, per-IP rate limiting and redacted WAF logs were added. ECS task containers now set read-only root filesystems with explicit ephemeral writable mounts. WAF false-positive behaviour, ClamAV writes, frontend cache writes, log redaction and service startup still require staging smoke tests before use.
- **S3/ECR/Redis:** uploads use a dedicated CMK, public-access blocks, ownership controls, TLS-only bucket policy, versioning and server-access logging; ECR repositories use CMK encryption; Redis has TLS/auth and a seven-day snapshot window. S3 replication and the terminal log-bucket encryption/retention disposition remain open.

### Actual local validation results

- **Current strict TypeScript status:** no complete strict run was performed on merge commit `6de6645d0f839a9860afe3f2fea2113bed568f26`. A full strict run passed on the earlier PR worktree before the three affiliate query helpers moved out of `src/services/`; the post-relocation run stopped at project 116/252 and is explicitly not counted as a pass. The post-merge hosted TypeScript job also had zero steps. Strictness was not weakened and diagnostics were not suppressed.
- **Focused local tests:** after restoring the backlog's required `Verification Evidence:` field convention, the assessment-worktree eight-file Vitest set passed **48/48** tests (feature-freeze governance, IaC, production status, provider certification, and staging infrastructure). These tests make no AWS/provider calls and do not replace the broader or hosted CI suite. Earlier 114-pass/10-skip and 17/17 results are prior-worktree evidence, not a rerun of the full suite at this merge commit.
- **Feature freeze:** `node scripts/verify-feature-freeze.mjs` passed on the merge commit with 864 Prisma models, 114 enums, 497 services, 236 routes, 1,929 OpenAPI paths, 2,392 operations, and 324 frontend pages. No capability was activated.
- **Documentation/capability checks:** `npm run docs:check` passed (215 Markdown files, 1,831 repository paths, 335 npm commands, 104 relative links). The generated capability matrix was refreshed and `npm run capability:check` passed (23 capabilities, 236 route groups).
- **Prisma generation:** `npm ci --ignore-scripts --no-audit --no-fund` restored 667 backend packages; `npm run db:generate:offline` passed on the current merge tree, validating 17 schema files (864 models / 114 enums). No schema, generator, migration, or application contract was changed.
- **Structural IaC check:** `npm run infra:check` passed on the merge commit. This parses YAML/Helm templates and checks Terraform structure; it is not provider-schema validation.
- **OpenTofu formatting:** OpenTofu v1.6.2 passed recursive `fmt -check` on `infra/terraform/aws` at the merge commit.
- **Checkov 3.4.3 offline scan on the current source tree:** Terraform parsed 135 resources (379 passed / 5 failed / 0 skipped / 0 parser errors); CloudFormation parsed 8 resources (39 passed / 1 failed / 0 skipped / 0 parser errors). No findings were suppressed. The five Terraform findings remain `CKV_AWS_260`, two `CKV_AWS_144`, `CKV_AWS_378`, and `CKV_AWS_145`; CloudFormation retains `CKV_AWS_18`. See BL-04 for the unapproved architectural/cost decisions; these findings remain open.
- **Provider-backed Terraform validation:** an earlier `tofu init` attempt on the pre-merge source failed with EOF while reaching `registry.opentofu.org`; `validate` then failed because AWS and Random providers were unavailable. On the current assessment worktree based on the merge source, only formatting and structural checks were rerun. No provider-backed validation, plan, apply, AWS API call, or resource inspection exists.
- **Database/operational evidence:** no database-backed RLS, financial journey, restore, provider sandbox, staging deployment, hosted RDS PITR, RTO/RPO, or real financial transaction was performed in this refresh. Historical local restore/test notes remain explicitly historical.

### Disposition and approvals

**BL-04: IN PROGRESS. BL-05: BLOCKED.** The largest source blockers were reduced, but infrastructure is not validated or ready to deploy. Required before any apply: (1) restore GitHub Actions billing and configure/review protected staging variables; (2) AWS account/security review plus IAM permission simulation of the scoped deployment role; (3) cost-owner approval for Multi-AZ RDS, NAT, Redis, KMS, WAF and log retention; (4) owner disposition for the five remaining Terraform and one CloudFormation Checkov findings, including the terminal log sink; (5) obtain provider-registry access or an approved runner/cache and successfully run `init`, `validate`, then generate and independently review a plan; (6) only after those gates pass, deploy isolated staging and collect ECS/RDS/Redis/workers/storage/monitoring/smoke/rollback evidence. No approval is inferred from the source changes.

## 4. BL-07 — external provider certification

**Latest hosted evidence:** provider-certification run [`41631995961`](https://github.com/subwindels-hash/WMPC/actions/runs/41631995961) had seven jobs fail before runner assignment with zero steps because of the GitHub billing/spending-limit restriction. It is not a provider test result; no sandbox request or credentialed artifact exists.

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

In the earlier local database attempt, embedded PostgreSQL exited before the server initialized because `libpq.so.5` and `libicuuc.so.60` were unresolved; four database-gated security/DR tests and the payment webhook DB integration test were skipped. No database-backed restore was run in this assessment refresh. Repository documentation records an earlier local 864-table restore result, but that historical local result was not rerun here and is not hosted AWS evidence.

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

- **Strict backend TypeScript:** the 1,040-file / 252-project strict pass is historical and predates the affiliate query-helper relocation. The follow-up stopped at 116/252 and is not counted as a full pass; no complete strict check ran on current merge commit `6de6645d0f839a9860afe3f2fea2113bed568f26`. Original strict compiler settings were retained and no diagnostics were suppressed.
- **Current focused local tests:** eight targeted files passed **48/48** tests after the backlog evidence-label fix. No AWS or external-provider calls were made; DB-gated and hosted acceptance criteria remain unverified.
- **Earlier targeted local results:** the 114-pass/10-skip broad run, 17/17 IaC/provider contracts, and 49/49 documentation/status/typecheck-runner suite belong to the earlier PR worktree and are not added to the assessment-worktree focused count.
- **Provider-adapter-specific run:** 8 files, 101 tests passed, 0 failed, 0 skipped (Paystack/Flutterwave verification plus VTPass, Twilio, Vonage, Airalo, 1GLOBAL/Truphone and Reloadly adapter contracts). These use unit/mocked transport, not external accounts.
- **Infrastructure structure/security source checks:** current-worktree `npm run infra:check` and OpenTofu v1.6.2 `fmt -check` passed. Checkov 3.4.3 reported Terraform **379 pass / 5 fail** and CloudFormation **39 pass / 1 fail** with no parser errors. The five Terraform and one CloudFormation findings remain open; see BL-04.
- **Terraform-compatible validation:** provider-backed `init`/`validate` was not rerun on the current merge commit. The earlier pre-merge `init` failed connecting to `registry.opentofu.org`; no plan was generated. No `terraform` executable, AWS API call, apply, or resource inspection occurred.
- Current `npm run security:check` passed across **1,040 source files and 11 rules**. The existing observability check reports 33 panels, 25 alerts, 6 services, and 4 exporters; neither static result establishes live AWS controls.
- Offline Prisma generation passed on the current merge source tree: 17 schema files (root plus 16 domain modules), **864 models / 114 enums**. The 864-table / 9,876-column / 550-unique-index / 1,868-index / 430-foreign-key baseline figures remain recorded; no generator, schema, migration, or application contract change was made.
- Embedded PostgreSQL did not start in the earlier local attempt because `libpq.so.5` and `libicuuc.so.60` were unresolved. A prior broad targeted run skipped ten DB-gated `flightBooking.test.ts` tests; no current merge-tree database-backed restore, live ledger reconciliation, hosted provider call, or real financial transaction was performed.
- Documentation, capability matrix, feature-freeze, and generated artifacts have local checks, but are not hosted evidence. `git diff --check` is rerun at the end of this worktree assessment.

## 8. Separate Prisma performance workstream (non-breaking)

This workstream remains separate from production certification. The generated Prisma client occupies about **73 MiB** under `node_modules`; `index.d.ts` is **62,043,653 bytes**. The locked Prisma version is 6.19.3. No schema, generator, projection, migration or application-contract change was made. Preserve all **864 models, 16 domain modules, migrations, and contracts**; any generator/projection alternative remains a separately reviewed, non-breaking POC.

**Strict TypeScript memory investigation and resolution (2026-11-04):** the effective cgroup limit is **3,997,061,120 bytes (~3.72 GiB)** with no swap. Earlier single-program runs at 2,048/3,072 MiB and the old byte-balanced eight-shard runner OOMed without diagnostics. An AST import-graph analysis of the earlier 1,032 non-declaration source files found 4,082 local import edges; 267 source files (228 services) were shared by all eight byte-balanced shards. Their source closures were 498, 479, 459, **1,028**, 507, 479, 441, and 447 files; the shard containing `src/index.ts` reached 1,026 files and `src/routes/index.ts` reached 1,015. Each shard could reach 196–344 Prisma-client importers. The analyzed graph had 917 SCCs, three multi-file cycles, and a largest SCC of 114 files. These results explain why byte-balanced roots did not bound the actual compiler Program.

The recovery is implemented in `backend/scripts/typecheck.mjs`: it resolves local TypeScript imports, groups SCCs without splitting cycles, creates dependency-aware declaration-only reference projects, and compiles one project at a time so compiler memory can be reclaimed. The completed graph selected **1,040 source files**, 1 global declaration file and 2 global-support sources across **252 projects**, with at most 9 assigned source files in a project. A source-coverage audit requires each selected source file to be assigned exactly once; global declarations are included; original strict compiler options remain in force. The measured high-cost entrypoints (`vendorSettlement.service.ts` and `order.service.ts`) receive the larger 2,560 MiB heap when available; `queue/queue.ts`, affiliate query projections, and payout/settlement type units are isolated rather than inflating neighboring projects. The three affiliate query helpers now live under `src/queries/affiliateSettings` rather than increasing the frozen service-module inventory; no feature or application contract changed.

`WMPC_TSC_KEEP_CACHE=true npm run typecheck` completed successfully on **1,040 source files / 252 projects**, exit `0`, before the three query helpers were relocated from `src/services/` to `src/queries/` to preserve the frozen 497-service inventory. A follow-up full run after that path-only relocation stopped at project 116/252 and is **not** a full-pass result. The changed query/affiliate projects completed in that follow-up and the project-graph/typecheck-runner tests passed, but no complete strict check ran on current merge commit `6de6645d0f839a9860afe3f2fea2113bed568f26`; the post-merge hosted check had zero steps. Treat the earlier run as historical local evidence, not a current-commit or hosted CI pass.

A separate benchmark of alternate Prisma generators or bounded-context type projections has **not** run; keep it non-breaking and outside certification until separately approved.

## 9. Required interventions and approvals

1. **GitHub account owner:** resolve payment/spending-limit restriction, verify Actions runner availability, then rerun CI, release artifacts, staging, provider certification, and DR workflows against the current branch. Confirm each job receives a runner and produces steps/artifacts.
2. **AWS account owner / security:** establish a dedicated non-production account, approve budget, review and IAM-simulate the new explicit staging deployment policy, create protected `staging` and DR environments, and approve state-bucket IAM/TLS/KMS plus terminal log-archive requirements. Apply the separate prefix-scoped provider-certification S3 role only in its protected environment.
3. **Platform/database operations:** decide and fund RDS Multi-AZ; run actual Terraform validate/plan/apply with review; verify network rules, runtime IAM, SSM resolution, migrations, service health, staging smoke, and rollback.
4. **Provider owners / commercial approver:** first configure and independently review protected GitHub environments (required reviewers/branch policy; no admin bypass where prohibited). Only then supply approved sandbox-only credentials through those environment secrets (never chat), signed contracts/authorization for initial-launch providers, and safe sandbox fixtures. Require a reviewer before any mutation. Do not use production keys or execute live money movement.
5. **Database operations:** restore an approved non-production PostgreSQL test environment and rerun tenant RLS, runtime-role, ledger, wallet/escrow, webhook replay, withdrawal/payout integration, and local DR checks. Then complete a distinct hosted RDS snapshot/PITR drill and record RTO/RPO.
6. **Governance and product owner:** complete independent security, privacy/compliance/legal, accessibility, provider-commercial, and launch-scope approvals. Enable only individually approved and technically certified capabilities; leave all other verticals disabled.
7. **Performance owner (separate workstream):** retain the dependency-aware strict TypeScript runner and its historical full-run evidence, but complete a full check on the current merge tree after billing is restored. Separately benchmark Prisma generator/type projections without changing production contracts; no generator optimization or schema change is authorized by this certification work.

## Final recommendation

**NOT READY.** Keep production traffic and live payments disabled. Continue the feature freeze. BL-05, BL-07, and BL-10 remain blocked; database-backed security and financial controls need a fresh non-production run; commercial, governance, and production approvals remain outstanding. A successful local test, generated report, or historical local restore must not be represented as provider sandbox certification, AWS staging verification, hosted DR, or production approval.
