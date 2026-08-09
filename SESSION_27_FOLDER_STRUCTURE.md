# Session 27 — 200 AI Customer Care Agent Workforce & Visual Product Recommendation System — Folder/File Structure

**Global Rule Compliance:** structure shown before code. Extends the AI Agent OS (Step 181) + reuses Search/Recommendation/ProductMedia/Chat — no duplicate stacks.

## 1. Backend — Prisma schema (additive, 600 → 605 models)

| Model | Purpose |
|---|---|
| `AiAgentProfile` | agent_id unique — display_name, avatar_seed unique, gender_presentation, personality, communication_style, languages, expertise, greeting, model_config JSON, is_ai_labeled |
| `CustomerCareConversation` | session_key unique, customer, current_agent_id, department, status OPEN/HANDED_OFF/ESCALATED/CLOSED, language, region, priority, satisfaction, context_summary, messages JSON transcript |
| `EscalationCase` | reason (7 types), conversation_history JSON, customer_info, references, ai_analysis, recommended_action, status OPEN/ASSIGNED/RESOLVED |
| `CustomerCareAnalytics` | agent+period unique — 10 performance metrics |
| `AgentSupervisionEvent` | MISROUTE/QUALITY_VIOLATION/HALLUCINATION/REPEATED_FAILURE/REASSIGNED/IMPROVEMENT + severity |

Schema valid via WASM parser ✅ (stub-engine), client generated.

## 2. Backend — service + controller + routes

| File | Action | Key functions |
|---|---|---|
| `backend/src/services/customerCareWorkforce.service.ts` | NEW | Pure: `CARE_DEPARTMENTS` (9), `PERSONALITIES`/`STYLES`/`GENDERS`/`GREETINGS`, `buildAgentIdentities` (200 unique/diverse profiles), `avatarHue` (seeded deterministic), `routeCustomerMessage` (intent + language + region + priority + load), `parseNaturalFilters` (NL → structured filters), `visualDiscoveryConversational` (cosine similarity + match types + narration), `buildEscalationCase`, `supervisorMonitor` (hallucination/policy/repeated failure), `loadBalancing`, `performanceMetrics`, `conversationContinuity`. Prisma wrappers for all 5 models. |
| `backend/src/controllers/customerCareWorkforce.controller.ts` + `routes/customerCareWorkforce.routes.ts` + mount | NEW | `/customer-care` — 13 routes (identities, agents, conversations+messages, escalations, analytics, supervision) |

## 3. Frontend

| File | Action | Why |
|---|---|---|
| `frontend/src/components/customerCare/CustomerCareWorkforce.tsx` + `app/customer-care/page.tsx` | NEW | Workforce roster (9 departments), conversation simulator (start → send → routed replies), image upload → visual discovery with ranked lookalike/cheaper/premium/different-color cards, natural refinement chips, escalation panel, supervision + escalation + conversation lists, transparency labels |

## 4. Tests + Docs

| File | Action | Why |
|---|---|---|
| `backend/tests/session27Expanded.test.ts` | NEW | 12 pure tests: 200 unique/diverse profiles + deterministic avatars, intent routing to departments (order/visual/payment/vendor), language preference + load balancing, overflow, NL filter parsing (price/color/location/cheaper/premium/rating), visual discovery ranking + match types + narration, escalation payloads + recommended actions, supervisor hallucination/policy/repeated-failure detection, conversation continuity, performance metrics aggregation |
| `CUSTOMER_CARE_WORKFORCE.md` | NEW | Workforce spec: identity, routing, visual discovery, memory, escalation, supervision, analytics, API |
| `SESSION_27_FOLDER_STRUCTURE.md` | NEW | This file |
| `SESSION_TRACKER.md` / `ARCH_DECISION_LOG.md` / `TEST_REPORT.md` | EDIT | Session 27 entries |

## Verification (final)

- `cd backend && npm run build` — tsc ✅
- `cd backend && npm test` — **609 passing (55 files)**, +12 new
- `cd frontend && npm run build` — Next build ✅ (**151 static pages** incl. `/customer-care`)
- `npm run typecheck` + `npm run lint` (root) ✅
