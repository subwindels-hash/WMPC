# WMPC Native AI Workforce — Repository-Fit Update

## Purpose
Adapt the supplied CloudHost247 AI Workforce brief to WINDELS Marketplace Community (WMPC). This is a plan for WMPC's existing commerce platform, not a request to import hosting-specific domain models or create a second AI stack.

**Repository posture:** WMPC's roadmap says no new major feature module before hosted certification (Phase B) closes. Prioritize audit, reuse, gap verification, tests, and staging evidence. This document does not claim missing capabilities are implemented or production-certified.

## Non-negotiable boundaries
- WMPC remains the system of record for identity, catalog, cart, checkout, orders, payment intents, wallets, ledger, escrow, refunds, gift cards, commissions, vendor settlement, fulfillment, notifications, and audit history.
- WINDELS AI OS may coordinate intelligence through the existing WMPC integration gateway. It must not gain direct database access or bypass WMPC authorization.
- AI is optional. Commerce, checkout, wallet, payments, fulfillment, support, and administration must work if AI is disabled or failing.
- Reuse existing customer-care/AI workforce, AI Commerce Assistant, queue, notifications, consent, RBAC, tenant context/RLS, secrets, and audit systems. Do not create duplicate chatbot, auth, queue, email, wallet, ledger, or order systems.
- This document does not authorize production migrations, provider calls, money movement, customer communication, destructive actions, or deployments.

## Existing systems to audit and extend
The README records customer-care/AI workforce tenant binding (Session 40), WINDELS AI OS integration gateway (Session 34), and AI Commerce Assistant/product discovery (Session 101). The capability matrix classifies AI services as STAGED, not production-certified. Verify actual routes, services, schemas, tests, tenant context, and frontend wiring before changing them.

| Existing WMPC system | Workforce reuse |
|---|---|
| AI Commerce Assistant and product discovery | Customer-facing guidance grounded in current catalog, stock, prices, policies, and order state |
| Customer-care workforce, support tickets, escalation cases | Support triage, summaries, routing, human handoff, SLA follow-up |
| WINDELS integration gateway | Narrow service-to-service orchestration with scoped capabilities and audited requests |
| Queue/workers and scheduler | Durable idempotent tasks, bounded retries, failure visibility |
| Catalog/search/recommendations | Product discovery and verified recommendations |
| Orders, checkout, payment intents, wallet, ledger, escrow | Read-only explanations and prepared actions; existing services remain authoritative |
| Refunds, disputes, chargebacks, fraud/AML | Risk signals and case preparation, not unauthorized decisions |
| Settlements, payouts, commissions, affiliate | Reconciliation and reporting from authoritative ledger records |
| Vendor onboarding, analytics, CRM/customer 360 | Onboarding assistance, vendor support, customer success |
| Logistics, shipments, delivery, fulfillment | Verified order status and exception escalation |
| Notifications and email/SMS/WhatsApp integrations | Reuse dispatch, consent, opt-outs, rate limits, and delivery receipts |
| Feature flags, platform settings, admin RBAC | Super Admin control over enablement and capabilities |
| Audit log, analytics, BI, operations command center | Traceable decisions, evidence, failures, and approvals |

## WMPC workforce roles
Extend the existing agent registry and permission models if present. Audit each role first and map aliases to one canonical agent.

### Marketplace and customer operations
- **Commerce Assistant / Resolution Pro:** product and order questions, support classification, ticket summaries, known troubleshooting, escalation and human transfer.
- **Pipeline:** vendor onboarding and B2B/RFQ lead qualification, follow-up drafts, abandoned checkout signals. Never invent availability, pricing, delivery promises, or consent.
- **Customer Success:** onboarding friction, repeated support issues, churn/renewal signals where supported, and recommended retention actions.
- **Campaigner:** campaign drafts, segmentation, promotion analysis and newsletter assistance; honor consent and unsubscribe.
- **Collector / Ledger:** invoice/payment explanations, approved reminders, reconciliation and escalation. Never transfer funds or issue unauthorized refunds.
- **Product Analyst:** catalog quality, real sales/search outcomes, product feedback and inventory-aware suggestions.

### Financial integrity and operations
- **Revenue Guardian / Ledger Analyst:** report from wallet, wallet-ledger, escrow, payment, refund, commission and settlement records.
- **Fraud Sentinel:** create risk signals and human-review cases from supported evidence. Do not label users fraudsters or automatically suspend them outside existing policy.
- **Disputes Assistant:** assemble evidence and route disputes through existing workflows; no autonomous final adjudication.
- **Fulfillment Ops:** monitor order fulfillment, delivery, digital delivery, Nigerian service fulfillment, and settlement readiness using existing services.
- **Vendor Success / Inventory Ops:** onboarding, catalog quality, SLA exceptions, stock anomalies. Never invent stock or make destructive changes without authorization.
- **Incident Communication:** draft marketplace outage/provider notices from verified incident state; never claim recovery without confirmation.
- **Security Guardian / Abuse Guardian:** correlate login, webhook, API, moderation and abuse signals; create review cases and escalate high-risk events.

### Executive decision support
AI CEO, COO, CTO, CFO, CISO, CMO, CRO, Chief Customer Officer and Chief Product Officer may be role profiles over one governed orchestration layer, not independent privileged agents. Every material claim must link to evidence, time window, confidence and any required human decision. Enable People Ops/Recruiter only if WMPC has an actual HR/recruitment system and defined access policy.

Do not import hosting-specific Domain Manager, Domain Broker, VPS/server infrastructure, deployment or backup agents as WMPC core roles. Cover marketplace infrastructure incidents only through real WMPC monitoring integrations.

## Orchestration and provider policy
Extend existing orchestration after code audit. It must resolve actor/tenant/role/consent; classify intent; select a registered agent; enforce server-side tool authorization; retrieve current records through existing services; classify actions as READ, RECOMMEND, PREPARE, EXECUTE or ESCALATE; persist task/evidence/failure state; and fail closed on missing configuration, invalid signatures, missing tenant context or unavailable authoritative data.

Use deterministic business logic for balances, prices, stock, payment status, settlements, order state and eligibility. A model may explain verified results but cannot override them. Optional local/self-hosted and external providers must sit behind the existing abstraction. Provider failure must not break non-AI commerce. Retries must be bounded and idempotent; uncertain payment outcomes go to reconciliation, not blind retry.

Normalized failures may include CONFIGURATION_REQUIRED, SERVICE_UNAVAILABLE, INTEGRATION_UNAVAILABLE, DATA_UNAVAILABLE, AI_PROVIDER_UNAVAILABLE and HUMAN_REVIEW_REQUIRED.

## WMPC-specific tool boundary
Use narrow existing-service-backed capabilities such as catalog search and verified price/stock; customer context and owned orders; payment status and wallet summary/ledger; vendor onboarding and settlement status; support ticket read/create/update/escalate; refund/dispute status and prepared review; gift-card status; commission summary; delivery status; consent lookup; approved notification preparation/dispatch; verified incident status; and prepared admin actions.

These are capability requirements, not a claim that each exact function already exists. Map each to an implementation or a tested gap before adding it. Every tool re-checks caller, tenant, ownership, permission, consent and idempotency at execution time. Never give a model raw database access, arbitrary SQL, shell/root access, payment credentials, provider secrets, passwords, unrestricted storage access, or cross-tenant customer records.

## Human handoff and approval
- Human-transfer requests preserve context, create/update the existing support/escalation record, route to the right team and notify through existing dispatch.
- After handoff succeeds, the human becomes primary. AI must not resume primary status until an authorized human explicitly returns the conversation.
- Refunds, wallet adjustments, payouts, settlement release, committed-order cancellation, suspension, moderation enforcement, gift-card issuance, data deletion and credential changes require existing authorization and normally explicit human approval.
- Marketing enrollment requires recorded consent. Never subscribe by inference.
- Keep wallet balance, wallet ledger, escrow, gift-card value, vendor earnings, commissions and settlements as distinct accounting concepts.

## Command center and audit
Extend existing admin surfaces rather than creating a parallel admin app. Role-gated views should show agent enablement/capabilities; task queue and failures; customer-care handoffs; support/SLA risks; catalog/recommendation outcomes; provider/payment/refund/dispute/settlement exceptions; vendor onboarding and fulfillment exceptions; security/fraud/abuse review; executive briefs with evidence; and provider/configuration health. Use actual persisted metrics only; show unavailable/not configured when sources are missing.

Reuse centralized audit logging and privacy/retention controls. Record actor/tenant, agent, task, action class, tool, authorization decision, evidence identifiers, outcome, timestamp and approval/rejection. Redact secrets and unnecessary sensitive data. Consequential decision traces show agent, task, recommendation, evidence, source freshness, confidence, authorization, approver and execution result.

## Delivery sequence and release gates

### Gate 0 — Audit, no schema changes
Inventory AI routes/services/models/agents/permissions/prompts/queues/workers/tools/customer care/command center/feature flags/tests. Map every requirement to an existing file/test, verified gap or out-of-scope. Verify tenant isolation/RLS and service-level ownership checks. Produce a gap matrix before coding.

### Gate 1 — Harden existing implementation
Fix confirmed defects in existing code. Add regression tests for authorization, tenant isolation, tool allowlists, provider failure, missing config, idempotency, human handoff, consent, audit redaction and false-state prevention. Avoid new tables/migrations unless a documented gap cannot be solved with existing schema and the migration is explicitly reviewed.

### Gate 2 — Hosted staging evidence
Use synthetic tenants/customers and sandbox credentials. Test one end-to-end flow: customer question → verified catalog/order data → tool authorization → answer or human handoff → audit record. Also test provider outage, missing tenant context, cross-tenant denial and queue retry. No destructive or financial production tests.

### Gate 3 — Expansion after roadmap permits
Add missing capabilities incrementally, reuse existing tables/services, update generated capability evidence and run tests, typecheck, lint, build and migration checks. Production certification requires hosted evidence and explicit sign-off in the existing release-status mechanism.

## Acceptance criteria
- One authoritative WMPC AI workforce; no duplicate business/financial systems.
- Commerce remains operational when AI is unavailable.
- Price, stock, payment, order, fulfillment and settlement claims use current WMPC records.
- Tenant isolation, RBAC, ownership, consent and tool authorization are enforced server-side.
- Human handoff stops AI-primary responses until human return.
- High-impact actions require existing authorization and approval.
- Provider outages and uncertain outcomes fail closed and are observable.
- Consequential actions are auditable and secrets are redacted.
- Tests, typecheck, lint, build, migration checks and staging evidence pass before completion is claimed.
- Generated capability matrix and production status remain authoritative.

## Status honesty
This document is a repository-fit plan, not proof that the full workforce is implemented. Current repo documentation marks AI services STAGED and WMPC NOT_PRODUCTION_CERTIFIED. Preserve those statuses until hosted proof and formal sign-off exist.
