# 03 — AI Infrastructure Reuse Assessment (Phase 0 Task 3)

**Verified:** 2026-11-21 at commit `ab59bff`. Method: read-through of the AI service layer, registry models, queue wiring, admin surfaces and the 2026-10-17 audit. Verdict up front: **WMPC already owns a governed AI workforce layer; the Agentic AI Ecosystem must extend it, not duplicate it.**

## 1. Provider abstraction and routing (reuse: keep as-is)

`backend/src/services/aiInference.service.ts`:

- Platform-owned contract `AiInferenceProvider { generate(request), health() }` — **agent code never depends on a vendor SDK.**
- Single implemented provider: **private Ollama runtime** (`createNativeInferenceProvider`, `/api/chat` + `/api/tags` health). `env.WMPC_AI_PROVIDER` is `z.literal('LOCAL')` (`backend/src/config/env.ts` line ~87) — external providers are structurally excluded today.
- Safety rails already present: base URL must be localhost / Docker DNS / `.internal` / private network (`isPrivateAiRuntimeUrl` refinement), request timeout (`WMPC_AI_TIMEOUT_MS`, default 30s), output cap (`WMPC_AI_MAX_TOKENS`, default 800), temperature 0.2, empty-response rejection.
- Failure semantics: `AiRuntimeUnavailableError` (`code = 'AI_RUNTIME_UNAVAILABLE'`); consumers degrade gracefully (`aiAgentRuntime.service.ts` `runAgentTurn` returns tool results with `runtime.available=false`).
- Provider swap seam: `setAiInferenceProvider()` / `getAiInferenceProvider()` — test injection and future provider growth **without** agent-code changes.

**Assessment:** this satisfies directive R10 (timeouts, fallback) at the inference seam. What is missing: circuit-breaker state, per-provider rate limits and cost accounting (gaps G-03/G-04).

## 2. Tool runtime and planning (reuse: extend)

`backend/src/services/aiAgentRuntime.service.ts`:

- `WMPC_AGENT_TOOLS` registry: every tool declares `roles: AgentRole[]` (CUSTOMER/VENDOR/ADMIN/SUPER_ADMIN), `risk: READ | WRITE | IRREVERSIBLE`, optional `permissionTier: READ | RECOMMEND | PREPARE | EXECUTE | ESCALATE`, `approvalRequired: boolean` — then an `execute(args, actor, db)` that runs against a transaction client.
- Server-side authorization before planning; deterministic planner (`planAgentRequest`) — planning does not depend on the LLM; prose generation is a separate best-effort step.
- Registered mutating tools are limited and approval-gated (`listing.create` draft, `workflow.trigger`); **no financial tool is registered** (`AI_WORKFORCE_AUDIT.md` §5).

## 3. Workforce orchestration layer (reuse: primary platform)

`backend/src/services/aiWorkforce.service.ts`:

- **16 governed workforce profiles + 4 executive reporting profiles** (`WORKFORCE_PROFILES`): commerce-assistant, resolution-pro, pipeline, customer-success, campaigner, collector, ledger-assistant, product-analyst, revenue-guardian, fraud-sentinel, disputes-assistant, fulfillment-ops, vendor-success, inventory-ops, incident-communication, security-abuse-guardian; executive profiles are reporting-only ("never executors").
- **`AI_FORBIDDEN_ACTIONS`** (13 actions no profile may ever perform regardless of approval): issue_refund, approve_refund, release_escrow, change_ledger, modify_payment, change_bank_details, change_settlement_destination, change_payout_destination, change_permissions, change_security_settings, settle_unauthorized, purchase, credit_wallet. Persisted onto every agent config.
- Profile allowlists: `tools[]` per profile (enforced before any tool runs), `roles[]` served, `intents[]` for `routeWorkforceTask()` routing, `forbidden[]`.
- Policy engine: `evaluatePolicy()` gates execution; executive profiles are read/summarise only.
- Durable task ledger: idempotency (`findUnique({ where: { idempotency_key } })` on submit and claim), atomic claim via `updateMany` (duplicate delivery cannot execute twice), retry accounting (`attempt_count` / `max_attempts`), `AWAITING_APPROVAL` + `approveTask`/`rejectTask` with approver identity, timestamp and reason, error codes, cancellation, delegation lineage (`parent_task_id`), session join (`session_key`) for human-handoff enforcement.
- Audit redaction: `redactAuditPayload()` allowlist; `ai_workforce.*` action types.

## 4. Registry, memory, sessions, metrics (reuse: extend)

Prisma models (`backend/prisma/domains/11_platform_intelligence_commerce_os.prisma`, verified line numbers): `AiAgent` (~683; REGISTERED/ACTIVE/PAUSED/RETIRED + config JSON), `AiAgentTask` (~702), `AiAgentDepartment` (~833, routing intents), `AiAgentMemory` (~847; short/long-term + `memoryRecall()`), `AiAgentTool` (~863), `AiAgentSession` (~878; OPEN/HANDED_OFF/CLOSED, context, participants), `AiAgentPermission` (~911; `@@unique(agent_id, resource, action)`), `AiAgentMetric` (~924); plus `AgentSupervisionEvent` and `CustomerCareAnalytics` (per `AI_WORKFORCE_AUDIT.md` §1).

Lifecycle service: `backend/src/services/aiAgentOs.service.ts` (registry CRUD, `routeToAgent()`, memory recall, 200-agent customer-care registration via `registerCustomerCareWorkforce()`).

## 5. Async execution, marketplace, command surfaces

- **Async worker:** `backend/src/queue/aiWorkforce.worker.ts` — opt-in via `AI_WORKFORCE_ASYNC` (default `false`, `backend/src/config/env.ts` line ~56); concurrency 3; job carries only a task id; worker **never calls the language model** (inference confined to an on-demand summariser, so a provider outage cannot strand queued work); recovery via admin `POST /tasks/:id/run`.
- **Agent marketplace:** `backend/src/services/aiAgentMarketplace.service.ts` + routes/controllers — listings, installations; defects D11 (self-approval, tenant/permission forgery) fixed per `AI_WORKFORCE_AUDIT.md` §2.
- **Command surfaces:** admin AI-SOC at `frontend/src/app/dashboard/admin/ai-soc/` (live) and `frontend/src/app/dashboard/admin/ai-workforce/`; `backend/src/services/aiSOC.service.ts`; runtime health endpoint `/ai-agent/runtime/health` (D9 fixed); public `/ai-agents` page remains a `PlatformCapabilityPage` placeholder (flagged limitation, not silently rewritten).
- **Model registry:** `backend/src/services/aiModel.service.ts`, `backend/src/services/aiModelVersion.service.ts` (+ routes/controllers).
- **Knowledge/retrieval:** `docs/AI_KNOWLEDGE_SYSTEM.md` + `knowledgeSync` queue + `backend/src/queue/queueProducers.ts` (`knowledgeSyncQueueInstance`); grounded commerce assistant (`backend/src/services/commerceAssistant.service.ts`) over a `DataProvider` seam.

## 6. Existing AI services inventory (candidate agents already exist)

`backend/src/services/` AI-related services verified on this branch: `aiAgent.service.ts`, `aiAgentMarketplace.service.ts`, `aiAgentOs.service.ts`, `aiAgentRuntime.service.ts`, `aiWorkforce.service.ts`, `aiAuditLog.service.ts`, `aiCommunityAssistant.service.ts`, `aiInference.service.ts`, `aiLearningAssistant.service.ts`, `aiModel.service.ts`, `aiModelVersion.service.ts`, `aiPlatformAssistant.service.ts`, `aiRecommendation.service.ts`, `aiSOC.service.ts`, `aiTrainingDataset.service.ts`, `productAiAssist.service.ts`, `publicAiAgent.service.ts`, `customerCareWorkforce.service.ts`, plus supporting tests `backend/tests/aiAgentRuntime.test.ts`, `backend/tests/aiWorkforceOrchestration.test.ts`, `backend/tests/aiWorkforceWiring.test.ts`.

## 7. Reuse assessment and gap register

**Reuse (do not rebuild):** provider seam, tool registry, profile/permission model, task ledger, approval workflow, memory/session models, metrics, audit logging, admin surfaces, queues.

**Gaps the Agentic AI Ecosystem must close (feed into `08_IMPLEMENTATION_ROADMAP.md`):**

| Gap | Directive reference | Today's state |
|---|---|---|
| G-01 Cost governor | §20 / R09 | Only global `WMPC_AI_MAX_TOKENS` and per-task `cost_units`; no per-agent budgets, no global ceiling, no abnormal-consumption alerts, no auto-suspension → **Phase 1 landed the governor** (`backend/src/services/aiCostGovernor.service.ts`: per-agent budgets, global ceiling, supervision alerts, opt-in auto-suspension — inactive until a budget is configured); budget configuration + spend endpoint complete Phase 2 |
| G-02 Approval expiry & one-time use | abuse scenario 9 | `approval_status` has no TTL; an `APPROVED` task can be replayed — expiry must be added |
| G-03 Circuit breaker | R10 | Health probe + graceful degradation exist; no explicit open/half-open breaker or provider rate limits |
| G-04 Cost/telemetry pipeline | §17/§20 | `cost_units` is recorded but not aggregated per agent/tenant or surfaced as spend reporting |
| G-05 Delegation depth cap | R08 | Lineage (`parent_task_id`) recorded; an explicit max-delegation-depth enforcement point must be added |
| G-06 Roster reconciliation | final instruction | "Eleven agents" (master spec) vs 16+4 profiles in code — unresolved question Q-01 |
| G-07 Event-triggered agent tasks | Milestone 4 | Queues exist; authorized event→agent-task bindings do not |
| G-08 Memory governance | R11 | `AiAgentMemory` write path needs verification/provenance/retention controls |
