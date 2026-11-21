# 13 — Phase 0 Verification Evidence (Local Test Execution)

**Executed:** 2026-11-21, this branch (`arena/172d603d-wmpc`, package content at commits `57deead`/`867c14f`), sandbox environment: Node 22 / npm ci / offline Prisma client generation (`npm run db:generate:offline` → **879 models, 115 enums — schema valid ✅**, independently confirming the Task 2 audit counts in `02_DATABASE_DOMAIN_MAP.md`).

## 1. Suites executed (existing tests, unchanged — this PR adds no code)

| Command | Suite | Result |
|---|---|---|
| `npx vitest run tests/aiWorkforceOrchestration.test.ts tests/aiWorkforceWiring.test.ts tests/aiAgentRuntime.test.ts` | Orchestration (routing, policy, idempotency, approvals, retries) + admin HTTP wiring + tool runtime authorization | ✅ **90 passed / 0 failed** (53 + 19 + 18) in 2.88s |
| `npx vitest run tests/aiGovernanceRepairs.test.ts tests/dataGovernance.test.ts` | AI governance repairs (incl. campaign-consent gate) + data governance | ✅ **20 passed / 0 failed** (14 + 6) |
| `npx vitest run tests/tenantIsolation.test.ts tests/tenantGucExecution.test.ts` | Tenant GUC binding/RLS contract helpers (DB-free) + live GUC execution | ✅ **21 passed / 0 failed**; 3 skipped (DB-gated, need real PostgreSQL) |

**Total: 131 passed, 0 failed, 3 skipped (DB-gated).**

## 2. What this evidence demonstrates (per the final implementation instruction's precondition)

- **Orchestration** works with WMPC's actual code: routing to governed profiles, policy evaluation, durable ledger semantics — 53 `aiWorkforceOrchestration` tests green.
- **Authorization** is enforced server-side and test-proven: tool role/risk/allowlist checks in `aiAgentRuntime` (18 tests) and the admin HTTP surface wiring (`aiWorkforceWiring`, 19 tests, incl. "exposes every orchestration operation the admin console calls").
- **Tenant isolation** contracts hold at the helper level: `tenantIsolation` (21 tests) verifies the *real* `buildGucBindings`/`database.ts` implementation (the test file documents that it imports production code, not a copy) and RLS migration contracts.
- **Governance repairs** (D4 handoff consent-gating, D12 campaign consent, data governance) remain green (20 tests).

## 3. Scope and limits of this evidence

1. **DB-gated tests (3 skipped):** live `SET LOCAL` GUC execution against real PostgreSQL runs in the hosted CI job "Tenant isolation evidence (real PostgreSQL 17)" — currently blocked by the repository-account Actions billing outage (`12_GATE_A_REVIEW_PACK.md` §5). The sandbox has no PostgreSQL service; no attempt was made to substitute a fake database for DB-gated evidence.
2. **Full suite not run here:** the complete backend suite (524 test files) is a hosted-CI/7 GB-runner workload by design (`backend/vitest.config.ts` heap notes); targeted suites above were selected because they prove the four demonstrated capabilities. Hosted CI will provide the full-suite evidence when billing is restored.
3. No code, schema, routes or configuration were modified to obtain these results — `node_modules` and the generated Prisma client are untracked build artifacts.

## 4. Evidence chain

| Claim | Document | Executable proof |
|---|---|---|
| Orchestration/ledger/approvals/idempotency | `03_AI_INFRASTRUCTURE_REUSE.md` §3 | 53 orchestration tests |
| Tool authorization model | `04_SECURITY_ASSESSMENT.md` §3 | 18 runtime + 19 wiring tests |
| Tenant GUC/RLS contracts | `04_SECURITY_ASSESSMENT.md` §2 | 21 isolation tests (+ hosted Postgres job pending) |
| Governance repairs (D4/D12, data) | `04_SECURITY_ASSESSMENT.md` §4 | 14 + 6 governance tests |
| Schema-valid 879 models / 115 enums | `02_DATABASE_DOMAIN_MAP.md` §1 | `db:generate:offline` output |
