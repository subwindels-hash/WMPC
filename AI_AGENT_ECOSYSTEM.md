# WMPC Agentic AI Ecosystem — Audit, Architecture & Implementation Plan (Phase 2)

Date: 2026-11-21
Scope: Developer brief — "fully autonomous, enterprise-grade Agentic AI ecosystem" (multi-agent architecture, autonomous task execution, agent collaboration, deep integration, memory & learning, approval & security, command center, self-optimization).
Method: Read-only audit of the existing AI stack (routes, services, Prisma domain models, migrations, queues, tests, admin UI), then a delta design that reuses every verified component instead of introducing parallel infrastructure.

---

## 1. Audit result — the foundation already exists (verified against source)

The prior phase (2026-10-17, see `AI_WORKFORCE_AUDIT.md`) built and shipped the governed
workforce layer. Every claim below was re-verified in source on this branch:

| Brief requirement | Verified implementation |
|---|---|
| Agent registry, departments, memory, sessions, metrics | `AiAgent`, `AiAgentDepartment`, `AiAgentMemory`, `AiAgentSession`, `AiAgentMetric` (domain 11); `aiAgentOs.service.ts` |
| Governed orchestration layer | `aiWorkforce.service.ts` — 16 named profiles + 4 executive reporting profiles, deterministic routing, server-side policy gate, allowlists, forbidden-action sets |
| Durable task ledger | `AiAgentTask` with `correlation_id`, `idempotency_key` (unique), `parent_task_id`, `approval_status` (attributable), `attempt_count`/`max_attempts`, error fields, cancellation audit (migration `20261017000000_ai_workforce_orchestration`) |
| Tool runtime + permissions | `aiAgentRuntime.service.ts` — ~30 registered tools, RBAC + risk tiers, approval-gated writes, **no financial writer exists** |
| Human approval | `AWAITING_APPROVAL` state, `approveTask`/`rejectTask` with approver identity, re-planning at execution time so rule changes cannot be bypassed |
| Human handoff | `assertAiReplyAllowed` + `handoffToHuman` → existing `EscalationCase`; AI replies blocked while a human owns the conversation |
| Tenant isolation | ALS context + `SET LOCAL ROLE wmpc_runtime` + 648 `tenant_isolation` RLS policies; role re-read from DB on every actor verification |
| Prompt-injection defense | `detectPromptInjection`, `sanitizeUntrusted`, `wrapUntrusted` — untrusted content is delimited data, never instructions |
| Audit | `redactAuditPayload` allowlist; `ai_workforce.*` action types; world-readable AI audit fixed by governance repairs |
| Async execution | BullMQ `wmpc-ai-workforce` queue + worker (opt-in `AI_WORKFORCE_ASYNC`), atomic claim, no double execution |
| Admin command center | `/dashboard/admin/ai-workforce` — live overview, tasks, approvals, agent pause/retire, per-tool enable/disable, audit trail, runtime health |
| Tests | `aiWorkforceOrchestration.test.ts` (pure), `aiWorkforceWiring.test.ts`, `aiGovernanceRepairs.test.ts` |

Conclusion: the brief's platform already has the security and orchestration spine.
The missing pieces are the **autonomy, collaboration, goal, monitoring and learning
layers** — Phase 2 adds exactly those, on top of the existing governed primitives.

## 2. Verified gaps → Phase 2 workstream

| # | Gap | Phase 2 deliverable |
|---|---|---|
| G1 | No objective/goal ledger: tasks exist, business objectives do not | `AiAgentGoal` + goal decomposition + goal executor (§3.1) |
| G2 | No durable agent-to-agent communication; `agent.delegate` creates raw tasks outside profile policy | `AiAgentMessage` ledger + governed playbooks routed through the existing policy gate (§3.2) |
| G3 | No autonomous problem detection / self-monitoring | Monitor registry + `AiAgentFinding` + autonomous sweep (§3.3) |
| G4 | Memory not wired to outcomes; no learning loop | Outcome→memory writes, retention purge, per-agent learning insights (§3.4) |
| G5 | No emergency shutdown | Kill switch (platform setting + env override) enforced at submit/run/sweep/goal boundaries (§3.5) |
| G6 | Command center lacks goals, collaboration, findings, learning, kill-switch views | Command Center v2 tabs on the existing admin page (§3.6) |
| G7 | Brief names a Business Operations coordinator and a Business Intelligence agent; registry has neither | Two new governed profiles wired like all others (§3.7) |

## 3. Phase 2 architecture (delta only — no parallel infrastructure)

### 3.1 Goal & autonomous execution layer
- `AiAgentGoal` (`ai_agent_goals`): first-class business objective with status
  `DRAFT → AWAITING_APPROVAL → EXECUTING → MONITORING → COMPLETED/FAILED/CANCELLED`,
  priority, source (`ADMIN` | `AUTONOMOUS_MONITOR` | `SYSTEM_EVENT`), decomposition plan,
  attributable plan approval, per-step progress counters, final report, correlation id.
- `decomposeObjective()` — deterministic (no model in the loop): matches the objective
  to a playbook by intent, else builds a generic investigate→analyze→coordinate plan.
  Every step binds to an existing governed profile and its allowlisted tools.
- Goal executor: creates each sub-task through the **existing** `submitTask`
  (policy gate, idempotency `goal-<id>-<step>` so resumes never duplicate work),
  executes via the **existing** `runTask` (re-planning, approval enforcement, retry
  accounting all inherited). A step whose action is approval-gated parks its task in
  `AWAITING_APPROVAL` — the goal stays `EXECUTING` and resumes after the attributed
  approval. Failures follow the task retry policy; terminal failure escalates (agent
  message + audit) and halts the goal rather than being silently swallowed.

### 3.2 Multi-agent collaboration
- `AiAgentMessage` (`ai_agent_messages`): durable FINDING / REQUEST / REPORT /
  COORDINATION / HANDOFF messages between governed agents, linked to goal/task,
  payloads redacted with the same allowlist used for audit.
- `PLAYBOOKS`: the brief's example flow is playbook `declining-sales-recovery` —
  Business Intelligence detects → Sales investigates → Vendor Management identifies
  vendor problems → Marketing prepares (never sends) → Business Operations coordinates
  the report. Plus stockout, fraud-response, delivery-delay and health-review playbooks.
- All collaboration is executed by the same orchestrator and the same policy gate —
  there is no second runtime, no direct agent-to-agent tool bypass.

### 3.3 Self-monitoring & continuous optimization
- `AiAgentFinding` (`ai_agent_findings`): deduped per tenant+`dedupe_key`, severity,
  evidence, recommendation, lifecycle `OPEN → ACKNOWLEDGED → ACTED/ESCALATED/DISMISSED`.
- `MONITORS` (each = pure evaluator + collector over existing data): sales decline,
  stockouts, fraud spike, delivery delays, approval backlog, AI failure rate
  (the ecosystem watching itself), stuck running tasks.
- `runAutonomousSweep()`: halt-gated; evaluates monitors; upserts findings; optionally
  auto-creates a playbook goal for enabled monitors (`AI_AUTONOMY_AUTO_GOALS=true`,
  goals still gated by plan approval); purges expired agent memories (retention policy).
  Triggered manually from the command center, or continuously by the opt-in repeatable
  queue scheduler (`AI_WORKFORCE_ASYNC=true` plus `AI_AUTONOMY_SWEEP_MINUTES=1..1440`;
  unset/0 removes the schedule — `src/jobs/aiAgentAutonomy.job.ts`, scheduler id
  `ai-autonomy-sweep`, so every replica upserts one cadence and never duplicates timers).

### 3.4 Memory & learning
- Task/goal outcomes are written to the **existing** `AiAgentMemory` (tenant-scoped,
  importance, `expires_at` retention) as verified-outcome entries.
- `buildLearningInsights()` — deterministic per-agent success rates, failure modes by
  error code, and config recommendations (e.g. "disable tool X for profile Y",
  "tighten timeout"). Recommendations are advisory; only an administrator applies them
  through the existing agent-config endpoints.

### 3.5 Human approval & security (unchanged invariants, new enforcement points)
- The kill switch (`ai_workforce_emergency_halt` platform setting, or env
  `AI_WORKFORCE_EMERGENCY_HALT=true`) blocks task submission, queued execution, goal
  runs and sweeps. Setting it is audited; the command center exposes it as an
  emergency control.
- No new tool is registered; no financial writer appears anywhere in Phase 2. Every
  autonomous path is read-only or approval-gated by construction.

### 3.6 Command Center v2
The existing `/dashboard/admin/ai-workforce` page gains tabs: Overview (existing),
Goals, Collaboration, Findings, Learning, Controls (kill switch + sweep trigger).
Every control hits a real endpoint; no simulated state.

### 3.7 Registry additions
Two governed profiles following the identical pattern (allowlist, forbidden set,
role scope, reporting rules): `business-intelligence` (marketplace-wide analysis,
reporting-only) and `business-operations` (coordinates goals/playbooks; its own tool
set is read-only — coordination happens through the orchestrator, not special powers).

## 4. Schema changes (additive, justified)

One migration, `20261121000000_ai_agent_ecosystem` — three new tenant-scoped tables,
each carrying the `tenant_isolation` RLS policy, idempotent SQL. First-class columns
(not JSON) are used exactly where filtering/uniqueness/auditability is required:
goal status/approval/progress counters, message routing/kind, finding dedupe key and
lifecycle.

## 5. Freeze governance

Surface expansion is registered in `docs/ops/feature-freeze-baseline.json`
`approvedExceptions` (prismaModels +3, backendServices +1, OpenAPI deltas from
regeneration), each with reason and ticket reference. The existing `/ai-workforce`
route module and admin page are extended in place — no new route file, no new page.

## 6. Test strategy

- `aiAgentAutonomy.test.ts` — pure determinism and safety: decomposition stability,
  playbook shape (read-only steps, no forbidden tools), monitor evaluators
  (trigger/no-trigger at boundaries), severity mapping, halt resolution precedence,
  learning insight computation, finding dedupe, message redaction, report building.
- `aiAgentAutonomyWiring.test.ts` — HTTP surface, mount point, controller/service
  exports, frontend endpoint references, freeze-registration sanity.
- Full existing suites must stay green.

## 7. Rollout order (incremental, foundations first)

1. Foundations: schema + kill switch + goal/playbook/monitor services (this change).
2. Enable monitors in observe-only mode — sweeps are triggered by an operator from the
   command center (`POST /ai-workforce/sweep`), or continuously with
   `AI_WORKFORCE_ASYNC=true` + `AI_AUTONOMY_SWEEP_MINUTES=<1..1440>`.
3. Enable auto-goals per monitor after operators trust findings
   (`AI_AUTONOMY_AUTO_GOALS=true` — still requires plan approval).
4. Enable async execution (`AI_WORKFORCE_ASYNC=true`) once queue capacity is planned.

Operator environment contract (all optional, safe defaults off): see `.env.example`
§"AI Agent Ecosystem" — `AI_WORKFORCE_ASYNC`, `AI_AUTONOMY_SWEEP_MINUTES`,
`AI_AUTONOMY_AUTO_GOALS`, `AI_WORKFORCE_EMERGENCY_HALT`.
