# WMPC roadmap

This is the **single current roadmap**. Any other document describing future
work is historical. Where this file and a session log disagree, this file wins.

It intentionally contains no counts: measured inventory lives in
[CAPABILITY_MATRIX.md](CAPABILITY_MATRIX.md) (generated from code), active stabilization
tasks and feature-freeze scope rules live in
[ops/production-stabilization-backlog.md](ops/production-stabilization-backlog.md)
(enforced via `npm run freeze:check`), and machine-readable
release state lives in [ops/production-status.json](ops/production-status.json).

## Position

WMPC's feature surface is broad and its backend is heavily tested. The
constraint on shipping is **not** missing features — it is hosted proof:
real infrastructure, real provider credentials, and operational evidence
that cannot be produced from inside the repository.

Therefore: **no new major feature module is planned until Phase B closes.**

## Phase A — Repository-side readiness (complete)

Everything in this phase can be proved from the repository and is enforced
by CI and the release gate.

| Item | Evidence |
|---|---|
| Hosted CI pipeline | `.github/workflows/ci.yml` |
| Release artifacts and signing | `.github/workflows/release.yml`, `backend/scripts/sign-sbom.mjs` |
| Frontend preview deployments | `.github/workflows/frontend-preview.yml` |
| Browser critical-path journeys | `frontend/e2e/journeys.spec.ts` |
| Worker / queue subsystem | `backend/src/worker.ts`, `backend/src/queue/`, [ops/worker-queue-runbook.md](ops/worker-queue-runbook.md) |
| Provider certification harness | `backend/scripts/provider-certification.ts`, `.github/workflows/provider-certification.yml` |
| Disaster-recovery automation | `.github/workflows/disaster-recovery.yml`, [ops/disaster-recovery-runbook.md](ops/disaster-recovery-runbook.md) |
| Staging deployment automation | `.github/workflows/staging.yml`, `infra/terraform/`, `infra/helm/` |
| Vendor golden path | [ops/vendor-onboarding-runbook.md](ops/vendor-onboarding-runbook.md) |
| Operations command center | [ops/operations-dashboard-runbook.md](ops/operations-dashboard-runbook.md) |
| Search measurement | [ops/search-measurement-runbook.md](ops/search-measurement-runbook.md) |
| Support and incident workflow | [ops/support-incident-runbook.md](ops/support-incident-runbook.md) |
| Documentation drift guards | `scripts/generate-capability-matrix.mjs`, `scripts/docs-reference-check.mjs` |

## Phase B — Hosted certification (current, externally blocked)

Each item below requires credentials or accounts that do not exist in the
repository. The automation is written and dormant; it runs the moment the
inputs are supplied. Owners and required evidence are tracked in
[ops/production-status.json](ops/production-status.json) under `releaseBlockers`.

1. **Hosted staging** — apply Terraform, deploy Helm releases, run migrations
   against hosted PostgreSQL, attach real Redis and object storage, publish
   the staging smoke report.
2. **Provider certification** — execute the certification workflow with
   sandbox credentials for payments, storage, malware scanning, email, and AI.
3. **Hosted disaster recovery** — run snapshot restore and point-in-time
   recovery against the hosted database and record measured RTO/RPO.
4. **Hosted observability** — capture dashboard and alert evidence from a
   running environment rather than from configuration.
5. **Independent reviews** — security, accessibility, privacy, and legal
   sign-off, recorded as attestations.

Exit criterion: `releaseStatus` in `ops/production-status.json` moves off
`NOT_PRODUCTION_CERTIFIED`, and capabilities begin appearing in the
`PRODUCTION_CERTIFIED` tier of the capability matrix.

## Phase C — Product refinement (after Phase B)

Ordered by impact on a first real transaction, not by module size.

1. First-sale certification: one continuous, observable vendor-signup →
   product → purchase → fulfilment → settlement → notification flow run
   against hosted staging with sandbox money.
2. Checkout and order-tracking UX refinement driven by that flow.
3. Search and recommendation measurement used to make ranking decisions.
4. Support workflow hardening under real ticket volume.
5. Mobile application completion.

## Phase D — New modules

Deliberately empty. New major modules are proposed only after Phase C, and
each proposal must state the operational cost it adds, not just the surface.

## Keeping this file honest

- Status claims belong in `ops/production-status.json`; this file links to them.
- Counts belong in `CAPABILITY_MATRIX.md`; regenerate with `npm run capability:matrix`.
- `npm run docs:check` fails if any path, command, or link written here stops resolving.
