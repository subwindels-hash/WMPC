# WMPC AI Agent — Validation Report

**Implementation date:** 2026-08-19

## 1. Removed or replaced

Removed:

- external-key `aiCopilotProvider.service.ts`;
- prompt-forwarding `aiCopilot.service.ts`;
- Copilot controller and `/api/v1/ai-copilot` router;
- Copilot startup wiring and `COPILOT_LLM_*` environment schema;
- Copilot frontend page/component and external-provider tests.

Replaced with `aiInference.service.ts`, `aiAgentRuntime.service.ts`, `aiAgent.service.ts`, an `/api/v1/ai-agent` API, and the native WMPC AI Agent UI. Existing `ai_copilot_sessions/messages` tables are temporarily reused as zero-downtime physical storage; this implementation detail is not an API or runtime dependency on the old architecture.

## 2. Runtime/model

Default and only supported inference transport: WMPC-private Ollama with `qwen2.5:7b-instruct`. The Agent has no external-provider or OpenAI-compatible transport.

## 3. Operation without an external key

There is no external AI API-key environment variable or Authorization header in `LOCAL` mode. Compose provisions Ollama. Planner, authorization, retrieval, tools, approvals, delegation, and auditing run within WMPC. If Ollama is offline, health returns 503 and each turn explicitly marks `runtime.available=false`; tool results are preserved instead of silently discarded.

## 4. Tools/actions

`catalog.search`, `orders.find`, `knowledge.search`, `marketplace.summary`, `listing.create`, `workflow.trigger`, and `agent.delegate`. See `WMPC_NATIVE_AI_AGENT.md` for roles and risk classes.

## 5. Permissions and isolation

JWT authentication, server-derived roles, per-tool role allowlists, ownership predicates, tenant-aware transactions, PostgreSQL FORCE RLS, selected-field retrieval, server-persisted approval plans, and tenant-stamped audit records are all enforced. A user cannot read or approve another user's session.

## 6. Agents/workflows

`agent.delegate` selects an active specialist by type and creates a tenant-scoped `AiAgentTask` with `PENDING` status. `workflow.trigger` delegates to the existing workflow engine and is admin-only plus human-approval gated. Results and failures are returned in the turn and persisted with the message.

## 7. Validation evidence

The dedicated `aiAgentRuntime.test.ts` verifies:

- keyless local inference request shape;
- local-only transport enforcement;
- explicit outage reporting;
- intent → plan → tool selection;
- mandatory approval on writes;
- executor-function non-disclosure;
- tool-level role denial;
- end-to-end planner → tool-result → inference-outage recovery.

Executed validation:

| Check | Result |
|---|---|
| Dedicated Agent/runtime/SEO tests | **11 passed** |
| Full backend regression suite | **190 files / 2,310 tests passed; 0 failed; 47 DB-gated files skipped by the existing test configuration** |
| Backend TypeScript | **passed** |
| Frontend TypeScript | **passed** |
| New backend/frontend ESLint targets | **passed** |
| OpenAPI generation | **passed — 1,252 paths / 1,630 operations** |
| SDK generation | **passed — 1,630 operations × 5 languages** |
| Website production build | **passed — 285 generated routes** |
| HTTP route traversal | **190 static pages visited; 190 returned HTTP 200** |
| GraphQL, docs portal, architecture diagrams | **passed** |

The end-to-end Agent test exercises intent planning → authorized tool result → local inference → grounded response, plus a separate local-runtime outage recovery path. Native provider tests verify that LOCAL mode sends no Authorization header or external provider key.
