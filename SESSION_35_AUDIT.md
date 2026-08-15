# SESSION_35_AUDIT.md — DB-Gated Suite Completion & Full FORCE-RLS Verification

**Date:** 2026-08-14 / 2026-08-15 (session `arena/01a002d0-shop`)
**Branch:** `arena/01a002d0-shop`
**Baseline commit:** `bd600ae` (`main`)

**Scope.** The user requested completing everything in the v3.0 roadmap that was not
built. Re-baselining against the live workspace found the feature build complete but two
genuine, verifiable code-level gaps remained, both in the tenant-isolation layer:

1. The **31 DB-gated test suites (522 tests)** could not run green against real
   PostgreSQL — 369 failures (`new row violates row-level security policy`) because the
   legacy suites created rows without tenant context.
2. The **FORCE RLS cutover** was executed and probed (43 read-posture probes), but the
   full gated test suite had never been run under FORCE — and when it was, 46 more
   failures surfaced in read paths that had never adopted a tenant context.

Both are now closed. Every claim below was produced by running the named command in this
workspace on the dates shown.

---

## 1. Verification environment (real PostgreSQL 17.10, embedded binaries)

- `node scripts/pg-evidence/start-embedded-pg.mjs` — PostgreSQL 17.10 on 127.0.0.1:5432,
  roles `wmpc` / `wmpc_runtime`, db `wmpc`.
- `DATABASE_URL=postgresql://wmpc:wmpc_dev@127.0.0.1:5432/wmpc node scripts/pg-evidence/apply-migrations.mjs`
  — all **67 migrations** applied; RLS state 654 tables ENABLE, 29 FORCE.
- Baseline re-check green: **73 enums · 673 tables · 6377 columns · 342 unique · 1306 indexes · 283 FK**.

## 2. Gap 1 — DB-gated suites (CLOSED)

**Root cause.** The 31 legacy DB suites predate tenant isolation. They called services
without ambient tenant context, so `withTenantId` stamped `tenant_id = NULL` and RLS
`WITH CHECK` rejected the writes. The documented plan — "give each suite a tenant
context, do NOT weaken RLS" — was implemented:

- **`tests/dbGate.ts`** now ships the tenant-aware harness:
  - `itDb` / `beforeAllDb` / `afterAllDb` run inside `runWithTenantContext(TEST_TENANT_CONTEXT)`
    (tenant 1, **non-super** role so attribution bugs still fail tests).
  - `tenantPrisma()` — a PrismaClient proxy whose model calls execute inside
    GUC-scoped transactions (`SET LOCAL ROLE "wmpc_runtime"` + `app.tenant_id` …),
    defaulting to a SUPER_ADMIN fixture/cleanup context.
  - `ensureParentFixtures()` — idempotent FK-parent rows (api_gateways 1/42,
    certification_programs 1/42, assessments 1/42, app_store_apps 1/2/42/100/200,
    ai_models 1/999) run before every suite.
  - `uniq()` — monotonic unique suffix replacing same-millisecond `Date.now()` collisions.

**Real defects the suites exposed and their fixes (production code):**

| Defect | Fix |
|---|---|
| `withTenantContext` fell back to a **module-level `activeTx`** — concurrent call chains shared one transaction (cross-request bleed, "Transaction already closed") | ALS-scoped reuse only (`src/config/database.ts`) |
| `apiMarketplace` / `apiMonetization` `create` collided with `UNIQUE(api_id)` | idempotent upsert semantics (set-the-config) |
| `assetAssignment` wrote nonexistent column `assigned_by` | removed from service + controller; tests assert `assigned_at` |
| `abTest.create` ignored `status` | accepted + persisted (default DRAFT) |
| `aiTrainingDataset.create` passed `source: undefined` into NOT NULL column | defaulted to `'internal'` |
| `assetDepreciation.getDepreciationHistory` ordered by same-millisecond `created_at` (nondeterministic) | order by `period asc, created_at asc` |
| `getCurrentAssignment` etc. — no service change needed; test isolation fixed |

**Test-side alignment** (the suites were authored against a stub engine and had never run):
stale enum values (attackPrediction `AUTH`→`AUTHENTICATION` etc.), stale model fields
(aiAuditLog `agent_id`/`risk_score` → `model_id` + metadata JSON; aiModelVersion
`description`/`is_active` → `changelog`/none; aiTrainingDataset `data_type`/`record_count`/
`quality_score` → `format`/none), nonexistent cleanup columns (aiCommunityAssistant/
aiLearningAssistant `name`, aml `transaction_id` text-filter on Int, anomaly
`entity_type`), wrong-case model accessors (my `b2bAccount` insertion — corrected to
`b2BAccount`), Decimal-object assertions (Prisma WASM client returns Decimal) →
`Number(...)`, compound-unique invented `where`s, and cross-test/cross-run data collisions
(now full suite-private cleanups + `uniq()`).

Four suites were **rewritten** to the real schema contracts (the services had been
realigned on 2026-08-12 but the tests never were): `aiCommunityAssistant`,
`aiLearningAssistant`, `amlTransactionMonitoring`, `anomalyDetection`.

**Result:** `WMPC_RUN_DB_TESTS=1 … npm test` → **195 files · 2,537 tests · 0 failures**.
Offline mode unchanged and green by design: 164 files · 2,027 tests, 31 gated-skipped.

## 3. Gap 2 — Full-suite verification under FORCE RLS (CLOSED)

- Applied `scripts/force-rls-cutover.sql` as postgres superuser: **29 → 654 FORCE tables**
  (all tenant-bound tables).
- Full suite re-run under FORCE → 46 failures / 19 files: read paths that had never
  adopted a tenant context (base-client reads return zero rows under FORCE).
- Fixed by adopting the established platform-read posture in **19 services** (~50 read
  functions): `<svc>PlatformContext()` (SUPER_ADMIN, id-is-the-credential) +
  `withTenantContext` wrapping for list/get/search/stats/aggregate reads
  (abTest, adr, aiAuditLog, aiCommunityAssistant, aiModelVersion, aiTrainingDataset,
  anomalyDetection, apiGateway, apiKey, apiLifecycle, apiMarketplace, appPermission,
  architectureDecision, assessmentResult, assetAudit, assetDepreciation,
  assetMaintenance, attackPrediction, auditLog).
- **Result:** full suite green under FORCE — **195 files · 2,537 tests · 0 failures**.
  This is the first time the entire backend test suite has passed with RLS forced on
  every tenant table, not just the 43 probe scripts.

## 4. Frontend

- `npm run build` green on **Next 14.2.35** (upgraded from vulnerable 14.2.6 per the
  2025-12-11 Next.js security advisory; the critical bundled-postcss chain is fixed).
  Residual advisory data flags next 14.2.35 for issues only patched in 15.x/16.x —
  recorded, not chased (a 15.x migration is its own workstream).
- **177 routes, 165 static pages** (floor 150), shared First Load JS **87.5 kB**
  (budget 250 kB). `tsc --noEmit` clean; `next lint` warnings only.

## 5. Gates after this session

- `npm --prefix backend run db:migrate:baseline:check` ✅
- `npm --prefix backend run typecheck` ✅ (0 errors — after regenerating the stale
  Prisma client from the current schema, which had been masking 482 false errors)
- `npm --prefix backend run lint` ✅
- `npm --prefix backend test` ✅ (offline: 2027 pass / 31 gated-skipped)
- `WMPC_RUN_DB_TESTS=1 … npm test` ✅ **2537/2537 under FORCE RLS on 654 tables**
- `npm --prefix frontend run build` ✅
- `node scripts/release-gate.mjs` ✅ 12/12

## 6. Certification stance

**NOT PRODUCTION CERTIFIED** — unchanged, and stated for the same honest reason as every
prior session: the remaining blockers are operational (hosted CI activation needs the
GitHub App `workflows` permission, provisioned staging re-run with the real Prisma CLI,
live provider credentials, independent accessibility audit). What this session changed:
the two *code-level* gaps that previously blocked the FORCE cutover are closed and
machine-verified — the entire 2,537-test suite now passes on a real PostgreSQL engine
with row-level security FORCEd on all 654 tenant tables.
