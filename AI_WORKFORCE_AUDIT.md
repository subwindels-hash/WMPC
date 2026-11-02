# WMPC Native AI Workforce — Phase 1 Audit & Gap Report

**Date:** 2026-10-17
**Scope:** Developer Implementation Brief — Native AI Workforce and Orchestration Update
**Method:** Read-only review of routes, controllers, services, Prisma models, migrations, queues/jobs, RBAC/tenant machinery, tests, and the existing admin UI. Every "exists" claim below was verified against source, not against naming or documentation.

---

## 1. What already exists (verified)

| Capability | Real implementation | Verified at |
|---|---|---|
| Agent registry + lifecycle | `AiAgent` (status `REGISTERED/ACTIVE/PAUSED/RETIRED`, `config Json`), `AiAgentOsService` CRUD | `schema.prisma:11461`, `aiAgentOs.service.ts` |
| Agent departments + intent routing | `AiAgentDepartment.routing_intents[]`, `routeToAgent()` | `aiAgentOs.service.ts:99` |
| Agent memory (short/long) | `AiAgentMemory` + `memoryRecall()` | `aiAgentOs.service.ts:121` |
| Agent tools + permissions | `AiAgentTool`, `AiAgentPermission` (`@@unique(agent_id, resource, action)`) | `schema.prisma:11620`, `11668` |
| Sessions + handoff | `AiAgentSession` (`OPEN/HANDED_OFF/CLOSED`, `context Json`, `participants[]`) | `schema.prisma:11635` |
| Metrics + supervision | `AiAgentMetric`, `AgentSupervisionEvent`, `CustomerCareAnalytics` | `schema.prisma:11681`, `13803` |
| Tool execution runtime | `WMPC_AGENT_TOOLS` (7 tools), `planAgentRequest()` deterministic planner, `executePlan()`, role authorization | `aiAgentRuntime.service.ts` |
| Approval (in-turn only) | `executePlan(plan, actor, approved: boolean)`; `aiAgent.service.approveAction` replays a plan stored in a chat message | `aiAgentRuntime.service.ts:138`, `aiAgent.service.ts:57` |
| Provider outage resilience | `runAgentTurn` catches `AI_RUNTIME_UNAVAILABLE` and returns tool results with `runtime.available=false` | `aiAgentRuntime.service.ts:163` |
| Revenue policy guard | `AI_MAY`, `AI_MUST_NOT`, `permissionGuard()`, `nextContactTiming()` | `revenueGuardian.service.ts:35-120` |
| Fraud scoring | `scoreFromSignals`, `evaluateAndAlert`, alert lifecycle, scans | `fraud.service.ts` |
| Disputes | State machine `DISPUTE_TRANSITIONS`, `openDispute`, `resolveDispute` | `dispute.service.ts` |
| Refunds | `requestRefund`, `resolveRefundSource`, `approveRefund`, `rejectRefund` | `refund.service.ts` |
| Consent | `consentValid()`, `upsertConsent`, `createPrivacyRequest` | `consentPrivacy.service.ts` |
| Tenant isolation | `withTenantContext` ALS + GUCs + `SET LOCAL ROLE wmpc_runtime`; 648 `tenant_isolation` policies | `config/database.ts`, `tenant-rls-verify.sql:222` |
| RBAC | `authenticate` re-reads role from DB (`authIdentityContext`) | `auth.middleware.ts`, `auth.service.ts` |
| Queues / retries | BullMQ `QUEUES`, financial-events worker (3 exponential attempts, DEAD + admin replay) | `queue/`, `financialEvents.worker.ts` |
| Customer care workforce | `registerCustomerCareWorkforce()` (200 named agents, 9 departments) | `aiAgentOs.service.ts:280` |
| Commerce Assistant | Deterministic intent classifier + grounded replies over a `DataProvider` seam | `commerceAssistant.service.ts` |
| Admin AI page | `/dashboard/admin/ai-soc` (live) | `frontend/src/app/dashboard/admin/ai-soc/page.tsx` |

**Conclusion:** the underlying domains are real. The workforce does **not** need a second platform.

---

## 2. Verified defects

### D1 — Orchestration has no durable task ledger (critical)
`AiAgentTask` has only `id, agent_id, input, output, status, cost_units, created_at, completed_at, tenant_id`. There is **no** correlation ID, idempotency key, attempt counter, error, approval state, actor, or session link.

Consequences:
- A crash between submit and completion leaves an orphaned `PENDING` row that nothing can retry or cancel.
- No way to answer "who asked, under what tenant scope, and what happened".
- `executePlan` audits tool + raw `args` only; there is no parent task to join against.

### D2 — Approvals do not survive a restart and are not attributable (critical)
`approveAction` reads a plan back out of a chat message and executes with `approved = true`. Nothing records *which* admin approved *which* plan, when, or for which task — the only trace is JSON inside `ai_copilot_messages.tools_used`. A second admin cannot list pending approvals, and an approval cannot be revoked.

### D3 — No idempotency for AI-originated sensitive operations (critical)
There is no unique key anywhere on the AI path. `listing.create` and `workflow.trigger` are approval-gated but a retried/duplicated HTTP call produces a second task and a second side effect. The platform's existing idempotency patterns (`windelsIdempotency` middleware, `content_applause.last_client_ref`) are per-domain and were never applied here.

### D4 — Human handoff does not stop AI replies (critical)
`commerceAssistant.service.escalateSession()` sets `CommerceAssistantSession.status = 'ESCALATED'`, but `sendMessage()` refuses only `CLOSED`. **After a customer asks for a human, the assistant keeps answering in the same conversation.** This directly violates the brief's handoff requirement.

### D5 — `agent_type` values in `AiAgent` are unconstrained strings; no profile policy
`AGENT_TYPES` is a UI constant. Nothing binds an agent row to the tools it may call, so a task routed to any `AiAgent` row inherits the *caller's* full role toolset. The 16 named workforce agents in the brief exist as domain services (disputes, fraud, refunds, revenue, vendors, inventory, campaigns, fulfilment, incident comms, security) but **none is a governed profile** with an allowlist and a forbidden-action set.

### D6 — `AiAgentTask` status vocabulary is documentation-only
The column is `String`; only `PENDING|RUNNING|COMPLETED|FAILED` are handled anywhere. There is no `AWAITING_APPROVAL`, `CANCELLED`, or retry state.

### D7 — No unified routing across domains
`routeToAgent()` routes only across `AiAgentDepartment.routing_intents`. `planAgentRequest()` routes only across tool families. Nothing maps "the customer wants their refund reviewed" to *Disputes Assistant* with a policy block on executing the refund.

### D8 — Admin surface does not exist
The admin sidebar has an `AI-SOC` entry but no workforce/orchestration view. `/ai-agents` (public) is a `PlatformCapabilityPage` placeholder, and `AiAgentOsConsole` ships a hardcoded department fallback plus a simulated 16-dimension embedding demo. **No nonfunctional control may be added to admin**, so the new surface is built against real endpoints only.

### D9 — Provider health is not surfaced administratively
`runtimeHealth()` exists but is reachable only through `/ai-agent/runtime/health`. Operators cannot tell whether the workforce is running on the model or on the deterministic fallback.

### D10 — AI audit logs were world-readable and mutable by any logged-in user (critical)
`GET /ai-audit-logs`, `/:id`, `/by-date` and `/high-risk` were registered before `authenticate`, and all reads executed under a hard-coded `SUPER_ADMIN` platform context — any unauthenticated caller could enumerate every tenant's AI decisions, actor identity and risk scores. `POST` and `DELETE` needed only a token, so any user could create or erase evidence. `/by-date` and `/high-risk` were also registered *after* `/:id` and were therefore shadowed by the numeric id parser (unreachable).

### D11 — Agent marketplace allowed self-approval and tenant/permission forgery (critical)
`POST /agent-marketplace/listings/:id/approve` had no role check: any authenticated customer could approve a listing (including their own). `POST /installations` accepted `tenantId` **and** `grantedPermissions` from the request body, so a caller could install an agent into another tenant and grant it permissions the listing never declared.

### D12 — Campaign sending ignored consent records (high)
`campaign.service.sendCampaign` consulted `NotificationPreference*` rows but never `ConsentRecord`. A withdrawn `marketing` consent did not stop a send, and an email with no preference row defaulted to allowed. The brief requires marketing to respect consent *and* preferences.

### D13 — Revenue Guardian was open to every authenticated user and leaked cross-tenant dashboards (high)
The whole `/revenue-guardian` router required only a token — customers could list cases, promises and leakage, and register workforce profiles. `dashboardSnapshot`/`listExecutiveSummaries` read through the module-level Prisma client with an optional `tenantId` query parameter, so any caller could request another tenant's receivables; under FORCE RLS the same code returned nothing for platform admins.

### D14 — Request identity never reached the RLS GUCs (high)
`databaseContextMiddleware` is mounted globally **before** per-route `authenticate`, so `req.user` did not exist when the ALS context was built: `app.user_id` and `app.platform_role` were empty on every HTTP request, `app_is_super_admin()` was always false, and platform-level rows were invisible to platform administrators.

---

## 3. Requirement → existing → gap → change → test

| # | Requirement | Existing | Gap | Change | Test |
|---|---|---|---|---|---|
| R1 | Marketplace unaffected by AI | `runAgentTurn` fallback | Orchestrator had no independent execution path | `runTask` executes tools with **no provider call**; prose is a separate best-effort step | `aiWorkforceOrchestration.test.ts` — "executes with provider unavailable" |
| R2 | Correct authorized agent/service | `routeToAgent`, `authorizeTool` | No cross-domain router, no profile allowlist | `WORKFORCE_PROFILES` + `routeWorkforceTask()` + `evaluatePolicy()` | routing/policy unit tests |
| R3 | No cross-tenant/vendor/customer access | ALS + RLS + ownership checks in tools | Task queries were unscoped | every read/write in the orchestrator runs inside `withTenantContext`; actor identity persisted; customer tasks forced to their own id | DB-gated isolation test |
| R4 | Idempotent sensitive ops | per-domain middleware | none on AI path | `idempotency_key` (unique, SHA-256 of tenant+actor+key) + `AiAgentTool` replay | unit + DB-gated duplicate test |
| R5 | Approval before high-impact | boolean in-turn approval | not durable/attributable | `AWAITING_APPROVAL` state + `approveTask/rejectTask` with approver, timestamp, reason | lifecycle tests |
| R6 | Handoff blocks AI replies | `AiAgentSession.HANDED_OFF` | not enforced | `assertAiReplyAllowed()` + escalation status check in commerce assistant | unit + integration |
| R7 | Consent-gated marketing | `consentValid` | not wired to workforce | Campaigner profile restricted to draft tools; no send tool registered | policy test |
| R8 | Actionable errors + recovery | `FAILED` status only | no error code, no retry | `error_code`/`error_message`, `attempt_count`/`max_attempts`, retry endpoint | retry test |
| R9 | Auditable + redacted | `auditLog` | raw args logged | `redactAuditPayload()` allowlist + `ai_workforce.*` action types | redaction test |
| R10 | Admin controls hit real backend | `/dashboard/admin/*` | no workforce page | `GET/POST /ai-workforce/*` + new admin page | route reachability + build |
| R11 | No autonomous financial action | `AI_MUST_NOT` | not bound to profiles | no financial tool is registered; `forbidden` persisted on every profile | policy test |
| R12 | Existing tests still pass | 261 suites | — | full suite run after change | CI evidence |

---

## 4. Schema changes (justified)

Exactly **one** additive migration, `20261017000000_ai_workforce_orchestration`, extending the existing `ai_agent_tasks` table. No new tables, no data rewrite, no destructive change.

| Column | Why it cannot live in `input`/`output` JSON |
|---|---|
| `idempotency_key` (unique) | Uniqueness must be enforced by the database; a JSON field cannot back a unique index |
| `correlation_id` (unique) | Must be queryable/joinable and stable across retries |
| `approval_status`, `approved_by`, `approved_at` | Approval is a security decision; it must be a first-class, filterable, attributable column |
| `attempt_count`, `max_attempts` | Retry is enforced with an atomic `updateMany` guard; JSON counters race |
| `error_code`, `error_message` | Failure triage and the admin error surface |
| `started_at`, `cancelled_at` | SLA/latency measurement and cancellation audit |
| `session_key` | Join to `AiAgentSession` for handoff enforcement |
| `parent_task_id` | Delegation lineage (`agent.delegate`) |

`ai_agent_tasks` is already tenant-scoped and already carries a `tenant_isolation` RLS policy, so the 648-policy census in `tenant-rls-verify.sql` is unchanged.

---

## 5. Explicitly out of scope (and why)

- **Hosting/infrastructure agents** — excluded by the brief; `AGENT_TYPES` contains `infrastructure`/`cybersecurity` as marketplace catalog values, but no orchestration profile is created for them.
- **HR / recruitment agents** — no real HR workflow exists in the repo, so none are registered.
- **Autonomous payments, refunds, payouts, ledger writes, settlement changes** — no such tool is registered; the only registered mutating tools remain `listing.create` (draft) and `workflow.trigger`, both approval-gated.
- **Replacing `/ai-agents` public page** — the placeholder is cosmetic and public; the brief requires the *admin* surface to be real. Flagged as a remaining limitation rather than silently rewritten.

---

## 6. Test evidence

86 new tests (53 orchestration + 19 wiring + 14 governance regressions), full backend
suite **214 files / 2601 tests passing, 0 failing**, frontend **255 passing**, and the
repository release gate at **14/14 criteria**. Staging verification is scripted but has
not been executed — see `docs/archive/AI_WORKFORCE_STAGING_REPORT.md`. Exact commands and results are
recorded in `docs/archive/AI_WORKFORCE_CHANGES.md` §5, §6b and §6c.
