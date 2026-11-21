# 01 — Repository Architecture Inventory (Phase 0 Task 1)

**Verified:** 2026-11-21 at commit `ab59bff` on `arena/172d603d-wmpc`. Method: direct inspection of source, package manifests, governance scripts and CI workflows.

## 1. Top-level layout

| Path | Role | Evidence |
|---|---|---|
| `backend/` | Express 5 API + Prisma 5 + BullMQ workers (`backend/src/index.ts`, `backend/src/worker.ts`) | `backend/package.json` |
| `frontend/` | Next.js 14 App Router storefront + admin (348 `page.tsx` files found under `frontend/src/app`) | `frontend/package.json` |
| `mobile/` | React Native/Expo companion app | `mobile/` |
| `packages/wmpc-ui` | Shared UI package | `packages/wmpc-ui` |
| `sdk/` | Generated client SDKs | `backend/package.json` (`sdk:check`) |
| `infra/` | Terraform, Helm, Docker, observability | `infra/` |
| `operations/` | Staging + observability operations artifacts, evidence logs | `operations/` |
| `scripts/` | Governance gates (see §4) | `scripts/` |
| `docs/` | 23+ documentation trees incl. `docs/ai/` | `docs/` |

**Stack (from `ARCHITECTURE.md` §1–2):** Next.js 14 App Router · Express 5 · Prisma 5 · PostgreSQL 15 · Redis/BullMQ · Socket.io. Identity: *WINDELS MarketPlace Community (WMPC) — Enterprise Commerce Operating System (marketplace + fintech + AI + governance).*

## 2. Application entry points

- `backend/src/index.ts` — Express bootstrap: Helmet, CORS, tenantMiddleware → databaseContextMiddleware (AsyncLocalStorage) → authenticate/rbac/validate/rateLimit/apiUsage middleware chain; 120+ route modules mounted at `/api/v1/*`; Socket.io; `/health` public.
- `backend/src/worker.ts` — BullMQ worker bootstrap (queue consumers, scheduled jobs).
- `frontend/src/app/` — Next.js App Router pages; admin console at `frontend/src/app/dashboard/admin/` (incl. `frontend/src/app/dashboard/admin/ai-soc/` and `frontend/src/app/dashboard/admin/ai-workforce/`).
- `docker-compose.yml` — local orchestration incl. observability profile.

## 3. Existing architectural documentation (audited)

| Document | Content | Relevance to Phase 0 |
|---|---|---|
| `ARCHITECTURE.md` | System topology, tenant isolation authority (§3), commerce engine (§4), trust boundaries (§5) | Foundation — the agentic architecture must reuse §3.2 request→DB context propagation |
| `AI_WORKFORCE_AUDIT.md` | 2026-10-17 read-only audit: verified AI workforce capabilities, defects D1–D14, requirement matrix R1–R12, schema changes, test evidence | Direct predecessor of this Phase 0; baseline for gap register |
| `GAP_ANALYSIS.md` | Prioritized gap binding order for RLS coverage (§3) | Tenant isolation rollout plan |
| `FEATURE_CONTROL_SYSTEM.md` | Platform feature registry, flag lifecycle, append-only trail, `productionOverrideRequired` | Mechanism for default-disabled agent rollout (§20) |
| `ENGINEERING_STANDARDS.md`, `DELIVERY_FRAMEWORK.md` | Coding/delivery standards | Roadmap process constraints |
| `PRODUCTION_READINESS.md`, `PRODUCTION_READINESS_STATUS.md`, `COMPLIANCE_READINESS.md` | Release criteria and status | Gate G inputs (§21) |
| `ARCH_DECISION_LOG.md`, `SESSION_TRACKER.md`, `COMPLETED_MODULES.md` | Decision history and module ledger | Context for "no duplication" rule |
| `docs/WMPC_NATIVE_AI_AGENT.md`, `docs/WMPC_NATIVE_AI_WORKFORCE_UPDATE.md`, `docs/WMPC_AI_AGENT_VALIDATION_REPORT.md`, `docs/ai/AI_2.0_TRACEABILITY.md`, `docs/AI_KNOWLEDGE_SYSTEM.md` | Native AI agent + workforce briefs and traceability | Agent roster and governance requirements source |

## 4. Build, test and governance infrastructure

**Root orchestration** (`package.json`): `lint`, `typecheck`, `test`, `build`, `db:generate:offline`, `db:migrate:baseline`, `infra:check`, `sdk:check`, `docs-portal:check`, `tokens:check`, `ui:check`, `capability:matrix` / `capability:check`, `freeze:check`, `docs:check`, `gate`.

**Governance gates** (must stay green in every PR):

| Script | Function |
|---|---|
| `scripts/release-gate.mjs` | 14 enterprise production-readiness criteria incl. typecheck, migration baseline, OpenAPI/SDK/infra/portal/tokens checks, docs references |
| `scripts/verify-feature-freeze.mjs` | Feature freeze: zero unapproved additions/removals across Prisma models/enums, backend services/routes, OpenAPI, frontend pages (`docs/ops/feature-freeze-baseline.json`, policy `FEATURE_FREEZE_ACTIVE`, effective 2026-11-02) |
| `scripts/docs-reference-check.mjs` | Every repo path, npm script and link written in docs must resolve; allowlist in `scripts/ci/docs-reference-allowlist.json` |
| `scripts/generate-capability-matrix.mjs` | Capability matrix generation/verification |

**CI workflows** (`.github/workflows/`): `ci.yml`, `staging.yml`, `release.yml`, `assistant-release-verification.yml` (provisioned-memory typecheck/build), `browser-staging-smoke.yml`, `disaster-recovery.yml`, `frontend-preview.yml`, `mobile-native-build.yml`, `provider-certification.yml`.

**Test inventory (raw count, this branch):** 524 backend test files under `backend/tests/`; frontend tests under `frontend/tests/` and `frontend/e2e/`; mobile tests under `mobile/__tests__/`. Last recorded full-suite evidence: backend 214 files / 2601 tests passing, frontend 255 passing, release gate 14/14 (`AI_WORKFORCE_AUDIT.md` §6, dated 2026-10-17).

## 5. Feature-freeze baseline (frozen metrics to respect)

From `docs/ops/feature-freeze-baseline.json`: prismaModels 864 (+4 approved drift), prismaEnums 114, backendServices 497 (+4), backendRoutes 236 (+1), openApiPaths 1929 (+9), openApiOperations 2392 (+12), frontendPages 324. **Implication for Phases 1–10:** every new model/service/route/page requires an `approvedExceptions` entry with a governance ticket, or falls under freeze policy. The roadmap in `08_IMPLEMENTATION_ROADMAP.md` budgets for this.

## 6. Task 1 conclusions

1. The WMPC codebase is a mature, heavily governed monorepo with an existing native AI workforce layer — the Agentic AI Ecosystem must be an **extension**, not a second platform.
2. Repository governance (freeze, docs-reference, release gate, capability matrix) is unusually strict; every implementation phase must ship with gate-compatible evidence.
3. Architectural documentation exists and is current enough to build on; the authoritative tenant-isolation and trust-boundary descriptions in `ARCHITECTURE.md` §3/§5 are the integration contract for all agent execution.
4. No blockers to starting Phase 1 after architecture approval (Gate A).
