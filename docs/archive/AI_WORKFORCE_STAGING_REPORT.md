# AI Workforce — Staging Verification Report

**Date:** 2026-10-17
**Branch:** `arena/ac7a41fa-wmpc`
**Status:** 🔴 **NOT EXECUTED** — no staging deployment is reachable from this environment, and the hosted CI runners are blocked by account billing.

This document is deliberately explicit about what has and has not been verified. No staging or production certification is claimed.

---

## 1. What the harness covers

`backend/scripts/ai-workforce-staging-check.mjs` runs the brief's acceptance scenarios against a live deployment. It reads credentials from the environment only, never writes them to its report, and only touches data the authenticated account can already see.

| Scenario | Acceptance criterion | Assertion |
|---|---|---|
| `AUTH` | — | an administrator can authenticate |
| `R2` | tasks routed to an authorised agent | `/ai-workforce/overview` returns ≥ 20 governed profiles |
| `R11` | admin controls are real | the overview carries a live metrics block |
| `R1` | provider health observable | `/ai-workforce/runtime` reports a boolean availability |
| `R4` | duplicate requests cannot duplicate work | the same idempotency key returns the same task id with `duplicate: true` |
| `R5` | high-impact actions require approval | a `workflow.trigger` task lands in `AWAITING_APPROVAL` |
| `R5b` | — | `POST /tasks/:id/run` is refused with 409 before approval |
| `R5c` | — | after approval the task executes and records a terminal status |
| `R10` | audit useful and private | audit rows exist and contain no email address |
| `R7` | handoff reaches human support | handoff returns an `escalationCaseId` |
| `R7b` | hand-back policy | an admin can resume the session (`status = OPEN`) |
| `R3` | tenant isolation | a *tenant-scoped* admin receives 403/404 (or an empty list) for another tenant |
| `R1b` | marketplace independence | the workforce surface answers regardless of provider state |

### Running it

```bash
cd backend
AI_STAGING_BASE_URL=https://staging.example.com \
AI_STAGING_ADMIN_EMAIL=admin@staging.test \
AI_STAGING_ADMIN_PASSWORD='…' \
AI_STAGING_TENANT_ID=1 \
AI_STAGING_OTHER_TENANT_ID=2 \
AI_STAGING_REPORT=operations/evidence/ai-workforce-staging.json \
node scripts/ai-workforce-staging-check.mjs
```

Exit code is `0` only when every scenario passes. Each run writes a JSON report containing `{ base, ranAt, passed, failed, results[] }`.

> **Caveat for `R3`:** the check assumes the staging administrator is tenant-scoped (`ADMIN` with `X-Tenant-ID`). A `SUPER_ADMIN` legitimately bypasses RLS and would see the other tenant's tasks; run this scenario with a tenant administrator.

### Prerequisites that must exist on staging

1. `DATABASE_URL` migrated through `20261017000000_ai_workforce_orchestration`.
2. `npm run db:generate:offline` (the client must include the new `AiAgentTask` columns).
3. An `ADMIN` account in tenant 1, and a second tenant for `R3`.
4. `AI_WORKFORCE_ASYNC=true` **and** a reachable Redis, if the queue path is being exercised. Leave it `false` to verify inline execution.
5. No AI provider is required: the harness passes with the model offline (`R1b`).

---

## 2. What was verified locally instead

| Check | Result |
|---|---|
| Backend typecheck / frontend typecheck | ✅ clean |
| Backend suite | ✅ 213 files / 2564 tests (before this phase; re-run recorded in `docs/archive/AI_WORKFORCE_CHANGES.md`) |
| New AI workforce tests | ✅ 71 (53 orchestration + 18 wiring) |
| Release gate | ✅ 14/14 |
| Idempotency, policy, redaction, injection, retry, hand-off logic | ✅ unit-tested |
| Queued execution | ✅ wiring-tested; not executed against Redis |
| Handoff → `EscalationCase` | ✅ wiring-tested; not executed against a database |

Local tests prove the *logic*. They cannot prove the *deployment*: migrations applied, RLS enforced with the real `wmpc_runtime` role, Redis present, and the admin UI rendering live data.

---

## 3. Blockers

| Blocker | Impact | Owner action |
|---|---|---|
| No staging deployment reachable from the sandbox | Phases 5–6 cannot run | provide `AI_STAGING_BASE_URL` + credentials |
| Hosted CI jobs fail before checkout: *"recent account payments have failed or your spending limit needs to be increased"* | no hosted unit/DB/E2E evidence | restore Actions billing |
| No PostgreSQL in the sandbox | 48 DB-gated suites skipped, including tenant isolation | run the `Tenant isolation evidence (real PostgreSQL 17)` job once CI is restored |
| No Redis in the sandbox | queue path is wiring-tested only | set `AI_WORKFORCE_ASYNC=true` on staging and run the harness |

---

## 4. Certification position

`certifiedCapabilities` in `docs/ops/production-status.json` remains **empty**. The new capability row `ai-workforce` is `TESTED` (implemented + automated tests), not `STAGED` — because staged requires browser/hosted evidence that does not exist yet. Advancing it requires:

1. a successful harness run with its JSON report attached;
2. the tenant-isolation CI job green;
3. product-owner sign-off per `CLAUDE.md` §7 item 12.
