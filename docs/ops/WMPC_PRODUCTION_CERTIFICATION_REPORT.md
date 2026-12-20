# WMPC Production Certification Report

Assessment date: 2026-11-05
Assessment branch: `arena/a2b3fc0c-wmpc` (active; source changes merged from `arena/b11e69a9-wmpc`)
Production source commit assessed: `7e291d0094ce442eee5181338375b2337b73b53e` (PR #167 merge commit; HTTPS-only ALB hardening plus frontend/mobile lockfile security patches; PR #166 base `6de6645d0f839a9860afe3f2fea2113bed568f26`)
PR #166 source head: `d4ec75f5d012d0c2bc706181ff0cb5497d124b35`; merged at `2026-11-04T22:49:29Z`
Original PR base: `41d1e83020d7fdef9ad5af622e1224f34c9433a5`
Status: NOT READY — `NOT_PRODUCTION_CERTIFIED`
Machine-readable ledger: [`production-status.json`](production-status.json)
Scope reference: [`production-stabilization-backlog.md`](production-stabilization-backlog.md)

> PR #167 was merged by GitHub at `2026-11-05T01:57:18Z` as `7e291d0094ce442eee5181338375b2337b73b53e`; its source head was `91ad1a5ee35a2577fbec6d6d9dcd62d268f3f2b1`, and GitHub confirms the source-head and merge-commit trees are identical. The PR contains the HTTPS-only ALB remediation (commit `a67cc089e715abc2c52bf4365854afd7daa2f2bd`) and lockfile-only `follow-redirects` 1.16.2 / `joi` 17.13.9 patches (commit `7b6c1f57eeb64c6d53c2c01b7641f799d603b0da`). The post-merge CI run [41951955661](https://github.com/subwindels-hash/WMPC/actions/runs/41951955661) still has seven substantive jobs failing before runner assignment with zero steps; its check annotation says recent account payments failed or the spending limit needs to be increased. The production release gate was skipped. Release-artifacts [41951966142](https://github.com/subwindels-hash/WMPC/actions/runs/41951966142) and staging [41951974423](https://github.com/subwindels-hash/WMPC/actions/runs/41951974423) were skipped with zero steps. All 11 recorded PR #167/post-merge log requests returned EOF and artifact APIs were empty. After the user-reported billing fix, draft PR #168 on the active branch triggered a fresh normal CI run [41954103259](https://github.com/subwindels-hash/WMPC/actions/runs/41954103259): seven substantive jobs again failed with zero steps, the release gate was skipped, and annotations again cite failed account payments/spending limit. Its log retrieval returned EOF and its artifact list was empty; no preview run was listed. `gh run rerun 41951955661` was refused, and the direct rerun API returned HTTP 403 `Resource not accessible by integration`; no rerun was created. See [PR #168 CI evidence](evidence/github-pr-168-ci-2026-11-05.json). Therefore no hosted test/security/deployment evidence exists. The local strict TypeScript run and other local checks remain local-only evidence; no provider credentials, AWS calls, financial transactions, deployments, hosted restores, or production approvals were used/performed.

## 1. Executive disposition

WMPC is NOT READY for a controlled pilot or production. The platform-wide feature freeze remains active. No capability was activated or certified in this assessment, `certifiedCapabilities` remains empty, and live payments remain disabled. The approved *target* launch scope is marketplace; vendor registration/management; catalogue; cart; checkout; Paystack/Flutterwave; wallet/escrow; verified vendor payouts; orders/delivery. That scope is not a certification or commercial approval.

The three requested evidence gates remain open:

- Mandatory CI/release gate: PR #167 was merged at `2026-11-05T01:57:18Z` (merge commit [`7e291d0`](https://github.com/subwindels-hash/WMPC/commit/7e291d0094ce442eee5181338375b2337b73b53e)). Its latest pre-merge CI/preview runs [`41948472178`](https://github.com/subwindels-hash/WMPC/actions/runs/41948472178) / [`41948471274`](https://github.com/subwindels-hash/WMPC/actions/runs/41948471274) on PR head `91ad1a5` also had zero steps. Post-merge CI [`41951955661`](https://github.com/subwindels-hash/WMPC/actions/runs/41951955661) has seven substantive jobs failed before runner assignment with zero steps; the production release gate was skipped. The latest annotation still cites failed account payments/spending limit. Release-artifacts [`41951966142`](https://github.com/subwindels-hash/WMPC/actions/runs/41951966142) and staging [`41951974423`](https://github.com/subwindels-hash/WMPC/actions/runs/41951974423) were skipped with zero steps. Logs returned EOF; artifact APIs were empty. The CLI refused a rerun and the rerun API returned 403 `Resource not accessible by integration`; no rerun was created. A fresh draft PR #168 event then produced run [`41954103259`](https://github.com/subwindels-hash/WMPC/actions/runs/41954103259), again with seven zero-step failures, a skipped release gate, and the same billing annotation. Its logs returned EOF and artifacts were empty. These are actual failed/skipped workflow attempts, not passing or code-level CI results.
- BL-05 — AWS staging: latest release-artifacts run [`41951966142`](https://github.com/subwindels-hash/WMPC/actions/runs/41951966142) and staging run [`41951974423`](https://github.com/subwindels-hash/WMPC/actions/runs/41951974423), both on merge commit `7e291d0`, were skipped with zero steps. Earlier runs [`41928627534`](https://github.com/subwindels-hash/WMPC/actions/runs/41928627534) / [`41928638467`](https://github.com/subwindels-hash/WMPC/actions/runs/41928638467) were also skipped. The HTTPS-only ALB source change passed focused tests, structural checks, OpenTofu formatting, and Checkov; there is no provider-backed validation, reviewed plan/apply, AWS deployment, or staging smoke report.
- BL-07 — external providers: provider run [`41631995961`](https://github.com/subwindels-hash/WMPC/actions/runs/41631995961) had seven jobs fail with zero steps before runner assignment under the same billing restriction. There are no credentialed sandbox reports for Paystack, Flutterwave, Nigerian providers, S3/ClamAV, email, or AI.
- BL-10 — hosted AWS RDS PITR: no hosted DR run or restore evidence was found. Historical local restore notes are not AWS DR certification.

### Readiness by evidence tier

| Tier | Current status | What the evidence supports |
|---|---|---|
| Code complete | PARTIAL | AWS source hardening includes an HTTPS-only ALB; the `CKV_AWS_260` finding is resolved without suppression. Four Terraform finding instances and one CloudFormation log-sink finding remain; AWS policy simulation and provider-backed Terraform validation are blocked. |
| Locally verified | PARTIAL | Local checks on source commit `7b6c1f57eeb64c6d53c2c01b7641f799d603b0da` passed as recorded below; GitHub confirms the merged commit tree matches PR head `91ad1a5`, and changes after the local source check were documentation/evidence/portal/tests rather than runtime or IaC source. Strict backend TypeScript passed 1,040 files / 252 projects; readiness tests passed 44/44; dependency-audit gates passed locally. Mobile retains one registered high package exception, and four Terraform plus one CloudFormation findings remain. Post-merge CI was triggered but failed before runner assignment with zero steps; there is no hosted code validation.
| Provider sandbox certified | NOT RUN | No provider secrets or sandbox calls; the no-credential run below proves only fail-closed report generation. |
| AWS staging verified | NOT RUN | No AWS CLI/credentials or hosted runner execution; staging workflow jobs were skipped. |
| Hosted disaster recovery verified | NOT RUN | No RDS snapshot/PITR restore, RTO/RPO measurement, or AWS evidence artifact. |
| Production approved | NOT APPROVED | No business, security, compliance, accessibility, operations, or production release approvals were supplied. |

## 2. Feature freeze and launch scope

`node scripts/verify-feature-freeze.mjs` passed on the assessment worktree at `7b6c1f57eeb64c6d53c2c01b7641f799d603b0da`, against the repository baseline: 864 Prisma models, 114 enums, 497 backend services, 236 routes, 1,929 OpenAPI paths, 2,392 operations, and 324 frontend pages. The capability matrix contains 23 capabilities and 236 route groups. The freeze and capability gates are local checks, not hosted evidence.

No schema, migration, feature flag, or business-vertical activation was made. The initial launch scope is recorded as a target only; commercial approval and technical certification are still required before enabling individual capabilities. Gift-card buyback and any other uncontracted or uncertified vertical remain disabled and are deferred rather than treated as launch scope. No real payment keys or live financial actions were used.

## 3. BL-05 — AWS staging assessment

### Hosted evidence and GitHub Actions availability

- PR #166 was merged at `2026-11-04T22:49:29Z`; its source head was `d4ec75f5d012d0c2bc706181ff0cb5497d124b35`, and the merge commit is `6de6645d0f839a9860afe3f2fea2113bed568f26`.
- PR CI run [`41928252629`](https://github.com/subwindels-hash/WMPC/actions/runs/41928252629), created 2026-11-04, had seven substantive jobs fail with zero steps and no runner assignment. The production release gate was skipped. Its check annotation says jobs were not started because recent account payments failed or the spending limit must be increased.
- PR #167 opened as a draft and later merged at `2026-11-05T01:57:18Z` from head `91ad1a5ee35a2577fbec6d6d9dcd62d268f3f2b1` to merge commit `7e291d0094ce442eee5181338375b2337b73b53e`; both commits have the same Git tree hash. Four PR-head CI/preview pairs were observed across heads `e8f7ca1`, `5b0a4cc`, `3b5b29d`, and `91ad1a5`; each CI had seven zero-step substantive failures and a skipped release gate, and each preview build failed with zero steps while deployment was skipped. The latest PR-head runs were [`41948472178`](https://github.com/subwindels-hash/WMPC/actions/runs/41948472178) / [`41948471274`](https://github.com/subwindels-hash/WMPC/actions/runs/41948471274). The subsequent merge-triggered CI [`41951955661`](https://github.com/subwindels-hash/WMPC/actions/runs/41951955661) repeats the seven zero-step failures; release artifacts and staging [`41951966142`](https://github.com/subwindels-hash/WMPC/actions/runs/41951966142) / [`41951974423`](https://github.com/subwindels-hash/WMPC/actions/runs/41951974423) were skipped. The main-run check annotation still cites account billing. The rerun CLI refused; the API returned 403. All 11 PR #167/post-merge run artifact lists were empty and all corresponding log retrievals returned EOF. A separate draft evidence PR #168 on the active branch triggered CI run [`41954103259`](https://github.com/subwindels-hash/WMPC/actions/runs/41954103259); all seven substantive jobs again had zero steps, the production gate was skipped, and the annotation repeated the account payment/spending-limit block. That run's logs returned EOF and artifacts were empty. See [PR #167/post-merge evidence](evidence/github-pr-167-ci-2026-11-05.json) and [PR #168 follow-up evidence](evidence/github-pr-168-ci-2026-11-05.json).
- Earlier post-merge CI run [`41928611485`](https://github.com/subwindels-hash/WMPC/actions/runs/41928611485) on commit `6de6645` was also blocked before runner assignment. The latest post-merge CI run [`41951955661`](https://github.com/subwindels-hash/WMPC/actions/runs/41951955661), on merge commit `7e291d0`, has the same seven zero-step failures; check-run annotation [`126997737512`](https://github.com/subwindels-hash/WMPC/actions/runs/41951955661/job/126997737512) explicitly cites account payment/spending-limit restriction. The release gate was skipped. Failed-log retrieval returned EOF and no artifacts were listed; no code-level CI result is available.
- Earlier release-artifacts/staging runs [`41928627534`](https://github.com/subwindels-hash/WMPC/actions/runs/41928627534) / [`41928638467`](https://github.com/subwindels-hash/WMPC/actions/runs/41928638467) were skipped. The latest release-artifacts run [`41951966142`](https://github.com/subwindels-hash/WMPC/actions/runs/41951966142) skipped its build/sign/publish job with zero steps; staging run [`41951974423`](https://github.com/subwindels-hash/WMPC/actions/runs/41951974423) skipped both validation and deployment jobs with zero steps. All artifact APIs were empty; no deployment or smoke evidence exists.
- Latest inspected provider run [`41631995961`](https://github.com/subwindels-hash/WMPC/actions/runs/41631995961), created 2026-11-03, had seven failed jobs with zero steps and no runner assignment under the same billing restriction. It produced no provider checks, calls, or certification artifacts.
- No hosted disaster-recovery run was found. The GitHub environment listing returned only `provider-certification`; `staging` and DR were not listed. The listed provider environment has an empty `protection_rules` list, `can_admins_bypass: true`, and no deployment-branch policy, so it is not evidence of an approved protected environment. No Actions variables or secret values were read; permissions and runner inventory were not inspected. Do not infer that a secret is present or absent. Configure and review environment protections before any credentialed run.
- The latest merge-commit run `41951955661` still reports the billing/spending-limit restriction despite the user-reported billing fix. Rerun attempts created no run: `gh run rerun 41951955661` was refused with the workflow-file-may-be-broken message, and POST `/actions/runs/41951955661/rerun` returned HTTP 403 `Resource not accessible by integration`. Confirm the account billing state and restore the connected integration permission required for Actions reruns; then execute the required CI, release-artifacts, staging, provider-certification, and DR workflows. Do not bypass checks or treat failed-before-runner/skipped jobs as success.

### Source hardening completed — not an AWS deployment

- Deployment IAM: removed the bootstrap `AdministratorAccess` attachment. The GitHub deploy role remains OIDC-trusted only for the protected `staging` environment and now uses an explicit inline action allowlist with staging-name scopes for state, IAM, S3, SSM, logs, ECR and ECS. Some EC2 and AWS service APIs still require `Resource: "*"` and are region/action constrained; the policy has not been IAM-simulated or approved. Treat it as a review candidate, not verified least privilege.
- Terraform state: the bootstrap now creates a retained, versioned, public-access-blocked state bucket encrypted by a rotating customer-managed KMS key, enables access logging to a separate private bucket, and enables point-in-time recovery plus CMK encryption for the DynamoDB lock table. The terminal access-log bucket cannot log to itself and remains a Checkov finding; an approved central archive or documented approval is still required. Bootstrap changes are not applied.
- Runtime secrets: database URL, Redis URL, and JWT SecureStrings now use a dedicated rotating KMS key. ECS task-execution access is explicit for ECR pulls, CloudWatch logs, environment-scoped SSM reads and the runtime-secret key; the AWS-managed broad ECS execution policy was removed. External provider parameters must use the emitted `runtime_secrets_kms_key_arn`. No secret values were added to source.
- RDS: the `db_multi_az` default and staging example now enable Multi-AZ. Source also enables PostgreSQL TLS enforcement (`rds.force_ssl`), PostgreSQL/upgrade log exports, enhanced monitoring, IAM database authentication, Performance Insights, CMK storage encryption and seven-plus-day PITR retention. This raises staging cost and needs cost-owner approval; none of it is live evidence.
- Network segmentation: VPC Flow Logs are encrypted and retained; the default security group is managed without allow rules; public subnets no longer auto-assign public IPs; security groups have descriptions; the public ALB security group and listener now expose HTTPS/443 only (no public port-80 ingress or HTTP redirect listener); ALB egress is limited to app target ports; app egress is limited to PostgreSQL, Redis, HTTPS, and SMTP submission ports. DB and Redis ingress are separate source-SG rules from the ECS tier. These are source definitions, not observed AWS rules.
- Edge and containers: ALB access logging, deletion protection, invalid-header dropping, TLS 1.2/1.3 policy, WAFv2 association, managed common/known-bad/anonymous-IP rules, per-IP rate limiting and redacted WAF logs were added. ECS task containers now set read-only root filesystems with explicit ephemeral writable mounts. WAF false-positive behaviour, ClamAV writes, frontend cache writes, log redaction and service startup still require staging smoke tests before use.
- S3/ECR/Redis: uploads use a dedicated CMK, public-access blocks, ownership controls, TLS-only bucket policy, versioning and server-access logging; ECR repositories use CMK encryption; Redis has TLS/auth and a seven-day snapshot window. S3 replication and the terminal log-bucket encryption/retention disposition remain open.

### Actual local validation results

- Current strict TypeScript status: `WMPC_TSC_KEEP_CACHE=true npm run typecheck` completed on 2026-11-05 with 1,040 source files / 252 dependency-aware projects, exit 0. The run started on evidence-refresh commit `baf5ef6a00add017e20e1964216c3ef6542a3523`; read-only git comparison confirms `backend/src` and `backend/tsconfig.json` are unchanged through assessed source commit `7b6c1f57eeb64c6d53c2c01b7641f799d603b0da`, which only adds frontend/mobile lockfile patches. The earlier post-relocation attempt stopping at 116/252 remains incomplete and is not counted. Hosted CI coverage is still absent. Strictness was not weakened and diagnostics were not suppressed.
- Focused local tests: the two-file IaC rerun passed 12/12 tests, including the new HTTPS-only ALB assertion. The broader current-source eight-file readiness regression then passed 44/44 tests after refreshing assertions for the current source hash/typecheck/Checkov evidence and replacing a whitespace-sensitive Terraform assertion with a structural match. The correction did not weaken the staging security assertions. These tests make no AWS/provider calls and do not replace hosted CI.
- Feature freeze: `node scripts/verify-feature-freeze.mjs` passed on the assessment branch at `7b6c1f57eeb64c6d53c2c01b7641f799d603b0da` with 864 Prisma models, 114 enums, 497 services, 236 routes, 1,929 OpenAPI paths, 2,392 operations, and 324 frontend pages. No capability was activated.
- Documentation/capability checks: `npm run docs:check` passed on the refreshed report (215 Markdown files, 1,834 repository paths, 340 npm commands, 110 relative links). The capability matrix was regenerated for 2026-11-05 and `npm run capability:check` passed (23 capabilities, 236 route groups). `npm --prefix backend run docs-portal:generate` followed by `docs-portal:check` passed (169 documents, 9 sections, 12 artifacts); the portal is internal and is not published to the website.
- Prisma generation: `npm ci --ignore-scripts --no-audit --no-fund` restored 667 backend packages; `npm run db:generate:offline` passed on the current merge tree, validating 17 schema files (864 models / 114 enums). No schema, generator, migration, or application contract was changed.
- Structural IaC check: `npm run infra:check` passed on `7b6c1f57eeb64c6d53c2c01b7641f799d603b0da`. This parses YAML/Helm templates and checks Terraform structure; it is not provider-schema validation.
- OpenTofu formatting: OpenTofu v1.6.2 passed recursive `fmt -check` on `infra/terraform/aws` at `7b6c1f57eeb64c6d53c2c01b7641f799d603b0da`.
- Checkov 3.4.3 offline scan on the current worktree at `c47f8d89bb87f915dac6b261b5938e08445ddbbc`: Terraform parsed 134 resources (377 passed / 4 failed / 0 skipped / 0 parser errors); CloudFormation parsed 8 resources (39 passed / 1 failed / 0 skipped / 0 parser errors). The Terraform/CloudFormation source files scanned are unchanged from production merge commit `7e291d0` (the scan commit changes only reports/tests/portal). Compared with the merge baseline (135 resources, 379 pass / 5 fail), `CKV_AWS_260` is resolved by removing the public port-80 ingress and HTTP listener; no finding was suppressed or waived. Four Terraform finding instances remain: `CKV_AWS_378` on `aws_lb_target_group.backend` (`infra/terraform/aws/app.tf:533`, HTTP/5000); `CKV_AWS_144` on `aws_s3_bucket.uploads` (`storage.tf:5`) and `aws_s3_bucket.audit_logs` (`storage.tf:55`); and `CKV_AWS_145` on `aws_s3_bucket.audit_logs` (`storage.tf:55`, SSE-S3). CloudFormation retains `CKV_AWS_18` on `AWS::S3::Bucket.StateAccessLogBucket` (`infra/bootstrap/aws-staging-state.yaml:48`). The pass count decreased by two because the HTTP listener resource was removed. No finding was suppressed or waived. The detailed scan record notes why a protocol-only HTTPS change, cross-region replication, KMS log-bucket switch, or self-logging sink would be unsafe without architecture/security and cost-owner decisions. See [the tracked before/after and current resource-level scan](evidence/checkov-alb-https-remediation-2026-11-05.json) and BL-04.
- Provider-backed Terraform validation: OpenTofu v1.6.2 recursive formatting and `npm run infra:check` passed on `7b6c1f57eeb64c6d53c2c01b7641f799d603b0da`. Provider-backed `init`/`validate` was not run on this commit; the earlier attempt failed with EOF while reaching `registry.opentofu.org`, leaving AWS and Random providers unavailable. No provider-backed validation, plan, apply, AWS API call, or resource inspection exists.
- Database/operational evidence: no database-backed RLS, financial journey, restore, provider sandbox, staging deployment, hosted RDS PITR, RTO/RPO, or real financial transaction was performed in this refresh. Historical local restore/test notes remain explicitly historical.

### Disposition and approvals

BL-04: IN PROGRESS. BL-05: BLOCKED. The HTTPS-only ALB change resolved one Terraform finding, but the IaC is not provider-validated or ready to deploy. Four Terraform finding instances and one CloudFormation finding remain. Required before any apply: (1) restore GitHub Actions billing and configure/review protected staging variables; (2) AWS account/security review plus IAM permission simulation of the scoped deployment role; (3) cost-owner approval for Multi-AZ RDS, NAT, Redis, KMS, WAF, log retention, and any cross-region replication destination/transfer; (4) approve an end-to-end backend TLS/certificate design, safe log-destination/KMS separation, and a terminal state-log sink disposition for the remaining four Terraform and one CloudFormation Checkov findings; (5) obtain provider-registry access or an approved runner/cache and successfully run `init`, `validate`, then generate and independently review a plan; (6) only after those gates pass, deploy isolated staging and collect ECS/RDS/Redis/workers/storage/monitoring/smoke/rollback evidence. No approval is inferred from the source changes.

## 4. BL-07 — external provider certification

Latest hosted evidence: provider-certification run [`41631995961`](https://github.com/subwindels-hash/WMPC/actions/runs/41631995961) had seven jobs fail before runner assignment with zero steps because of the GitHub billing/spending-limit restriction. It is not a provider test result; no sandbox request or credentialed artifact exists.

### What was locally verified

The runner still writes the combined Nigeria reports and now also writes individual JSON/Markdown slices for VTPass, Twilio, Vonage, Airalo, 1GLOBAL, Reloadly, and HeroSMS. The 1GLOBAL report maps the existing legacy `truphone` check prefix to `1global`; the shared capability-registry check appears in every slice. Tests cover provider isolation, the mapping, shared evidence, and provider-local skips.

A safe report-generation exercise was run with an empty environment, only a synthetic loopback `DATABASE_URL`, Nigeria connectivity mode, and mutations disabled. No provider credentials were supplied. The runner made no provider certification call, wrote all seven individual JSON/Markdown pairs plus the existing combined report, recorded seven missing-credential failures and the shared registry pass, and exited non-zero as designed. This validates fail-closed reporting only; it is not a credentialed provider result.

### Per-integration disposition

| Integration | Local test evidence | Sandbox/live outcome |
|---|---|---|
| Paystack | Adapter/payment verification and webhook contract tests pass locally. | Not run. No approved sandbox key, completed sandbox checkout, or provider report. Do not use live keys. |
| Flutterwave | Adapter/payment verification and webhook contract tests pass locally. | Not run. No approved sandbox key or completed sandbox checkout/report. Do not use live keys. |
| VTPass | 15 adapter tests pass; certification runner refuses missing sandbox configuration. | Not run. No authenticated sandbox call or top-up; mutation path was not invoked. |
| Twilio | 16 adapter tests pass; configured number-provision/release operation remains a permanent skip. | Not run. No sandbox account call or number provisioning. |
| Vonage | 14 adapter tests pass; configured number-provision/release operation remains a permanent skip. | Not run. No sandbox account call or number provisioning. |
| Airalo | 7 adapter tests pass; eSIM order issue remains a permanent skip. | Not run. No sandbox call, eSIM issue, or purchase. |
| 1GLOBAL (legacy Truphone) | 7 adapter tests pass; report mapping is covered locally. | Not run. No sandbox credentials or subscription usage evidence. |
| Reloadly | 4 adapter tests pass; top-up remains a permanent skip. | Not run. No authenticated API call or top-up. |
| HeroSMS | 16 adapter tests pass; activation number provisioning remains a permanent skip. Certification is balance-only (no sandbox host). | Not run. No authenticated API call, balance read, or activation. |
| S3 / ClamAV | Local S3/ClamAV contract tests pass, including EICAR rejection and fail-closed scanner behavior. | Not run. No AWS role, bucket round-trip, or hosted malware endpoint was exercised. |
| Email / AI | Only repository contract/unit evidence is available. | Not run. No credentialed SMTP delivery, bounce evidence, or hosted AI endpoint result. |

The adapter tests are mocked/local tests, not provider certification. The Nigerian dry run intentionally failed configuration checks, so it cannot be counted as a pass for any integration. No sandbox mutations, refunds, top-ups, number provisioning, eSIM issuance, real financial transactions, or production credentials were used. `full` mode and any sandbox mutation require an explicit approved fixture and protected-environment reviewer approval.

BL-07 status: BLOCKED. Dependencies: GitHub Actions billing fixed; protected provider environment with reviewer rules; approved sandbox credentials provisioned only in GitHub environment secrets; `CERTIFICATION_AWS_ROLE_ARN` and matching S3 bucket/region configured; malware and AI private endpoints reachable through an approved runner; per-provider sandbox fixtures and reports archived. Provider owners must separately confirm commercial authorization/contracts before any capability is enabled.

## 5. BL-10 — hosted AWS RDS snapshot/PITR

`hostedDisasterRecovery.test.ts` (5 tests), `drIntegrity.test.ts` (19), and `drRestoreDrillScript.test.ts` (12) passed as local workflow/script contract tests. They do not restore an AWS database.

In the earlier local database attempt, embedded PostgreSQL exited before the server initialized because `libpq.so.5` and `libicuuc.so.60` were unresolved; four database-gated security/DR tests and the payment webhook DB integration test were skipped. No database-backed restore was run in this assessment refresh. Repository documentation records an earlier local 864-table restore result, but that historical local result was not rerun here and is not hosted AWS evidence.

No RDS snapshot restore, point-in-time restore, isolated restore instance, in-VPC verifier, S3 artifact, measured RTO, or measured RPO exists for this assessment. The Terraform DR configuration and workflow are source only.

BL-10 status: BLOCKED. Dependencies: BL-05 staging and a protected DR environment/role; RDS PITR/backup configuration; isolated restore target; DB operations reviewer. Required evidence: snapshot and PITR restore URLs/identifiers/timestamps, `dr-hosted-verify` checksums/invariants, RTO/RPO measurements, and retained redacted AWS artifact. Do not substitute local backup evidence.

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

Overall, deterministic source/unit checks support the intended controls, but the database-backed isolation, ledger, escrow, and replay controls remain unverified for this release assessment until run against an approved non-production PostgreSQL environment. No control is marked production-approved.

## 7. Local verification summary

The following results were observed locally on this worktree; overlapping test runs are not added together:

- Strict backend TypeScript: current local strict check passed on 2026-11-05 across 1,040 backend source files / 252 dependency-aware projects, exit 0. The backend source and `tsconfig.json` content checked by the run are unchanged through assessed source commit `7b6c1f57eeb64c6d53c2c01b7641f799d603b0da`; the run itself completed on the earlier ALB-remediation commit `a67cc089e715abc2c52bf4365854afd7daa2f2bd`. The prior follow-up stopped at 116/252 and remains historical/incomplete. Strict compiler settings were retained and no diagnostics were suppressed; PR #167 and its post-merge CI were actually triggered, but all substantive jobs failed before runner assignment with zero steps; no hosted code check ran.
- Current focused local tests: eight readiness/regression files passed 44/44 tests. No AWS or external-provider calls were made; DB-gated and hosted acceptance criteria remain unverified.
- Earlier targeted local results: the 114-pass/10-skip broad run, 17/17 IaC/provider contracts, and 49/49 documentation/status/typecheck-runner suite belong to the earlier PR worktree and are not added to the assessment-worktree focused count.
- Provider-adapter-specific run: 9 files, 117 tests passed, 0 failed, 0 skipped (Paystack/Flutterwave verification plus VTPass, Twilio, Vonage, Airalo, 1GLOBAL/Truphone, Reloadly and HeroSMS adapter contracts). These use unit/mocked transport, not external accounts.
- Infrastructure structure/security source checks: on commit `7b6c1f57eeb64c6d53c2c01b7641f799d603b0da`, `npm run infra:check` and OpenTofu v1.6.2 `fmt -check` passed. Checkov 3.4.3 reported Terraform 377 pass / 4 fail and CloudFormation 39 pass / 1 fail, with no parser errors. The previously failing `CKV_AWS_260` is resolved without suppression; the four Terraform and one CloudFormation finding instances remain open. See BL-04 and the tracked before/after summary.
- Terraform-compatible validation: provider-backed `init`/`validate` was not rerun on the current merge commit. The earlier pre-merge `init` failed connecting to `registry.opentofu.org`; no plan was generated. No `terraform` executable, AWS API call, apply, or resource inspection occurred.
- `npm --prefix backend run security:check` passed on `7b6c1f57eeb64c6d53c2c01b7641f799d603b0da` across 1,040 source files and 11 rules. The existing observability check reports 33 panels, 25 alerts, 6 services, and 4 exporters; neither static result establishes live AWS controls.
- Dependency audit gate: `node ../scripts/ci/audit-gate.mjs` passed locally for backend, frontend, and mobile on the current lockfiles. Frontend `follow-redirects` was patched 1.16.1→1.16.2 (resolving GHSA-mrwp-f3q8-3g9p); mobile `joi` was patched 17.13.8→17.13.9 (resolving GHSA-4528-x5fx-h6hg). Both changes are lockfile-only; `npm ci --ignore-scripts --no-audit --no-fund` passed (frontend 532 packages, mobile 1,590 packages), and frontend/mobile `npm run typecheck` passed. Mobile install emitted pre-existing optional peer-range warnings for nested `react-native@0.86.2` versus root React 18.2.0 / `@types/react` 18.2.79; these packages were not changed. Mobile still reports one high affected package, `image-size`, covered by two pre-existing exceptions in `scripts/ci/audit-exceptions.json` through 2026-11-30; no exception was added or extended. Moderate/low warnings remain. See [tracked before/after audit summary](evidence/npm-audit-lockfile-remediation-2026-11-05.json). The PR-head and post-merge hosted dependency-audit jobs failed before runner assignment with zero steps under the billing restriction; no hosted audit ran.
- Offline Prisma generation passed on the current merge source tree: 17 schema files (root plus 16 domain modules), 864 models / 114 enums. The 864-table / 9,876-column / 550-unique-index / 1,868-index / 430-foreign-key baseline figures remain recorded; no generator, schema, migration, or application contract change was made.
- Embedded PostgreSQL did not start in the earlier local attempt because `libpq.so.5` and `libicuuc.so.60` were unresolved. A prior broad targeted run skipped ten DB-gated `flightBooking.test.ts` tests; no current merge-tree database-backed restore, live ledger reconciliation, hosted provider call, or real financial transaction was performed.
- Documentation, capability matrix, feature-freeze, and generated artifacts have local checks, but are not hosted evidence. `git diff --check` is rerun at the end of this worktree assessment.

## 8. Separate Prisma performance workstream (non-breaking)

This workstream remains separate from production certification. The generated Prisma client occupies about 73 MiB under `node_modules`; `index.d.ts` is 62,043,653 bytes. The locked Prisma version is 6.19.3. No schema, generator, projection, migration or application-contract change was made. Preserve all 864 models, 16 domain modules, migrations, and contracts; any generator/projection alternative remains a separately reviewed, non-breaking POC.

Strict TypeScript memory investigation and resolution (2026-11-04): the effective cgroup limit is 3,997,061,120 bytes (~3.72 GiB) with no swap. Earlier single-program runs at 2,048/3,072 MiB and the old byte-balanced eight-shard runner OOMed without diagnostics. An AST import-graph analysis of the earlier 1,032 non-declaration source files found 4,082 local import edges; 267 source files (228 services) were shared by all eight byte-balanced shards. Their source closures were 498, 479, 459, 1,028, 507, 479, 441, and 447 files; the shard containing `src/index.ts` reached 1,026 files and `src/routes/index.ts` reached 1,015. Each shard could reach 196–344 Prisma-client importers. The analyzed graph had 917 SCCs, three multi-file cycles, and a largest SCC of 114 files. These results explain why byte-balanced roots did not bound the actual compiler Program.

The recovery is implemented in `backend/scripts/typecheck.mjs`: it resolves local TypeScript imports, groups SCCs without splitting cycles, creates dependency-aware declaration-only reference projects, and compiles one project at a time so compiler memory can be reclaimed. The completed graph selected 1,040 source files, 1 global declaration file and 2 global-support sources across 252 projects, with at most 9 assigned source files in a project. A source-coverage audit requires each selected source file to be assigned exactly once; global declarations are included; original strict compiler options remain in force. The measured high-cost entrypoints (`vendorSettlement.service.ts` and `order.service.ts`) receive the larger 2,560 MiB heap when available; `queue/queue.ts`, affiliate query projections, and payout/settlement type units are isolated rather than inflating neighboring projects. The three affiliate query helpers now live under `src/queries/affiliateSettings` rather than increasing the frozen service-module inventory; no feature or application contract changed.

`WMPC_TSC_KEEP_CACHE=true npm run typecheck` completed on 2026-11-05 across 1,040 source files / 252 projects, exit `0`. It started on `baf5ef6a00add017e20e1964216c3ef6542a3523`; `backend/src` and `backend/tsconfig.json` match the checked source at assessed commit `7b6c1f57eeb64c6d53c2c01b7641f799d603b0da`. The historical post-relocation follow-up stopped at 116/252 and remains explicitly incomplete. Strictness is unchanged and diagnostics are not suppressed. This local backend typecheck does not provide hosted CI evidence; mandatory GitHub jobs still need to execute.

A separate benchmark of alternate Prisma generators or bounded-context type projections has not run; keep it non-breaking and outside certification until separately approved.

## 9. Required interventions and approvals

1. GitHub account owner: although billing was reported fixed, latest main run `41951955661` and fresh draft-PR run `41954103259` both still have explicit payment/spending-limit annotations and seven substantive zero-step failures. `gh run rerun 41951955661` was refused; the direct rerun API returned HTTP 403 `Resource not accessible by integration`. Confirm billing has actually cleared and restore the GitHub integration permission for Actions reruns. Then restore Actions runner access and rerun or retrigger the required main-branch CI; verify every substantive job executes, the release gate completes, and retained logs/artifacts are produced; proceed with release artifacts, staging, provider certification, and DR only after their gates pass. Do not bypass or mark skipped jobs successful.
2. AWS account owner / security: establish a dedicated non-production account, approve budget, review and IAM-simulate the new explicit staging deployment policy, create protected `staging` and DR environments, and approve state-bucket IAM/TLS/KMS plus terminal log-archive requirements. Apply the separate prefix-scoped provider-certification S3 role only in its protected environment.
3. Platform/database operations: decide and fund RDS Multi-AZ; run actual Terraform validate/plan/apply with review; verify network rules, runtime IAM, SSM resolution, migrations, service health, staging smoke, and rollback.
4. Provider owners / commercial approver: first configure and independently review protected GitHub environments (required reviewers/branch policy; no admin bypass where prohibited). Only then supply approved sandbox-only credentials through those environment secrets (never chat), signed contracts/authorization for initial-launch providers, and safe sandbox fixtures. Require a reviewer before any mutation. Do not use production keys or execute live money movement.
5. Database operations: restore an approved non-production PostgreSQL test environment and rerun tenant RLS, runtime-role, ledger, wallet/escrow, webhook replay, withdrawal/payout integration, and local DR checks. Then complete a distinct hosted RDS snapshot/PITR drill and record RTO/RPO.
6. Governance and product owner: complete independent security, privacy/compliance/legal, accessibility, provider-commercial, and launch-scope approvals. Enable only individually approved and technically certified capabilities; leave all other verticals disabled.
7. Performance owner (separate workstream): retain the dependency-aware strict TypeScript runner; the current local strict check passed 1,040 backend source files / 252 projects, exit 0. The separate alternate-generator/type-projection benchmark remains unrun. Any such benchmark must remain non-breaking and preserve all Prisma models, schema modules, migrations and application contracts; no generator optimization or schema change is authorized by this certification work.
8. Mobile/platform security owner: complete the already-planned Expo/React Native upgrade that removes `image-size` from the Metro dependency chain before the existing high-severity exception expires on 2026-11-30, or obtain independent reapproval through the normal exception process. No exception was extended in this assessment.

## Final recommendation

NOT READY. Keep production traffic and live payments disabled. Continue the feature freeze. BL-05, BL-07, and BL-10 remain blocked; database-backed security and financial controls need a fresh non-production run; commercial, governance, and production approvals remain outstanding. A successful local test, generated report, or historical local restore must not be represented as provider sandbox certification, AWS staging verification, hosted DR, or production approval.

## 10. Stabilization update — 2026-11-05 (branch `arena/bc854844-wmpc`)

Status: unchanged — NOT READY / `NOT_PRODUCTION_CERTIFIED`. Nothing in this section certifies a capability, activates a provider, or approves production. Live payments and transfers remain disabled.

Work in this window (commits on `arena/bc854844-wmpc`):

- Audit-log access (`2ebfca0`): the audit-log router requires `ADMIN`/`SUPER_ADMIN`; the DELETE route is removed; the POST actor comes from the authenticated user. Verified by `auditLog.test.ts` and `auditLogAccessDb.test.ts` (33/33).
- Fresh-DB test baseline (`f884a9c`): identity-sequence realignment in `tests/dbGate.ts` (`SEQUENCE_SYNC_TABLES`); generated OpenAPI, GraphQL and SDK artefacts regenerated after the DELETE removal; `inventory` count fixed. Last full run: 476 files, 25 failing; 5,938 tests, 28 failing, 5,760 passing, 150 skipped.
- SBOM (`55905644`): regenerated from the four npm lockfiles; `--check` passes; component set equals the lockfile set. Known limitations are listed in the commit message and not fixed (106 duplicate workspace/purl pairs; root and SDK lockfiles not covered).
- Feature-freeze exception (`8af16127`): the audit-log exception links to `docs/ops/owner-tickets/FF-2026-11-05-audit-log-delete.md`. GitHub issue creation was refused for the integration token, so the in-repo ticket is the record. Owner sign-off is pending.
- API reference fingerprints: five pins are mismatched. Analysis in `docs/ops/api-reference-fingerprint-review-2026-11-05.md` finds them runtime-equivalent or type-only. Pins not updated; approval pending.
- Ledger immutability: parked in `backend/prisma/pending/` and not applied. Applying its triggers to the shared test database breaks 19 finance suites until test isolation is redesigned.

Test classification (`docs/ops/test-failure-classification-2026-11-05.md`) and blockers that matter for any pilot:

- Confirmed authentication defect — fixed in `2eb5f44b` (see Section 11).
- Confirmed authorization defect — fixed in `30f117a8` (see Section 11).
- Test-harness defect: 12 DB suites fail in `beforeAll` because the runtime role cannot `setval` on identity sequences. Their functional coverage is therefore not verified.
- Content and governance gates: documentation drift, fingerprint pins, the BL-04 verification-evidence gap, and two infrastructure-text gates remain open.
- Environment: frontend, `wmpc-ui` and mobile dependencies are not installed in this sandbox, so `designSystemPackage` cannot run here. The full-project typecheck was not completed in this window; the earlier per-project run is not repeated here.

Approvals still required before any readiness claim: owner sign-off on the audit-log feature-freeze exception; approval of the fingerprint review; approval of the refresh-token and assistant-session fixes; a passing DB-backed auth and assistant suite on a fresh database; the Section 9 items above (GitHub runners, AWS staging, RDS PITR, provider sandboxes, governance approvals).

*Update (2026-12-20):* several of these have since been discharged — the fingerprint review was accepted by the owner (B5: all 11 drifted digests, one sanctioned generator run, pin gate 6/6 — `docs/ops/api-reference-pin-decisions-2026-11-06.md`); the refresh-token family policy landed as B4 (`48fb447`); and the 2026-12-20 owner decision batch signed off the Meta/TikTok/GA4 pixels, the WINDELS Barcode & Label Studio and product-detail expansions, the Blockonomics callback, email verification and the 2026-12-16/20 drift re-pins (recorded in `docs/ops/feature-freeze-baseline.json` + `docs/ops/owner-tickets/`). **The audit-log exception (FF-2026-11-05) was held and remains the only feature-freeze sign-off still pending.** The Section 9 infrastructure and governance items remain open.

## 11. Security remediation — 2026-11-05 (branch `arena/bc854844-wmpc`)

Status: unchanged — NOT READY / `NOT_PRODUCTION_CERTIFIED`. The two confirmed defects below are fixed and regression-tested. Fixes are local-only until pushed. Nothing here certifies a provider, AWS, DR, or production readiness. No live payment or transfer was activated.

### 11.1 Refresh-token identity — `2eb5f44b`

- Root cause: refresh JWTs were stored as bcrypt hashes and matched by scanning. bcrypt reads only the first 72 bytes, and for user ids of five or more digits those bytes contain no `tokenId`. Sessions of one user compared equal, so logout could revoke the wrong session and a logged-out token could still rotate.
- Design: SHA-256 digest of the exact token string in the existing `UNIQUE` `token_hash` column. Lookup by equality, scoped to the JWT's user, not revoked, not expired. Logout revokes exactly the presented digest. Rotation is a compare-and-set, so a token is redeemed once even under concurrency. No plaintext refresh token is stored. Authentication is not weakened.
- Migration: `backend/prisma/migrations/20261105100000_refresh_token_sha256_lookup` (data-only, idempotent, no DDL). It revokes legacy bcrypt rows. A bcrypt match cannot prove which token was presented, so legacy rows cannot be safely accepted or upgraded. Deployment requirement: every user signs in once more after deployment. The frontend already redirects to `/login` on refresh failure.
- Tests: `tests/refreshTokenSessionDb.test.ts`, 10 tests. Eight fail on the pre-fix code. All pass after the fix. The 8-file auth run: 326 passed.

### 11.2 Assistant session ownership — `30f117a8`

- Root cause: the marketplace turn caught the ownership 404, cleared the session, and wrote the transcript to the caller's unverified `input.sessionId`. That id was the victim's session.
- Design: ownership requires `id`, `user_id` and `tenant_id` to match the caller. The tenant is the owner's tenant from the database, not the request header. Foreign, cross-tenant, and unknown ids return `404 AGENT_SESSION_NOT_FOUND` with nothing written. Only the caller's own closed session starts a fresh thread. New `appendOwnedTranscript` enforces ownership at the write, inside one transaction. The frontend panel retries once without a stale session id.
- Tests: `tests/assistantSessionOwnershipDb.test.ts`, 9 tests. Five fail on the pre-fix code. `assistantKnowledgeDb` 'refuses another customer's conversation…' now passes.
- Compatibility note: sessions created before this change with a `tenant_id` different from their owner's tenant are now unreachable (fail closed).

### 11.3 Verification

- Full backend typecheck: `WMPC_TSC_KEEP_CACHE=true node scripts/typecheck.mjs` — exit 0, all 1,040 source files across 252 projects, run after both fixes (`/tmp/typecheck-full.log`).
- Full backend test suite (`vitest run --no-file-parallelism`, DB `wmpc`, after both fixes): 478 files — 456 passed, 22 failed; 5,957 tests — 5,782 passed, 25 failed, 150 skipped. Previous full run: 476 files / 25 failing; 5,938 tests / 28 failing. The two new test files pass. Three files that were failing now pass (`authPortalDb`, `assistantKnowledgeDb`, `platformSbom`). No file is newly failing. The 22 remaining failures are the pre-existing set in `docs/ops/test-failure-classification-2026-11-05.md` (harness, discovery, content and governance gates, and environment).
- Frontend: `frontend/` dependencies are not installed in this sandbox, so the frontend was not type-checked. `PlatformAssistantPanel.tsx` parses cleanly (TypeScript transpile, 0 diagnostics).

### 11.4 API fingerprints — not updated

`backend/docs/api-reference-review.json` now has 6 mismatched pins of 74. The five pre-existing ones are unchanged (`src/config/database.ts`, `src/middleware/developerApiAuth.middleware.ts`, `src/services/event.service.ts`, `src/services/order.service.ts`, `src/services/product.service.ts`). The sixth is `src/services/auth.service.ts`, which this fix changed. No pin was updated. Formal review acceptance is required before any pin is refreshed.

### 11.5 Remaining risks

- Access tokens issued before deployment stay valid until their own expiry (short-lived).
- No refresh-token family revocation on reuse: a replayed rotated token is rejected, but the sibling sessions of that user are not revoked.
- Assistant sessions with a tenant mismatch from before this change are unreachable; they are purged by retention anyway.
- Discovery, name-resolution, and content tests still fail. Twelve DB suites cannot run their fixtures under the runtime role (sequence privilege), so their coverage is not verified.
- The draft-content test asserts that the query is not echoed back; it does not check the draft's body. It needs tightening before it can be relied on.
- Live payments, transfers, and provider calls: unchanged and still disabled. No provider, AWS, DR, or staging evidence was produced.

### 11.6 Production certification status

NOT READY — `NOT_PRODUCTION_CERTIFIED`. Both confirmed security defects are fixed and tested. Sections 1 to 9 of this report still apply. Before any readiness claim: owner review of the fingerprint pin, frontend typecheck in an environment with dependencies, the 12 harness-blocked suites, the discovery and content failures, the Section 9 infrastructure and provider items, and the approvals listed in Section 9.


## 12. Verification addendum — 2026-11-05 (branch `arena/bc854844-wmpc`)

Status: NOT READY — `NOT_PRODUCTION_CERTIFIED` (unchanged). DRAFT. Sections 1 to 11 still apply except where this addendum states otherwise.

Passing local tests do not establish production certification. Everything below is local, on disposable databases, or read-only. No shared or production database was written to, nothing was pushed or deployed, no production migration was run, and no production session was revoked.

### 12.1 What changed in this phase

| Item | Result | Evidence |
|---|---|---|
| Blocker record | Rewritten as current record (DRAFT). Lists unpushed commits by count taken from git. | `docs/ops/production-blockers-2026-11-05.md` |
| Machine-readable status | Verification block and six open items added. `asOf` set to 2026-11-05. BL-05, BL-07, BL-10 remain `BLOCKED`. BL-08, BL-09, BL-13 unchanged. `lastVerifiedCommit` (hosted CI commit) unchanged. | `docs/ops/production-status.json`; `productionDocumentationStatus` and `productionLaunchApprovalSession7` pass (17/17, with `providerCertificationNigeria`). |
| Runtime-role ledger grant | Finding confirmed. Candidate revoke migration proven on disposable PostgreSQL 17 only. Not added to the migration set. | `docs/ops/runtime-role-ledger-remediation-2026-11-05.md`; `docs/ops/proposals/20261105120000_runtime_role_ledger_revoke.proposal.sql` |
| Fingerprint pins | Six pins reviewed individually. No pin changed. | `docs/ops/fingerprint-approval-register-2026-11-05.md` |
| Reconciliation | v2 script verified on a disposable matrix (21 rows) and a `psql ON_ERROR_STOP=1` path (6 cases). Not run on any shared or production database. | `docs/ops/reconciliation-verification-report-2026-11-05.md` |
| Refresh-token family policy | Proposal and pending specifications only. No implementation. | `docs/ops/refresh-token-implementation-proposal-2026-11-05.md` |

### 12.2 Test results on current HEAD

- Backend full suite (`e035fadc` code, disposable clone): 483 files (3 failed, 1 skipped); 5988 tests (4 failed, 5970 passed, 14 skipped, which include 5 pending family-policy specifications). Failing: `featureFreezeGovernance` (three non-canonical statuses), `publicApiReference` (two tests; six pins), `securityAndDisasterRecoverySession5` (runtime role holds ledger grant; fixed only by the unapplied candidate). Log: `docs/ops/backend-test-results-2026-11-05.md`.
- Intermittent, not reproduced in isolation: `vendorPayoutFundingDb`, `vendorPayoutEngineDb`, `notificationQueueDeliveryRlsDb`. Each passed alone. The probable cause (shared queue drain) is not demonstrated.
- Frontend (`c735c436`): typecheck PASS; lint 0 errors (1 warning pre-existing on `origin/main`); `next build` PASS; unit tests 15 failing in 7 files, the same set as `origin/main` (pre-existing).

### 12.3 What is not claimed

- Prisma migration compatibility is not claimed. The native Prisma engine could not be run here. Verification used a patched scratch adapter, and the production configuration was not verified.
- No API fingerprint is approved.
- No refresh-token policy is approved or implemented.
- No external evidence was supplied for BL-05 (AWS staging), BL-07 (provider sandbox) or BL-10 (hosted RDS snapshot/PITR). All three remain BLOCKED.
- Hosted CI run `41482020932` remains blocked by GitHub Actions billing; it is not a code result.

### 12.4 Owner decisions outstanding (none granted)

1. Runtime-role grant: Option A (migration) or Option B (runbook), per environment; confirm which environments hold the grant.
2. Six fingerprint pins, each individually (pin 3 only as a repair with regression test).
3. Reconciliation: which environments, and the local `wmpc` database (v1 or v2).
4. Refresh-token family policy, grace window, migration approval, and the change to the test at line 113.
5. Backlog status vocabulary (BL-08, BL-09, BL-13); feature-freeze exception `FF-2026-11-05`; acceptance of one-time re-login.
6. Frontend pre-existing unit-test failures: accept or fix separately.
7. Push of the local unpushed commits (not authorised); production migration and session revocation (not requested).

### 12.5 Deployment approval

Not requested. Verification tasks are not complete. Deployment approval will not be requested until they are.
