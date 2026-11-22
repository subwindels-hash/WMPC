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
| Governed orchestration layer | `aiWorkforce.service.ts` — 18 governed profiles (including the two added here), deterministic routing, server-side policy gate, allowlists, forbidden-action sets |
| Durable task ledger | `AiAgentTask` with `correlation_id`, `idempotency_key` (unique), `parent_task_id`, `approval_status` (attributable), `attempt_count`/`max_attempts`, error fields, cancellation audit (migration `20261017000000_ai_workforce_orchestration`) |
| Tool runtime + permissions | `aiAgentRuntime.service.ts` — ~30 registered tools, RBAC + risk tiers, approval-gated writes, **no financial writer exists** |
| Human approval | `AWAITING_APPROVAL` state, `approveTask`/`rejectTask` with approver identity, re-planning at execution time so rule changes cannot be bypassed |
| Human handoff | `assertAiReplyAllowed` + `handoffToHuman` → existing `EscalationCase`; AI replies blocked while a human owns the conversation |
| Tenant isolation | ALS context + `SET LOCAL ROLE wmpc_runtime` + 855 RLS-enabled tables (849 `tenant_isolation` policies measured on the fresh migrated catalog); role re-read from DB on every actor verification |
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
  Worker entry `runScheduledAutonomousSweeps` enumerates active tenant IDs only in a
  directory context, then drops platform privileges: each tenant gets its own runtime-RLS
  sweep and audit record. Marketplace data is never combined into another tenant's finding.
  Unset cadence or disabling async removes an existing schedule during worker startup.
  Failed removal is an error, not a reported success.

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

## 7. Rollout roadmap — Phase 0 to Phase 14

The brief asked for foundations first, then incremental agents. The delivery is tracked
as 15 phases; status is asserted against source and the test suites, never against
intent. Phases 0–12 are implemented and locally verified on this branch. Phase 13
has real local integration evidence but still requires hosted staging replay; Phase 14
has a rollout package but no production certification. Nothing marked SHIPPED below
means deployed to production. External gates retain the posture of
`docs/ops/production-status.json`.

| Phase | Scope (brief §) | Status | Evidence |
|---|---|---|---|
| **0 — Audit & governance authorization** | §9 | SHIPPED | Verified audit in this file §1 (every Phase-1 capability re-checked in source); surface expansion registered in `docs/ops/feature-freeze-baseline.json` (`AI-AGENT-ECOSYSTEM-2026-11-21`); migration `20261121000000_ai_agent_ecosystem` |
| **1 — Security foundation: kill switch + permission boundaries** | §6 | SHIPPED | `resolveHaltState`/`assertWorkforceNotHalted` (platform setting + env override, env can only ADD a halt) enforced in `submitTask`, `runTask`, goal runs and sweeps; "emergency halt resolution" tests in `tests/aiAgentAutonomy.test.ts`; no financial writer in the tool registry (`tests/aiWorkforceOrchestration.test.ts`) |
| **2 — Objective ledger & deterministic decomposition** | §2.1–2.5 | SHIPPED | `AiAgentGoal` + `decomposeObjective`/`orderGoalSteps` (cycle-safe, deterministic) — "deterministic goal decomposition" and "goal plan ordering" tests |
| **3 — Governed execution engine** | §2.6–2.10 | SHIPPED + locally integration-verified | Every step runs through the existing `submitTask`/`runTask` (policy gate, attributable approvals, idempotency `goal-<id>-<step>`, retries inherited) — `tests/aiAgentAutonomyWiring.test.ts` "goal execution uses the governed runtime"; `verifyStepOutcome` refuses empty/partial successes; terminal failure escalates instead of silently succeeding |
| **4 — Multi-agent collaboration & playbooks** | §3 | SHIPPED | 5 playbooks incl. the brief's declining-sales flow; `validatePlaybook` allowlist-safety tests; redacted `AiAgentMessage` ledger + `/messages` endpoint |
| **5 — Agent memory & outcome learning** | §5 | SHIPPED | Verified outcomes → existing `AiAgentMemory` (SHORT 90d / LONG); `buildLearningInsights` tests; retention purge |
| **6 — Self-monitoring: monitors, findings, deduped sweeps** | §8 | SHIPPED | 7 monitor evaluators with threshold tests; `AiAgentFinding` lifecycle (dedupe per tenant+bucket, resolve/escalate into the existing support workflow) |
| **7 — Command Center v2** | §7 | SHIPPED | Six tabs (Overview/Goals/Collaboration/Findings/Learning/Controls), real endpoints only; frontend assertions in `tests/aiAgentAutonomyWiring.test.ts`; admin page extended in place (no new page under freeze) |
| **8 — Async execution + recurring sweep scheduler** | §2.6 | SHIPPED | `AI_WORKFORCE_ASYNC` goal enqueue; `src/jobs/aiAgentAutonomy.job.ts` repeatable scheduler (`ai-autonomy-sweep`, `AI_AUTONOMY_SWEEP_MINUTES=1..1440`, unset removes the schedule) with parse tests |
| **9 — Autonomous goal raising (opt-in, plan-approval-gated)** | §8 | SHIPPED + locally integration-verified | `AI_AUTONOMY_AUTO_GOALS=true` path: monitor-triggered goals are born `AWAITING_APPROVAL` with a human owner; wiring test asserts the approval gate |
| **10 — Playbook effectiveness learning** | §8 | SHIPPED (this PR) | `buildPlaybookInsights` + `autonomyOverview.playbookInsights` + Learning tab; tests for success rates, step completion, auto-goal enablement recommendations and failure modes |
| **11 — Ledger retention policy** | §5 | SHIPPED (this PR) | `resolveRetentionDays`/`retentionCutoff` (0 = keep forever, capped at 3650d); sweep purges resolved findings + old messages BEFORE terminal goals (wiring test asserts the order); `AI_GOAL/AI_MESSAGE/AI_FINDING_RETENTION_DAYS` env contract |
| **12 — Full verification & governance gates** | §9 | VERIFIED LOCALLY | Full strict backend checker: all 1,075 source files across 45 dependency-aware projects, no weakened compiler options; frontend `tsc --noEmit` and changed-file lint pass. Full backend suite with Redis: **5,994 passed, zero failures, 884 skipped**; 145 AI tests are included. The ten gated AI integration checks were also executed separately against real PG17 + Redis. Freeze / OpenAPI / baseline / domain-schema / inventory / docs-reference / portal gates pass. Exact commands and skip scope are recorded in `SESSION_TRACKER.md`. |
| **13 — Staging verification** | — | LOCAL EVIDENCE PASSED; hosted replay pending | Real PostgreSQL 17.10 + Redis 7.4.2: eight DB checks cover three-table RLS, goal execution/resume, approvals, halt, auto-goal dedupe and retention; two Redis checks cover replica registration convergence, removal and real worker dispatch. `npm run ai:verify:integration` reproduces them on disposable services. This is not evidence from a provisioned hosted staging deployment. |
| **14 — Production rollout & certification** | — | ROLLOUT PACKAGE READY; external certification blocked | Runbook and rollback below; hosted jobs have no executed steps because GitHub reports failed account payments/spending limit (run `44976025592`, check `137066031990`). Owner must repair billing, replay staging evidence and sign off. Auto-goals remain off; no deployment or executive approval is implied. |

Operator environment contract (all optional, safe defaults off): see `.env.example`
§"AI Agent Ecosystem" — `AI_WORKFORCE_ASYNC`, `AI_AUTONOMY_SWEEP_MINUTES`,
`AI_AUTONOMY_AUTO_GOALS`, `AI_WORKFORCE_EMERGENCY_HALT`, `AI_GOAL_RETENTION_DAYS`,
`AI_MESSAGE_RETENTION_DAYS`, `AI_FINDING_RETENTION_DAYS`.


## 8. Reproducible integration evidence (local or disposable staging services)

Use a **disposable, migrated PostgreSQL 17+ database and disposable Redis**. The
integration checks create synthetic tenants/users/products, execute approved read
work, purge eligible fixture ledger rows and retain append-only audit events.
Never point this at production or a shared customer-data database.

1. Generate the client with `npm run db:generate:offline` (backend directory).
2. Apply reviewed migrations with `npm run db:migrate:deploy`. In restricted local
   sandboxes, the existing `scripts/pg-evidence/start-embedded-pg.mjs` and
   `scripts/pg-evidence/apply-migrations.mjs` provide real PG17 and the established
   SQL migration runner; this is not a new database implementation.
3. Set `DATABASE_URL` and `REDIS_URL` through the environment (do not commit secrets).
   Set `WMPC_AI_EVIDENCE_DISPOSABLE=true`, then run `npm run ai:verify:integration`
   from `backend`. The runner refuses missing acknowledgment and production mode.
4. Retain `operations/evidence/ai-ecosystem/summary.json` and its two test logs in
   controlled evidence storage. The directory is deliberately gitignored. The
   summary records server versions, Git revision, dirty-tree flag, source SHA-256
   hashes and exit codes, never credentials. Run on the exact release candidate.

Executed here: all 156 SQL migrations applied on PostgreSQL 17.10; all eight
new database checks and both Redis scheduler/worker checks passed on Redis 7.4.2.
The existing seven queue-isolation tests passed too (formerly blocked without Redis).
No database RLS policy or audit immutability control was relaxed to pass a check.
The runner does not enable auto-goals in deployment: the opt-in is confined to an
isolated test with an attributed owner, and every raised plan remains unapproved.

Live checks caught and pinned these repairs: terminal goal status/time/report were
not persisted; duplicate goal deliveries needed row-level serialization; stored step arguments were dropped on resume; awaiting counters could
remain after approval; queue sweeps lacked tenant/audit scope; startup skipped stale
schedule removal; cadence `0` was rejected by startup validation; sweep purge counts
were being dropped by the audit redactor. A failed settings read now blocks execution
rather than treating the kill switch as absent.

## 9. Production rollout, rollback and required owner actions

This is a deployment procedure, **not a deployment record or sign-off**.

| Gate | Required evidence / owner action |
|---|---|
| Release candidate | Reviewed PR, successful full verification, immutable commit ID; no unrelated D-27 authorization expansion |
| Hosted CI | Repository/account owner repairs GitHub Billing & plans, then reruns every job on the candidate; do not waive skipped jobs |
| Hosted staging | Apply migrations through the deployment migration job; replay §8 against disposable staging services, verify API/admin access and tenant isolation under deployed roles |
| Operations | Assign approval owner, monitor queue lag/failures and sweep audit counts, review retention settings against legal requirements |
| Enablement | Begin with `AI_WORKFORCE_ASYNC=false`, no recurring cadence, `AI_AUTONOMY_AUTO_GOALS=false`; approve an observe-only scheduled canary only after worker capacity is verified |
| Go-live | Authorized operations/executive sign-off stored in the existing release evidence process; only then approve production deployment |

Canary progression after those gates:
1. Apply the additive migration and deploy the reviewed build with autonomy toggles off.
2. From the admin command center, create/run a read-only goal, inspect its task,
   completion report, collaboration messages and audit. Engage the emergency halt;
   confirm task submission, goal execution and sweeps return `WORKFORCE_HALTED`.
3. Lift halt deliberately. Set `AI_WORKFORCE_ASYNC=true` and a conservative cadence
   (e.g. `AI_AUTONOMY_SWEEP_MINUTES=60`) on workers. Keep auto-goals off. Confirm the
   single scheduler ID, per-tenant sweep audit events and no duplicate findings.
4. Only with explicit operator approval, set `AI_AUTONOMY_AUTO_GOALS=true`. This
   toggle is **global**, not per-monitor: it enables goal raising for all four
   auto-goal-capable monitors. Every plan still requires attributed human approval.
   Learning recommendations do not change configuration automatically.

Rollback / incident response:
- Engage `AI_WORKFORCE_EMERGENCY_HALT=true` on API and worker processes (and the
  persisted command-center halt if accessible). Active external calls cannot be
  retroactively undone; the next guarded work boundary refuses further work.
- Set auto-goals false and cadence `0`; restart workers to remove the stable
  scheduler. Disabling async also removes it. Verify removal in BullMQ and watch
  for worker failures rather than assuming the restart succeeded.
- Cancel pending goals/tasks through the existing admin controls after incident
  review. Roll application code back to the reviewed compatible build if needed.
- Do not drop ledger tables or erase audit evidence as a rollback shortcut.
  Preserve findings/reports for diagnosis; financial controls remain human-owned.
