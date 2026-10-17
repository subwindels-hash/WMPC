# WMPC Native AI Workforce — Implementation Record

**Date:** 2026-10-17
**Branch:** `arena/ac7a41fa-wmpc`
**Companion documents:** `AI_WORKFORCE_AUDIT.md` (Phase 1 findings, requirement→gap→change→test table)

---

## 1. What was built

A **governed orchestration layer** over machinery that already existed. No second agent framework, no second task table, no second admin system.

```
admin UI  /dashboard/admin/ai-workforce
   │
   ▼
/ai-workforce (13 endpoints, ADMIN + SUPER_ADMIN)
   │
   ▼
aiWorkforce.service.ts
   ├── WORKFORCE_PROFILES    16 named agents + 4 executive reporting profiles
   ├── routeWorkforceTask()  deterministic routing (no model in the path)
   ├── evaluatePolicy()      role scope → profile allowlist → tool RBAC → approval
   ├── AiAgentTask           durable ledger: correlation, idempotency, approval, attempts
   ├── runToolStep()         the ONLY execution primitive (shared with aiAgentRuntime)
   └── redactAuditPayload()  allowlist redaction before audit writes
   │
   ▼
existing services: commerceAssistant · dispute · refund · revenueGuardian ·
fraud · consentPrivacy · workflow · notification · search · product · order
```

### The four defects that are now closed

| Defect | Before | After |
|---|---|---|
| **D1** no durable orchestration record | `AiAgentTask` had 8 columns and no correlation/attempt/approval state | 14 new columns, unique correlation + idempotency, retry counters, error surface |
| **D2** approvals not attributable | a boolean argument replayed from a chat message | `AWAITING_APPROVAL` state, `approved_by/at/note`, reject path, audit row per decision |
| **D3** no idempotency | duplicate HTTP calls created duplicate tasks | SHA-256 key `(tenant, actor, client key)` with a **database unique index**; concurrent losers read the winner |
| **D4** AI kept replying after a human handoff | `sendMessage` only refused `CLOSED`; `ESCALATED` still answered | `ESCALATED` and `AiAgentSession.HANDED_OFF` both refuse with `409 HUMAN_HANDOFF_ACTIVE`, checked before any message row is written |

---

## 2. Requirement coverage

| # | Brief requirement | Where it is enforced | Evidence |
|---|---|---|---|
| 1 | Marketplace unaffected by AI outage | `runTask` never calls `getAiInferenceProvider`; inference is confined to `summarizeTask`, after the task is durable | `aiWorkforceWiring.test.ts` "does not call the model from the task execution path" |
| 2 | Correct authorised agent | `routeWorkforceTask` + `PROFILE_ROLES` + `evaluatePolicy` | 6 routing tests, 7 policy tests |
| 3 | No cross-tenant / vendor / customer access | every operation inside `withTenantContext`; tool-level ownership filters; profile role scope | 13 scoped wrappers (census updated 1032→1045) |
| 4 | Duplicate requests cannot duplicate sensitive ops | `idempotency_key` unique index + P2002 winner-read | hash tests + migration assertion |
| 5 | High-impact actions need configured approval | `approvalRequired` tools → `AWAITING_APPROVAL`; `runTask` refuses without `APPROVED` | policy + state-machine tests |
| 6 | Human handoff blocks conflicting AI replies | `handoffBlocksReply` shared rule; commerce assistant checks `ESCALATED` + linked session | wiring test asserts guard runs before message creation |
| 7 | Marketing respects consent | Campaigner has **no send tool**; only `campaign.consent_status` (reads `ConsentRecord`) | registry test "registers the campaign profile without any send capability" |
| 8 | Failed tasks give actionable errors and recover | `error_code`/`error_message`, `attempt_count`/`max_attempts`, `POST /tasks/:id/run` retries | `resolveRunOutcome` tests |
| 9 | Audit useful and redacted | `ai_workforce.*` actions, allowlist redaction, no message/args/customer data | 3 redaction tests |
| 10 | Admin controls hit real backend | 13 mounted endpoints; page calls all of them; no local switches | `aiWorkforceWiring.test.ts` endpoint table |
| 11 | No autonomous financial action | no financial writer exists in the tool registry at all | registry test asserts 7 forbidden action names absent |
| 12 | Existing tests + regressions pass | see §5 | full suite + 14/14 release gate |

### Executive roles
`executive-ceo/coo/cfo/cmo` are **reporting-only profiles**: `reportingOnly: true`, every tool is `risk: READ`, and `evaluatePolicy` blocks any non-read step. They appear in the roster as profiles, not as new agents.

### Explicitly not built
- No hosting/infrastructure agents (excluded by the brief).
- No HR/recruitment agents (no real HR workflow exists in the repo).
- No AI payment, refund, payout, escrow or ledger capability — not restricted by policy but **absent from the registry**.

---

## 3. Schema change (one additive migration)

`20261017000000_ai_workforce_orchestration` — `ALTER TABLE ai_agent_tasks ADD COLUMN IF NOT EXISTS …`

| Column | Why a JSON field was not enough |
|---|---|
| `correlation_id` (unique) | must be joinable and stable across retries; `@unique` |
| `idempotency_key` (unique) | duplicate suppression has to be enforced by the database, and JSON cannot back a unique index |
| `approval_status`, `approved_by`, `approved_at`, `approval_note` | a security decision must be attributable and filterable |
| `attempt_count`, `max_attempts` | incremented through an atomic `updateMany` claim; JSON counters race |
| `error_code`, `error_message` | drive the admin failure surface |
| `started_at`, `cancelled_at` | latency + cancellation audit |
| `session_key`, `parent_task_id` | handoff join and delegation lineage |

- No new tables → the tenant-RLS policy census is unchanged.
- `ai_agent_tasks` was already tenant-scoped with a `tenant_isolation` policy.
- Baseline regenerated: `720 models · 80 enums · 7054 columns`; `db:migrate:baseline:check` passes byte-identical.
- `status` remains a `String`; `AWAITING_APPROVAL` and `CANCELLED` are additive values, not an enum migration.

---

## 4. Changed files

### New (7)
| File | Purpose |
|---|---|
| `backend/src/services/aiWorkforce.service.ts` | orchestration: profiles, routing, policy, lifecycle, redaction, handoff, read models |
| `backend/src/controllers/aiWorkforce.controller.ts` | 13 handlers, Zod-validated |
| `backend/src/routes/aiWorkforce.routes.ts` | admin-scoped surface |
| `backend/tests/aiWorkforceOrchestration.test.ts` | 39 deterministic tests |
| `backend/tests/aiWorkforceWiring.test.ts` | 18 wiring/contract tests |
| `backend/src/queue/aiWorkforce.worker.ts` | opt-in BullMQ worker for queued execution |
| `backend/scripts/ai-workforce-staging-check.mjs` | runnable staging verification harness |
| `frontend/src/app/dashboard/admin/ai-workforce/page.tsx` | admin console: tasks, approvals, handoff, audit, metrics, agent pause/retire and per-tool enablement |
| `AI_WORKFORCE_AUDIT.md`, `AI_WORKFORCE_CHANGES.md` | audit + this record |

### Modified (core)
| File | Change |
|---|---|
| `backend/prisma/schema.prisma` | `AiAgentTask` orchestration columns |
| `backend/prisma/migrations/000000000000_baseline/migration.sql` | regenerated |
| `backend/src/routes/index.ts` | mounts `/ai-workforce` |
| `backend/src/queue/queue.ts` | `aiWorkforce` queue, getter, worker registration, shutdown |
| `backend/src/config/env.ts` | `AI_WORKFORCE_ASYNC` flag (default `false`) |
| `backend/src/middleware/rateLimit.middleware.ts` | `aiWorkforceLimiter` (30 writes/min, per tenant+user) |
| `backend/src/controllers/aiWorkforce.controller.ts` | agent status/tool handlers |
| `backend/src/services/aiAgentRuntime.service.ts` | 7 read-only domain tools + extracted `runToolStep` primitive (no behaviour change to `executePlan`) |
| `backend/src/services/commerceAssistant.service.ts` | **D4 fix** — refused replies after escalation/handoff |
| `frontend/src/components/layout/Sidebar.tsx` | admin nav entry |
| `scripts/generate-capability-matrix.mjs` | new `ai-workforce` capability row |

### Modified (generated artifacts, all regenerated by their own scripts)
`docs/windels-platform.openapi.yaml` · `docs/windels-platform.graphql` · `docs/portal/*` · `frontend/src/lib/docs-catalog.json` · `docs/CAPABILITY_MATRIX.md` · `docs/diagrams/*` · `sdk/*` (5 languages) · `docs/ops/production-status.json`

### Modified (test contracts)
| File | Reason |
|---|---|
| `tenantIsolationBatchAuditLog.test.ts` | audit census 39 → 40 (new tenant-stamped writer, explicitly documented in the test) |
| `tenantIsolationTenantContextAdoption.test.ts` | adoption census 1032 → 1045 spans / 232 → 233 files |
| `visualBuilderRenderer.test.ts` | **pre-existing red test on `main`**: it still asserted `/checkout?product=` after the 2026-10-16 Buy-now change moved the widget to `/products/${id}?buy=1`; assertion updated to the documented seam |

---

## 5. Verification evidence (commands actually run)

| Check | Command | Result |
|---|---|---|
| Backend typecheck | `npm run typecheck` | ✅ clean (3328 MiB budget) |
| Frontend typecheck | `npx tsc --noEmit` | ✅ clean |
| Backend suite | `npx vitest run --maxWorkers=2` | ✅ **214 files / 2601 tests passed**, 0 failed, 48 DB-gated files skipped |
| New AI tests | `npx vitest run tests/aiWorkforce* tests/aiGovernanceRepairs.test.ts` | ✅ **86 passed** (53 orchestration + 19 wiring + 14 governance) |
| Frontend suite | `npx vitest run` | ✅ 21 files / 255 passed |
| Lint | gate criterion #03 | ✅ 0 errors (backend + frontend) |
| Baseline drift | `npm run db:migrate:baseline:check` | ✅ byte-identical |
| Frontend build | `npm run build` | ✅ 330 static pages, shared JS 102 kB (budget 250) |
| Release gate | `node scripts/release-gate.mjs` | ✅ **14/14 criteria** |
| Inventory | `verify-inventory.mjs --strict` | ✅ 11/11 values confirmed against real run output |

Test evidence files used for the measured pins: `/tmp/vitest-full3.log`, `/tmp/frontend-vitest.log`, `/tmp/frontend-build.log` (transient sandbox files, regenerable).

---

## 6. Limitations and open items

1. **No staging environment was available.** Phase 5 (staging with synthetic data) and Phase 6 hosted certification were **not executed**. Nothing in this change claims staging or production certification, and `certifiedCapabilities` remains empty. The release gate above is the repository's local gate — it is not a hosted sign-off.
2. **No live database or Redis in this sandbox.** 48 DB-gated suites were skipped, so the orchestration lifecycle was verified by pure-logic tests plus migration assertions. The queue path is wiring-tested, not executed. A staging run with `WMPC_RUN_DB_TESTS=1` and `AI_WORKFORCE_ASYNC=true` is the next evidence step — see `AI_WORKFORCE_STAGING_REPORT.md`.
3. **`/ai-agents` and `/ai-agent` public pages** remain `PlatformCapabilityPage` descriptions — they do not call the workforce API, and they make no claim to. The unreferenced `AiAgentOsConsole` component was **deleted**: it shipped a hardcoded department fallback, hardcoded health metrics and a fabricated 16-dimension embedding demo, i.e. exactly the simulated results the brief forbids. It was mounted nowhere, so nothing regressed; the real operator surface remains `/dashboard/admin/ai-workforce`. Git history retains the old file if the demo is ever wanted as a non-production sandbox.
4. **Timeout semantics.** A timed-out tool step marks the task `FAILED/TIMEOUT`; because the underlying query may still complete, the error text tells the operator to verify before retrying a write. All non-approved steps are reads.
5. **Approval is admin-only** (`ADMIN`/`SUPER_ADMIN`, role re-read from the database). Vendor-scoped approval routing would be a policy decision for the product owner, not something to invent here.
6. **Campaign sending** remains outside the workforce, but consent is now enforced in the send path itself: marketing types require a granted consent record or an explicit preference, and a revoked record blocks the send (see §6c).

---

## 6b. Completion pass — what the re-issued brief added

| Brief requirement | Implementation |
|---|---|
| §4 queue / retry / timeout / cancel / recovery | `aiWorkforce` BullMQ queue + worker (opt-in `AI_WORKFORCE_ASYNC=true`); retry accounting stays on the task row, so a lost job is recoverable from the admin surface. Inline execution remains the default when Redis is absent |
| §6 rate limits | `aiWorkforceLimiter` — 30 writes/min per (tenant, user) on every mutating endpoint |
| §6 prompt injection | `detectPromptInjection` + `sanitizeUntrusted` + `wrapUntrusted`; markers recorded at submission and surfaced in the admin UI, retrieved content delimited as untrusted in the summariser prompt |
| §6 handoff to existing support workflow | `handoffToHuman` now opens an **`EscalationCase`** (`HUMAN_REQUESTED`) — the case system the support console already reads — and links it to the AI session |
| §7 agent enablement / disablement | `PATCH /agents/:agentType` writes the registry status; a paused or retired agent is refused at submission (`AGENT_UNAVAILABLE`) |
| §7 permission controls for agent tools | `PUT /agents/:agentType/tools` persists `disabled_tools` on the agent `config`; the task is planned and gated against the **effective** toolset at submit *and* at execution |
| §7 usage / latency / failure / cost metrics | `summarizeMetrics` over the retained window: task counts, failure rate, total cost units (1 per completed tool call), average duration |
| §12 staging report | `AI_WORKFORCE_STAGING_REPORT.md` + an executable harness that asserts the acceptance scenarios against a live staging URL |
| §5 no new major module while gates are blocked | no new schema; conversation/agent tables unchanged |

## 6c. Governance repairs — adjacent AI surfaces

The audit above covered the workforce itself; these five defects sat in the surfaces the workforce and its admin console touch. They were fixed in the same pass because each one violates a stated acceptance criterion (tenant isolation, audit integrity, marketing consent).

| Defect | Fix | Files |
|---|---|---|
| **D10** audit logs world-readable, mutable by any token, two routes shadowed | `authenticate` + `ADMIN/SUPER_ADMIN` on every route; literal paths before `/:id`; delete reserved for `SUPER_ADMIN`; reads resolve the ambient tenant instead of a hard-coded SUPER_ADMIN context | `routes/aiAuditLog.routes.ts`, `services/aiAuditLog.service.ts` |
| **D11** self-approval of listings; tenant/permission forgery on install | approval requires `ADMIN/SUPER_ADMIN` and validates status/permissions/price; installation pins the tenant to the caller's `User.tenant_id`; requested permissions must be a subset of the listing's | `routes/aiAgentMarketplace.routes.ts`, `services/aiAgentMarketplace.service.ts` |
| **D12** campaign sends ignored consent | `marketingSendAllowed` decision table + `marketingConsentState` lookup; `PROMOTION`/`AFFILIATE` require a granted consent or an explicit preference; revoked consent is final | `services/campaign.service.ts` |
| **D13** revenue guardian open to customers; cross-tenant dashboard | router gated to `ADMIN/SUPER_ADMIN`; dashboard/summaries run in a tenant-scoped transaction; a bound caller asking for another tenant gets `403 TENANT_SCOPE`; only `SUPER_ADMIN` may aggregate platform-wide, an `ADMIN` with no tenant gets `400 TENANT_REQUIRED` instead of silently reading NULL-tenant rows | `routes/revenueGuardian.routes.ts`, `services/revenueGuardian.service.ts` |
| **D14** identity never reached the RLS GUCs | `authenticate`/`optionalAuthenticate` re-enter the ALS context with the verified `userId`/`platformRole`; `requireRoles` rejects a tenant-bound user using a different `X-Tenant-ID` | `middleware/auth.middleware.ts`, `middleware/rbac.middleware.ts` |

Regression cover: `backend/tests/aiGovernanceRepairs.test.ts` — 14 tests (route guards and ordering, tenant-scope resolver, consent truth table, identity re-entry). Tenant-context census re-pinned **1054 spans / 233 files** (+6: four audit reads, one split campaign read, one revenue dashboard read).

Dead code removed: the unreferenced **AI Agent OS console component** (deleted in commit `9c3d396`; recoverable from Git history) — the only place in the product that displayed fabricated AI results (hardcoded departments when the API failed, hardcoded success/latency values presented as agent health, and a pre-baked embedding matrix). Nothing imports it; `/ai-agents` renders `PlatformCapabilityPage`.

## 7. How to exercise it

```bash
# backend
cd backend && npm ci && npm run db:generate:offline
npx vitest run tests/aiWorkforceOrchestration.test.ts tests/aiWorkforceWiring.test.ts

# with a database (staging)
export DATABASE_URL=... WMPC_RUN_DB_TESTS=1
npx prisma migrate deploy && npx vitest run

# UI
cd frontend && npm run dev   # → /dashboard/admin/ai-workforce as ADMIN
```
