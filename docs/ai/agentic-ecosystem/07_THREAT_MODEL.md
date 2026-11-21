# 07 — Initial Security Threat Model and Mitigations (Phase 0 Task 7)

**Scope:** the Agentic AI Ecosystem executing inside WMPC. **Method:** threat categories mandated by directive §18 Task 7, mapped to (a) existing verified controls, (b) required mitigations, (c) detection method. Cross-references: risks in `09_RISK_REGISTER.md`, gaps in `04_SECURITY_ASSESSMENT.md` §8.

**Trust boundaries:** ① caller → API; ② agent → tool runtime; ③ tool → authoritative services; ④ orchestrator → AI provider; ⑤ agent → memory; ⑥ events → agent tasks; ⑦ admin → control plane. Tenant boundary is enforced at the data layer (RLS via `wmpc_runtime` GUCs) and must never be bypassed in application code.

## 1. Threat register

| # | Threat | Boundary | Existing controls (verified) | Required mitigation | Detection |
|---|---|---|---|---|---|
| T1 | Unauthorized agent tool execution | ②③ | Roles+risk+`approvalRequired` on every tool (`aiAgentRuntime.service.ts`); profile allowlist + `evaluatePolicy()` (`aiWorkforce.service.ts`) | Keep layered check ①–⑥; adversarial tests per new tool | Policy-rejection audit records; scenario tests (§3) |
| T2 | Prompt injection (malicious content steering an agent) | ②④ | Deterministic planner — LLM prose is separate from execution; no LLM in worker path | Treat all external content as untrusted data; tool args validated server-side (`INVALID_TOOL_ARGUMENTS` pattern); content-derived strings never become tool selection or args beyond typed fields | Injection canaries in product descriptions; task-arg linting in CI tests |
| T3 | Cross-tenant data exposure | ③ | ALS+GUC+`FORCE RLS`; 648 policies; negative tests in `backend/scripts/tenant-rls-verify.sql`; D13/D14 fixed | All agent reads/writes inside `withTenantContext`; ban module-level prisma in agent paths (lint rule) | Two-tenant adversarial integration tests per agent (scenario 1) |
| T4 | Privilege escalation via agent identity | ②③ | Profile roles independent of caller (`PROFILE_ROLES`); forbidden actions; no tool inherits caller toolset (D5 remediation direction) | Least-privilege profile registry; deny `change_permissions` class (`AI_FORBIDDEN_ACTIONS` includes it) | Escalation probes: agent attempts tool outside allowlist |
| T5 | Financial manipulation | ③ | 13 `AI_FORBIDDEN_ACTIONS`; no financial tools registered; attributable approvals; escrow/wallet/settlement services authoritative | Human approval + authoritative financial service validation; two-person rule candidate for high-value (Q-04) | Ledger reconciliation diffs; approval-vs-execution audits (scenarios 2,3,7) |
| T6 | Duplicate operations | ②③ | `idempotency_key` unique; atomic `updateMany` claim; `event_key` dedup; `windelsIdempotency` middleware | Apply idempotency middleware to every new agent-triggering endpoint | Duplicate-submit tests; correlation_id replay checks (scenario 7) |
| T7 | Approval bypass or replay | ①② | Durable attributable approvals; marketplace self-approval fixed (D11); audit-log DELETE removed (FF-2026-11-05) | Approval TTL + single-use [G-02]; plan-hash binding; expired ⇒ `APPROVAL_EXPIRED` | Approval age report; expired-reuse test (scenario 9) |
| T8 | Agent memory poisoning | ⑤ | Memory tenant-scoped (`AiAgentMemory` + RLS) | Provenance-tagged writes (correlation_id), redaction allowlist, retention/deletion controls [G-08]; no cross-profile reads | Memory provenance audits; poisoned-injection regression test |
| T9 | Uncontrolled retries | ②③⑥ | `max_attempts` (3) + atomic claim; exponential backoff on events; `DEAD` + admin replay | Keep bounded; escalation for uncertain outcomes; no auto-retry of financial tasks | Retry-rate dashboards; attempt-limit breach alerts |
| T10 | Resource exhaustion (agent loops, runaway delegation) | ② | Worker concurrency 3; queue namespaces | Delegation depth cap [S-03]; per-agent concurrency caps; execution timeouts; per-tenant task ceilings (Q-03) | Depth/loop detection alarms; scenario 6 test |
| T11 | Compromised/misbehaving AI provider | ④ | Local-only provider; private-URL constraint; timeouts; graceful degradation (`AI_RUNTIME_UNAVAILABLE`) | Circuit breaker [S-05]; output validation against authoritative records (R07); provider health dashboards | `health()` probes; anomaly alerts on output/validation failures |
| T12 | Sensitive data leakage through prompts/outputs | ②④⑤ | Redaction allowlist on audit payloads | Data minimization in task input; redact before provider call; restrict PII fields in tool results | Redaction unit tests; output scanning for known PII patterns |
| T13 | Audit tampering | ⑦ | Append-only policy; delete route removed; admin-gated reads | Hash-chained/immutable sink for high-risk records [S-04] | Chain verification job; gap alerts |
| T14 | Premature activation | ⑦ | Feature-control `productionOverrideRequired`; agents default REGISTERED/disabled; `AI_WORKFORCE_ASYNC=false` default | Release gates B–G; enablement requires recorded approval | Feature-state audit; gate evidence reports |

## 2. Residual-risk statement

With T1–T14 mitigations in place, residual risk concentrates in: (a) LLM-generated content quality (mitigated by verification against authoritative records, R07); (b) social engineering of approvers (mitigated by two-person rule for high-value operations, pending Q-04); (c) provider-side behavior within the trusted private runtime (mitigated by output validation and breaker). None of these block Phase 1–2 delivery; all are Gate B/G review items.

## 3. Verification approach

Every mitigation above must land with (1) a unit/integration test in `backend/tests/`, (2) a scenario test from `09_RISK_REGISTER.md` §3 where applicable, and (3) an audit-observable artifact (supervision event or audit record). Gate B cannot pass on documentation alone — test evidence is required.
