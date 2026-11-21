# 12 — Gate A Review Pack (Architecture Approval Decision Memo)

**Purpose:** give the product owner and security reviewer everything needed to render the **Gate A decision** (§21: *"Architecture and integration design approved"*) — the final Phase 0 Definition-of-Done item (`11_PHASE0_ACCEPTANCE.md` §2 item 9). Nothing in this pack enables agent execution; all proposals remain default-off until their owning phase and gates.

## 1. What Gate A decides

| Decision | Options | Recommendation |
|---|---|---|
| D-A1 Architecture (`06_TECHNICAL_ARCHITECTURE.md`) | Approve / Approve with changes / Reject | Approve with changes: adopt §3 recommendations below |
| D-A2 Roster reconciliation (Q-01) | Option A / Option B / Option C | Option A (map onto existing 16+4 profiles) |
| D-A3 Cost-governor unit (Q-02) | `cost_units` int vs token metering | Hybrid (integer `cost_units` ledger + token counters at provider seam) |
| D-A4 Delegation depth / ceilings (Q-03) | depth 3? per-tenant ceiling? | Depth 3, per-tenant ceiling 20 concurrent agent tasks |
| D-A5 Approval TTL (Q-04) | 24h? two-person rule? | TTL 24h; two-person rule for high-risk tiers only |
| D-A6 Event-binding authorization (Q-05) | who binds events → agents | Admin-only registry, tenant-scoped, policy-reviewed |
| D-A7 Audit sink (Q-06) | DB append-only vs external | DB append-only first (Phase 5), external log later if needed |
| D-A8 Phase 1 scope | Build order approval | Approve the freeze-ticket list in §4 |

## 2. Demonstration: how orchestration, authorization, tenant isolation and execution work with WMPC's actual code

Milestone 1 requirements (§16) mapped to verified implementation — the demonstration the final instruction requires before any eleven-agent build-out:

| M1 requirement | Existing verified implementation | Gap |
|---|---|---|
| Central orchestration service operational | `backend/src/services/aiWorkforce.service.ts` — routing (`routeWorkforceTask`), policy (`evaluatePolicy`), ledger, claims; orchestrator is source of truth for queued execution (`backend/src/queue/aiWorkforce.worker.ts`) | none for foundation; extensions below |
| Agent registration and lifecycle management | `AiAgent` model (`REGISTERED/ACTIVE/PAUSED/RETIRED`, config JSON) + `aiAgentOs.service.ts` CRUD; admin status endpoint `PATCH /ai-workforce/agents/:agentType` (`backend/src/routes/aiWorkforce.routes.ts`) | default-disabled enforcement via feature flags for new profiles |
| Task records and execution states | `AiAgentTask` ledger: 6 statuses incl. `AWAITING_APPROVAL`/`CANCELLED`, idempotency/correlation/retry/approval columns (`02_DATABASE_DOMAIN_MAP.md` §3); admin routes `GET/POST /tasks`, `/tasks/:id/run|cancel` | none |
| Centralized execution controls | Layered check ①–⑥ (`06_TECHNICAL_ARCHITECTURE.md` §4): DB-read RBAC → profile allowlist → policy → approval → execution under `withTenantContext`; `AI_FORBIDDEN_ACTIONS` (13) | **P1-G1** cost governor, **P1-G2** emergency stop, **P1-G3** delegation depth cap, **P1-G4** approval TTL — Phase 1/2 extensions, all server-side |

Authorization demonstration: role is re-read from DB per request; profile `roles[]`/`tools[]`/`forbidden[]` enforced before any tool runs; 13 forbidden actions cannot be executed even with approval; approvals are attributable (`approved_by/at/note`).
Tenant isolation demonstration: every agent read/write runs inside `withTenantContext` (ALS → GUCs → `FORCE RLS`, `wmpc_runtime`), 648 `tenant_isolation` policies, two-tenant negative tests in `backend/scripts/tenant-rls-verify.sql`.
Execution infrastructure demonstration: durable ledger with unique `idempotency_key` + atomic `updateMany` claim; bounded `max_attempts`; BullMQ worker re-reads/re-plans/re-applies policy and never calls the LLM.

**Executable proof:** the four demonstrations above are backed by 131 passing tests on this branch (orchestration 53, tool runtime 18, admin wiring 19, governance 20, tenant-isolation contracts 21; 3 DB-gated tests deferred to the hosted PostgreSQL CI job) — full chain in `13_VERIFICATION_EVIDENCE.md`.

## 3. Q-01 — roster reconciliation (decision D-A2)

The master specification's "eleven agents" roster is not present in this repository; the registry holds 16 governed workforce profiles + 4 executive reporting profiles (`backend/src/services/aiWorkforce.service.ts`). **Option A (recommended):** map the eleven onto the existing governed profiles — no new runtimes; only genuinely missing capabilities become new profiles via freeze tickets. Mapping proposal by capability class:

| Directive capability class (from §18–§20 risk domains) | Best-fit existing profile(s) | New profile needed? |
|---|---|---|
| Marketplace commerce & customer guidance | `commerce-assistant` | No |
| Disputes / escalation / handoff | `resolution-pro`, `disputes-assistant`, `customer-success` | No |
| Revenue / receivables oversight | `revenue-guardian`, `collector` | No |
| Fraud & abuse detection | `fraud-sentinel`, `security-abuse-guardian` | No |
| Catalog & pricing analysis | `product-analyst` | No |
| Inventory & fulfilment ops | `inventory-ops`, `fulfillment-ops` | No |
| Vendor lifecycle & settlement visibility | `vendor-success`, `ledger-assistant` (read-only) | No |
| Marketing (consent-gated, draft-only) | `campaigner` | No |
| Incident communication | `incident-communication` | No |
| Pipeline / lead progression | `pipeline` | No |
| Executive briefs (reporting-only) | `executive-ceo/coo/cfo/cmo` | No |

**Option B:** product owner supplies the §1–15 master-spec roster; this pack then maps it line-by-line (preferred input if the eleven are named individually). **Option C:** register missing profiles as new governed profiles — requires freeze exceptions and is only justified where no existing profile covers the capability.

## 4. Phase 1 scope preview — freeze-ticket list (decision D-A8)

Implementation cannot begin until Gate A approves; each item below files a freeze exception per `docs/ops/feature-freeze-baseline.json` policy before its PR:

| Ticket | Surface delta | Phase |
|---|---|---|
| FF-A | cost governor: spend-ledger columns + config (migration; service module) | 1–2 |
| FF-B | approval expiry column + claim-path enforcement (migration) | 2 |
| FF-C | delegation depth/ceiling policy config (migration or config table) | 3 |
| FF-D | `POST /api/v1/ai-workforce/emergency-stop` (route; `productionOverrideRequired`) | 2 |
| FF-E | `GET /api/v1/ai-workforce/spend` (route) | 2 |
| FF-F | event→agent binding registry table + routes (migration; routes; Phase 4) | 4 |
| FF-G | memory provenance/retention columns (migration; Phase 5) | 5 |
| FF-H | Command Center page deltas (frontend pages; Phase 8) | 8 |

## 5. CI evidence blocker (recorded)

GitHub Actions is currently unable to start any job on this repository — all seven CI jobs on PR #197 (and the `main` push run 44941167638) failed at scheduling with: *"The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings."* No step executed; this is a repository-account billing condition, not a code or configuration failure. DoD item 7 therefore rests on the locally executed repository checks (all green: `docs:check`, `freeze:check`, capability matrix) until hosted CI is restored. Recorded as integration blocker in `10_WEEKLY_TRACKING.md` §3 item 9.

## 6. Sign-off block

| Role | Name/owner | Decision (per §1) | Date |
|---|---|---|---|
| Product owner | Product owner (via session instruction "Phase 1", 2026-11-21) | **Approved as recommended** — all recommendations D-A1…D-A8 adopted; recorded in `14_PHASE1_PLAN.md` §1 | 2026-11-21 |
| Engineering owner | Phase engineering | Executed per adopted decisions (`14_PHASE1_PLAN.md`) | 2026-11-21 |
| Security reviewer | — | ☐ Gate B security review scheduled (Phases 2 evidence required per §21) | — |

*Gate A is recorded against Milestone 0 and releases Phase 1 (`08_IMPLEMENTATION_ROADMAP.md`). Gate B requires the Phase 2 security evidence (permission enforcement, tenant isolation, threat mitigations verified) before any expansion beyond this foundation.*
