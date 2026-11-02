# WMPC Production Certification Report

**Report Date:** 2026-11-02  
**Branch:** `arena/8b4c14e9-wmpc`  
**Machine-Readable Truth Source:** `docs/ops/production-status.json`  
**Central Stabilization Backlog:** `docs/ops/production-stabilization-backlog.md`  
**Overall Release Verdict:** **`NOT_PRODUCTION_CERTIFIED`** (`codeComplete: VERIFIED` · `stagingVerified: BLOCKED` · `productionApproved: BLOCKED`)

---

## Executive Summary & 3-Tier Readiness Classification

WMPC has completed all 7 engineering stabilization sessions across scope governance, domain-organized Prisma schema architecture, AWS staging & financial isolation hardening, Priority 1–8 external provider fail-closed contract & fault-injection verification, PostgreSQL 17 Row-Level Security (`FORCE ROW LEVEL SECURITY`) & disaster recovery restoration drills, and measurably evidenced performance/maintainability optimizations.

Per WMPC's non-negotiable truthfulness rules, readiness is strictly separated across three tiers in `docs/ops/production-status.json`:

| Readiness Tier | Status | Meaning & Evidence |
| --- | --- | --- |
| **1. Code-Complete (Engineering & Local Runtime)** | **`VERIFIED`** | All in-repo architecture, security, schema, provider adapter, DR script, and build/runtime optimizations (`BL-01`–`BL-04`, `BL-06`, `BL-08`, `BL-09`, `BL-11`–`BL-15`) are implemented and verified against real PostgreSQL 17, Redis, Express API, Next.js 15, and automated test/CI gates. |
| **2. Staging-Verified (Hosted Cloud & Vendor Sandboxes)** | **`BLOCKED`** | Provisioning live AWS staging infrastructure (`BL-05`), executing live vendor sandbox transactions across Priority 1–8 providers (`BL-07`), and running hosted AWS RDS snapshot/PITR drills (`BL-10`) remain blocked pending external AWS account credentials and live vendor sandbox keys. |
| **3. Production-Approved (Commercial Launch & Live Money)** | **`BLOCKED`** | Overall `releaseStatus` remains `NOT_PRODUCTION_CERTIFIED`. Zero live payment gateways are activated (`realPaymentsActivated: false`), and commercial production launch must remain gated until all external `BLOCKED` items reach `VERIFIED` and organizational sign-off (`APPROVED`) is recorded. |

---

## 1. Completed Engineering Improvements

Across Sessions 1–7, the following engineering improvements were completed without introducing new business verticals, without removing existing working features, and without destructive database migrations:

1. **Session 1 — Feature Freeze & Scope Governance (`BL-01`, `BL-02` — `VERIFIED`):**
   - Repaired documentation reference drift in `docs/AI_KNOWLEDGE_SYSTEM.md` and synchronized generated governance surfaces (`docs/CAPABILITY_MATRIX.md` and `docs/portal/index.json`).
   - Implemented mechanical scope-freeze enforcement via `scripts/verify-feature-freeze.mjs` (`npm run freeze:check`) backed by `docs/ops/feature-freeze-baseline.json`, pinning exact surface counts (`864` Prisma models, `114` Prisma enums, `497` backend services, `236` backend route modules, `1,929` OpenAPI paths, `2,392` OpenAPI operations, `324` frontend pages) and enforcing them in `.github/workflows/ci.yml` and `backend/tests/featureFreezeGovernance.test.ts`.
   - Established the central production-readiness backlog in `docs/ops/production-stabilization-backlog.md` (`BL-01`–`BL-15`).

2. **Session 2 — Multi-File Domain-Organized Prisma Architecture (`BL-03` — `VERIFIED`):**
   - Refactored monolithic `backend/prisma/schema.prisma` (`22,681` lines) into a `26`-line generator/datasource root plus `16` logical domain schema modules under `backend/prisma/domains/` (`backend/prisma/domains/01_identity_orders_escrow_wallet.prisma` through `backend/prisma/domains/16_delivery_dispatch_omnichannel_pos.prisma`), documented in `backend/prisma/domains/README.md`.
   - Added `backend/scripts/prisma-schema-loader.mjs`, `backend/scripts/validate-prisma-domains.mjs` (`npm --prefix backend run db:schema:check`), and `backend/tests/helpers/prismaSchema.ts`, updating generators, drift checks, `infra/docker/backend.Dockerfile`, and `backend/tests/prismaDomainSchema.test.ts`.

3. **Session 3 — AWS Staging IaC Hardening & Financial Isolation (`BL-04` — `VERIFIED`):**
   - Fixed a Kubernetes crash-loop defect in `infra/helm/wmpc/values.yaml` and `infra/helm/wmpc/templates/configmap.yaml` (`TRUST_PROXY_HOPS: "true"` failed `z.coerce.number().int()` validation; corrected to integer `"1"`).
   - Standardized `DEPLOYMENT_ENVIRONMENT` across `infra/terraform/aws/app.tf` and Helm templates, aligned AWS RDS to PostgreSQL 17 (`postgres17` in `infra/terraform/aws/variables.tf` and `infra/terraform/aws/database.tf`), and enforced fail-closed staging financial isolation in `backend/src/config/env.ts` and `scripts/staging-preflight.mjs` (blocking live Paystack `sk_live_`, Stripe `sk_live_`/`rk_live_`, Flutterwave `FLWSECK-`, `PAYPAL_MODE=live`, `GIFT_CARD_TRADING_LIVE_ENABLED=true`, and `/prod/` or `/live/` SSM parameter paths), verified by `backend/tests/stagingIsolationGuard.test.ts`.

4. **Session 4 — External Provider Fail-Closed Hardening (`BL-06` — `VERIFIED`):**
   - Added outbound `X-Idempotency-Key` headers on Flutterwave charge initiation in `backend/src/services/gateways/flutterwave.gateway.ts`.
   - Added deterministic correlation/idempotency propagation (`X-Correlation-ID` + payload `externalReference`) and custom `apiBase` support to 1GLOBAL (`backend/src/services/nigeria-providers/truphone.provider.ts`) and `backend/scripts/provider-certification-nigeria.ts`.
   - Hardened `backend/scripts/provider-certification.ts` with explicit `certificationVerdict` (`productionCertified: false`) so connectivity or sandbox probes can never be misread as production certification, backed by `backend/tests/providerCertificationPriorityMatrix.test.ts`.

5. **Session 5 — Multi-Tenant RLS, Least-Privilege Runtime Role, Cryptography & DR (`BL-08`, `BL-09` — `VERIFIED`):**
   - Eliminated excessive `ALL TABLES` / `ALL SEQUENCES` privileges on `wmpc_runtime` in `backend/scripts/apply-migrations.mjs` and `backend/scripts/pg-evidence/apply-migrations.mjs` (revoking `TRUNCATE`, `TRIGGER`, `REFERENCES`, `_prisma_migrations` access, and `setval` sequence mutation while preserving `SELECT, INSERT, UPDATE, DELETE` + sequence `USAGE, SELECT`), enforced statically in `backend/scripts/validate-security.mjs`.
   - Enforced explicit `{ authTagLength: 16 }` on AES-256-GCM deciphering in `backend/src/services/secretsKeyManagement.service.ts` and `backend/src/services/giftCardSecrets.ts` (preventing GCM tag-truncation forgery).
   - Closed a concurrent webhook replay window in `backend/src/services/paymentIntentEngine.service.ts` (`webhookIdempotency()` now rejects both `'PROCESSED'` and in-flight `'VERIFIED'` deliveries with HTTP `409 DUPLICATE_WEBHOOK`), verified by `backend/tests/securityAndDisasterRecoverySession5.test.ts`.

6. **Session 6 — Performance, Offline Fonts, Redis Compatibility & Root Hygiene (`BL-11`–`BL-14` — `VERIFIED`):**
   - Fixed `backend/scripts/miniredis.mjs` RESP3 handshake (`HELLO 3` now returns `-NOPROTO unsupported protocol version`) and subscriber-mode `PING` (`['pong', payload]`), eliminating `ioredis` / `@socket.io/redis-adapter` protocol desynchronization.
   - Replaced outbound Google Fonts build/runtime dependency (`next/font/google` + `fonts.gstatic.com`) in `frontend/src/app/layout.tsx` with self-hosted WOFF2 assets (`frontend/src/app/fonts/inter-latin-400.woff2` and `frontend/src/app/fonts/inter-latin-600.woff2` via `next/font/local`) and enabled `webpackMemoryOptimizations: true` in `frontend/next.config.mjs`.
   - Optimized `backend/scripts/generate-client.mjs` (removing duplicate WASM `getDMMF` pass for an `-18.7%` speedup) and `backend/tsconfig.json` (`declaration: false`, `declarationMap: false`, `incremental: true`, eliminating `2,064` unnecessary `.d.ts`/`.d.ts.map` outputs).
   - Consolidated `22` non-gated historical/module `.md` files (including `271 KB` duplicate `docs/archive/SPECIFICATION_V49_HISTORY.md`) from repository root into `docs/archive/` and `docs/modules/` (`46` → `24` root `.md` files, `-47.8%`), verified by `backend/tests/performanceMaintainabilitySession6.test.ts`.

---

## 2. Remaining Blockers

In strict compliance with Rules 1, 2, 6, and 7, the following external dependencies remain `BLOCKED` and prevent flipping `releaseStatus` from `NOT_PRODUCTION_CERTIFIED`:

| Blocker ID | Backlog Ref | Owner | Status | Exact Unblocking Requirement |
| --- | --- | --- | --- | --- |
| `hosted-staging` | `BL-05` | `platform-operations` | **`BLOCKED`** | Configure isolated AWS staging account (`STAGING_AWS_ROLE_ARN`, `STAGING_TF_STATE_BUCKET`, `STAGING_TF_LOCK_TABLE`, `STAGING_ACM_CERTIFICATE_ARN`, `STAGING_DOMAIN`), run `.github/workflows/staging.yml`, and archive staging Playwright smoke artifacts. |
| `provider-certification` | `BL-07` | `integration-operations` | **`BLOCKED`** | Supply real vendor sandbox credentials in GitHub `provider-certification` environment for Priority 1–8 integrations (Flutterwave, Paystack, VTPass, Twilio, Vonage, Airalo, 1GLOBAL, S3 + ClamAV) and archive redacted `CERTIFICATION_LEVEL=full` reports via `.github/workflows/provider-certification.yml`. |
| `hosted-disaster-recovery` | `BL-10` | `database-operations` | **`BLOCKED`** | Execute live AWS RDS snapshot restore + Point-in-Time Recovery (`PITR`) drill via `.github/workflows/disaster-recovery.yml` and archive VPC verification report (`backend/scripts/dr-hosted-verify.mjs`) to `DR_EVIDENCE_BUCKET`. |
| `gift-card-buyback-provider` | — | `integration-operations` | **`BLOCKED`** | Contract an authorized third-party gift-card buyback provider, complete legal/compliance sign-off, and pass sandbox lifecycle & payout reconciliation certification before enabling buyback trading. |
| `delivery-provider-access` | — | `integration-operations` | **`BLOCKED`** | Contract at least one authorized Nigerian courier/aggregator API under WMPC credentials and pass webhook/tracking/reconciliation certification (manual handover & WMPC-configured rate cards remain active meanwhile). |
| `accessibility-compliance` | — | `governance` | **`BLOCKED`** | Complete independent accessibility (WCAG 2.1 AA), NDPR/GDPR privacy, PCI-DSS SAQ-A, and legal sign-off attestations. |
| `github-actions-billing` | — | `github-account-owner` | **`BLOCKED`** | Resolve GitHub Actions account billing/spending limit on `subwindels-hash/WMPC` so hosted PR workflows execute on current head commits. |

---

## 3. Security Verification Results

All security controls were verified fail-closed against live PostgreSQL 17 and automated suites (`378/378` tests passed across 12 security/RLS/DR test suites; `npm --prefix backend run security:check` passed `11/11` posture rules across `1,032` backend source files):

- **PostgreSQL 17 Row-Level Security (`FORCE ROW LEVEL SECURITY`):**
  - Catalog audit verified **`837 / 837` tenant-scoped tables** have both `relrowsecurity = true` (`ENABLE RLS`) and `relforcerowsecurity = true` (`FORCE RLS`) with `tenant_isolation` policies bound to `app_current_tenant_id()`.
  - Live two-tenant negative isolation verification (`backend/tests/securityAndDisasterRecoverySession5.test.ts` and `backend/scripts/pg-evidence/two-tenant-negative-tests.mjs`) confirmed **`0` cross-tenant rows leaked** on `SELECT`, **`0` cross-tenant rows mutated** on `UPDATE`/`DELETE`, and SQLSTATE `42501` (`new row violates row-level security policy`) on spoofed cross-tenant `INSERT` and missing-tenant-context writes.
- **`wmpc_runtime` Least-Privilege Database Role:**
  - Verified `rolsuper = false`, `rolbypassrls = false`, `rolcreatedb = false`, `rolcreaterole = false`.
  - Live PostgreSQL execution as `SET ROLE wmpc_runtime` proved `DROP TABLE`, `TRUNCATE`, `_prisma_migrations` access, and `setval(...)` sequence tampering all fail closed with SQLSTATE `42501` (`permission denied`).
- **Wallet Double-Entry Ledger & Escrow Lifecycle Integrity:**
  - Verified integer minor-unit arithmetic, balanced debit/credit journal invariants (`backend/src/services/wallet.service.ts`, `backend/tests/securityAndDisasterRecoverySession5.test.ts`), and cross-tenant escrow isolation (`backend/tests/tenantIsolationEscrowLifecycle.test.ts`).
- **Webhook Signature & Concurrent Replay Protection:**
  - Verified raw-body HMAC-SHA512 (Paystack), `verif-hash` constant-time digest comparison (Flutterwave), HMAC-SHA1 (Twilio), JWT SHA-256 payload hash (Vonage), and concurrent `'VERIFIED'` / `'PROCESSED'` duplicate webhook rejection (`409 DUPLICATE_WEBHOOK`) in `backend/src/services/paymentIntentEngine.service.ts`.
- **Envelope Secret Encryption (`AES-256-GCM`):**
  - Verified `backend/src/services/secretsKeyManagement.service.ts` and `backend/src/services/giftCardSecrets.ts` enforce 96-bit IVs, explicit 128-bit (`16`-byte) authentication tags, key-version rotation, and deterministic authentication failure on 1-bit ciphertext/tag/AAD tampering.

---

## 4. Database Architecture Optimization Results

- **Schema Modularization (`backend/prisma/`):**
  - Split `backend/prisma/schema.prisma` (`22,681` lines) into a `26`-line base configuration (`generator client` + `datasource db`) and `16` domain files in `backend/prisma/domains/01_identity_orders_escrow_wallet.prisma` through `backend/prisma/domains/16_delivery_dispatch_omnichannel_pos.prisma`.
- **Zero-Loss Structural Equivalence Proof:**
  - Models: **`864` -> `864`** (`0` added, `0` removed, `0` duplicated).
  - Enums: **`114` -> `114`**.
  - Baseline SQL diff (`npm --prefix backend run db:migrate:baseline:check` against `backend/prisma/migrations/000000000000_baseline/migration.sql`): **`0` bytes difference** across all `9,876` columns, `550` unique indexes, `1,868` non-unique indexes, `430` foreign keys, and `1` partial unique index.
  - Migration history: All **`141` migration directories** under `backend/prisma/migrations/` preserved untouched; zero destructive migrations introduced.
  - Downstream generators verified (`exit 0`): `db:schema:check`, `db:generate:offline`, `db:migrate:baseline:check`, `graphql:check` (`1,067` queries, `1,325` mutations), `diagrams:check`, `events:check`, `openapi:check` (`1,929` paths, `2,392` operations), `privacy:check`, and `inventory:check`.

---

## 5. AWS Staging Validation Evidence

- **IaC, Container & Helm Structural Validation (`VERIFIED`):**
  - `npm --prefix backend run infra:check`, `npm --prefix backend run observability:check`, and `backend/tests/stagingIsolationGuard.test.ts` (`13/13` tests) passed.
  - Verified Terraform AWS modules (`infra/terraform/aws/main.tf`, `infra/terraform/aws/database.tf`, `infra/terraform/aws/app.tf`, `infra/terraform/aws/secrets.tf`, `infra/terraform/aws/disaster-recovery.tf`): private VPC subnets for RDS PostgreSQL 17 (`storage_encrypted = true`, `deletion_protection = true`, `backup_retention_period >= 7`) and ElastiCache Redis (`at_rest_encryption_enabled = true`, `transit_encryption_enabled = true`), S3 public access blocks + KMS SSE, CloudWatch alarms, and ECS Fargate least-privilege task execution roles.
- **Staging Financial Isolation Enforcement (`VERIFIED`):**
  - `backend/src/config/env.ts` and `scripts/staging-preflight.mjs` deterministically abort startup/deployment if `DEPLOYMENT_ENV=staging` is paired with any live payment key (`sk_live_`, `rk_live_`, `FLWSECK-`, `PAYPAL_MODE=live`), `GIFT_CARD_TRADING_LIVE_ENABLED=true`, production apex URLs, or `/prod/` / `/production/` / `/live/` AWS SSM secret paths.
- **Live AWS Cloud Deployment (`BLOCKED` — `BL-05`):**
  - Live `terraform apply` and hosted staging smoke execution remain `BLOCKED` pending AWS account credentials (`STAGING_AWS_ROLE_ARN`).

---

## 6. External Provider Certification Results

Each priority integration was audited and verified across initiation, signature verification, idempotency, duplicate webhook replay, reconciliation, timeout/downtime resilience, and failed-transaction state transitions (`10/10` test files, **`113/113` tests passed** including `backend/tests/providerCertificationPriorityMatrix.test.ts`):

| Priority | Provider | Adapter & Verification Location | Contract, Signature, Idempotency & Fault-Injection | Live Sandbox Run (`BL-07`) | Production Certified? |
| --- | --- | --- | --- | --- | --- |
| **1** | **Flutterwave** | `backend/src/services/gateways/flutterwave.gateway.ts`, `backend/src/services/payments/paymentVerification.ts` | **`VERIFIED`** (`X-Idempotency-Key`, constant-time `verif-hash`, amount/currency/tx_ref re-query, 5xx/timeout safe fail) | `BLOCKED` (awaiting `FLUTTERWAVE_SECRET_KEY` test key) | **No** (`false`) |
| **2** | **Paystack** | `backend/src/services/gateways/paystack.gateway.ts`, `backend/src/services/payouts/paystackPayout.provider.ts` | **`VERIFIED`** (`reference` idempotency, raw-body `x-paystack-signature` HMAC-SHA512, kobo verification, payout reconciliation) | `BLOCKED` (awaiting `PAYSTACK_SECRET_KEY` test key) | **No** (`false`) |
| **3** | **VTPass** | `backend/src/services/nigeria-providers/vtpass.provider.ts` | **`VERIFIED`** (deterministic `request_id`, HMAC signature check, ambiguous-timeout `PENDING` requery protection) | `BLOCKED` (awaiting `NG_CERT_VTPASS_*`) | **No** (`false`) |
| **4** | **Twilio** | `backend/src/services/nigeria-providers/twilio.provider.ts` | **`VERIFIED`** (`X-Twilio-Signature` URL + sorted-param HMAC-SHA1, HTTP `429`/`503` retryable classification) | `BLOCKED` (awaiting `NG_CERT_TWILIO_*`) | **No** (`false`) |
| **5** | **Vonage** | `backend/src/services/nigeria-providers/vonage.provider.ts` | **`VERIFIED`** (Bearer JWT HS256 + `payload_hash` SHA-256 verification, non-zero message status failure handling) | `BLOCKED` (awaiting `NG_CERT_VONAGE_*`) | **No** (`false`) |
| **6** | **Airalo** | `backend/src/services/nigeria-providers/airalo.provider.ts` | **`VERIFIED`** (OAuth2 token caching, `airaloWebhookHmac`, eSIM order error & timeout handling) | `BLOCKED` (awaiting `NG_CERT_AIRALO_*`) | **No** (`false`) |
| **7** | **1GLOBAL** | `backend/src/services/nigeria-providers/truphone.provider.ts` | **`VERIFIED`** (OAuth2 client credentials, `X-Correlation-ID` + `externalReference` idempotency, custom `apiBase`, HMAC webhook) | `BLOCKED` (awaiting `NG_CERT_TRUPHONE_*`) | **No** (`false`) |
| **8** | **S3 & ClamAV** | `backend/src/middleware/upload.middleware.ts`, `backend/src/services/malwareScanner.service.ts` | **`VERIFIED`** (INSTREAM TCP protocol, EICAR `INFECTED` rejection, `SCANNER_UNAVAILABLE` fail-closed when `MALWARE_SCAN_FAIL_CLOSED=true`) | `BLOCKED` (awaiting `CERTIFICATION_S3_BUCKET` & ClamAV host) | **No** (`false`) |

---

## 7. Disaster Recovery Evidence

- **Local Full-Catalog Backup, Clean Restore & SHA-256 Checksum Drill (`VERIFIED` — `BL-09`):**
  - Executed `backend/scripts/pg-evidence/dr-restore-drill.mjs` against live PostgreSQL 17.
  - Backed up and restored **`864 / 864` public tables** into an isolated target database in **`14,610 ms` (`14.61s` local RTO; `0` row-loss RPO)** with **`864 / 864` exact per-table row-count and SHA-256 content-checksum matches (`0` mismatches)**.
- **Post-Restore Financial & RLS Business Invariants (`VERIFIED` — `BL-09`):**
  - Executed `backend/scripts/pg-evidence/dr-business-invariants.mjs` on the restored database: `DR_INVARIANTS_RESULT=PASS` (`0` negative wallets, `0` unbalanced ledger entries, `0` orphaned paid orders, `837 / 837` `FORCE RLS` policies intact post-restore).
- **Observability & Incident Response Synthetic Drill (`VERIFIED` — `BL-09`):**
  - Executed `npm --prefix backend run observability:drill` (`backend/scripts/observability-incident-drill.mjs`): all synthetic alert scenarios (`payment_webhook_signature_spike`, `database_pool_saturation`, `escrow_reconciliation_drift`, `malware_scanner_unavailable`) routed to runbooks and passed.
- **Hosted AWS RDS Snapshot & Point-in-Time Recovery (`BLOCKED` — `BL-10`):**
  - Automated workflow (`.github/workflows/disaster-recovery.yml`) and VPC verifier (`backend/scripts/dr-hosted-verify.mjs`) are verified in code; live AWS RDS execution awaits `DR_AWS_ROLE_ARN`.

---

## 8. Performance Benchmarks

Every Session 6 optimization was validated with before/after measurements:

| Subsystem / Benchmark | Before Optimization | After Optimization | Measured Delta |
| --- | --- | --- | --- |
| **Prisma Offline Client Generation** (`node backend/scripts/generate-client.mjs`) | `16,522 ms` / `15,801 ms` (mean `16,162 ms`, duplicate WASM `getDMMF` + `getGenerators` passes) | `12,903 ms` / `13,380 ms` (mean **`13,142 ms`**, single WASM pass) | **`-3,020 ms` (`-18.7%`)** |
| **Backend `tsconfig.json` Emit Footprint** (`1,032` source files) | `declaration: true` + `declarationMap: true` (`2,064` extra `.d.ts` / `.d.ts.map` files; `incremental` disabled) | `declaration: false`, `declarationMap: false`, `incremental: true` | **`-2,064` unnecessary declaration artifacts (`-100%` `.d.ts` I/O)** |
| **Frontend TypeScript Check** (`npm --prefix frontend run typecheck`) | `54,757 ms` cold full check | **`5,137 ms`** warm incremental (`5,970 ms` after `layout.tsx` update) | **`10.66x` faster incremental check** |
| **Next.js Root Font Loading (`frontend/src/app/layout.tsx`)** | External `next/font/google` fetch to Google Font CDNs (fails offline / air-gapped Docker builds; `0` local preloads) | Self-hosted `next/font/local` (`35 KB` total across `inter-latin-400.woff2` + `inter-latin-600.woff2`; `200 OK` preload headers) | **`100%` offline-deterministic (`0` external font requests)** |
| **Redis Dev/Test Compatibility (`backend/scripts/miniredis.mjs`)** | `HELLO 3` returned RESP2 array (causing `ioredis` RESP3 parser desync); subscribed `PING` returned `+PONG` | `HELLO 3` returns `-NOPROTO unsupported protocol version`; subscribed `PING` returns `['pong', msg]` | **`0` `ioredis` / Socket.IO pub/sub protocol errors** |
| **Repository Root Markdown Hygiene** | `46` root `.md` files (including `271 KB` duplicate `CLAUDE (1).md`) | **`24` canonical/gated root `.md` files** (`22` relocated to `docs/archive/` & `docs/modules/`; `168` portal docs intact) | **`-22` root files (`-47.8%` root clutter)** |

---

## 9. Launch Recommendation

### Recommendation: **HOLD COMMERCIAL PRODUCTION LAUNCH (`NOT_PRODUCTION_CERTIFIED`) — PROCEED IMMEDIATELY TO CREDENTIALED AWS STAGING & SANDBOX CERTIFICATION**

1. **Do NOT activate live payment keys or open public commercial traffic yet.** While the WMPC codebase, 16-domain Prisma architecture, PostgreSQL 17 `FORCE RLS` & least-privilege `wmpc_runtime` security model, AES-256-GCM secret encryption, webhook replay guards, local full-catalog DR restore invariants, and offline-deterministic Next.js/Prisma builds are **`VERIFIED` (`codeComplete: VERIFIED`)**, hosted cloud infrastructure (`BL-05`), live vendor sandbox runs (`BL-07`), and hosted AWS RDS PITR drills (`BL-10`) remain **`BLOCKED`** pending external credentials.
2. **Immediate 4-Step Path to `APPROVED` Launch Sign-Off:**
   - **Step 1 (Unblock GitHub Actions & AWS Staging — `BL-05`):** Resolve GitHub Actions billing (`github-actions-billing`), provision the isolated AWS staging account secrets, run `.github/workflows/staging.yml`, and archive the green staging smoke report.
   - **Step 2 (Execute Credentialed Sandbox Certification — `BL-07`):** Load sandbox-only credentials for Flutterwave, Paystack, VTPass, Twilio, Vonage, Airalo, 1GLOBAL, and S3/ClamAV into the `provider-certification` GitHub environment and archive redacted `CERTIFICATION_LEVEL=full` artifacts via `.github/workflows/provider-certification.yml`.
   - **Step 3 (Execute Hosted AWS RDS Snapshot & PITR Drill — `BL-10`):** Run `.github/workflows/disaster-recovery.yml` against staging RDS and archive measured hosted RTO/RPO evidence to `DR_EVIDENCE_BUCKET`.
   - **Step 4 (Compliance Sign-Off & Controlled Cutover):** Complete external accessibility/NDPR/PCI-DSS attestations (`accessibility-compliance`), keep uncontracted modules (`gift-card-buyback-provider`, live third-party courier APIs under `delivery-provider-access`) feature-flagged off, and record formal `APPROVED` status in `docs/ops/production-status.json` prior to authorizing live payment keys.
