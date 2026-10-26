# WMPC Native AI Agent

## Status

The external-key AI Commerce Copilot has been replaced by the **WMPC AI Agent**. The runtime does not import an OpenAI, Anthropic, or other vendor SDK and has no `COPILOT_LLM_API_KEY` setting.

```text
WMPC user
  → authenticated /api/v1/ai-agent request
  → tenant-scoped session and memory
  → deterministic intent and safety planner
  → RBAC tool registry
  → RAG / WMPC data / workflows / specialized agents
  → WMPC-private local inference
  → audited result or explicit runtime-unavailable state
```

## Inference

The internal `AiInferenceProvider` interface lives in `backend/src/services/aiInference.service.ts`.

| Mode | Protocol | Default | External AI key |
|---|---|---|---|
| `LOCAL` | Ollama `/api/chat` | `http://localhost:11434`, `qwen2.5:7b-instruct` | None |

### Local startup

```bash
docker compose up -d ollama
docker compose exec ollama ollama pull qwen2.5:7b-instruct
```

When the backend itself runs in Compose, set `WMPC_AI_BASE_URL=http://ollama:11434`. When it runs on the host, the default `http://localhost:11434` is correct.

The backend starts even if inference is offline. `GET /api/v1/ai-agent/runtime/health` returns HTTP 503 with an explicit status; authorized deterministic planning and WMPC tool calls still run, and the turn reports that only language generation is degraded. Public internet inference URLs are rejected during environment validation: the runtime must resolve to localhost, Docker service DNS, `.internal` DNS, or an RFC1918 private address.

## Agent Runtime

`aiAgentRuntime.service.ts` contains:

- deterministic intent classification and task planning;
- an allowlisted action registry (models cannot name arbitrary code or SQL);
- per-tool role, risk and approval metadata;
- permission checks before every invocation;
- RAG against tenant-scoped knowledge-base articles;
- specialized-agent delegation through `AiAgent` / `AiAgentTask`;
- workflow triggering through the existing workflow runtime;
- task/result status (`COMPLETED`, `FAILED`, `AWAITING_APPROVAL`, `PENDING`);
- audit writes for successful and failed tool execution;
- bounded session history supplied to inference;
- explicit local-runtime error handling.

The model writes grounded responses; it does not grant authority or execute arbitrary function calls. Each inference request explicitly marks the latest user question and its matching authorized results; prior turns are context only. The deterministic planner and action registry remain the security boundary.

## Registered tools

| Tool | Purpose | Roles | Risk / approval |
|---|---|---|---|
| `catalog.search` | Search active listings | all authenticated roles | read |
| `orders.find` | Find caller-visible orders | all; customer/vendor ownership filters | read |
| `knowledge.search` | RAG over WMPC knowledge | all | read |
| `marketplace.summary` | Product/order/revenue summary | vendor/admin | read |
| `listing.create` | Create a **draft** listing | vendor/admin | write; approval required |
| `workflow.trigger` | Start an active workflow | admin | write; approval required |
| `agent.delegate` | Queue a task for an active specialist | all | tracked write |

The registry is available at `GET /api/v1/ai-agent/tools`; executor functions are never serialized.

## Security and tenant isolation

1. Every tool/session route requires a bearer JWT. The sole public concierge route is read-only and has no database or tool access.
2. The session role is derived from the authenticated identity, not accepted from request JSON.
3. Session history, messaging, and approval queries require both `session_id` and the authenticated `user_id`.
4. Tool RBAC is checked immediately before execution.
5. Customer order reads add `customer_id`; vendor order and analytics reads add `vendor_id`.
6. All database work runs through `withTenantContext`; PostgreSQL `SET LOCAL app.tenant_id` and existing FORCE RLS policies remain authoritative.
7. Tools expose selected fields instead of raw records.
8. Write tools wait for explicit approval. Approval replays the server-persisted plan, preventing client-side action substitution.
9. Each executed/failed action writes tenant-stamped `AuditLog` evidence.

## API

- `POST /api/v1/ai-agent/public/messages` — guest-safe, read-only, no tools/database; accepts up to 8 bounded prior user/assistant turns for follow-up context
- `GET /api/v1/ai-agent/runtime/health`
- `GET /api/v1/ai-agent/tools`
- `GET|POST /api/v1/ai-agent/sessions`
- `GET|POST /api/v1/ai-agent/sessions/:sessionId/messages`
- `POST /api/v1/ai-agent/sessions/:sessionId/messages/:messageId/approve`

The old `/api/v1/ai-copilot` routes are removed rather than aliased, so clients cannot accidentally continue using the retired architecture.
