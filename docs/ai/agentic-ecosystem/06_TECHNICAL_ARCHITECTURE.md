# 06 — Agentic AI Technical Architecture (Phase 0 Task 6)

**Status:** Proposal for Gate A approval. Principle: **one orchestration layer, extended** — every component below reuses a verified WMPC seam (evidence: `03_AI_INFRASTRUCTURE_REUSE.md`) and names the gap it closes. No duplicate platform is proposed.

## 1. System overview

```
Human principals (CUSTOMER/VENDOR/ADMIN/SUPER_ADMIN)
        │  authenticated request (JWT, X-Tenant-ID)
        ▼
Express middleware chain ── tenantMiddleware → databaseContextMiddleware (ALS)
        │
        ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ CENTRAL ORCHESTRATION ENGINE (extend aiWorkforce.service.ts)            │
│  routeWorkforceTask → evaluatePolicy → task ledger (AiAgentTask)        │
│  idempotency_key · correlation_id · attempt_count · approval_status     │
│  delegation lineage (parent_task_id) · depth cap [S-03 new]             │
│  cost governor [G-01 new] · approval TTL [G-02 new]                     │
└───────┬─────────────────────────────────────────────────────┬───────────┘
        │ inline or queue (AI_WORKFORCE_ASYNC)                │
        ▼                                                     ▼
┌──────────────────────┐                           ┌──────────────────────┐
│ TASK EXECUTION ENGINE │  tool allowlist + roles  │ EVENT BINDING LAYER  │
│ aiAgentRuntime.tools  │  + risk/tier + approval  │ [Phase 4 new]        │
│ atomic claim (BullMQ) │                          │ financial_domain_    │
└──────────┬───────────┘                           │ events → agent tasks │
           │                                       └──────────────────────┘
           ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ AUTHORITATIVE WMPC SERVICES (the only writers of business tables)       │
│ orders · payments · settlements · wallets · inventory · campaigns …     │
│ every call inside withTenantContext → GUCs → RLS (wmpc_runtime)         │
└─────────────────────────────────────────────────────────────────────────┘
        ▲                                     ▲
        │                                     │
┌───────┴────────────┐             ┌──────────┴───────────┐
│ AI PROVIDER ABSTRACTION          │ PERSISTENT MEMORY    │
│ aiInference.service │             │ AiAgentMemory        │
│ LOCAL (Ollama) only │             │ verified writes,     │
│ + breaker [S-05]    │             │ provenance [G-08]    │
└────────────────────┘             └──────────────────────┘
        │
        ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ MONITORING & AUDIT: AiAgentMetric · AgentSupervisionEvent · aiAuditLog  │
│ admin: /dashboard/admin/ai-soc · /dashboard/admin/ai-workforce          │
└─────────────────────────────────────────────────────────────────────────┘
```

## 2. Central orchestration engine

- **Reuse:** `backend/src/services/aiWorkforce.service.ts` — routing (`routeWorkforceTask`), policy (`evaluatePolicy`), ledger writes, atomic claims. It is already the source of truth for queued execution (`backend/src/queue/aiWorkforce.worker.ts` header: "The orchestrator stays the source of truth").
- **Extend (new modules, freeze-ticketed):**
  - **Cost governor** [G-01]: server-side module invoked before every inference call and task start; enforces per-agent budget, per-task token limit, global ceiling, abnormal-consumption alerts, automatic suspension (agent → `PAUSED` + supervision event). Enforcement is server-side, never prompt-borne (§20).
  - **Delegation depth cap** [S-03]: `evaluatePolicy()` walks `parent_task_id` chain; depth > limit ⇒ reject `agent.delegate`.
  - **Approval TTL / single-use** [G-02]: expiry timestamp on approval; claim path rejects expired approvals (`APPROVAL_EXPIRED`).
  - **Emergency shutdown** [R16]: one verified endpoint that sets every agent `PAUSED`, drains/pauses the `aiWorkforce` queue and records a supervision event — composed from existing feature-control + registry states, not a new runtime.

## 3. Agent registry and lifecycle

- **Reuse:** `AiAgent` model (status `REGISTERED/ACTIVE/PAUSED/RETIRED`, config JSON) + `AiAgentOsService` CRUD + departments/intent routing; governed profiles in `WORKFORCE_PROFILES`.
- **Lifecycle (directive Milestone 1):** `REGISTERED → ACTIVE → PAUSED → RETIRED` transitions are admin-gated; **all newly registered agents default `REGISTERED` and execution-disabled** (§20) via feature-control flags (`productionOverrideRequired` on production overrides). Lifecycle changes emit `AgentSupervisionEvent` records.
- **Roster reconciliation (Q-01):** the master specification's eleven agents map onto the existing 16+4 governed profiles; Phase 1 Gate A review must confirm the mapping (or register genuinely new profiles) before Milestone 6.

## 4. Agent permission model

- **Reuse:** `AiAgentPermission` (`@@unique(agent_id, resource, action)`), profile `tools[]` allowlists, `roles[]` served, `risk`/`permissionTier` on every tool, `AI_FORBIDDEN_ACTIONS` (13 irreversible financial/security actions blocked regardless of approval).
- **Layered check (all server-side, in order):** ① authenticate + DB-read role → ② RBAC (`requireRoles`/`requirePermission`) → ③ profile tool allowlist → ④ policy evaluation (tier, risk, forbidden, depth, budget, rate) → ⑤ approval gate → ⑥ tool `execute()` under `withTenantContext`.
- **Least privilege (R06):** agent identities are profile-bound, never inherited from the caller; a caller with more permissions cannot lend them to an agent (verified pattern: profile `roles` bound independently in `PROFILE_ROLES`).

## 5. Task execution engine

- **Reuse:** `planAgentRequest` (deterministic planner; LLM-independent), `executePlan`, task ledger `AiAgentTask` (statuses `PENDING | AWAITING_APPROVAL | RUNNING | COMPLETED | FAILED | CANCELLED`), BullMQ async path with atomic `updateMany` claim, `attempt_count`/`max_attempts` bounded retries, `error_code`/`error_message`, cancellation.
- **Scheduling & monitoring:** queue-driven execution with existing jobs harness; SLA fields (`started_at`, `completed_at`) already persisted; execution monitoring via task indexes `@@index([status, created_at])`.
- **Safe recovery (R14):** retries are bounded and failure-explicit; uncertain outcomes escalate to human (handoff via `session_key` / `assertAiReplyAllowed` pattern).

## 6. Inter-agent communication

- **Model:** orchestrated delegation only — an agent task may produce child tasks (`parent_task_id`) routed to another governed profile through the same policy engine. No peer-to-peer messaging channel is introduced (the directive's R08 requires loop protection; a hub-and-spoke delegation graph with a depth cap and per-tenant task ceilings is verifiable; free-form agent chatter is not).
- **Shared context:** child tasks inherit a redacted, purpose-scoped context object (`redactAuditPayload` discipline); cross-tenant context transfer is structurally impossible under RLS.

## 7. Persistent memory

- **Reuse:** `AiAgentMemory` (short/long-term) + `memoryRecall()`.
- **Extend [G-08 / R11]:** memory writes carry provenance (task `correlation_id`), pass the same redaction allowlist as audit payloads, are tenant-scoped under RLS, and gain retention/deletion controls (privacy request integration via `consentPrivacy.service.ts`). Agent-specific memory permissions: write scope bound to the profile; no cross-profile memory reads unless explicitly allowed.

## 8. Approval workflows

- **Reuse:** durable, attributable approvals (`approval_status = PENDING | APPROVED | REJECTED`, `approved_by`, `approved_at`, `approval_note`), admin listing of pending approvals (D2 remediation).
- **Extend:** TTL + single-use [G-02]; approval audit chain includes approver identity and the plan hash; emergency revoke = `REJECTED` with note. Financial and sensitive operations remain approval-gated **and** forbidden-action-blocked (defense in depth; `AI_FORBIDDEN_ACTIONS` cannot be overridden by any approval).

## 9. AI provider abstraction

- **Reuse:** `AiInferenceProvider` seam (LOCAL/Ollama today; the seam admits future providers without agent changes), private-URL constraint, timeouts, `WMPC_AI_MAX_TOKENS`, `AiRuntimeUnavailableError` degradation.
- **Extend:** circuit breaker with open/half-open/closed states [S-05]; per-provider rate limits and spend metering feeding the cost governor; provider health surfaced on the admin SOC (D9 already fixed at `/ai-agent/runtime/health`).

## 10. Monitoring and audit infrastructure

- **Reuse:** `AiAgentMetric`, `AgentSupervisionEvent`, `aiAuditLog` (admin-gated, delete route removed per FF-2026-11-05), AI-SOC admin pages, runtime health endpoint, evidence logging to `operations/evidence/`.
- **Extend:** cost/spend aggregation per agent/tenant (feeds Milestone 8 Command Center and §17 weekly reports); approval queue dashboards; abuse-scenario verification suite wired into CI (§19 §3 scenarios).
- **Tamper-evidence (R19):** Phase 5 introduces an append-only/hash-chained sink for high-risk action records [S-04].

## 11. What this architecture deliberately does NOT do

1. No second orchestration platform, no new agent runtime process — the orchestrator, ledger, policy engine and worker are the existing ones, extended.
2. No direct agent writes to business tables — authoritative services remain the only writers.
3. No autonomous financial execution — forbidden actions stay forbidden; approval-gated mutations stay approval-gated with human attribution.
4. No peer-to-peer agent channels without depth/ceiling controls.
5. No activation by default — everything ships disabled behind feature-control flags and requires Gate B–G evidence to enable (§21).

## 12. Open questions for Gate A review

| # | Question | Blocked deliverable |
|---|---|---|
| Q-01 | Mapping of the master specification's eleven agents to the existing 16+4 governed profiles | Milestone 6 roster |
| Q-02 | Cost-governor accounting unit: keep `cost_units` integer semantics or add token-level metering at the provider seam | Phase 2 cost governor schema |
| Q-03 | Delegation depth limit default (proposal: 3) and per-tenant concurrent task ceilings | Phase 3 policy engine |
| Q-04 | Approval TTL default (proposal: 24h) and whether high-risk approvals require two-person rule | Phase 2 approval workflow |
| Q-05 | Event→agent binding authorization model (who may bind which event to which agent) | Phase 4 |
| Q-06 | Audit sink technology for tamper evidence (DB append-only vs external log) | Phase 5 |
