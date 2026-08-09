# WMPC — 200 AI Customer Care Agent Workforce & Visual Product Recommendation System (Session 27, v4.8 Step 181 specialization)

A coordinated, specialized AI customer-care workforce serving customers across the entire WMPC ecosystem — implemented as a **specialization on the existing AI Agent OS (Step 181)**, not a new agent framework. Reuses: AiAgent registry/memory/sessions/handoff (Step 181), Conversation/ChatMessage for human handoff, Search hybrid scoring + embeddings (Step 171), Recommendation Engine, ProductMedia (Step 129). **No duplicate agent/search/conversation/vector/profile systems.**

## Workforce & identity

- **200 agents** across 9 departments: Marketplace Support, Product Specialists, Order Support, Payment Support, Vendor Support, Affiliate Support, Event & Ticket Support, Travel & Service Support, Dispute & Escalation Support.
- `buildAgentIdentities` generates 200 **unique** profiles: display name, **avatar_seed** (deterministic → seeded hue avatar via `avatarHue`), gender presentation (feminine/masculine/neutral), personality (8 variants), communication style (8 variants), languages (en + ha/yo/ig rotations), expertise, templated greeting, model_config — stored in `AiAgentProfile` (agent_id unique).
- **Transparency:** every agent presented as "NAME — AI Customer Care Specialist"; `is_ai_labeled` always true; supervisor blocks false human claims ("I am a real human", "I personally packed your order", "I am physically located…").

## Intelligent routing (one continuous conversation)

`routeCustomerMessage` scores by **intent keywords → department**, then filters candidates by **language**, considers **region** and **priority**, and **load-balances** across qualified agents (lightest load wins). Handoff preserves `AiAgentSession` shared context — the customer never repeats themselves.

## Visual product discovery

1. Customer uploads an image inside the conversation.
2. `visualDiscoveryConversational` runs image embedding → **cosine similarity** over existing catalog embeddings (Step 171) + product media (Step 129).
3. Ranked results with match types: **lookalike / cheaper / premium / different_color** — showing price, vendor, location, rating, availability.
4. **Natural-language refinement** → structured filters via `parseNaturalFilters`: "under ₦50,000" → maxPrice, "find this in black" → color, "in Lagos" → location, "cheaper"/"premium" → direction, "4 stars" → minRating.
5. Narration is conversational, not a search page: *"I found three options that look very similar to your photo. The first is the closest visual match, the second is more affordable, the third has a similar style but a different color."*

## Memory & continuity

`conversationContinuity` summarizes topics + intent hints; `AiAgentMemory` (short/long, importance, expiry) + `memoryRecall` provide context; privacy/retention/deletion controls reuse Data Governance (Step 147) + Consent (Step 172).

## Human escalation

`buildEscalationCase` creates a complete support case: **reason** (HUMAN_REQUESTED / LOW_CONFIDENCE / FINANCIAL_DISPUTE / FRAUD_SUSPECTED / LEGAL_COMPLIANCE / SENSITIVE_ACTION / HIGH_DISSATISFACTION), conversation history, customer info, order/payment references, AI analysis, **recommended action** (e.g. fraud → Fraud Engine Step 10 case; financial dispute → Dispute team). Bridged to human support via the existing Conversation/ChatMessage system.

## Supervision layer

`supervisorMonitor` flags **QUALITY_VIOLATION** (banned terms), **HALLUCINATION** (false human claims), **REPEATED_FAILURE** (≥3), and misroutes — recorded as `AgentSupervisionEvent` (severity LOW→CRITICAL). The supervisor can reassign conversations but **never bypasses authorization controls**.

## Performance analytics

`CustomerCareAnalytics` per agent/period: conversations, **resolution rate, escalation rate, CSAT, avg response time, recommendation conversion, click-through, purchase conversion, refund resolution, accuracy** — `performanceMetrics` computes the aggregate + an overall score (resolution 40% + low-escalation 20% + CSAT 20% + accuracy 20%), identifying which agents perform best per customer need.

## API surface (`/customer-care`)

`POST /identities` (bulk 200-profile assignment) • `GET /agents` • `POST|GET /conversations` + `POST /conversations/:id/messages` + `PATCH /conversations/:id` • `POST|GET /escalations` + `:id/resolve` • `POST|GET /analytics` • `POST|GET /supervision` — all `authenticate`; admin writes ADMIN/SUPER_ADMIN.
