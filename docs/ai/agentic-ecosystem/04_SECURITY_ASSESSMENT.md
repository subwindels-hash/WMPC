# 04 — Security Assessment and Gap Register (Phase 0 Task 4)

**Verified:** 2026-11-21 at commit `ab59bff`. Method: inspection of auth/RBAC/tenant middleware, RLS migration + verification script, audit-log services, feature-control system, and the remediation record in `AI_WORKFORCE_AUDIT.md`. This assessment covers the nine directive areas; each finding states evidence, then status.

## 1. Authentication and authorization

- **Mechanism:** JWT access + refresh tokens; `verifyAccessToken` + live `prisma.user` status check (`ACTIVE`); 2FA TOTP. Roles are **re-read from the database on each request** (`authIdentityContext`), never trusted from the JWT claim (`backend/src/middleware/auth.middleware.ts`, `backend/src/services/auth.service.ts`).
- **RBAC:** `requireRoles` / `requirePermission` in `backend/src/middleware/rbac.middleware.ts`; SUPER_ADMIN bypasses permission checks; forbidden access is audit-logged.
- **Status:** ✅ sound. Agent requirement: every agent tool invocation must additionally pass the profile allowlist and `evaluatePolicy()` — already implemented in `backend/src/services/aiWorkforce.service.ts` (defense in depth: RBAC + profile + policy + `AI_FORBIDDEN_ACTIONS`).

## 2. Tenant isolation and database RLS

- **Header authority:** `X-Tenant-ID` only; body `tenant_id` never trusted; backend resolves and validates `status === ACTIVE` (`backend/src/middleware/tenant.middleware.ts`).
- **Context propagation:** `tenantMiddleware → databaseContextMiddleware (AsyncLocalStorage)`; `withTenantContext()` wraps every transaction with `SET LOCAL ROLE "wmpc_runtime"` + GUCs `app.tenant_id`, `app.user_id`, `app.platform_role`, `app.tenant_role`, `app.service_identity` (`backend/src/config/database.ts`; `ARCHITECTURE.md` §3.2).
- **RLS:** `ENABLE` + `FORCE ROW LEVEL SECURITY` on covered tables; `tenant_isolation` policies `TO wmpc_runtime`; predicate binds rows to `app.tenant_id` with `app_is_super_admin()` bypass; helpers defined in `backend/prisma/migrations/20260811000000_tenant_rls_foundation/migration.sql`; census grew from 29 (2026-08-11) to **648 policies** (2026-10-17, `backend/scripts/tenant-rls-verify.sql` — includes two-tenant negative tests, cross-tenant insert block, super-admin bypass check).
- **Identity gap fixed:** defect D14 — `databaseContextMiddleware` mounted before `authenticate` left `app.user_id`/`app.platform_role` empty; remediated per `AI_WORKFORCE_AUDIT.md` §2/§3 (R3).
- **Status:** ✅ foundation sound; ⚠️ coverage of all 879 models' tables still incomplete — binding order tracked in `GAP_ANALYSIS.md` §3. **Agent requirement:** any new agent-scoped table must ship with its `tenant_isolation` policy in the same migration.

## 3. Permission enforcement on the AI path

- Tool registry declares roles/risk/tier/approval per tool (`backend/src/services/aiAgentRuntime.service.ts`); profile allowlist + forbidden actions enforced server-side (`backend/src/services/aiWorkforce.service.ts`).
- `AI_FORBIDDEN_ACTIONS` (13) block refunds, escrow release, ledger changes, payment modification, bank/settlement/payout destination changes, permission changes, security settings, unauthorized settlement, purchases, wallet credit — **regardless of approval**.
- **Status:** ✅. Residual risk: enforcement must be re-verified with adversarial tests for every newly registered tool (abuse scenarios 1–4, `09_RISK_REGISTER.md` §3).

## 4. Sensitive information handling

- Audit payload redaction via `redactAuditPayload()` allowlist; task `input`/`output` persisted as JSON with redaction on audit (`AI_WORKFORCE_AUDIT.md` R9).
- Consent/privacy: `consentValid()`, `upsertConsent`, `createPrivacyRequest` (`backend/src/services/consentPrivacy.service.ts`); defect D12 (campaign sending ignored `ConsentRecord`) remediated — Campaigner profile restricted to draft tools, no send tool registered.
- **Status:** ✅ baseline; agent memory writes need the same redaction discipline (gap G-08).

## 5. Audit logging

- Central audit service `backend/src/services/aiAuditLog.service.ts`; AI decision audit records actor/tenant, agent, task, action class, tool, authorization decision, outcome, approval.
- Defect D10 (world-readable, mutable, shadowed routes) remediated: reads and writes now authenticated and admin-gated; `DELETE /api/v1/audit-logs/{id}` removed (freeze exception ticket FF-2026-11-05 in `docs/ops/feature-freeze-baseline.json`: "Audit entries must not be deleted").
- **Status:** ✅ direction correct; ⚠️ tamper-evidence (R19) is currently *policy* (no delete route) rather than cryptographic/append-only storage — hardening candidate for Phase 5.

## 6. Financial authorization boundaries

- Authoritative financial services: Payment Intent Engine, Vendor Settlement (12-gate eligibility), escrow/wallet ledgers, refund state machine (`requestRefund`/`approveRefund`/`rejectRefund` in `backend/src/services/refund.service.ts`), fraud scoring (`backend/src/services/fraud.service.ts`).
- No financial tool is registered on the AI path; `AI_FORBIDDEN_ACTIONS` blocks them even under approval; mutating AI tools are approval-gated with attributable approvals (`approval_status`, `approved_by`, `approved_at`, `approval_note`).
- Durable financial events (`financial_domain_events`, `event_key`-deduped, deliveries audit) dispatch post-commit only.
- **Status:** ✅ boundary holds today. **Agent requirement:** financial operations remain approval-gated + forbidden-action-blocked through all phases; approvals must gain expiry (gap G-02).

## 7. Administrative security controls

- Platform feature registry with lifecycle states (`ENABLED/DISABLED/SUSPENDED/SCHEDULED/MAINTENANCE/BETA/COMING_SOON`), dependency chain, append-only trail, `productionOverrideRequired` guard (`FEATURE_CONTROL_SYSTEM.md`) — the mechanism for default-disabled agent rollout (§20 / R20).
- Admin surfaces: `/dashboard/admin/ai-soc`, `/dashboard/admin/ai-workforce` (real endpoints only; D8 remediated).
- **Status:** ✅. Emergency shutdown (R16) can be composed from feature-control suspension + agent status `PAUSED/RETIRED`, but a single verified kill-switch API should be an explicit Phase 2 deliverable.

## 8. Gap register (security)

| ID | Gap | Directive ref | Required action | Target phase |
|---|---|---|---|---|
| S-01 | Per-agent AI spend limits, ceilings, alerts, auto-suspension absent | §20/R09 | Server-side cost governor module | Phase 2 |
| S-02 | Approval TTL / single-use not enforced | §19 scenario 9 | Expiry column + enforcement in claim path | Phase 2 |
| S-03 | Explicit delegation depth cap | R08 | Depth counter on `parent_task_id` chain, enforced in `evaluatePolicy()` | Phase 3 |
| S-04 | Tamper-evident audit storage | R19 | Append-only/hash-chained audit sink | Phase 5 |
| S-05 | Circuit breaker for AI provider | R10 | Breaker state around `AiInferenceProvider.health()`/`generate()` | Phase 2 |
| S-06 | Per-agent rate limits | §20 | Server-side limiter keyed by agent + task | Phase 3 |
| S-07 | Adversarial abuse-scenario test suite not yet automated | §19 | 10 automated scenarios (`09_RISK_REGISTER.md` §3) | Phases 2–6 |
| S-08 | RLS coverage incomplete across all tables | R02 | Continue binding order per `GAP_ANALYSIS.md` §3 | ongoing |

## 9. Conclusion

WMPC's security foundation (DB-read RBAC, ALS+GUC+RLS tenant isolation, forbidden-action lists, attributable approvals, audited hardening history) is strong enough to host controlled agent execution. The gap register above defines the exact controls that must land in Phases 2–5 before any autonomy expansion (Gate B evidence).
