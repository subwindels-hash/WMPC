# WMPC production-readiness status — 2026-09-27

## Current phase

WMPC is formally in **Phase 2 — Build and validate real staging infrastructure** under the sequential Final Production Completion Directive.

The deployable AWS/Helm architecture, CI/CD workflows, staging smoke automation, worker topology, observability package, disaster-recovery automation, provider certification harnesses, product workflows, and operational consoles are implemented. That does **not** mean Phase 2 is complete: no repository artifact can prove that an approved AWS account, DNS zone, hosted database, Redis cluster, object store, secrets, and deployed workloads exist. The platform remains **NOT PRODUCTION CERTIFIED** until hosted evidence and later-phase sign-offs are attached.

Machine-readable status: [`production-status.json`](production-status.json).

## Verified code and CI baseline

Verified commit: `d215a09`

Hosted CI evidence: [run 36321715468](https://github.com/subwindels-hash/WMPC/actions/runs/36321715468) — `main`, push-triggered, all seven gate jobs plus the release gate green

The successful push-triggered run proves:

- backend, frontend, and mobile lint/type/build/test gates;
- dependency auditing and full-history secret scanning;
- real PostgreSQL 17 migration, FORCE-RLS, tenant-negative, read-posture, and full-catalog recovery checks;
- eight deterministic browser journeys;
- all 13 repository production-release criteria.

Current inventory. Every number here is machine-checked against its source by
`npm --prefix backend run inventory:check`; the table below and
[`production-status.json`](production-status.json) cannot disagree without
failing CI. Until 2026-09-27 they could, and did: this table published
2,369 / 90 / 304 while the JSON carried the corrected 2,463 / 120 / 311, because
the gate guarded the JSON and left the prose unread.

| Measure | Verified value |
|---|---:|
| Prisma models / enums | 718 / 79 |
| OpenAPI paths / operations | 1,270 / 1,651 |
| GraphQL queries / mutations | 720 / 931 |
| Backend tests | 2,485 passed |
| Frontend unit tests | 120 passed |
| Deterministic browser journeys | 8 passed |
| Frontend generated routes | 311 |

These results certify repository behavior and ephemeral CI evidence. They do not certify hosted production infrastructure or real provider accounts.

## Directive phase ledger

| Phase | State | Evidence boundary |
|---|---|---|
| 1. CI/CD | **Complete** | Active GitHub Actions; release gate and branch checks execute on PR/push. |
| 2. Real staging infrastructure | **Current — external configuration required** | Terraform, Helm, workflows, smoke scripts, and runbook exist. Approved AWS account, DNS, environment secrets, provisioning output, and deployed smoke evidence are absent. |
| 3. Real external services | **Code complete; credential certification required** | Hardened adapters and credential-gated certification exist. Live/UAT credentials and provider approvals are external. |
| 4. Redis/workers/queues | **Complete at code/CI level** | Isolated queues, workers, health, metrics, DLQ controls, autoscaling, alerts, tests, and runbook are present. Hosted load evidence follows Phase 2. |
| 5. Observability | **Deployment-ready; hosted evidence required** | Prometheus/Grafana rules and actionable operations UI exist. Hosted scrape, alert-firing, and SRE acknowledgement evidence remain. |
| 6. Disaster recovery | **Local/CI proven; hosted evidence required** | Full-catalog logical restore is proven. RDS snapshot/PITR and cross-region evidence require the hosted account. |
| 7. Security hardening | **Automated controls complete; external review required** | Secret, dependency, tenancy, upload, provider, and release controls pass. Independent penetration/security review remains. |
| 8. Accessibility | **Formal audit required** | Accessibility surface and automated controls exist; independent WCAG/VPAT evidence remains. |
| 9. Compliance/legal | **Organizational sign-off required** | Technical controls and documentation exist; legal, privacy, and executive approvals remain. |

## Phase 2 exit criteria

Phase 2 may be marked complete only after all of the following evidence is retained:

1. approved AWS account, region, state backend, DNS zone, and GitHub `staging` environment are connected;
2. Terraform plan and apply complete against the approved account;
3. RDS PostgreSQL, Redis, object storage, container registry, backend, frontend, workers, ingress, and observability endpoints are healthy;
4. `prisma migrate deploy` succeeds against hosted staging;
5. staging smoke covers authentication, authorization, tenant isolation, API, GraphQL, WebSockets, uploads, queues, workers, and webhook ingress;
6. deployment outputs, workflow URL, logs, screenshots, and rollback result are attached to the evidence record;
7. no production credentials or customer data are introduced before the staging gate is approved.

## Active external blockers

| Blocker | Required owner/action | Evidence needed |
|---|---|---|
| Hosted staging | Platform operations connects AWS, DNS, GitHub environment, and secrets, then runs the staging workflow. | Workflow URL, Terraform outputs, Helm state, health checks, smoke report. |
| Provider UAT | Integration operations provisions approved credentials and completes provider/sender/telecom approvals. | Signed credentialed certification reports and reconciled test transactions. |
| Hosted DR | Database operations performs snapshot restore and PITR drills. | Restore/PITR identifiers, timestamps, checksums, RTO/RPO, retained artifacts. |
| Accessibility/compliance | Governance commissions independent reviews and coordinates remediation/sign-off. | Audit reports, dispositions, legal/privacy/executive approvals. |

## No-claim rules

- “Terraform validates” does not mean staging exists.
- A deterministic sandbox response does not certify a provider.
- Ephemeral PostgreSQL restore proof does not certify RDS snapshot or PITR.
- A green repository release gate does not authorize production deployment.
- WMPC remains **NOT PRODUCTION CERTIFIED** until every sequential phase exit criterion is evidenced and approved.
