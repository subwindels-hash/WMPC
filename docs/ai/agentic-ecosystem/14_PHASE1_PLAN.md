# 14 — Phase 1 Plan & Execution Record (M1 Orchestration Foundation)

**Phase:** 1 of 10 (`08_IMPLEMENTATION_ROADMAP.md`) · **Milestone:** M1 Orchestration foundation · **Gate exit:** A→B prep
**Owner:** Phase engineering (backend lead) · **Started:** 2026-11-21 · **Window:** 2–3 weeks (§16)
**Dependencies:** Gate A approval (recorded below); feature-freeze governance.

## 1. Gate A decision record (§21)

| Item | Decision | Basis |
|---|---|---|
| D-A1 Architecture (`06_TECHNICAL_ARCHITECTURE.md`) | **Approved as recommended** (extension of existing orchestration layer; no duplicate platform) | Product-owner instruction to proceed to Phase 1 (2026-11-21, "Phase 1"); demonstration precondition satisfied by `13_VERIFICATION_EVIDENCE.md` (131 tests) |
| D-A2 / Q-01 Roster | **Option A** — map the eleven onto the existing 16+4 governed profiles; new profiles only via freeze tickets where a capability is genuinely missing | `12_GATE_A_REVIEW_PACK.md` §3 |
| D-A3 / Q-02 Cost unit | **Hybrid** — ledger `cost_units` (integer) as authoritative accounting now; token-level metering at the provider seam deferred to Phase 2 only if attribution requires it | §1 design below |
| D-A4 / Q-03 Limits | Delegation depth cap **3**; per-tenant concurrent agent-task ceiling **20** (implementation: Phase 3, FF-C) | adopted as recommended |
| D-A5 / Q-04 Approvals | Approval TTL **24h**; two-person rule for high-risk tiers only (implementation: Phase 2, FF-B) | adopted as recommended |
| D-A6 / Q-05 Event bindings | Admin-only binding registry, tenant-scoped, policy-reviewed (Phase 4, FF-F) | adopted as recommended |
| D-A7 / Q-06 Audit sink | DB append-only first (Phase 5), external log only if volume demands | adopted as recommended |
| D-A8 Phase 1 scope | Freeze-ticket list FF-A…FF-H approved to proceed ticket-by-ticket | `12_GATE_A_REVIEW_PACK.md` §4 |

Gate A is recorded against Milestone 0; Phase 0's final DoD item is satisfied by this record plus the PR review trail (PR #197). Phase 1 releases under the standing rule that **nothing in this phase enables agent execution** (§20/R20): every deliverable is a control or a default-inactive extension.

## 2. Phase 1 work breakdown and status

| # | Task | Roadmap item | Status | Evidence |
|---|---|---|---|---|
| T1 | Gate A decision recorded (this document §1) | A→B prep | ✅ | this file |
| T2 | Freeze ticket FF-2026-11-21 + baseline exception (+1 backend service) | governance | ✅ | `docs/ops/owner-tickets/FF-2026-11-21-agentic-cost-governor.md`; `docs/ops/feature-freeze-baseline.json` |
| T3 | **Cost governor** (`backend/src/services/aiCostGovernor.service.ts`): per-agent daily budgets, global ceiling, supervision-event alerts, opt-in auto-suspension; wired into `runTask` (pre-claim gate + post-execution recording; queued path inherits via delegation) | §20 / R09 / G-01 skeleton | ✅ | 21 new tests (`backend/tests/aiCostGovernor.test.ts`); 131-test regression green; lint clean |
| T4 | **Emergency stop** (FF-D `POST /api/v1/ai-workforce/emergency-stop`) — design finalized, implementation Phase 2 | R16 | 🔄 design frozen (§3 below) | this file |
| T5 | Spend reporting (FF-E `GET /api/v1/ai-workforce/spend`) — Phase 2 with ledger decision | §17/§20 | 🔄 design frozen (§3) | this file |
| T6 | Approval TTL (FF-B) / delegation depth (FF-C) / event bindings (FF-F) — Phases 2–4, decisions adopted (§1) | S-02/S-03/G-07 | 🔄 scheduled | this file |

## 3. Finalized designs (implemented Phase 2 unless noted)

### 3.1 Cost governor (implemented this phase)

- **Accounting (D-A3):** the authoritative meter remains `ai_agent_tasks.cost_units`; the governor **aggregates the ledger** inside a UTC-midnight daily window rather than introducing a parallel accounting system. Phase 2 FF-A may add an incremental spend ledger only if aggregation becomes a hot path.
- **Per-agent budget:** read from the agent row's governance config JSON — `budget_daily_units` (positive int) + `suspend_on_breach` (bool, default `false`). Invalid or absent config ⇒ governor **inactive** for that agent (fail open toward "no budget configured"; the governor never invents a budget).
- **Global ceiling:** `WMPC_AI_GLOBAL_DAILY_UNITS` env (optional, positive int). Unset ⇒ off.
- **Pre-claim gate:** in `runTask`, after policy evaluation and BEFORE the atomic claim — an exhausted budget refuses the task with `409 BUDGET_EXCEEDED` / `409 GLOBAL_BUDGET_EXCEEDED`; no attempt is consumed, no tool runs, and the task remains retryable after the window resets.
- **Post-execution recording:** best-effort (`recordTaskSpend`) — breach raises an `AgentSupervisionEvent` (`COST_BUDGET_EXCEEDED`, severity MEDIUM at breach, HIGH at ≥1.5×, CRITICAL at ≥2×); auto-suspension (`status: PAUSED` + `COST_SUSPENSION` event) only when `suspend_on_breach: true` and the agent is `ACTIVE`. Governor faults are swallowed by design — the authoritative task state is durable first.
- **Server-side rule (§20):** budgets live in agent governance config and server env, never in prompts or client payloads; the gate runs in the orchestrator, not the agent.

### 3.2 Emergency stop (Phase 2, FF-D)

`POST /api/v1/ai-workforce/emergency-stop` — ADMIN/SUPER_ADMIN + `productionOverrideRequired`; body `{ reason }`. Behaviour: (1) set every `ACTIVE` agent to `PAUSED` (registry state, independent of agent instructions); (2) pause/drain the `wmpc-ai-workforce` BullMQ queue; (3) write a `CRITICAL` supervision event + audit record with the acting admin identity; (4) return a per-agent verification list so the operator can confirm suspension. Verified by a follow-up `GET /ai-workforce/overview` read. Acceptance test: with the stop engaged, `runTask`/queued claims must fail closed (`AGENT_PAUSED`), proven by automated test (R16, Gate B item 7).

### 3.3 Spend reporting (Phase 2, FF-E)

`GET /api/v1/ai-workforce/spend` — ADMIN/SUPER_ADMIN; per-agent + per-tenant window spend from the ledger, budgets/ceilings and remaining headroom, feeding §17 weekly reports and the Milestone 8 Command Center.

## 4. Milestone M1 acceptance criteria (§16 mapping)

| M1 requirement | Status | Evidence |
|---|---|---|
| Central orchestration service operational | ✅ (pre-existing, verified) | 53 orchestration tests (`13_VERIFICATION_EVIDENCE.md`) |
| Agent registration and lifecycle management | ✅ (pre-existing) + default-disabled preserved | registry tests; this phase changes no lifecycle default |
| Task records and execution states | ✅ (pre-existing, verified) | ledger columns verified in `02_DATABASE_DOMAIN_MAP.md` §3 |
| Centralized execution controls | ✅ strengthened: cost gates added to the claim path | T3 above; §3.1 |

## 5. Verification evidence (Phase 1 increment)

| Check | Result |
|---|---|
| `npx vitest run tests/aiCostGovernor.test.ts` | ✅ 21 passed / 0 failed |
| Regression: `aiWorkforceOrchestration` + `aiWorkforceWiring` + `aiAgentRuntime` + `aiGovernanceRepairs` + `dataGovernance` + `tenantIsolation` | ✅ 131 passed / 0 failed (wiring is behavior-neutral by default) |
| `eslint` on all touched files | ✅ clean |
| Backend typecheck (260-project incremental) | recorded in the PR evidence comment |
| `freeze:check` with exception | recorded in the PR evidence comment |
| `docs:check` | recorded in the PR evidence comment |

## 6. Default-off statement (R20)

No agent was activated, no tool registered, no route added, no execution mode changed. The cost governor can only **block, alert, or pause** — it cannot enable any action. Enforcement activates only when an operator configures a budget (`budget_daily_units` / `WMPC_AI_GLOBAL_DAILY_UNITS`), and remains subject to release Gates B–G before any autonomy expansion (§21).
