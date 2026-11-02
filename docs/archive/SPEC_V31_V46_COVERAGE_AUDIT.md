# Spec Coverage Audit — Parts IX–XXII (Steps 129–290)

**Date:** 2026-08-14 · **Branch:** `arena/01a001f9-shop`
**Status:** items 1–3 of §5 now IMPLEMENTED (see §6 Remediation log).
**Correction:** the Part XXII gift-card verdict was revised from 🟢 to 🟡 after a
deeper audit — table counts and LOC are evidence of existence, not completeness.
**Re-verified 2026-08-15 and returned to 🟢**: sessions 35+ closed every item on
that gap list, and each closure was confirmed against the schema and services
(not the audit prose) before flipping the row. Wallet passes are out of scope,
not outstanding.

Audit of the pasted specification updates (v3.1 → v4.6) against the actual
contents of this repository. Method: the only *falsifiable* acceptance criteria
in the pasted text are the explicit **database table lists**, so those were
diffed name-by-name against `@@map()` in `prisma/schema.prisma` (667 models).
Prose feature bullets were spot-checked against services, routes and tests.

**Headline: the functional specification is essentially built. The engineering
artifact layer (Parts XVII–XVIII) is the real gap.**

---

## 1. Table-list diff (the hard evidence)

| Spec part | Tables named | Present (exact or variant) | Genuinely absent |
|---|---|---|---|
| IX — Product Catalog (129) | 34 | **34** | 0 |
| XII — Ecosystem (154–160) | 30 | **30** | 0 |
| XIV — Platform Intelligence (171–180) | 35 | **35** | 0 ✅ |
| XV — Commerce OS (181–190) | 37 | **37** | 0 ✅ |
| **Total** | **136** | **136 (100%)** | **0** ✅ |

A first-pass literal diff reported 39 "missing" tables. **35 of those were
false positives** — naming variants that exist and are wired to working
services. Verified examples:

| Spec name | Actual table |
|---|---|
| `tenant_billing` / `tenant_usage` | `tenant_billings` / `tenant_usages` |
| `ai_agent_memory` | `ai_agent_memories` |
| `ai_agent_registry` / `_versions` / `_health` | `ai_agent_profiles`, `ai_agent_prompt_versions`, `ai_agent_metrics` |
| `enterprise_assets` / `asset_categories` | `assets` / `asset_*` family (7 tables) |
| `master_data_records` / `_domains` / `_quality` | `mdm_records` / `mdm_duplicates` / `mdm_quality_scores` |
| `enterprise_policies` / `policy_audit_logs` | `governance_policies` / `policy_approvals` + `policy_enforcements` |
| `media_transcoding_jobs` | `transcode_jobs` |
| `collaboration_spaces` | `collaboration_sessions` + `collaboration_messages` |
| `secret_store` / `certificate_store` | `secret_entries` / `certificate_entries` |
| `identity_verifications` / `verification_results` | `verification_attempts` / `verification_documents` / `verification_providers` |
| `metadata_definitions` / `_values` | `metadata_schemas` / `metadata_fields` |
| `reputation_history` | `reputation_scores` |
| `edge_nodes` / `offline_sync_jobs` | `edge_devices` / `edge_caches` |
| `key_rotation_logs` | `rotation_policies` |
| `cost_centers` / `cost_reports` | `cost_items` / `cost_forecasts` |
| `resource_schedules` | `calendar_resources` / `calendar_availability` |

### The 4 real absences — ALL NOW CLOSED ✅

1. **`search_queries` / `search_merchandising_rules`** — `search_indexes`,
   `search_analytics`, `search_synonyms`, `search_suggestions`,
   `search_history` and `semantic_search_index` all exist. Raw per-query
   logging and merchandising-rule overrides (STEP 171 "Search Merchandising")
   are the uncovered slice.
2. **`workflow_forms`** — `dynamic_forms`, `form_submissions`, `form_templates`
   exist; the form→workflow join table does not.
3. **`meetings` / `meeting_recordings`** — only `meeting_notes` exists.
   STEP 188 video conferencing / recording / AI meeting summaries is the
   thinnest module in Part XV.
4. **`shared_documents`** — document management is otherwise strong
   (13 `document_*` tables incl. OCR, AI classification, retention, sharing),
   but live co-editing (STEP 188) has no table.

---

## 2. Part-by-part verdict

| Part | Steps | Status | Note |
|---|---|---|---|
| IX — Product Catalog & Merchandising | 129 | 🟢 **Built** | All 34 tables. Incl. `product_360_images`, `product_3d_models`, `product_ar_assets`, `product_360_capture_sessions`. Services: `productBrand`, `productInventory`, `productMedia`, `productPricing`, `productSeo`, `productTag`, `productAnalytics`, `productApproval`. |
| X — Commerce Intelligence | 130–143 | 🟢 **Built** | `promotion`, `aiRecommendation`, `warehouse`, `returnRequest`/`dispute`, `subscriptionCommerce`, `b2b`/`b2bQuote`, `vendorSuccess`, `aiCopilot`, `biReporting`, `workflow`, `omnichannel`, `developerPlatform`, `cms`/`pageBuilder`, `localization`/`i18nPlatform`. |
| XI — Platform Services | 144–153 | 🟢 **Built** | `erpIntegration`, `crm360`/`customer360`, `enterpriseIAM` (+`abac_policies`), `dataGovernance`, `backupRecovery`, `observability`, `aiModel`/`aiModelVersion`, `documentManagement`, `notificationCenter`, `featureManagement`/`accessibilityFramework`/`esgIntelligence`. |
| XII — Ecosystem & Extensibility | 154–160 | 🟢 **Built** | All 30 tables. `appStore`, `themeStudio`, `marketplaceFederation`, `saasTenant`, `businessRule`, `knowledgeGraph`, `digitalTwinPlatform`. |
| XIII — Operations & Global Commerce | 161–170 | 🟢 **Built** | `taxIntelligence`, `financialCrime`/`amlTransactionMonitoring`, `supplyChain`, `logisticsNetwork`, `procurement`, `governmentEdition`, `learningPlatform`, `communityPlatform`, `dataPlatform`, `integrationGateway`. |
| XIV — Platform Intelligence | 171–180 | 🟢 **Built** | Gaps closed by `20260814000000_spec_gap_tables`. |
| XV — Commerce OS | 181–190 | 🟢 **Built** | STEP 188 collaboration completed (`meetings`, `meeting_recordings`, `shared_documents`). |
| XVI | 191–200 | ⬛ **N/A** | Never defined in any paste. Correctly untouched. |
| **XVII — Engineering Blueprint** | **201–220** | 🟡 **Partly closed** | STEPS 201/202 done; IaC + design system still open. See §3. |
| **XVIII — Delivery Framework** | **221–240** | 🟡 **Partly closed** | STEPS 222/224 done; see §3. |
| XIX — Innovation & Ecosystem | 241–260 | 🟢 **Built** | `lowCode`, `integrationMarketplace`, `digitalTwinPlatform`, `businessSimulation`, `innovationLab`, `partnerEcosystem`, `aiAgentMarketplace`, `organizationBuilder`, `knowledgeLearning`, `marketplaceGovernance`, `futureReadyStandards`. |
| XX — Governance & Global Readiness | 261–270 | 🟢 **Built** | `dataMesh`, `reliabilityPlatform`, `accessibilityCompliance`, `globalReadiness`, `esgIntelligence`, `decisionManagement`, `documentationArchitecture` (`documentation_volumes`/`documentation_pages`), `certificationFramework`, `maturityModel`, `governanceCharter` (`governance_bodies`). |
| XXI | 271–280 | ⬛ **N/A** | Never defined. Correctly untouched. |
| XXII — Gift Cards | 281–290 | 🟢 **Built** | **RE-VERIFIED 2026-08-15** — see `docs/archive/GIFT_CARD_PLATFORM_AUDIT.md` §10. The 🟡 verdict below described a state that sessions 35+ closed; leaving it amber was documentation drift. Three correctness defects (double-spend race, missing expiry enforcement, distribution that never delivered) were reproduced on live PG and fixed. The former "missing" list is now code-verified present: PIN/activation codes (`pin_hash` + `checkCardPin` on all four redemption paths), QR + Code128 barcode + NFC NDEF (`cardQrPayload`/`getCardBarcodePng`/`cardNfcPayload`, all encoding the PUBLIC serial), reload/top-up (`gift_card_reloads`), expiration reminders (`gift_card_expiry_reminder_days` sweep), corporate approval + AML/KYC (`gift_card_program_issuances`), breakage forecasting (`forecastGiftCardBreakage` + `gift_card_breakage_forecasts`). Wallet passes are **out of scope**, not a gap — the WMPC gift card is a first-party store-value instrument (audit §6). |

---

## 3. The actual gap: Parts XVII & XVIII engineering artifacts

Your own v4.1/v4.2 text made these **mandatory deliverables**. They are the
least-built part of the spec — and, notably, the part you yourself flagged as
"the highest-value work now."

| Deliverable | Step | Status |
|---|---|---|
| **OpenAPI 3.1 spec** | 201/222 | 🟢 **DONE — 100% of routes.** `backend/docs/windels-platform.openapi.yaml`: **1,071 paths / 1,424 operations** across 188 tags, generated from the router tree. Redocly-validated. |
| **Event catalog** | 202/224 | 🟢 **DONE.** `backend/docs/event-catalog.md`: 22 event types, 3 consumers, full envelope/retry/DLQ/idempotency, derived from the routing matrix. |
| **GraphQL schema** | 201/222 | 🟢 **DONE 2026-08-15** — `backend/docs/windels-platform.graphql`: 700 model types · 73 enums · 676 Query fields · 872 Mutation fields (every REST operation mirrored 1:1), generated by `backend/scripts/generate-graphql.mjs` from the Prisma schema (type system) + the OpenAPI document (operations); drift-guarded by `graphql:check` + `tests/graphqlSchema.test.ts` + release-gate criterion #13. |
| **AsyncAPI spec** | 201/222 | 🟢 **DONE.** `backend/docs/asyncapi.yaml` — AsyncAPI 3.0, 22 messages. |
| **ER diagrams / C4 / DDD context maps / sequence diagrams** | 203/205/225 | 🟢 **DONE 2026-08-15** — `docs/diagrams/` (er.puml + er.mmd over all 690 Prisma models/570 relations, domain-map.puml bounded-context map, context.puml C4, sequence-checkout.puml) generated by `backend/scripts/generate-diagrams.mjs` from schema.prisma / docker-compose / env.ts / payment+entitlement services; drift-guarded by `diagrams:check` + `tests/architectureDiagrams.test.ts`. |
| **Infrastructure as Code** | 206/226 | 🟢 **DONE 2026-08-15** — `infra/`: `docker/backend.Dockerfile` (multi-stage Node 22, offline WASM Prisma client, non-root) + `docker/frontend.Dockerfile` (Next.js standalone; `next.config.mjs` now `output: 'standalone'`); `terraform/aws/` (9 files: VPC/NAT/SGs, RDS PostgreSQL 16 encrypted + backups, ElastiCache Redis 7 TLS+auth, ECS Fargate backend+frontend behind ALB with HTTPS, SSM secrets, CPU autoscaling, Terraform ≥1.6 / AWS 5.x); `helm/wmpc/` (chart: backend + frontend deployments, `prisma migrate deploy` pre-install/pre-upgrade hook Job, services, ingress path routing `/api|/health|/socket.io` → backend, HPA, non-root securityContext). Structural drift guard: `infra:check` (`backend/scripts/validate-infra.mjs` — file presence, YAML parse, Helm template strip-parse, Dockerfile hygiene, Terraform brace/block checks) + `tests/infrastructureAsCode.test.ts` + CI step + release-gate #13. **Honest note**: sandbox has no terraform/helm/docker binaries — structure is validated; real `terraform validate` / `helm template` / `docker build` is operational evidence on a provisioned runner (recorded on the release blockers list, not claimed here). |
| **CI/CD pipeline** | 207/231 | 🟡 `docs/ops/ci-workflow.yml` is written (3 jobs, 26 gates) but **parked outside `.github/workflows/`** — blocked on the `workflows: write` permission, so nothing runs on push. |
| **SBOM generation / artifact signing** | 209/231 | 🟢 **Generation DONE 2026-08-15** — `docs/sbom/wmpc-sbom.json` (CycloneDX 1.5, 2,526 components across backend/frontend/mobile/@wmpc-ui) by `backend/scripts/generate-sbom.mjs`; drift-guarded by `sbom:check` + `tests/platformSbom.test.ts`. **Signing pipeline DONE 2026-08-16** — `sbom:sign` (`backend/scripts/sign-sbom.mjs`: RSA/EC/Ed25519 auto-detect, detached signature + sha256 digest + meta) + `sbom:verify` (`verify-sbom-signature.mjs`: digest anchor + signature check, exits 1 on drift), CI key-gated step, end-to-end round-trip pinned by `tests/platformSbomSigning.test.ts` (4 tests with a throwaway key: sign → verify → byte-drift fail → cleanup). **The org signing key itself ⬜ PENDING (external decision)** — the committed artifact stays unsigned until provisioned; recorded, not claimed. |
| **UI/UX design system & tokens** | 211/227 | 🟢 **DONE 2026-08-15** — Tokens: `frontend/tokens/design-tokens.json` (W3C) + `design-tokens.css` (`--wmpc-*`), derived from tailwind.config.ts + globals.css by `frontend/scripts/generate-tokens.mjs`, guarded by `tokens:check`. **Component-library package DONE 2026-08-15** — `packages/wmpc-ui` (`@wmpc/ui`): 13 zero-dependency React primitives (Button/Card/Badge/Input/Select/Textarea/Spinner/Skeleton/Alert/Modal/Tabs/StatCard/EmptyState) styled exclusively from `var(--wmpc-*)` tokens; token set extended with semantic status colors (`--wmpc-success/danger/warning/info` light+dark) + 4 status palettes; `/design-system` showcase page (built: 252 static pages); component catalog derived by `frontend/scripts/generate-component-catalog.mjs` (`ui:check`, byte-stable) + token-drift lock in `tests/designSystemPackage.test.ts` (6) + CI steps + release-gate #13. |
| **SDKs (JS/TS/PHP/Python/Java/.NET)** | 217/222 | 🟢 **DONE 2026-08-15** — `sdk/` with five zero-dependency clients (TypeScript fetch Node ≥18, Python stdlib urllib, PHP stream contexts, Java JDK HttpURLConnection, .NET HttpClient+System.Text.Json), each exposing **1,548 operations** (one method per REST op, named from `operationId`; path params → args; JSON bodies → body args; untyped `x-schema-derived: false` shapes stay untyped). Generated by `backend/scripts/generate-sdk.mjs` from the OpenAPI document; drift-guarded by `sdk:check` (byte-stable) + `tests/platformSdk.test.ts` (6 tests: parity per language, TS `tsc --noEmit`, Python `ast` parse, brace/namespace checks for the toolchain-less languages) + CI step + release-gate #13. **Honest note**: TS typechecked + Python AST-verified here; Java/PHP/.NET structurally verified (no toolchains in sandbox); end-to-end integration against a live deployment is operational evidence. |
| **Threat models / STRIDE / attack trees** | 209/229 | 🟢 **DONE 2026-08-15** — `docs/security/threat-model.md`: STRIDE per component + attack trees (tenant-data theft, double-spend, bot account takeover) grounded in real controls; residual risks (external audit, PCI, signing) marked PENDING. |
| **Documentation portal** | 212/233 | 🟢 **DONE 2026-08-15** — `docs/portal/index.html` (self-contained single-file portal: all markdown rendered via `marked`, searchable sidebar, artifact catalogue; zero deps) + `docs/portal/index.json` (8 sections · 73 documents · 11 artifacts, machine-readable) + frontend `/docs` + `/docs/[slug]` pages (73 SSG pages, built and typechecked: 251 static pages, shared First Load 87.5 kB) + DB-gated 16-volume library seed (`scripts/seed-documentation-portal.ts`). Generated by `backend/scripts/generate-docs-portal.mjs`; drift-guarded by `docs-portal:check` (byte-stable) + `tests/documentationPortal.test.ts` (6) + CI step + release-gate #13. |

**Present and genuinely strong:** ADR system (`adr.service.ts` + `adrs`/
`architecture_decisions` tables + `ARCH_DECISION_LOG.md`), operational runbooks
(`docs/ops/`, 7 files incl. DR drill + RLS cutover evidence), testing framework
(190 test files, 1,966 tests), quality gates (`scripts/release-gate.mjs`,
12/12 🟢), `ENGINEERING_STANDARDS.md`, `DELIVERY_FRAMEWORK.md`.

---

## 4. Carried-over blockers (unchanged, not spec gaps)

These are credential/permission-blocked, not unbuilt:

- Modules 12–18: staging PG sign-off, S3/R2, malware scanner,
  Flutterwave/Paystack/Stripe, Prometheus/Grafana + incident drill,
  WhatsApp (Meta), Nigerian providers.
- CI activation needs `workflows: write`.
- **369 DB-test failures, all RLS/tenant-context** — suites write without
  per-transaction GUCs; fix is `withTenantContext` (`SET LOCAL app.tenant_id`),
  never weakening RLS.
- Owner production sign-off ⬜ PENDING. Platform is **NOT PRODUCTION CERTIFIED**.

---

## 5. Recommendation

Ranked by value, all unblocked (no credential or sign-off needed):

1. ~~**Generate the OpenAPI spec from the 1,412 live routes**~~ — ✅ **DONE**
2. ~~**Build the event catalog**~~ — ✅ **DONE**
3. ~~**Add the 4 missing tables**~~ — ✅ **DONE** (100% table coverage)
4. **Add Dockerfile + Kubernetes/Helm manifests** (Steps 206/226) — still open.
5. **Extract design tokens** into a real design-system package (Steps 211/227) — still open.

---

## 6. Remediation log (2026-08-14)

### Module 1 — OpenAPI 3.1, STEP 201/222 ✅

- `backend/scripts/generate-openapi.mjs` derives the document from the Express
  router tree: mount prefixes, methods, path params, auth and RBAC roles.
- **`docs/windels-platform.openapi.yaml`: 1,071 paths, 1,424 operations, 188 tags**
  (was 29 paths / 31 operations, ~2% coverage).
- **Validated by Redocly CLI: "Your API description is valid."**
- Body schemas are deliberately **not** invented. Every operation carries
  `x-schema-derived: false` so the remaining hand-authoring stays visible
  rather than being papered over with fictional shapes.
- `--check` mode fails on drift; **verified** by injecting a canary route
  (exit 1) and removing it (exit 0).
- The pre-existing `windels.openapi.yaml` was **not** overwritten — it is a
  separate, complete contract for the WINDELS AI OS integration gateway.

### Module 2 — Event catalog, STEP 202/224 ✅

- `backend/scripts/generate-event-catalog.mjs` derives from the
  `FINANCIAL_EVENT_CONSUMERS` routing matrix, `queue.ts` job options and the
  `FinancialDomainEvent` model.
- **`docs/event-catalog.md`** — 22 event types across 3 domains, 3 registered
  consumers, the 15-field envelope, per-queue retry/backoff, DLQ semantics and
  the idempotency rule.
- **`docs/asyncapi.yaml`** — AsyncAPI 3.0, 22 messages, each carrying
  `x-producer`, `x-consumers`, `x-retry-attempts`, `x-idempotency`, `x-dlq`.
- §6 of the catalog is explicit that Socket.IO channels and notification-queue
  triggers are **not** on the durable bus — coverage is not overstated.

### Module 3 — spec-gap tables ✅

`prisma/migrations/20260814000000_spec_gap_tables` + rollback script.

| Table | Step |
|---|---|
| `search_queries` | 171 |
| `search_merchandising_rules` | 171 |
| `workflow_forms` | 174 |
| `meetings` | 188 |
| `meeting_recordings` | 188 |
| `shared_documents` | 188 |

Verified against **real PostgreSQL 17.10** (embedded, port 55432):

- Migration applies: **67 migrations, RLS 648 → 654 tables**, +6 policies.
- **Tenant isolation proven empirically** — tenant 901 and 902 each see only
  their own row, and a cross-tenant write is **rejected**.
- **Rollback → re-apply → re-apply** all clean; both directions idempotent.
- Baseline drift check regenerated and **PASSES** (673 models / 73 enums).
- Additive-only: no `DROP`/`ALTER COLUMN`/`TRUNCATE`. **RLS never weakened.**

Policies are written as **literal per-table statements**, not a
`DO $$ ... EXECUTE format()` loop: `tenantRlsMigrationIntegrity.test.ts`
statically greps migrations to prove 100% RLS coverage and cannot see inside a
loop, so the loop form would have silently read as a coverage gap.

### Verification

| Check | Result |
|---|---|
| Backend suite | **162 files passed, 1,993 tests, 0 failing** (was 159/1,966) |
| New tests | +27 (`openapiSpec` 9, `eventCatalog` 8, `specGapTables` 10) |
| Lint | clean |
| Baseline drift | PASS |
| **Release gate** | **12/12 🟢 (285s)** |

Three existing invariant tests correctly caught the new tables and were updated
with their reasoning (not silenced): the RLS census `648 → 654`, the FORCE-RLS
candidate count `619 → 625`, and the backfill-audit coverage invariant, which
required the companion `tenant-rls-spec-gap-tables-backfill-audit.sql`.

CI (`docs/ops/ci-workflow.yml`) gained `openapi:check` and `events:check` drift
gates — still pending the `workflows: write` permission to activate.

### Unchanged

**NOT PRODUCTION CERTIFIED.** Owner sign-off ⬜ PENDING; modules 12–18 remain
credential-blocked; the 369 DB-test failures remain RLS/tenant-context and are
fixed by `withTenantContext`, never by weakening RLS.
