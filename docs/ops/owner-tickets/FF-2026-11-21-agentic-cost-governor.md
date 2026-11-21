# FF-2026-11-21: Agentic AI cost governor service (feature-freeze exception)

Status: open. Owner sign-off pending. Created in-repo following the established pattern (`FF-2026-11-05`).

## Feature-freeze exception: AI cost governor service (owner sign-off required)

Type: governance exception under FEATURE_FREEZE_ACTIVE (`docs/ops/feature-freeze-baseline.json`)
Branch: `arena/172d603d-wmpc`
Phase: 1 of the WMPC Agentic AI Ecosystem roadmap (Gate A approved — `docs/ai/agentic-ecosystem/12_GATE_A_REVIEW_PACK.md`, `14_PHASE1_PLAN.md` §1)

Metric affected: `backendServices` 515 → 516 (delta +1). No Prisma model, enum, route module, OpenAPI path/operation or frontend page is added.

What is added: `backend/src/services/aiCostGovernor.service.ts` (+ `backend/tests/aiCostGovernor.test.ts`), wired into the existing `runTask` flow in `backend/src/services/aiWorkforce.service.ts` (two call sites) and one optional env var (`WMPC_AI_GLOBAL_DAILY_UNITS`, unset by default) in `backend/src/config/env.ts` + `.env.example`.

Why: directive §20 requires server-side cost governance — per-agent spending limits, a global ceiling, abnormal-consumption alerts and automatic suspension — before any autonomy expansion (risk R09). The governor aggregates the existing `ai_agent_tasks.cost_units` ledger; it introduces no parallel accounting system and no new execution capability.

Behaviour changes for owners to know about:

- By default the governor is **inactive** (no budgets configured anywhere) — zero behaviour change; proven by the unchanged 131-test AI-suite regression.
- Enforcement activates only when an operator sets `budget_daily_units` (+ optional `suspend_on_breach`) on an agent's governance config, or `WMPC_AI_GLOBAL_DAILY_UNITS` in the environment.
- When active, the governor can only **refuse** task execution (`409 BUDGET_EXCEEDED` / `409 GLOBAL_BUDGET_EXCEEDED` before the atomic claim), **alert** via `AgentSupervisionEvent` (`COST_BUDGET_EXCEEDED`, severity ladder MEDIUM/HIGH/CRITICAL), or **pause** an agent (`PAUSED` + `COST_SUSPENSION` event, opt-in via `suspend_on_breach`). It can never enable an action.
- Post-execution recording is best-effort by design: a governor fault can never disturb the authoritative task completion path.

Decision requested:
1. Approve the exception (+1 backend service), or
2. Reject it and specify the replacement control for directive §20 cost governance.

Until decided, the exception stays recorded as "Owner sign-off pending" in `feature-freeze-baseline.json`, mirroring the audit-log (FF-2026-11-05) and pixel-integration (FF-2026-11-09/10/11) precedents.

Verification attached to this ticket: 21 governor tests green; 131-test regression green; lint clean; typecheck/freeze/docs checks recorded on PR #197.
