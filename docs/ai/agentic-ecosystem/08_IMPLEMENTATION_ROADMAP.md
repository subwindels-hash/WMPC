# 08 — Implementation Roadmap (Phase 0 Task 8)

**Basis:** directive §16 timeline, validated against the Phase 0 audit (`01`–`05`). Durations are effort estimates for the governed delivery process of this repository (freeze tickets, gate evidence, review cycles included). Owner column names the accountable engineering owner role.

## 1. Dependency-aware phases

| Phase | Milestone | Duration | Depends on | Key deliverables | Gate exit |
|---|---|---|---|---|---|
| 0 | M0 Architecture approval | 1–2 wks | — | This documentation package; risk register; Gate A review | A |
| 1 | M1 Orchestration foundation | 2–3 wks | Gate A | Freeze tickets + governance approvals for new modules; cost-governor & shutdown design finalized (Q-02/Q-03/Q-04); orchestration extension skeleton behind flags, default off | A→B prep |
| 2 | M2 Security & governance | 2–3 wks | Phase 1 | Cost governor [G-01], approval TTL [G-02], circuit breaker [S-05], emergency shutdown [R16], per-agent rate limits; abuse-scenario tests 1–4, 8, 9 automated | B |
| 3 | M3 Execution infrastructure | 2–3 wks | Gate B | Delegation depth cap [S-03], per-agent concurrency caps, execution timeouts, objective/decomposition refinements to planner, retry/escalation policy | C |
| 4 | M4 Event-driven automation | 2–3 wks | Gate C | Event→agent binding registry with explicit authorization (Q-05); DLQ semantics unified [G-09]; duplicate protection tests | C+D |
| 5 | M5 Persistent memory & audit | 2–3 wks | Gate C | Memory provenance/retention/deletion [G-08]; tamper-evident audit sink [S-04]; RLS coverage continuation | B+D |
| 6 | M6 Specialized agents (roster per Q-01) | 3–5 wks | Gates B,C,D | Incremental agent enablement, each verified against actual WMPC services with permission/boundary tests | D |
| 7 | M7 Multi-agent collaboration | 2–3 wks | Gate D | Delegation with depth/ceiling enforcement, shared redacted context, collaborative execution reporting | D |
| 8 | M8 AI Operations Command Center | 3–4 wks | Gate D | Command-center consolidation on existing `ai-soc`/`ai-workforce` admin pages: agent mgmt, task monitoring, approvals, live ops, usage & cost reporting (freeze-ticketed pages) | C+D |
| 9 | M9 Controlled autonomy | 3–5 wks | Gate E | Low-risk operation enablement (feature flags, staged), verification against authoritative records, measurable optimization workflows | E+F |
| 10 | M10 Release verification | 2–4 wks | Gate F | Security testing, integration testing, hosted staging verification, operational readiness, independent security review | F→G |

**Indicative total: 23–38 weeks** (directive §16), consistent with the per-phase estimates above.

**Execution status (2026-11-21):** Phase 0 complete — Gate A approved (`12_GATE_A_REVIEW_PACK.md` §6, decisions adopted in `14_PHASE1_PLAN.md` §1). Phase 1 executed: cost-governor foundation landed behind default-inactive configuration (freeze exception FF-2026-11-21); emergency-stop and spend reporting designs frozen for Phase 2. No agent execution enabled at any point.

## 2. Database migration requirements (all additive)

1. Phase 2: cost-governor tables/columns (agent budget, spend ledger) + approval expiry column — each tenant-scoped table ships with its `tenant_isolation` policy in the same migration.
2. Phase 3: delegation/execution limit columns (or policy config table).
3. Phase 4: event→agent binding registry table (tenant-scoped, RLS).
4. Phase 5: memory provenance/retention columns; audit sink (append-only table or external store decision Q-06).
5. No destructive migrations; baseline regeneration via `db:migrate:baseline`; freeze exceptions filed per metric delta.

## 3. API contracts (new surface, freeze-ticketed)

- `POST /api/v1/ai-workforce/tasks` (exists) — extend payload: `budget_cap`, `delegation_depth_max` (server-validated, never client-trusted).
- `POST /api/v1/ai-workforce/approvals/:id/approve|reject` (exists) — add TTL enforcement + revoke.
- `GET /api/v1/ai-workforce/spend` (new) — per-agent/tenant spend, ceilings, alerts (Command Center + §17 reports).
- `POST /api/v1/ai-workforce/emergency-stop` (new, ADMIN/SUPER_ADMIN, `productionOverrideRequired`) — verified global suspension [R16].
- Event bindings: `GET/POST/DELETE /api/v1/ai-workforce/event-bindings` (new, admin-gated, explicit authorization per Q-05).
- OpenAPI regeneration is mandatory (`openapi:check` in release gate) for every route delta.

## 4. Service integration points

| Agent capability | Authoritative service | Rule |
|---|---|---|
| Catalog/order reads | `search.service.ts`, order services | read-only tools, `withTenantContext` |
| Disputes/refunds context | `dispute.service.ts`, `refund.service.ts` | read + escalate only; execution stays human |
| Revenue/fraud monitoring | `revenueGuardian.service.ts`, `fraud.service.ts` | reporting profiles; no mutations |
| Vendor settlement visibility | settlement services | read-only; payout changes forbidden |
| Campaigns | `campaign.service.ts` | draft-only for Campaigner profile (consent-enforced) |
| Workflow triggers | `workflow.service.ts` (used by `aiAgentRuntime.service.ts`) | approval-gated `workflow.trigger` |

## 5. Testing requirements

- Every phase: full backend suite + frontend suite green (last recorded: 2601 backend / 255 frontend tests passing; current tree holds 524 backend test files), release gate 14/14, `freeze:check`, `docs:check`, `capability:check`.
- New per phase: abuse-scenario automation (§19 §3), policy-engine unit tests, RLS negative tests for new tables, provider-outage drills, cost-governor limit tests, approval-TTL tests.
- Staging: hosted verification via `operations/staging/` + `browser-staging-smoke.yml` for Gate E.

## 6. Security acceptance criteria (Gate B minimum)

1. Layered permission check ①–⑥ enforced and test-proven for every registered tool.
2. All `AI_FORBIDDEN_ACTIONS` blocked under every path including replayed approvals.
3. Tenant-isolation adversarial tests (scenario 1) green for every agent-enabled domain.
4. Idempotency proven under duplicate delivery (scenario 7).
5. Cost governor suspends an over-budget agent automatically (scenario 8).
6. Approval expiry enforced (scenario 9).
7. Emergency stop verifiably halts all agent execution (R16).
8. Audit records complete, admin-gated, and tamper-evident (or explicitly scheduled to Gate F).

## 7. Deployment requirements

- Feature-control flags default-off in production; overrides require `productionOverrideRequired` approval flow.
- Staging first (`infra/helm`, `operations/staging/`), observability dashboards live before any autonomy (Milestone 8).
- Rollback: flag-flip to disable + queue drain procedure documented; migration rollback per §19 R17 (backups, tested procedures).

## 8. Effort summary

23–38 weeks across 11 phases, with Gate A achievable in the current PR cycle. The largest concentration of risk (and therefore review effort) is Phases 2–3 (security & execution controls) and Phase 9 (autonomy) — matching the directive's recommendation to withhold the eleven-agent build-out until orchestration, authorization, tenant isolation and execution infrastructure are demonstrated against the actual codebase, which this roadmap does.
