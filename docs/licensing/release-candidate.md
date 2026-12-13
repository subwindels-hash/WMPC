# Licensing release-candidate review · 13 December 2026

**Decision: ready for a draft review, not for merge or deployment.** The historical migration check now passes locally. Feature-freeze governance remains red, and hosted checks are still required. Keep sales closed, development pilots off outside disposable fixtures and offline leases out of scope.

**Candidate identity:** local working tree on `arena/d0ba44af-wmpc`, based on `193464353c5362f001ebcb0af390e35e72b8b5b1`. That SHA identifies the starting point, **not** the reviewed patch. No release tag, deployed image, hosted CI result or production authorization is represented here.

## Decisions needed before merge

| Reviewer | Finding | Required decision or evidence |
|---|---|---|
| Product and engineering owners | `freeze:check` fails on five measures. The governance suite separately reports two failures and one pass. | Review the [scope ticket](../ops/owner-tickets/FF-2026-12-13-licensing.md), including the branch's existing exception entries. Defer out-of-scope work or obtain explicit approval. Reconcile governance tests only after disposition. No ceiling changed during this review. |
| Database maintainers | Migration history and current schema are verified independently. Both checks passed locally. | Review the [migration contract](#migration-verification). Require hosted clean replay and a separately approved pre-licensing clone upgrade rehearsal. Never overwrite a historical migration. |
| Release engineering | No candidate commit or hosted result yet. | Review the complete patch including new files. Run CI on the exact proposed revision. Require all jobs, including the monitoring job, full test counts, build inventory and release gate. Keep the existing checks in force. |

| Frozen measure | Measured | Current ceiling | Over |
|---|---:|---:|---:|
| Prisma models | 904 | 894 | 10 |
| Backend services | 536 | 527 | 9 |
| OpenAPI paths | 2,089 | 2,068 | 21 |
| OpenAPI operations | 2,583 | 2,554 | 29 |
| Frontend pages | 354 | 353 | 1 |

## Migration verification

The original baseline is historical input. Replacing it with the latest model projection would duplicate objects created by the 35 later licensing migrations. The original baseline SHA-256 is `e63540a478813d42b832e5e4093f7bea53ed33a8828648cc27f578507033d39b`, identical to the branch base. No migration SQL or provider lock file was changed in this follow-up.

- **Offline:** `npm --prefix backend run db:migrate:baseline:check` compares the ordered migration names and SHA-256 checksums, provider lock, combined Prisma schema and deterministic DDL projection against [the contract](../../backend/prisma/migration-contract.json). The historical baseline is pinned independently. The old `db:migrate:baseline` command without arguments now checks only; it no longer generates deployable SQL. The generated projection is never applied. PR validation also rejects changes, deletions or renames of existing migration files against the base revision.
- **Post-replay:** `npm --prefix backend run db:migrate:contract:verify` uses the injected database connection in a read-only transaction. It checks active migration records, completion and checksums, plus public column names, PostgreSQL types and nullability. The disposable licensing test database and the previously restored drill database each matched **193 migration records and 10,441 columns**: 10,439 Prisma fields plus the legacy nullable integer columns `gift_card_redemptions.order` and `promotion_usages.order`. These are explicit expectations, not ignored tables. The hosted `rls-evidence` job runs the check after empty-database migration and before operator cutover. No new database replay was performed locally this round.
- **Future changes:** add a new migration that sorts after the existing history, replay the full chain in an isolated database and review the upgrade separately. Only after successful replay, point the verifier at that disposable database and run `npm --prefix backend run db:migrate:contract:append`. This requires an unchanged historical prefix, at least one new migration and matching database metadata. It writes only the JSON contract. An attempted append with no new migration was rejected and the contract hash remained unchanged. Review the exact diff, then repeat both checks. Never create empty migrations to hide unexplained projection drift.

These checks do not compare every physical index, default, trigger, permission, policy body or historical data conversion. Keep the [licensing preflight](deployment.md#preflight-from-the-backend-workspace), isolation tests and restoration rehearsal. **50 tests in six suites passed** in this follow-up, including negative cases for migration edits, missing or duplicate database records, schema drift and type changes. The selection overlaps the earlier regression run.

## What changed during review

- **Rollback correction.** The cutover generator recognized quoted SQL but missed unquoted licensing statements. In particular, the generated rollback would have removed forced row-level security from `license_keys`, which the migration itself already forces. Both generated operator scripts now exclude that table. No migration SQL was modified or applied, and neither operator script was executed in this review.
- **Independent comparison.** The generator's complete sets matched the disposable PostgreSQL catalog by table name: 877 RLS-enabled, 177 already forced, 700 remaining cutover candidates. The database recorded 193 completed migrations. All 21 new tables had non-nullable tenant columns. The restricted connection correctly refused an unfiltered row count. The new SELECT-only [audit](../../backend/scripts/tenant-rls-licensing-backfill-audit.sql) requires authorized audit visibility; do not treat the catalog check as a row audit.
- **Artifact refresh.** Regenerated the GraphQL mirror (1,155 queries and 1,428 mutations), six architecture diagrams, four-workspace SBOM (2,996 components) and capability matrix. Corrected the derived inventory and document checks. This is not a GraphQL deployment, a signed SBOM or a new full-suite measurement. Historical test and build counts were not replaced with selected results.
- **Local verification.** 131 selected tests passed in 17 backend suites covering tenant isolation, generated contracts, monitoring, evidence and recovery tooling. A resource-contended GraphQL run timed out; the isolated check and final serial selection passed. The separate governance failures above remain open. Changed backend and frontend TypeScript lint passed. See [previous evidence](readiness.md) for the overlapping commerce, UI, concurrency and recovery runs; do not add their test counts together.

## Acceptance gaps by review area

| Area | Available evidence | Still needed for the proposed rollout |
|---|---|---|
| Purchase, entitlement and finance | Local wallet issuance, renewal, reversal and settlement tests; internal report reconciliation | Owner-approved sales triple, provider lifecycle including replay and out-of-order outcomes, verified external reconciliation. Keep unverified combinations such as split tender, free, bundle and auction fulfillment unavailable. |
| Ownership, activation and support | Restricted-role checks, local multi-process contention, consent and ownership fixtures | Hosted isolation and recovery proof, approved transfer and team policies, support exceptions, regional privacy and retention decisions. |
| Delivery, updates and integrations | Local signed bytes, capacity and replay tests, SDK vectors and simulated webhook receiver | Private object and key restore, real scanner and mail evidence, native SDK and WordPress acceptance, authorized webhook lifecycle. Offline rights need separate approval. |
| Monitoring and recovery | Populated disposable restore, sequence checks and local incident transitions | Native rule evaluation and ordered receipts from the [CI drill](../ops/observability-runbook.md#licensing-monitoring-ci-gate), Grafana rendering, hosted paging and queue recovery, operator rollback rehearsal. |
| Capacity and service quality | Local correctness races and deterministic offline workload plan | Measured completion rates, latency, errors, saturation and rights invariants on representative staging data per the [acceptance matrix](README.md#acceptance-evidence-still-required). The plan is not a benchmark. |

## Handoff sequence

1. Review the [implementation history](progress.md), [expanded scope](expansion.md) and [deployment runbook](deployment.md). Review migration directories by **full name**, not timestamp alone: multiple directories share the final timestamp. Retain original SQL and checksums.
2. From the root, inspect `git status --short -uall` as well as `git diff --check`. An ordinary diff omits new files. Include migrations, operational scripts, rule definitions, tests, SDK sources and generated artifacts in the proposed revision. Exclude environment files, local state, database dumps and private evidence.
3. Obtain the [per-wave owner dispositions](../ops/owner-tickets/FF-2026-12-13-licensing.md#decision-requested--pending-expansion-only) and resolve freeze governance. Re-run `npm run freeze:check` and `npm --prefix backend run db:migrate:baseline:check`. Also repeat `npm --prefix backend run inventory:check`, `npm run capability:check`, `npm run docs:check`, `npm run docs-portal:check` and the command block below. Non-strict inventory checks only derived facts.
4. After review, use a draft PR from this branch to `main` to trigger hosted CI. The workflow does not run on a feature-branch push alone. Record the head SHA and actual tested merge SHA separately, plus run and artifact identities. Do not reuse results after a change to the tested tree.
5. Only after independent staging authorization, follow the [evidence procedure](deployment.md) on the exact images and scope. A successful combined preflight permits human review only. No automatic rollout, sales enablement or production migration is part of this handoff.

### Repeat the 131-test selection

From `backend/` with locked dependencies and the generated Prisma client, in Bash:

```bash
node scripts/force-rls-cutover.mjs --check
node scripts/pg-evidence/backfill-classify.mjs --check-files
node_modules/.bin/vitest run \
  tests/{forceRlsCutoverScript,tenantRlsMigrationIntegrity,tenantRlsBackfillAuditCoverage}.test.ts \
  tests/{architectureDiagrams,graphqlSchema,platformSbom,platformSbomSigning,prismaDomainSchema,publicApiReference}.test.ts \
  tests/{licenseMonitoring,licenseMetrics,licenseEvidence,licenseAlerts,observability}.test.ts \
  tests/{drIntegrity,drSequences,drRestoreDrillScript}.test.ts --maxWorkers=1
```
