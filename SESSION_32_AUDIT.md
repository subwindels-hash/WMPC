# SESSION 32 — AUDIT

**Session:** Session 32 — Production Hardening Pack (Provider Execution · Financial Event Bus · Baseline Migration · Release Gate)
**Date:** 2026-08-09
**Method:** Verify the hardening-pack claims against the repo: S32.1 provider execution (`paymentExecution.service.ts` — audited in depth as Session 30's surface, re-verified here), S32.2 Financial Event Bus (`financialEvents.service.ts`, `financialEventConsumers.ts`, `financialEvents.worker.ts`, `/financial-events` routes, `/financial-events` FE page), S32.3 generated baseline migration (`baselineDdl.ts`, `generate-baseline-migration.ts`, `db:migrate:baseline[:check]`), S32.4 release gate (`scripts/release-gate.mjs`, `.github/workflows/release-gate.yml`) — plus the ADL decision-8 raw-body webhook fix.

---

## 1. Specification

From `ARCH_DECISION_LOG.md` (Session 32 entry): (1) execution is a module of the S30 engine composing `geoBillingDecide → smartProviderScore → failoverSelect`; (2) two-mode execution truthfully derived from env (LIVE iff keys configured, SANDBOX otherwise, recorded per synced ProviderAccount); (3) the event bus is a durable row (`FinancialDomainEvent`, unique `event_key`), inline dispatch default, BullMQ opt-in (`FINANCIAL_EVENTS_ASYNC`), replayable + idempotent + auditable delivery; (4) reaction planners pure, effectors separate, AI plans ∈ {alert, recommendation, activity, none} across all event types; (5) emit hooks never throw into financial paths; (6) baseline migration generated (deterministic DMMF + raw-text hybrid), drift-checked byte-identical; (7) the gate automates what's automatable and enforces attestation evidence for human criteria — never fabricates sign-off; (8) the latent raw-body webhook defect fixed globally via the `express.json` `verify` hook. CI: `.github/workflows/release-gate.yml` (PR + push main/arena, node 20, npm cache, both installs, offline Prisma generate, `npm run gate`).

## 2. Existing Implementation (verified from repo)

| Surface | Verified state |
|--------|----------------|
| Release gate (32.4) | ✅ `scripts/release-gate.mjs` — 12 real criteria: schema floor ≥637 models/≥63 enums + ≥100 mounts + tsc; baseline drift regeneration check; lint/helmet/rate-limit + tracked-file secret scan; AI-safety (`AI_MUST_NOT`/`permissionGuard` + `session32.test.ts` must run + bus AI-safety docs); both builds + First-Load JS ≤250 kB + ≥150 static pages; WCAG/DR/runbook/exec **attestation-evidence** criteria (never fabricated) |
| **CI workflow** | 🟡 absent despite being documented — see §4.1 |
| Event bus (32.2) | ✅ durable event row, deterministic keys, unique `event_key` dedupe (P2002 race-safe), inline default / opt-in BullMQ worker, deliveries audit, ADMIN replay, consumer registry + static matrix, planner/effector split, tenant filterable reads |
| Consumer wiring | 🟡 notifier replay-spam — see §4.2 |
| Tenant isolation | 🟡 one emission without tenant_id — see §4.3 |
| Baseline migration (32.3) | ✅ deterministic `baselineDdl.ts`; `db:migrate:baseline:check` green (652/68); byte-identical drift test in suite; additive-only header |
| Provider execution (32.1) | ✅ S30 DB2 repairs stand (LIVE money landing, guarded flips, PayPal/Blockonomics webhook verification, health→routing); raw-body `verify` hook verified in `index.ts`; engine webhook mounted pre-authenticate |
| Queue/workers | ✅ lazy Redis (import-safe), workers started at boot, retry/backoff, DEAD status on terminal failure |
| FE | ✅ `/financial-events` page + `FinancialEventBus` component (158 static pages) |

## 3. Missing

`.github/workflows/release-gate.yml` was **documented but absent** (§4.1). Nothing else blocking after Deep Batch 2. Docketed (owned): the workflow ships untracked — push blocked by the GitHub App's missing `workflows` permission (empirically verified); a maintainer commits it as-is; gate runs identically without CI.

## 4. Broken

Deep Batch 2 was **required** — three 🟡 findings, all repaired:

1. **🟡 CI workflow file claimed but absent.** RELEASE_GATE.md ("ships in the workspace, intentionally untracked"), the ADL, and the tracker all described `.github/workflows/release-gate.yml`; the file did not exist anywhere. *Repaired:* created per the documented spec (PR + push main/`arena/**` triggers; Node 20 + npm cache; `npm ci` both apps; Prisma client via the offline stub-engine fallback; `node scripts/release-gate.mjs`). **Push attempt verified blocked** at pre-receive ("refusing to allow a GitHub App to create or update workflow … without `workflows` permission") — the carried limitation is real; the file ships untracked, matching the documented state, and `npm run gate` is fully self-contained.
2. **🟡 vendor-notifier not replay-idempotent.** An ADMIN replay of a settlement/transfer event re-notified the vendor every time (no dedupe) — the bus's "replayable, idempotent, auditable delivery" contract was violated at the notifier. *Repaired:* the notifier records the deterministic `event_key` in the notification `data` row and skips when that key was already delivered (replay dedupe); pure `settlementNotificationTemplate` exported; registry-completeness invariants unit-tested (every matrix consumer registered → no DEAD routes; every registered consumer in the matrix → no orphans; every vendor-notifier-routed event has a template).
3. **🟡 reconciliation-mismatch event lacked tenant_id.** The ADL claims "tenant_id carried on every financial event" — one of the six emission sites (the recon-mismatch emit) omitted it. *Repaired:* resolved from the linked PaymentIntent when present (`tenantId: intent?.tenant_id ?? undefined` + payload `tenant_id`); all emission sites re-verified tenant-scoped.

## 5. Mixed Up

- **"Documented artifact" vs "existing artifact"** — a doc that names a file claims the file exists; the audit checks the file, not the claim. The "known limitation" was inherited across sessions without re-verification; this session confirmed it empirically.
- **"Replayable bus" vs "idempotent consumers"** — storing events for replay is only safe when every consumer replays safely; a notifier without a dedupe key turns replay into spam.
- **"Every event is tenant-scoped" vs "every emission passes tenantId"** — the invariant is per emission site, and one gap breaks the whole claim; audit every site, not the headline.

## 6. Duplicate

**None created.** The bus stays the single event rail (one registry, one static matrix, one opt-in worker); the notifier rides the existing Notification Center (Step 152 — no second notification system); the workflow wraps the same `npm run gate` command (no second gate).

## 7. Deep Batch 2 — Tests Added

`backend/tests/session32Deep.test.ts` (5 tests): consumer-registry completeness (matrix ⊆ registered; registered ⊆ matrix; vendor-notifier-routed events all have templates), notifier template mapping + deterministic event_key replay-dedupe contract.

## 8. Validation (all PIPESTATUS-verified)

backend `tsc` 0 errors · backend ESLint 0 errors · frontend `tsc` 0 errors · frontend ESLint 0 errors (1 pre-existing non-blocking font warning) · backend build ✅ · frontend build ✅ (**158 static pages**) · **1003/1003 tests in 93 files (+5)** · baseline migration drift-check ✅ (652 tables · 68 enums · 5,424 columns · 328 uniques · 644 indexes · 266 FKs — unchanged, no schema change) · **release gate 12/12 PASS** (`npm run gate`).

## 9. Certification

**Session 32 — Production Hardening Pack — CERTIFIED 🟢** (2026-08-09). Deep Batch 2 required and executed (3 repairs; the S30/S31 DB2 repairs stand on this pack's seams). Tracker row + `CLAUDE (1).md` addendum + `ARCH_DECISION_LOG.md` entry + `TEST_REPORT.md` lineage appended. Money doctrine held throughout the pack's seams: guarded claims, deterministic unique references, 409 retries, tenant-scoped financial events, replay-safe consumers.
