# Licensing release readiness · 13 December 2026

[D7.31 Cold-start recovery](acceptance.md#d731--cold-start-recovery) · Stop the coordinator, witness and independent anchor, then reconstruct and verify their records before continuing.

[D7.30 Coordinated rollback protection](acceptance.md#d730--coordinated-rollback-protection) · Restore matching but outdated copies of both recovery histories and check them against an independent process.

[D7.29 Durable witness recovery](acceptance.md#d729--durable-witness-recovery) · Stop both the coordinator and witness at three decision points. Check their separate records before allowing recovery to continue.

[D7.28 Journal rollback protection](acceptance.md#d728--journal-rollback-protection) · Compare the journal with a separate witness so a valid but outdated decision cannot authorize promotion.

[D7.27 Recovery coordinator loss](acceptance.md#d727--recovery-coordinator-loss) · Restart the coordinator during takeover and after promotion, then verify that PostgreSQL resumed replay only once.

[D7.26 Concurrent recovery](acceptance.md#d726--concurrent-recovery) · Race two recovery supervisors, terminate the first owner and verify that only the successor can promote its database.

[D7.25 Checkpoint crash recovery](acceptance.md#d725--checkpoint-crash-recovery) · Interrupt four stages of a custody update and verify that only a confirmed retry can reopen the service.

[D7.24 Key-service recovery](acceptance.md#d724--key-service-recovery) · Restart the temporary key service twice, reject unsafe records and check revocations and audit continuity.

[D7.23 Recovery after worker loss](acceptance.md#d723--recovery-after-worker-loss) · Restore encrypted PostgreSQL media after the backup process exits, interrupt a restore worker and retry with a fresh grant.

[D7.22 Encrypted recovery](acceptance.md#d722--encrypted-recovery) · Rehearse a PostgreSQL restore across two temporary key versions and verify that invalid keys and modified backups are rejected.

[D7.21 Backup integrity](acceptance.md#d721--backup-integrity) · Test missing WAL, a corrupted backup, an early restore point and a mismatched checkpoint before promoting a verified spare.

[D7.20 Point-in-time recovery](acceptance.md#d720--point-in-time-recovery) · Restore post-backup transactions from archived PostgreSQL WAL, interrupt the first attempt and verify the retry.

[D7.19 Enterprise database restore](acceptance.md#d719--enterprise-database-restore) · Run a disposable PostgreSQL cold restore and download the checked results from Release readiness.

[D7.18 Enterprise recovery](acceptance.md#d718--enterprise-recovery) · Rehearse six controls in the Acceptance desk or run the offline fault matrix. Synthetic checks are separate from staging evidence.

[D7.17 Acceptance desk](acceptance.md#d717--acceptance-desk) · Use `/#acceptance` for candidate drift, local evidence and SDK bundle checks, and redacted reviewer downloads. No file upload or production authorization.

[D7.16 independent acceptance](acceptance.md) · Candidate drift checks, pinned rollback evidence and native package requirements. No staging or production authorization.

[D7.15 owner review](owner-review.md) maps the six freeze waves to the proposed candidate and lists the independent approvals needed before staging.

## D7.14 · Release readiness dashboard

**Decision: blocked.** This is a new review of the developer licensing sandbox through migration 197. The earlier measurements below describe their own working tree and must not be added to this run. The dashboard is not a production health check and does not replace the [deployment runbook](deployment.md) or [scope ticket](../ops/owner-tickets/FF-2026-12-13-licensing.md).

### Collect and review

Use a prepared Linux x64 development host with the [five SDK workers](sdk-conformance.md) and enough space for the [continuity drill](developer-sandbox.md#streaming-continuity-drill). Run one collection at a time, from `backend/` without dotenv files:

```sh
npm run -s license:release-review -- --collect
```

The collector launches nineteen checks sequentially with fixed arguments and an isolated environment. It takes several minutes. The CLI prints a redacted technical JSON assessment. **A blocked review deliberately exits nonzero**: 1 for any failed check or command error, 2 if there are no failures but approval is still pending. There is no release-authorizing success mode. To read the latest local results without running the drills again:

```sh
npm run -s license:release-review
```

Open [the development dashboard](developer-sandbox.md#dashboard-quick-start) on port 4173 and select **Release readiness**, or use `/#readiness`. Filter by status, expand passed evidence, and review the owner and next action for each gate. **Refresh assessment** reads the latest saved inputs and measures the working tree's feature freeze again. It never starts tests, changes approvals or issues a production request. **Download executive brief** saves Markdown; **Download technical JSON** saves the same assessment with its validated evidence. Both include deployment prerequisites and rollback steps. Refresh before exporting.

### How the twenty-five checks are decided

| Gate | Pass criterion or unresolved requirement |
| --- | --- |
| Migration contract | The offline history and deterministic schema projection match the saved contract. This is not a live database check. |
| SDK conformance | All five distinct source clients pass protocol vectors, local HTTPS and teardown. This does not certify native packages. |
| Enterprise database restore | [Cold restore](acceptance.md#d719--enterprise-database-restore) matches all checkpoints, delegated permissions and wallet effects. Both financial faults must be detected and teardown must succeed. |
| Enterprise point-in-time recovery | [Archived WAL replay](acceptance.md#d720--point-in-time-recovery) reaches the named target twice, excludes the later marker, preserves the billing revocation and reconciles five orders. The local recovery budget includes the interrupted attempt. |
| Enterprise backup integrity | [Two-copy fault exercise](acceptance.md#d721--backup-integrity) rejects both damaged inputs and both unsafe promotion attempts. Only the verified spare reaches writable service. |
| Encrypted enterprise recovery | [Encrypted recovery](acceptance.md#d722--encrypted-recovery) authenticates the base and WAL across rotation, rejects invalid keys and tampered files, and promotes exactly one verified target. |
| Recovery after worker loss | [Independent workers](acceptance.md#d723--recovery-after-worker-loss) verify writer exit, an unavailable key service, grant refusals, cleanup after forced interruption and recovery on a fresh grant. |
| Key-service recovery | [Two service replacements](acceptance.md#d724--key-service-recovery) reject missing, partial, corrupted and stale records and missing or incorrect wrapping keys. Prior grant refusals and all 11 audit events must match. |
| Checkpoint crash recovery | [Four interrupted writes](acceptance.md#d725--checkpoint-crash-recovery) leave the first generation intact. The confirmed retry preserves prior grant refusals and all 12 audit events. |
| Concurrent recovery | [Two supervisors](acceptance.md#d726--concurrent-recovery) elect one owner. Only a verified successor can promote after the first owner and its paused database stop. Stale requests fail and the wallet checkpoint remains unchanged. |
| Recovery coordinator loss | [Two coordinator interruptions](acceptance.md#d727--recovery-coordinator-loss) preserve the successor decision. The replacement confirms the writable target without repeating promotion. Ledger and billing checks must pass. |
| Journal rollback protection | [An independent witness](acceptance.md#d728--journal-rollback-protection) confirms four decisions across three coordinator losses. Reject older, damaged or substituted journals and block requests when the witness is offline. |
| Durable witness recovery | [Three paired restarts](acceptance.md#d729--durable-witness-recovery) recover the witness from authenticated files. Disagreement with the journal blocks promotion. Require one logged resume statement and unchanged wallet and permission checks. |
| Coordinated rollback protection | [Three obsolete pairs](acceptance.md#d730--coordinated-rollback-protection) pass both local checks but fail the anchor comparison. Block requests while the anchor is offline and complete two interrupted confirmations without another promotion. |
| Cold-start recovery | [Restart all recovery processes](acceptance.md#d731--cold-start-recovery) and require explicit verified recovery before requests. |
| Application governance | The [standalone registry exercise](application-governance.md#d79--disposable-registry-rehearsal) passes and disposes its cluster. This is not authenticated marketplace review. |
| Registry recovery | The [logical restore](application-governance.md#d711--operational-readiness-assessment) verifies restart, consent retries, expiry, authority loss and both histories. |
| Cold recovery | [Two distinct clusters](application-governance.md#d712--two-cluster-disaster-recovery) agree on 55 committed events including both late revocations. |
| Streaming failover | The [standby exercise](application-governance.md#d713--streaming-failover-and-continuity) refuses lag, fences the writer, rechecks authority and reconciles ten events. |
| Feature freeze | Current surface counts must match the approved baseline including recorded exceptions. The dashboard does not edit ceilings. |
| Persistent registry design | Architecture and database owners must decide holder model, indexes, lock budgets and migration scope. |
| Identity and evidence policy | Trust, identity and privacy owners must approve authority, evidence lifetime, audit retention and erasure. |
| Native packages and hosted CI | Release engineering must resolve hosted checks and verify the exact installed artifacts, including native .NET 8. |
| Off-host recovery | Operations must verify independent backups, recovery targets, fencing and routing under representative load. |
| Deployment authorization | The release owner must record candidate identity, staging evidence, rollback rehearsal and explicit production authorization separately. |

`localPass` covers only the first nineteen rows. Owner decisions remain **pending by design**: this local tool cannot accept approvals, even if every automated gate passes. The decision stays `BLOCKED` and `productionAuthorized` stays false. Keep managed enrollment, package publication, external alerts and offline leases disabled. Do not change the freeze baseline to make the dashboard green.

### Evidence boundaries

The ignored local evidence directory holds `licensing-review-inputs.json`. Each collection starts a new record and publishes it atomically after each check. Missing and interrupted checks remain pending. Child failures, malformed schemas, unexpected fields, failed cleanup or inconsistent results cannot count as passes. A collection expires after 24 hours from its start. A changed [source fingerprint](../../backend/scripts/license-review/store.mjs) makes its local checks pending. The fingerprint covers selected backend, Prisma, test fixture, launcher and SDK sources, not the entire working tree, installed dependencies, compiled binaries or toolchains. The file is unsigned, mutable local evidence, not a trusted attestation or an authorization input. Use only the generated report for review; do not import dashboard portfolios or arbitrary files.

This workflow is separate from `license:readiness`, which checks a configured licensing environment. The [review implementation](../../backend/scripts/license-review/report.mjs) does not query that environment. The [earlier candidate assessment](release-candidate.md) remains historical evidence, not approval for this revision.

## Historical review through migration 193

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
