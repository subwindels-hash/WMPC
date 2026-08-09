# WMPC — Release Gate (Session 32.4)

The **12 enterprise production-readiness criteria** (DELIVERY_FRAMEWORK.md §Production-readiness gate, extending the Session 22 `releaseReadiness` helper) codified as one reproducible command, run **identically locally and in CI**:

```bash
npm run gate          # = node scripts/release-gate.mjs
```

Exit code `0` = all 12 pass · `1` = any failure (release blocked) · `2` = bootstrap/misconfiguration.

## Criteria ↔ automation mapping

| # | Criterion (enterprise) | What the gate executes/verifies |
|---|---|---|
| 1 | API contract validation (100%) | Schema parses via WASM parser; floors **637 models / 63 enums / 100 route mounts**; backend `tsc --noEmit` clean |
| 2 | Additive DB migrations succeed | `prisma/migrations/000000000000_baseline` exists (+ `migration_lock.toml`) and **regenerates byte-identical** (`db:migrate:baseline:check` — zero schema drift); additive-only policy header present |
| 3 | Security gates pass | `npm run lint` (backend+frontend) 0 errors · `helmet()` + rate limiting in app entry · tracked-file secret scan (live/test provider keys, private keys, tokens) clean |
| 4 | AI safety validation passes | `AI_MUST_NOT` + `permissionGuard` intact in Revenue Guardian · event-bus AI-safety docs · `AI-safety invariant` unit test green |
| 5 | Performance objectives met | Backend `tsc` build + frontend `next build` succeed · shared First Load JS budget **≤ 250 kB** · static-pages floor 150 |
| 6 | WCAG 2.2 AA verified *(human criterion — attestation enforced)* | `frontend/src/app/accessibility` surface exists + WCAG referenced in readiness/framework docs |
| 7 | DR validation completed *(attestation + controls)* | DR section in PRODUCTION_READINESS.md (PITR/snapshots/testing) + `BusinessContinuityPlan` control model in schema |
| 8 | Observability coverage verified | `/health` live in app entry + observability/monitoring/admin-health surface present |
| 9 | Docs updated | 6 required docs exist (tracker, decision log, readiness, delivery framework, engineering standards, gap analysis) + **current session recorded in SESSION_TRACKER.md and ARCH_DECISION_LOG.md** |
| 10 | Compliance evidence generated | TEST_REPORT.md present · spec-gap registry (191–200 / 271–280) in GAP_ANALYSIS.md · NDPR/GDPR/PCI evidence in readiness doc |
| 11 | Runbooks approved *(attestation)* | Runbook/escalation/replay ops guidance present in at least one ops doc |
| 12 | Executive readiness review completed *(release attestation)* | Session 22 `releaseReadiness` helper intact + final checklist in PRODUCTION_READINESS.md + current-session decision log entry present |

**Honesty model:** criteria that are inherently human (6, 7, 11, 12) are never marked green by a script guessing — the gate enforces that the **attestation evidence exists in the repo** (docs/models/surfaces), which is what an auditor checks. Automatable criteria run the real commands and gate on their exit codes/output.

## CI wiring (`.github/workflows/release-gate.yml`)

> **Commit note (Session 32):** the Arena GitHub app token lacks the `workflows` permission, so this workflow file ships in the workspace but is intentionally left untracked — a maintainer can commit it as-is (or reconnect the Arena GitHub app with the `workflows` permission and push). The gate itself is fully self-contained: `npm run gate` works with or without CI.

- Triggers: every pull request + pushes to `main` and `arena/**`.
- Steps: checkout → Node 20 (npm cache) → `npm ci` both apps → **Prisma client via the offline fallback** (stub-engine mirror, same as sandbox — binaries.prisma.sh may be unreachable from CI egress) → `node scripts/release-gate.mjs`.
- Typical duration ≈ 5–7 minutes (lint, typecheck, full vitest suite via criterion 4/6-stages, both builds, migration regeneration check).

## Failure playbooks (runbook pointers)

| Failure class | Where to look |
|---|---|
| Criterion 2 (migration drift) | Edit schema? Run `npm run db:migrate:baseline` and commit the regenerated baseline |
| Criterion 5 (bundle budget) | Inspect the offending route's imports in the `next build` output; keep heavy components client-split |
| Criterion 3 (secret scan) | Remove the credential immediately, rotate it, and reference it via env (`backend/src/config/env.ts`) |
| Event-bus ops (DEAD/PARTIAL events) | `/financial-events` monitor → drill into deliveries → `POST /financial-events/:id/replay` (ADMIN) after fixing the consumer failure |
