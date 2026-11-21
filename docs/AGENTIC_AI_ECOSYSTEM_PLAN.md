# Agentic AI Ecosystem — Master Implementation Plan

Status: approved technical plan for the enterprise-grade, autonomous Agentic AI
initiative in WMPC. Phases are ordered, flag-gated and dependency-aware.
Audit evidence lives in AI_WORKFORCE_AUDIT.md and
docs/WMPC_NATIVE_AI_WORKFORCE_UPDATE.md; shipped history lives in
docs/archive/AI_WORKFORCE_CHANGES.md.

Companion doctrine from the brief: audit before implementation; reuse existing
WMPC infrastructure; orchestration and governance foundations first; specialized
agents introduced incrementally; every integration verified against actual
business services; no parallel or duplicated authoritative systems.

## 1. Verified current state (audit result)

What already exists and is reused (all verified in-tree):

| Area | Existing asset |
|---|---|
| Service layer | backend/src/services/aiWorkforce.service.ts — WORKFORCE_PROFILES (20 profile keys), routeWorkforceTask, submitTask, approveTask, rejectTask, runTask, task summaries and handoff |
| Agent runtime | backend/src/services/aiAgentRuntime.service.ts — AgentTool interface, WMPC_AGENT_TOOLS registry, planAgentRequest and executePlan with feature-flag gating and provider fallback |
| HTTP surface | backend/src/routes/aiWorkforce.routes.ts mounted at /ai-workforce in backend/src/routes/index.ts — overview, runtime, audit, tasks CRUD plus approve, reject, run, cancel, summarize, handoff, sessions resume, agent status and tool endpoints; router-level authenticate plus requireRoles ADMIN and SUPER_ADMIN, aiWorkforceLimiter on mutations, zod parsing, successResponse envelope |
| Controller | backend/src/controllers/aiWorkforce.controller.ts |
| Persistence | backend/prisma/domains/11_platform_intelligence_commerce_os.prisma — AiAgent, AiAgentTask, AiAgentMemory, AiAgentTool; backend/prisma/domains/13_ai_workforce_payments_vendor_settlements.prisma — AgentSupervisionEvent |
| Task model | AiAgentTask with status (PENDING, AWAITING_APPROVAL, RUNNING, COMPLETED, FAILED, CANCELLED), cost_units, correlation_id and idempotency_key unique indexes, parent_task_id lineage, attempt_count and max_attempts, approval_status with approved_by, approved_at and approved_note, error_code and error_message, started_at and cancelled_at, tenant_id with index |
| Memory | AiAgentMemory with SHORT and LONG scopes, importance, expires_at, tenant_id |
| Admin UI | frontend/src/app/dashboard/admin/ai-workforce/page.tsx (532 lines) and frontend/src/app/dashboard/admin/ai-soc/page.tsx |
| Governance | AgentSupervisionEvent rows, AI audit trail endpoint, platform feature flags in backend/src/services/platformFeatureControl.catalog.ts, RLS with tenant_isolation policies on AI tables |
| Tests | backend/tests/aiAgentRuntime.test.ts, backend/tests/aiWorkforceOrchestration.test.ts, backend/tests/aiWorkforceWiring.test.ts, DB-gated tenant RLS suite |
| Schedulers | setInterval(...).unref() sweeps registered in backend/src/index.ts |
| Roadmap constraint | docs/ROADMAP.md — no new major feature module until Phase B closes; this initiative therefore extends the existing ai-workforce surface instead of creating a new module |

Agent coverage of the brief's 11 agents (8 of 11 already have profiles):

| Brief agent | Existing profile | State |
|---|---|---|
| Business Operations | marketplace_ops (no dedicated profile) | gap |
| Sales | sales profile absent | gap |
| Marketing | campaigner | expand |
| Customer Support | commerce-assistant, resolution-pro | ready |
| Vendor Management | vendor-success | ready |
| Logistics | fulfillment-ops | partial |
| Inventory | inventory-ops | ready |
| Fraud Detection | fraud-sentinel | ready |
| Financial Intelligence | ledger-assistant, collector | read-only scope |
| Business Intelligence | product-analyst and executive profiles | extend |
| Security | security-abuse-guardian | ready |

Gap register:

- G1: no objective or task-tree entity; parent_task_id exists but no planner uses it; no scheduled objectives.
- G2: no event-driven agent chains and no inter-agent message log.
- G3: tool coverage missing payments and ledger reads, shipments, campaigns, tickets, analytics, security events.
- G4: no outcome-linked memory writes and no retention job.
- G5: command center lacks per-agent health, collaboration feed, time-series analytics and a global shutdown control.
- G6: no continuous optimization loop tied to measured outcomes.
- G7: no platform-wide risk-tier policy binding profiles to autonomy tiers.

## 2. Design principles (non-negotiable)

1. Orchestrator first: every agent activity flows through the central orchestration layer; no side channels.
2. Reuse, never duplicate: agents call existing authoritative services through the tool registry; no parallel order, payment, wallet, ledger, inventory, auth or settlement systems.
3. Verified success: an operation counts as done only when checked against the authoritative service or business record, never because a model response looked right.
4. Least privilege with explicit tiers: every tool declares risk and permission tier; uncertainty resolves to approval-required, never to execute.
5. Human approval for high-impact work: refunds, transfers, payouts, suspensions, financial configuration changes always require attributable approval bound to exact parameters.
6. Full auditability: tasks, transitions, approvals, delegations, tool calls and redacted prompts are recorded and joinable by correlation_id.
7. Tenant isolation end to end: ambient tenant context plus RLS on every new table; memory isolated by tenant, agent and role.
8. Flag-gated incremental rollout: every phase ships behind platform feature flags, default off, reversible.
9. AI failure never blocks the marketplace: provider outage degrades to deterministic behavior; core commerce paths are independent of model availability.

## 3. Target architecture

Layered target state, top to bottom:

1. AI Operations Command Center (existing admin pages, extended) — objectives, task trees, approvals, per-agent health, collaboration feed, analytics, emergency shutdown.
2. Central orchestration — objective lifecycle, planner, execution passes, scheduling, approval workflow, escalation, collaboration events, supervision events. Extends backend/src/services/aiWorkforce.service.ts with a new objective service rather than a parallel system.
3. Agent profiles and persistent memory — WORKFORCE_PROFILES extended to the 11-agent mapping; AiAgentMemory with retention governance.
4. Tool registry and policy — WMPC_AGENT_TOOLS entries gain permissionTier; evaluatePolicy() enforces forbidden lists, risk classes, approval requirements, allowlists and roles.
5. Existing WMPC services — orders, payments, ledger, inventory, catalog, analytics, delivery, support and security services remain the single source of truth.
6. Provider abstraction (optional layer) — existing providerHttp gateway with multi-provider fallback; deterministic planners run without it.

Event ingress (orders, payments, stock, delivery, complaints, risk) feeds the
orchestrator; the orchestrator never bypasses business validation to act.

## 4. Technical design

This section is the concrete build specification: exact schema, state machine,
API surface, per-agent tool registry, planner contracts and file-level targets.
Every construct below follows an existing repository pattern cited in the audit.

### 4.1 Schema additions (one additive migration per phase, Phase 0 first)

New models go in the existing domain file
backend/prisma/domains/11_platform_intelligence_commerce_os.prisma (next to
AiAgent, AiAgentTask, AiAgentMemory, AiAgentTool). AiAgentTask gains one
nullable column. No existing column changes type; no row is rewritten.

```prisma
model AiAgentObjective {
  id             Int       @id @default(autoincrement())
  title          String
  objective_kind String    @default("CUSTOM") // MARKETPLACE_HEALTH|SALES_RECOVERY|RESTOCK_REVIEW|CAMPAIGN_PLAN|INCIDENT_REPORT|CUSTOM
  status         String    @default("DRAFT")   // DRAFT|PLANNED|RUNNING|VERIFYING|DONE|FAILED|ESCALATED|CANCELLED
  planner        String    @default("DETERMINISTIC") // DETERMINISTIC|LLM_ASSISTED
  plan           Json?     @default("{}")      // ordered steps produced by planObjective()
  report         Json?                          // final execution report
  budget_units   Int       @default(50)
  spent_units    Int       @default(0)
  schedule_key   String?   @unique             // idempotency for scheduled runs (kind + period hash)
  correlation_id String?   @unique
  idempotency_key String?  @unique             // SHA-256(tenant|actor|client key)
  error_code     String?
  error_message  String?
  requested_by   Int
  approved_by    Int?
  approved_at    DateTime?
  escalated_at   DateTime?
  started_at     DateTime?
  completed_at   DateTime?
  created_at     DateTime  @default(now())
  updated_at     DateTime  @updatedAt
  tenant_id      Int?      @map("tenant_id")
  tasks          AiAgentTask[]
  collaborations AiAgentCollaborationEvent[]
  @@index([tenant_id])
  @@index([status, created_at])
  @@index([objective_kind, status])
  @@map("ai_agent_objectives")
}

model AiAgentCollaborationEvent {
  id            Int      @id @default(autoincrement())
  kind          String   // DELEGATE|REQUEST|RESPONSE|ESCALATE
  from_agent_id Int
  to_agent_id   Int
  from_task_id  Int?
  to_task_id    Int?
  objective_id  Int?
  payload       Json     @default("{}")
  created_at    DateTime @default(now())
  tenant_id     Int?     @map("tenant_id")
  objective     AiAgentObjective? @relation(fields: [objective_id], references: [id])
  @@index([tenant_id, created_at])
  @@index([objective_id])
  @@map("ai_agent_collaboration_events")
}
```

AiAgentTask gains `objective_id Int?` with index
`@@index([objective_id, status])` so the task tree and progress rollup are
database-supported. Existing lineage columns (parent_task_id, correlation_id,
approval fields) are untouched.

Migration file style is copied verbatim from
backend/prisma/migrations/20261017000000_ai_workforce_orchestration/migration.sql:
a commented, fully idempotent migration.sql inside a new timestamped directory
(working name 20261201000000_ai_agent_objectives), with the platform RLS
pattern used by every recent migration:

```sql
CREATE TABLE IF NOT EXISTS "ai_agent_objectives" (
  "id" SERIAL PRIMARY KEY,
  "title" TEXT NOT NULL,
  "objective_kind" TEXT NOT NULL DEFAULT 'CUSTOM',
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "planner" TEXT NOT NULL DEFAULT 'DETERMINISTIC',
  "plan" JSONB DEFAULT '{}',
  "report" JSONB,
  "budget_units" INTEGER NOT NULL DEFAULT 50,
  "spent_units" INTEGER NOT NULL DEFAULT 0,
  "schedule_key" TEXT,
  "correlation_id" TEXT,
  "idempotency_key" TEXT,
  "error_code" TEXT,
  "error_message" TEXT,
  "requested_by" INTEGER NOT NULL,
  "approved_by" INTEGER,
  "approved_at" TIMESTAMP(3),
  "escalated_at" TIMESTAMP(3),
  "started_at" TIMESTAMP(3),
  "completed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "tenant_id" INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS "ai_agent_objectives_schedule_key_key" ON "ai_agent_objectives" ("schedule_key");
CREATE UNIQUE INDEX IF NOT EXISTS "ai_agent_objectives_correlation_id_key" ON "ai_agent_objectives" ("correlation_id");
CREATE UNIQUE INDEX IF NOT EXISTS "ai_agent_objectives_idempotency_key_key" ON "ai_agent_objectives" ("idempotency_key");
CREATE INDEX IF NOT EXISTS "ai_agent_objectives_status_created_at_idx" ON "ai_agent_objectives" ("status", "created_at");

ALTER TABLE "ai_agent_tasks" ADD COLUMN IF NOT EXISTS "objective_id" INTEGER;
CREATE INDEX IF NOT EXISTS "ai_agent_tasks_objective_id_status_idx" ON "ai_agent_tasks" ("objective_id", "status");

ALTER TABLE "ai_agent_objectives" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ai_agent_objectives" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation ON "ai_agent_objectives";
CREATE POLICY tenant_isolation ON "ai_agent_objectives" FOR ALL TO wmpc_runtime
  USING ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR ("tenant_id" IS NULL AND NULLIF(current_setting('app.tenant_id', true), '') IS NULL) OR app_is_super_admin())
  WITH CHECK ("tenant_id"::TEXT = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin());
-- same ENABLE + FORCE + tenant_isolation block for ai_agent_collaboration_events;
-- GRANT SELECT, INSERT, UPDATE, DELETE ON both tables TO wmpc_runtime
```

The policy census therefore grows by exactly two tables (plus the objective_id
column on ai_agent_tasks); the census note ships in the migration header like
the 2026-10-17 one.

### 4.2 Objective state machine

| From | To | Actor | Guard |
|---|---|---|---|
| DRAFT | PLANNED | planner (submit) | planObjective() produced at least one step within budget_units |
| PLANNED | PLANNED | admin (edit) | plan edits allowed while not started |
| PLANNED | RUNNING | admin approve, or scheduler when flag allows auto-run | approval_status of every EXECUTE-tier step resolved; global shutdown off |
| RUNNING | AWAITING (child blocked) | orchestrator | a child task enters AWAITING_APPROVAL; objective stays RUNNING, execution pauses |
| RUNNING | VERIFYING | orchestrator | all children COMPLETED or CANCELLED; verification steps queued |
| VERIFYING | DONE | orchestrator | every verification step passed; report written; spent_units within budget |
| VERIFYING | ESCALATED | orchestrator | verification failed after max_attempts |
| RUNNING | FAILED | orchestrator | child FAILED with exhausted retries; error_code set; never silent |
| any non-terminal | CANCELLED | admin | audit row required; children cancelled through existing cancel path |
| FAILED / ESCALATED | PLANNED | admin (retry) | new idempotency key per attempt |

Terminal states are DONE, FAILED, CANCELLED. ESCALATED is soft-terminal: it
waits for a human decision and is listed in the approval queue of the command
center. Every transition writes an AgentSupervisionEvent row (existing model in
backend/prisma/domains/13_ai_workforce_payments_vendor_settlements.prisma) so
the command center history is queryable without new read models.

### 4.3 API surface

Existing chain (unchanged, reused for every new endpoint): router-level
authenticate plus requireRoles('ADMIN', 'SUPER_ADMIN') in
backend/src/routes/aiWorkforce.routes.ts, aiWorkforceLimiter on mutations, zod
request parsing and successResponse envelope in
backend/src/controllers/aiWorkforce.controller.ts, service re-reads role from
the database before any approval.

New endpoints, all under the existing /api/v1/ai-workforce mount:

| Method | Path | Purpose |
|---|---|---|
| POST | /objectives | submit objective (title, kind, input, budget, schedule); idempotency key required |
| GET | /objectives | list with filters: status, kind, requestedBy, date range, pagination |
| GET | /objectives/:id | objective with full task tree, collaboration events, report |
| POST | /objectives/:id/plan | re-run planner (DRAFT/PLANNED only) |
| POST | /objectives/:id/approve | attributable approval; flips auto-run objectives to RUNNING |
| POST | /objectives/:id/reject | attributable rejection with reason |
| POST | /objectives/:id/run | single manual execution pass |
| POST | /objectives/:id/cancel | cancel objective and open children |
| GET | /collaborations | agent-to-agent feed (filters: objectiveId, agentId, kind) |
| GET | /agents/health | per-agent: status, last task, failure rate, runtime mode, cost 24h |
| POST | /emergency-stop | global shutdown flag (SUPER_ADMIN only, audited) |
| GET | /emergency-status | shutdown state plus paused schedulers |

All responses join through correlation_id so a command-center screen can render
objective, tasks, approvals and collaboration hops from one identifier.

### 4.4 Tool registry per agent

Tools stay in WMPC_AGENT_TOOLS in backend/src/services/aiAgentRuntime.service.ts,
each entry declaring roles, risk (READ | WRITE | IRREVERSIBLE), permissionTier
(READ | RECOMMEND | PREPARE | EXECUTE | ESCALATE) and approvalRequired exactly
like the current catalog.search and listing.create entries. Profile allowlists
in WORKFORCE_PROFILES decide which subset an agent may call; forbidden lists
always win.

| Brief agent | Profile (key) | AGENT_TYPE | Tool set (existing marked, new annotated with tier) | FORBIDDEN |
|---|---|---|---|---|
| Business Operations | new: operations-coordinator | marketplace_ops | marketplace.summary (existing), analytics.traffic_funnel [READ/READ], ops.queue_action [WRITE/PREPARE, approval] | all IRREVERSIBLE tools |
| Sales | new: sales-analyst | sales | analytics.sales_snapshot [READ/READ], analytics.product_performance [READ/READ], catalog.search (existing) | pricing writes, discount writes |
| Marketing | campaigner (existing) | marketing | campaign.draft_create [WRITE/PREPARE, approval], campaign.preview [READ/READ], knowledge.search (existing) | campaign send tools (never registered) |
| Customer Support | resolution-pro (existing) | customer_support | orders.find, disputes.list, refunds.list, knowledge.search (existing), handoff through existing session endpoints | refund approval, dispute resolution |
| Vendor Management | vendor-success (existing) | vendor_success | vendors.get (existing), inventory.low_stock (existing), vendor.insights [READ/READ] | vendor suspension, payout changes |
| Logistics | fulfillment-ops (existing, extended) | logistics | shipments.list [READ/READ], delivery.exceptions [READ/READ], orders.find (existing) | carrier contract changes |
| Inventory | inventory-ops (existing) | inventory | inventory.low_stock (existing), inventory.restock_recommend [WRITE/RECOMMEND] | purchase-order creation |
| Fraud Detection | fraud-sentinel (existing) | fraud | fraud.alerts (existing), analytics.product_performance [READ/READ] | account bans, transaction holds |
| Financial Intelligence | ledger-assistant (existing) | finance | revenue.cases (existing), ledger.summary [READ/READ], commissions.report [READ/READ] | every WRITE and IRREVERSIBLE financial tool |
| Business Intelligence | product-analyst (existing) + executive reporting profiles | bi | analytics.sales_snapshot, analytics.traffic_funnel, analytics.product_performance [all READ/READ], marketplace.summary (existing) | all writes |
| Security | security-abuse-guardian (existing) | cybersecurity | security.events [READ/READ], ai audit trail reads (existing /audit endpoint) | suspensions, key rotation, IP blocks executed autonomously |

Risk-tier evaluation order in evaluatePolicy(): FORBIDDEN profile entry, then
FORBIDDEN platform class (all financial mutations), then tool approvalRequired,
then profile allowlist, then role check. Any uncertainty resolves to
approval-required, never to execute.

### 4.5 Planner and scheduler contracts

Deterministic first, model second. planObjective(objective, input) returns an
ordered plan; the model may only annotate prose when the runtime is available:

```ts
export interface ObjectiveStep {
  key: string;                       // stable within the plan, used for retries
  tool: string;                      // must exist in WMPC_AGENT_TOOLS
  argsFrom: 'objective.input' | `step:${string}.output` | 'literal';
  args?: Record<string, unknown>;
  tier: 'READ' | 'RECOMMEND' | 'PREPARE' | 'EXECUTE';
  verify?: { tool: string; argsFrom: string; assert: string };
}

export async function planObjective(o: AiObjectiveInput): Promise<ObjectivePlan>;
export async function runObjectivePass(objectiveId: number, actor: AgentActor): Promise<ObjectivePassResult>;
export function evaluatePolicy(profile: WorkforceProfile, tool: AgentTool, ctx: PolicyContext): PolicyDecision;
// PolicyDecision = ALLOW_AUTO | REQUIRE_APPROVAL | FORBIDDEN, with reason code for the audit log
```

Execution loop per pass: load objective inside withTenantContext; for each
pending step, resolve args, evaluatePolicy, run through the existing tool
execute path (the same path runTask uses today, so provider outage cannot block
execution), record child task, run verify steps, roll spent_units, persist
status, emit supervision event. Budget exhaustion or any FORBIDDEN decision
stops the pass and escalates.

Scheduling reuses the established pattern in backend/src/index.ts:
setInterval(...).unref() sweeps gated by the feature flag, with schedule_key
(objective kind plus period hash) making each fire idempotent — identical to how
the existing sweep schedulers avoid duplicate work.

### 4.6 File-level implementation map

Phase 0:

| Action | File |
|---|---|
| Modify | backend/prisma/domains/11_platform_intelligence_commerce_os.prisma (models + objective_id) |
| Create | backend/prisma/migrations/20261201000000_ai_agent_objectives/migration.sql (idempotent DDL + RLS) |
| Modify | backend/src/services/aiWorkforce.service.ts (objective lifecycle, evaluatePolicy tiers, delegation depth cap) |
| Create | backend/src/services/aiObjective.service.ts (planner, pass loop, verification, reports) |
| Modify | backend/src/routes/aiWorkforce.routes.ts and backend/src/controllers/aiWorkforce.controller.ts (section 4.3 endpoints) |
| Modify | backend/src/index.ts (flag-gated objective scheduler sweep) |
| Modify | backend/src/services/platformFeatureControl.catalog.ts (flags: agentic_objectives, agentic_collaboration, agentic_shutdown) |
| Modify | frontend/src/app/dashboard/admin/ai-workforce/page.tsx (objectives tab, per-agent health, shutdown control) |
| Modify | backend/tests/aiWorkforceOrchestration.test.ts, backend/tests/aiWorkforceWiring.test.ts (extend) |
| Create | backend/tests/aiObjectives.test.ts (lifecycle, tiers, budget, escalation) |
| Create | backend/tests/aiObjectivesRls.test.ts (DB-gated tenant isolation) |

Phase 1 adds analytics tool entries to backend/src/services/aiAgentRuntime.service.ts,
profiles to backend/src/services/aiWorkforce.service.ts, the marketplace-health
sweep to backend/src/index.ts, collaboration feed UI to
frontend/src/app/dashboard/admin/ai-workforce/page.tsx, and tool-authorization
tests beside backend/tests/aiAgentRuntime.test.ts. Phases 2-5 follow the same
pattern: profile plus tools in the two existing services, tests beside the three
existing workforce test files, UI sections in the existing admin page, flags in
the existing catalog.

Every phase closes with the governance checklist in section 9: regenerated
capability matrix, updated route inventory, flag-off rollback, and evidence
recorded under docs/.

## 5. Phased implementation plan

Each phase is independently shippable, flag-gated, tested and reversible. A phase
does not start until the previous phase's exit criteria are green in CI.

### Phase 0 — Orchestration and security foundations (first, per the brief)

Deliverables:
1. Objective model: ai_agent_objectives table (additive, tenant-scoped, RLS
   policy), objective submit/approve/list endpoints under /ai-workforce,
   objective status machine (DRAFT -> PLANNED -> RUNNING -> VERIFYING ->
   DONE | FAILED | ESCALATED).
2. Task trees: objective planner creates child tasks via existing
   parent_task_id; runTask reports progress against the objective; failure
   with exhausted attempts escalates the objective instead of silently failing.
3. Risk tier policy: central evaluatePolicy() gains tier evaluation; every
   existing tool classified; forbidden class explicitly includes all financial
   mutations regardless of profile.
4. Global emergency shutdown: platform setting plus feature flag that halts all
   objective scheduling and new task execution while allowing approval and
   cancellation paths; per-agent pause stays as-is; surfaced in command center.
5. Memory governance: retention sweep job for expired and low-importance
   memories, memory writes audited, recall scoped to profile and tenant.
6. Delegation policy: agent.delegate validated against target profile
   allowlists and depth limits (no unbounded recursion), collaboration events
   recorded.
7. Command center v2 section one: per-agent health (status, last task, failure
   rate, runtime mode), delegation graph feed, shutdown control.

Tests: objective lifecycle unit tests, tier-policy tests (forbidden beats
allow), delegation depth tests, retention job tests, DB-gated objective RLS
tests, shutdown behavior test, full existing suite stays green.

Exit criteria: an administrator can queue a multi-step objective, watch child
tasks execute under policy, approve the high-risk step, observe escalation on
failure, and stop the whole workforce with one control.

#### First PR work order — PR-0: objective foundations

Phase 0 ships as three PRs. This is the work order for the first one; PR-2
adds the scheduler, emergency shutdown and command-center health section, PR-3
adds memory retention and the collaboration feed UI.

Scope: objective foundations end to end on the backend — schema, lifecycle,
planner v1, tier policy enforcement on the existing task path, endpoints,
flags (default off), tests, plus one objectives tab in the existing admin page.
Out of scope for PR-0: scheduled objectives, global shutdown, memory retention
sweeps, collaboration feed UI, any new tool beyond tier classification of the
tools that already exist.

Ordered tasks:

| # | Task | Files |
|---|---|---|
| T1 | Write the idempotent migration (section 4.1): two tables, objective_id column, unique indexes, ENABLE + FORCE RLS, tenant_isolation policies, grants, policy-census note. Apply twice to prove idempotency. | backend/prisma/migrations/20261201000000_ai_agent_objectives/migration.sql (new) |
| T2 | Add the Prisma models and regenerate the client offline. | backend/prisma/domains/11_platform_intelligence_commerce_os.prisma, backend/scripts/generate-client.mjs |
| T3 | Objective service: CRUD, state machine transitions (section 4.2) with a supervision event per transition, idempotency/correlation key helpers, budget fields. | backend/src/services/aiObjective.service.ts (new) |
| T4 | Planner v1: deterministic templates per objective_kind; every step validated against WMPC_AGENT_TOOLS with an explicit tier; plans exceeding budget_units rejected at PLANNED. | backend/src/services/aiObjective.service.ts (new) |
| T5 | Execution pass: withTenantContext loop that creates child tasks through the existing task path with objective_id set, runs verify steps, rolls spent_units with an atomic updateMany guard, escalates on failure — never reports silent success. | backend/src/services/aiObjective.service.ts (new) |
| T6 | Tier policy: evaluatePolicy() with precedence FORBIDDEN profile entry, FORBIDDEN platform class (all financial mutations), tool approvalRequired, profile allowlist, role check; uncertainty resolves to REQUIRE_APPROVAL. Wire it into the existing executePlan and runTask paths so current tasks gain enforcement too. | backend/src/services/aiWorkforce.service.ts, backend/src/services/aiAgentRuntime.service.ts |
| T7 | Delegation hardening: agent.delegate validates the target profile allowlist, enforces a depth cap, and records a DELEGATE collaboration event. | backend/src/services/aiAgentRuntime.service.ts, backend/src/services/aiWorkforce.service.ts |
| T8 | Endpoints: the eight /objectives routes plus GET /collaborations, on the existing router chain (authenticate, requireRoles ADMIN and SUPER_ADMIN, aiWorkforceLimiter, zod, successResponse), each writing the redacted AI audit row. | backend/src/routes/aiWorkforce.routes.ts, backend/src/controllers/aiWorkforce.controller.ts |
| T9 | Flags: agentic_objectives and agentic_shutdown, both default off; objective submission refuses with the standard feature-disabled envelope when off. | backend/src/services/platformFeatureControl.catalog.ts |
| T10 | Admin UI: objectives tab (create, list, detail with task tree, approve, reject, cancel) rendered only when the flag is on. | frontend/src/app/dashboard/admin/ai-workforce/page.tsx |
| T11 | Tests: lifecycle, budget exhaustion, forbidden-beats-allow, idempotent submit, escalation, delegate depth cap, audit-row presence; DB-gated RLS file; extend the two existing workforce suites for tier enforcement on the current path. | backend/tests/aiObjectives.test.ts (new), backend/tests/aiObjectivesRls.test.ts (new), backend/tests/aiWorkforceOrchestration.test.ts, backend/tests/aiAgentRuntime.test.ts |
| T12 | Regenerate derived artifacts and run every gate; update this plan's Phase 0 checklist with links to the evidence. | docs/CAPABILITY_MATRIX.md via the matrix generator, docs portal index via the backend portal generator |

Acceptance checklist (all verifiable in the PR):

- [ ] Migration applies on a fresh database and re-applies without errors; header carries the policy-census note.
- [ ] Anonymous request to any new endpoint returns 401; a CUSTOMER or VENDOR token returns 403; ADMIN and SUPER_ADMIN succeed.
- [ ] Duplicate submission with the same idempotency key returns the original objective; no second row.
- [ ] A plan containing a FORBIDDEN tool moves the objective to ESCALATED with a reason code and produces zero side effects.
- [ ] Budget exhaustion mid-run stops the pass, records spent_units and sets FAILED or ESCALATED — never DONE.
- [ ] Every transition and approval leaves an audit row joinable by correlation_id.
- [ ] With agentic_objectives off, submission is refused and every pre-existing AI and commerce path behaves exactly as before.
- [ ] DB-gated suite passes with WMPC_RUN_DB_TESTS=1 against a dedicated database, including objective tenant isolation.
- [ ] Full backend and frontend suites green with zero failures.

Definition of done (merge gates, all exit 0):

- Root: npm run lint, npm run typecheck, npm run docs:check, npm run capability:check, npm run freeze:check
- Backend: npx vitest run — zero failures (baseline 5,934 passing)
- Frontend: npx vitest run — zero failures (baseline 3,201 passing)
- npm --prefix backend run docs-portal:check after regenerating the portal index
- Rollback plan: flags are default-off so the feature is inert on merge; the migration is additive (drop is a one-liner if ever needed); reverting the PR restores prior behavior with no data backfill to undo.
- Review focus (request security review): policy precedence order, RLS USING and WITH CHECK clauses, idempotency key composition, budget-update atomicity, and confirmation that no execution path reaches a Prisma write outside the tool registry.
- Estimated size: about 14 files, 1,200-1,600 lines including tests, one migration.

### Phase 1 — First agent wave: BI, Sales, Business Operations

The brief's declining-sales scenario is the acceptance story for this phase.

1. New read-only tools: analytics.sales_snapshot, analytics.product_performance,
   analytics.traffic_funnel — thin wrappers over existing analytics/reporting
   services, staff-role scoped, tenant-bound.
2. Profiles: operations-coordinator, sales-analyst, wiring
   product-analyst and executive profiles into the objective planner.
3. Scheduled objective: daily marketplace health objective (scheduler reuses
   existing sweep scheduler patterns) that runs BI tools, writes findings to
   memory and raises a supervision event when thresholds are breached.
4. Collaboration path v1: BI finding may delegate to the Sales profile through
   the existing delegate primitive; every hop is a collaboration event.
5. Command center section two: objective list with per-child task trees and
   approval queue wiring for EXECUTE-tier steps.

Acceptance story: an administrator opens the marketplace health objective,
sees BI analysis of declining sales, reviews Sales-agent product findings and a
proposed Marketing campaign draft, approves the one EXECUTE step, and can trace
every agent hop and tool call in the collaboration feed. Declining-sales KPI
measured before and after any approved intervention.

### Phase 2 — Support, Vendor, Logistics and Inventory wave

1. Support: resolution-pro wired to order, dispute and refund read tools with
   escalation-only writes; complaint events create support objectives.
2. Vendor: vendor-success gains vendor.insights reads; low-stock and
   performance events route through the orchestrator.
3. Logistics: shipments.list and delivery.exceptions reads; delay events raise
   logistics objectives with notifications prepared, never auto-sent.
4. Inventory: restock recommendations as RECOMMEND-tier steps awaiting
   approval; inventory.low_stock events trigger scheduled reviews.

Exit criteria: event-to-objective latency under the configured sweep interval,
zero unauthorized writes in adversarial tool tests, approvals bound to exact
parameters.

### Phase 3 — Autonomous depth (Marketing and Financial waves, safe recovery)

1. Planner templates extend to campaign planning and incident reporting;
   LLM-assisted planning annotation stays optional and cannot alter tiers.
2. Verification children: every EXECUTE step gets a verify step that reads the
   authoritative record (order state, ledger entry, campaign record).
3. Safe recovery: bounded retries with backoff, compensation steps only where
   idempotent, automatic ESCALATED otherwise.
4. Financial agent remains read-only; every WRITE financial tool stays
   FORBIDDEN in the platform class regardless of profile edits.

### Phase 4 — Collaboration at scale (full 11-agent coverage)

1. Remaining profiles and tools per section 4.4; cross-department objectives
   (the declining-sales scenario end to end) run as multi-agent workflows.
2. Collaboration feed UI with delegation graph; REQUEST and RESPONSE kinds
   added; depth cap enforced and visible.
3. Cost accounting: per-objective and per-agent budget units with daily
   platform caps surfaced in the command center.

### Phase 5 — Self-optimization and outcome learning

1. Outcome learning: completed objectives link measured KPI movement to the
   approved action; memory writes are outcome-tagged (verified or not).
2. Continuous monitoring: scheduled sweep objectives for the section-10
   indicators, prioritized by estimated impact.
3. Policy feedback: monthly review artifact proposing tier or budget changes;
   humans approve every policy change.
4. Production certification gate per section 14 of the brief: integration
   evidence, security review, staging verification, end-to-end workflows.

## 6. Security and permission model (summary)

- Centralized evaluatePolicy() precedence (section 4.4) with deny-by-default;
  profile forbidden lists and platform forbidden classes beat everything.
- Approval binding: an approval row references task or objective id, exact
  tool, canonicalized parameters and a hash of those parameters; executing a
  different parameter set requires a new approval. Approvals expire by TTL and
  are single-use; revocation and expiry are checked at execution time, not
  only at request time.
- Separation of duties: agents never approve; SUPER_ADMIN re-read from
  database for rejections; the approving actor cannot be the requesting agent
  identity; approval events are attributed and audited.
- Emergency shutdown: SUPER_ADMIN flag pauses objective scheduling and new
  task execution while approval, rejection and cancellation remain available.
- Prompt and tool hygiene: tool outputs are treated as untrusted data; no
  secrets in prompts; responses redacted before audit; injection attempts in
  vendor or customer content never confer permission.
- Idempotency and replay: idempotency_key unique per tenant and actor;
  schedule_key unique per period; atomic updateMany guards on budget and status
  transitions prevent double execution under concurrency.
- Tenant isolation: ambient X-Tenant-ID context plus RLS tenant_isolation
  policies on every new table; DB-gated tests assert negative cases.

## 7. Scalability and global-marketplace requirements

- Controlled concurrency: per-tenant and per-agent worker limits; objective
  passes are short intervals with unref timers rather than unbounded loops.
- Read paths: command-center lists paginate; hot status reads may use the
  existing cache layer; task trees render incrementally.
- Growth: table partitioning reserved for ai_agent_tasks and
  ai_agent_collaboration_events if volume warrants; correlation_id and
  objective_id indexes carry the query load first.
- Regional readiness: locale, currency, timezone and country-rule fields live
  on objective input, not in engine logic; agents inherit tenant region
  configuration.
- Event volume: duplicate protection by event id, bounded retries, dead-letter
  records surfaced in the command center rather than silently dropped.
- AI load: per-tenant token budgets, provider rate-limit handling already in
  the gateway, deterministic planners as the zero-cost path.

## 8. Reuse map (do not duplicate)

| Need | Reuse | Never build |
|---|---|---|
| Order and dispute facts | existing order and dispute services via tools | a second order store |
| Money movement | payments, wallet, ledger, settlement services — reads only for AI | any AI-owned payment path |
| Inventory truth | inventory services and low-stock queries | a parallel stock model |
| Auth and roles | existing authenticate, requireRoles, database role re-read | AI-specific login or roles |
| Tenant isolation | ambient tenant context plus RLS | application-only isolation |
| Tool execution | WMPC_AGENT_TOOLS execute with actor and db | direct Prisma writes from planners |
| Task execution | submitTask, runTask, approval fields, parent_task_id | a second task queue for AI |
| Provider access | providerHttp gateway, fallback, feature flags | a separate model client stack |
| Audit and supervision | AI audit rows, AgentSupervisionEvent | a new logging sidecar |
| Feature gating | platformFeatureControl catalog | env-only feature toggles |
| Admin UI | existing ai-workforce and ai-soc pages | a standalone AI admin app |
| Schedulers | unref interval sweeps in backend/src/index.ts | a new cron infrastructure |

## 9. Deliverables checklist per phase (governance)

Before any phase merges: dependency order respected; flags default off;
migration idempotent and RLS-covered; acceptance checklist executed with
evidence; capability matrix and route inventory regenerated when routes
change; docs portal index regenerated after md changes; rollback plan stated;
tests added beside the three existing workforce suites; no duplicate
infrastructure introduced (reuse map checked); no markdown bold markers in
written content; all root gates green (lint, typecheck, docs:check,
capability:check, freeze:check).

## 10. Open decisions for the owner

1. Certification sequencing: whether production certification of Phase 5 waits
   for an external security review or proceeds with internal review first.
2. First objective kind: marketplace health (recommended — read-heavy, matches
   the audit's BI-first gap) versus sales recovery as the first scheduled
   objective.
3. Approval SLA: escalation window before an awaiting-approval objective is
   re-notified (recommended: 24h re-notify, 72h auto-escalate to supervisor).
4. Daily cost-unit budget: platform-wide cap for autonomous passes (recommended
   starting point: conservative cap measured for two weeks, then tuned).
5. Local-model default: whether DETERMINISTIC planning stays the default even
   when a local model is available (recommended: yes, model as annotation
   only until outcome data proves value).
