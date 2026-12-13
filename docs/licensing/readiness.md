# Licensing release readiness · 13 December 2026

**Decision: blocked for production.** Local regression and recovery checks passed. Keep sales paused and development pilots off outside disposable environments. No rollout, new provider access, offline leases or policy exceptions are authorized by this report.

Scope: the working tree on `arena/d0ba44af-wmpc`, based on `193464353c5362f001ebcb0af390e35e72b8b5b1`, through migration 193, Wave F4 and the resilience and operations follow-ups. The base commit **does not identify the tested changes**. This is not a signed release artifact. Re-run on the exact candidate commit and deployed images before requesting approval.

## What passed locally before the resilience follow-up

| Non-overlapping regression suites | Files | Tests | Evidence boundary |
|---|---:|---:|---|
| Licensing and scheduler | 12 | 170 | PostgreSQL, local Redis-compatible test server, real HTTP handlers, two-process races and offline evidence validation |
| Payouts and adjacent commerce | 18 | 129 | Separate disposable database; settlement, funding, policy, refund, order, guide, support, notification and dispute checks. No live bank or gateway. |
| Installation and generated SDKs | 2 | 12 | Five client implementations exercised with local vectors. PHP used WebAssembly and compatibility libraries; C# used a local Roslyn runner. Not native WordPress or .NET 8 certification. |
| Licensing interfaces | 14 | 65 | Component tests for licensing, ownership, agreements, team seats, transfers, ratings and reports; not a hosted accessibility review |
| **Total** | **46** | **376** | **No failed or skipped cases in these selected suites. Not a full repository test run.** |

### Download resilience follow-up

The final focused rerun passed **175 backend tests and 65 interface tests** (14 files each). These overlap the earlier results; do not add them to the 376 above. The earlier payout and five-client suites were not repeated in this follow-up.

The two-process tests sent 100 requests per scenario. One and five seats produced exactly one and five successful activations, with 70 throttles per activation burst. Both last-download scenarios competed for a single grant. Counts below are **per 100-request download burst**.

| Revision | Successful download | Conflict (409) | Throttled (429) | Busy (503) |
|---|---:|---:|---:|---:|
| Before | 1 | 3 | 90 | 6 |
| With per-grant admission | 1 | 9 | 90 | 0 |

Previously each concurrent request for the same grant could occupy another file slot. After initial authorization, a process now reserves one slot per tenant and grant record. A competing request receives `GRANT_IN_PROGRESS` without another storage read; the database still makes the final one-time consumption decision across replicas. Different replicas can each stage bytes. The four-slot ceiling remains. An isolated test held four independent reads, confirmed that a fifth grant still got `DELIVERY_BUSY`, then verified failed reads released capacity without consuming quota. This is **not** a throughput or availability result. Throttles, conflicts and busy responses are not successful operations.

The [offline workload plan](deployment.md#offline-workload-rehearsal) enumerated 960,000 checks, 96,000 activations and 1,860 reports across two simulated replicas. It used 1,000,000 fixture positions, not one million provisioned licenses. Schedule SHA-256: `efa668627d6fc64abae9d0bfbd9ffda827775a9c1b07ddb4edcb2b9f9e6bf916`. No staging requests were sent or measured.

### Recovery and probe compatibility

The isolated PostgreSQL rehearsal `drill-2026-12-13T13-42-52-013Z` restored `wmpc_license_e2e` into a fresh `wmpc_drill`, reapplied migrations and the forced row-level security cutover, and compared row counts and SHA-256 content checksums. **904/904 application tables matched**, 6,880 rows, zero mismatches. Migration bookkeeping was recreated, not copied. Total local duration was 17.721 seconds. Temporary CSV copies were removed. This is not a production recovery-time or data-loss guarantee.

- Source and restored license schema checks found no migration drift, unfinished migrations, missing scopes or missing guards. Tenant 1 health matched byte-for-byte. Four units, four ownership records, 14 license changes, two guide revisions and one rating were present. All reported gaps, pending cancellations, refund reviews, over-cap counts and notice failures were zero.
- The post-restore check verified four paid owner decisions and one signed test release against existing local bytes. It did **not** restore object storage, protected keys, queues or sequence positions. Activations, agreements, webhooks, support cycles, branding, compliance, activity reviews and observations were empty in this fixture. A separate populated drill follows.
- The offline reviewer previously rejected current health output because its strict schema predated ownership, refund and dispute metrics. The probe and reviewer now share `backend/scripts/license-health.ts`. The actual restored snapshot passed the health input check. Missing or unknown metrics, inconsistent counts, false success claims and empty staging tenants remain blocked. Operational holds require review rather than automatic release.

### Populated recovery follow-up

The [second rehearsal](deployment.md#populated-expansion-restore-rehearsal), `drill-2026-12-13T13-49-18-433Z`, used a frozen copy of the disposable licensing regression database. **904/904 tables and 119,244 rows matched** by count and content checksum. The local drill took 24.094 seconds. Migration checks and the forced tenant-scope checks passed. Temporary CSV copies were removed.

The read-only relationship probe compared tenant-scoped counts on source and restored databases across 1,694 test tenants. All nine categories were populated and no checked relationship failed:

| Checked records | Rows | Relationship checked |
|---|---:|---|
| Activation records | 1,875 | Historical ownership epoch |
| Personal transfers | 18 | Predecessor interval and original payer |
| Agreements | 103 | Purchased plan scope and seller |
| Webhook deliveries | 48 | Subscription and source change, where applicable |
| Paid support cycles | 19 | Renewal change, order and buyer |
| Brand revisions | 16 | Product in the same tenant |
| Compliance events | 73 | Purchased revision and event sequence |
| Activity reviews | 24 | Unit and review sequence |
| Daily observations | 17 | Product, UTC date and small-group suppression |

The fixture includes deliberate failure states. The comparison verifies selected relationships, not restored writer safety, settlement correctness or entitlement eligibility for every synthetic unit. No provider actions or queue replay were performed.

### Queue health and sequence recovery

**217 selected backend tests passed in 17 files**, including the two-process races, licensing regressions and three DR suites. These overlap the earlier results. The disposable integration tests observed a blocked webhook retry and terminal failure, an expired notice lease after worker interruption, support work moving to review, and one successful download start alongside one conflict, one capacity rejection and four failed storage reads. This validates the counters, not external alert delivery.

The [combined readiness command](deployment.md) returned **BLOCKED** for local tenant 1, product 85. The four-unit tenant and schema passed. Production configuration, the exact approved sales rule, staging origin and required deployment, provider and workload evidence were absent. A missing product added `issued_product`. The command neither runs workloads nor grants approval.

In `drill-2026-12-13T13-56-53-170Z`, **49 of 891 owned sequences** would have generated IDs at or below existing maxima after the row copy. The drill advanced those 49 only in the newly recreated `wmpc_drill` target. All 891 passed the next-ID check. **904/904 tables, 119,246 rows** matched by count and checksum in 21.372 seconds overall. The two additional rows reflect prior drill bookkeeping. Schema and all nine relationship checks passed again across 1,694 tenants. Temporary CSV files were removed. No restored workers or provider calls ran. Rehearse the actual hosted recovery path separately; these results assume stopped writers and do not establish production recovery times.

### Alert automation

The [one-shot alert command](deployment.md#stateful-licensing-alerts) uses the same thresholds as tenant preflight and offline evidence review. **60 tests passed across four targeted suites**, including 19 alert tests. This is a separate selection that overlaps earlier results, not 60 additional full-system checks. It covers severity changes, duplicate suppression, reminders, recovery timing, unavailable or inconsistent readings, concurrent pollers and checkpoint isolation. Targeted TypeScript and lint checks passed.

```bash
# From backend; uses local fixtures, not a live pager
npx vitest run tests/license{Alerts,Evidence,Workload,Rollout}.test.ts
```

A local CLI drill used the four-unit disposable database. Withholding the database setting for two invocations emitted one critical `probe` opening and no duplicate (exit 2). Healthy readings initially kept the incident open (exit 1). After 65 seconds of clean observations, one `resolve` was emitted (exit 0); a further poll emitted nothing. No database service was stopped.

The alert command is not a running monitoring service. Verify scheduler continuity, database cost, private routing, delivery receipts and incident closure in approved staging. Production remains blocked.

### Monitoring integration

The opt-in [licensing overlay](../ops/observability-runbook.md#licensing-monitoring-overlay) publishes aggregate incident, freshness, queue and delivery gauges through Node Exporter. It adds a ten-panel Grafana dashboard and two Prometheus rules. The default Alertmanager receivers still have no external destination.

**81 targeted tests passed in seven suites**, overlapping the previous alert selection. A disposable four-unit tenant produced 27 parsed samples. All 11 dashboard expressions and both rule expressions passed independent PromQL syntax parsing. The deployment validator, targeted TypeScript checks and lint passed. These checks do not prove live rule evaluation.

**Delivery drill: not verified.** The loopback command returned exit 2 because the three monitoring executables are unavailable here. Docker is also unavailable. No firing or resolved receipt was obtained. Run the documented drill on an equipped isolated Linux host before testing the approved staging receiver. Confirm dashboard rendering, missing-publisher detection and hosted delivery independently.

### CI monitoring gate

The [monitoring job](../ops/observability-runbook.md#licensing-monitoring-ci-gate) is now a dependency of `release-gate`. The clean-install check passed **26 tests in three suites** (overlapping earlier selections), including dashboard provisioning, grid layout, query coverage and alert-series checks. The workflow parser accepted all nine jobs. The artifact filter accepted one valid synthetic example and rejected nine invalid inputs. These examples were not saved as delivery receipts.

The native rule fixtures contain 28 alert assertions and 11 dashboard result checks. **Generated, not executed locally:** Docker, `promtool`, `amtool` and the live monitoring stack are unavailable. No hosted CI run was requested. Require a successful run for the candidate SHA and independently verify the protected staging receiver before rollout.

## Release blockers and next evidence

The [migration check](release-candidate.md#migration-verification) now preserves the original baseline and verifies the current schema separately. All 193 migration checksums and 10,441 expected columns matched the existing disposable database. A new hosted replay and upgrade rehearsal are outstanding. The [owner decision table](../ops/owner-tickets/FF-2026-12-13-licensing.md) allocates all five remaining freeze overages by wave; none have been approved.

| Responsible reviewers | Open gate | What closes it |
|---|---|---|
| Product and engineering owners | Feature freeze | Resolve the [owner ticket](../ops/owner-tickets/FF-2026-12-13-licensing.md) through review. Measured/ceiling: models 904/894, services 536/527, paths 2,089/2,068, operations 2,583/2,554, pages 354/353. No ceilings were raised. |
| Release engineering | No identified staging deployment | Select a reviewed release SHA, staging domain, channel, tenant and product. Verify deployed image identities, routing, lifecycle, alert delivery and rollback. |
| Infrastructure and operations | Production-shaped config failed locally | The normal local environment reported `manifest`, `origin`, `private_storage` and `scanner`; zero configured sales rules is intentional. Supply reviewed staging settings through approved operational channels. Certify storage, archive scanning, mail acceptance and bounce handling. |
| Finance and provider owners | Internal matches are not bank receipt | Independently verify provider callback replay, chargebacks, mixed baskets, disputed or reversed settlements and tax/fee attribution. Obtain channel-specific sandbox evidence before enabling that channel. |
| Operations and QA | Recovery and scale | Rehearse recovery of private objects, key versions and queues with isolated writers. Verify hosted sequence continuity and alert delivery, rehearse rollback and measure steady and burst targets on representative staging data. |
| Product, privacy and integration owners | Pilot boundaries | Review transfer continuity, exceptions and appeals, export retention, subscription consent, native SDK interoperability and real webhook delivery. Offline licensing needs a separate revocation policy and approval. |

The offline check returned `BLOCKED`, `productionAuthorized: false` with `target`, `staging-deployment-evidence`, `storage`, `email`, `config` and `licensing-run` missing or invalid. No channel was selected, so this list does not count any gateway as certified. Even a complete artifact set permits **human review only**.

## How to repeat the checks

Use the [deployment runbook](deployment.md) for preflight, the destructive **disposable-only** recovery rehearsal and the protected staging evidence directory. Never substitute local snapshots or synthetic test files for hosted evidence. Keep raw backup files and provider artifacts out of version control.

Use separate disposable databases for licensing and finance. Run each selection from `backend/` in its own Bash shell with the corresponding test environment loaded.

```bash
# Loopback wmpc_license_test and isolated test cache only
WMPC_ACTIVATION_DB_TESTS=1 WMPC_LICENSE_DB_TESTS=1 WMPC_LICENSE_RACES=1 \
  npx vitest run tests/licens*.test.ts tests/sweepSchedulerWiring.test.ts tests/dr{Integrity,RestoreDrillScript,Sequences}.test.ts --maxWorkers=1
```

```bash
# Separate disposable finance suite database only; never point at a storefront
node -e "const u=new URL(process.env.DATABASE_URL); if(u.hostname!=='127.0.0.1'||u.pathname!=='/wmpc_suite')process.exit(1)" && \
WMPC_RUN_DB_TESTS=1 npx vitest run tests/vendorPayout*.test.ts tests/vendorSettlement*.test.ts \
  tests/{tenantIsolationEscrowLifecycle,orderIdempotencyScoping,orderReadScoping,cartRefund,taxEngine,dispute,supportIncidentWorkflow,notificationCenterHistory,productGuide,notificationQueueDecoupling}.test.ts \
  --maxWorkers=1
```

Follow the [native SDK prerequisites](../../sdk/licensing/README.md#verification) and run `tests/platformSdk.test.ts` alongside the installation suite. From `frontend/` run `npx vitest run tests/components/{Licen*,SupportRatings,Agreements,TeamSeats,Ownership,Transfers}.test.tsx --maxWorkers=2`. From the repository root run `npm run freeze:check` and record the result without modifying the baseline.
