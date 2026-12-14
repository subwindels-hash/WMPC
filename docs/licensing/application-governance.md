# D7.8 · Persistent licensing applications — design review

**Decision requested: approve or revise a sandbox-only persistence design. No schema or runtime change is approved.** The [temporary dashboard](developer-sandbox.md#application-management) still expires records after 30 minutes. Its handles, application names, reports and review codes are not verified identities, product grants or attested evidence. Do not import them. A developer must register again under an authenticated tenant identity.

**Recommendation:** one immutable holder, one product, one environment per application. Store revisions and decisions separately. Treat approval as a recorded decision, not an enduring entitlement. Recheck current authority each time the application is used. If the seller withdraws consent, a previous green review must not keep access alive.

## Decisions before implementation

| Owner | Proposed decision | What remains blocked |
|---|---|---|
| Product and seller operations | One existing managed digital product per application. The developer and seller must be independent. No seller self-consent, ownership transfer or multi-product grants in v1. | Registration and seller workflow |
| Identity and enterprise | Personal user or active `Organization` with a named `OWNER` membership. Require an explicit tenant-bound developer capability. No inherited permissions from gift cards, plugins, team seats or organization JSON. | Principal resolution and organization enrollment |
| Trust and operations | Separate application reviewer, suspension operator and controlled runner. No implicit super-admin exception. Define who can provision, rotate and remove these grants. | Permission provisioning and review queue |
| SDK and platform | Approve runner identity, evidence format, build provenance, invalidation policy and maximum age. Suggested pilot lifetime: 24 hours from completion, exclusive end. | Evidence acceptance and effective approval |
| Privacy and legal | Approve event retention, erasure handling, legal hold and access to case references before collecting durable records. | Audit storage and export |
| Database and freeze owners | Authorize the new tables, parent indexes, lock budget and release scope below. Record a separate decision against the exact reviewed commit. | Migration authoring and merge |

These are **pending decisions**, not seeded permissions or extensions of the [existing exception](../ops/owner-tickets/FF-2026-12-13-licensing.md).

## What exists and what must not be reused

- [Developer domain](../../backend/prisma/domains/09_platform_ecosystem_extensibility.prisma): `DeveloperAccount.user_id` is globally unique and `tenant_id` nullable. `verified`, `production_access_requested_at` and issuance settings participate in [gift-card governance](../../backend/src/services/giftCardApiAdmin.service.ts), not per-product licensing consent. Do not upsert that row, increment `apps_count` or change gift-card approval. `DeveloperOrganization.members` is JSON; `PlatformExtension` has a global slug and defaults active. Neither supplies the required membership history or tenant-scoped decisions.
- [Organization directory](../../backend/prisma/domains/12_standards_delivery_framework_gift_store.prisma): use the typed organization and membership rows, following [team checks](../../backend/src/services/licenseTeam.service.ts). Both user and membership must match the selected tenant and organization. Pin the **membership ID**, not just the user ID. Deleting and rejoining must not restore authority. No equivalence by name or numeric ID with `DeveloperOrganization`.
- [Product](../../backend/prisma/domains/02_core_commerce_engagement_logistics.prisma) `vendor_id` references a user. Join [DigitalProduct](../../backend/prisma/domains/04_nigerian_services_store_builder_creator.prisma) on product **and tenant**. Require a current active seller, active non-demo digital product and `managed_licensing=true`; never flip that flag to admit an application. `license_enabled` alone does not qualify. Only synthetic fixtures are eligible in development.
- [Licensing router](../../backend/src/routes/licensing.routes.ts) already uses tenant context with `platformRole: null`, explicit staff tenant selection, case reasons and idempotency keys. Reuse those patterns. [General RBAC](../../backend/src/middleware/rbac.middleware.ts) permits a `SUPER_ADMIN` shortcut. Do not rely on middleware alone for these decisions. Re-read permissions, identity and conflicts in the transaction. No changes to unrelated staff workflows.

## Proposed authority contract

Every human write requires an active, verified, non-demo user in a concrete tenant, purpose-bound fresh confirmation, explicit permission, current sequence and an idempotency key. Resolve actors on the server. A developer is a capability, not a proposed new global role. A runner is a dedicated workload principal, not a staff user. Its equivalent to fresh confirmation is a verified, scoped job attestation. Never let a request choose its actor, owner status, verdict, evidence source or permission flags.

| Principal | Proposed licensing permission | Allowed scope |
|---|---|---|
| Personal holder or pinned organization owner | `manage_application` | Register, read own app, edit, request checks, submit, withdraw, revoke and inspect own redacted readiness. No seller consent or staff decisions. |
| Current vendor for the bound product | `link_application` | Read minimum requested scope and revision, consent or revoke. No access to other applications or developer account details. |
| Controlled runner | `attest_application` | Append a bound result for a previously issued job only. No interactive login, marketplace credential or independent power to approve. |
| Independent tenant admin | `read` + `review_application` | Read submitted cases with a reason, return for changes or approve the exact submitted result. No editing or running tests on behalf of an applicant. |
| Independent tenant operator | `read` + `suspend_application` | Suspend, reopen to draft, or permanently revoke with a reason. No approval through this permission. |
| Other users, unscoped staff, machine API clients, local dashboard | None | No visibility or writes. A missing or cross-tenant resource is indistinguishable from an absent one. |

Separate the actors by stable principal ID, not the active role label. Exclude the holder, organization members, authors, seller participants, submitter and any recorded conflicted participants from review. Resolve both current and historical conflicts; missing directory or conflict data blocks positive decisions. A seller cannot consent to their own application. Staff case access must itself be auditable. Do not expose personal directory rows to reviewers.

### State and evidence

```text
DRAFT ──seller consent──> CONSENTED ──attested pass──> READY
READY ──holder submits──> SUBMITTED ──independent review──> APPROVED (sandbox only)
SUBMITTED ──withdraw / return──> new DRAFT
any live state ──operator stop──> SUSPENDED ──reopen──> new DRAFT
any nonterminal state ──authorized revocation──> REVOKED (terminal)
```

- Initial registration creates revision 1 and event 1 atomically. Editing a non-submitted, non-suspended live application creates a new draft. Returning, withdrawing or reopening also creates a new revision, even if the configuration is unchanged. No previous consent, evidence or decision follows it. Holders cannot edit around suspension. A revoked application cannot be reopened or re-created by replay.
- Bind a versioned canonical digest to tenant, app UUID, revision, holder kind and ID, representative membership if applicable, product, seller, environment, requested scopes, SDK/runtime version, build digest and test plan. Resolve product eligibility independently of the digest. Changing any bound fact requires a new revision or, for a new holder/product, a new application.
- A controlled job binds a unique run ID to that digest and seller consent event. Require the approved profile, ordered nine checks, protocol results, verified teardown, exact build, issuer, completion and expiry. Bind the submission and decision to the same run. A failed or newer attempt invalidates earlier readiness; a late result must not supersede a newer attempt. Do not accept a browser JSON report, an arbitrary ZIP, a badge, a local CI log or a D7.7 review code. The current source SDK matrix is **not** proof of a third-party application build.
- `APPROVED` is historical. Effective sandbox use additionally requires an enabled tenant pilot, current holder, seller, product, unwithdrawn consent, independent valid decision and current passing evidence. Re-evaluate at use, not just in a background job. Expiry, transfer, removal, product disablement or a missing dependency denies use immediately; record invalidation and require a fresh cycle before restoration. Detect remove/re-add through durable authority generations or lifecycle events. **If these cannot be provided, keep the pilot closed.** Suspension and revoke must work when the runner is down or the pilot is off.
- No production state or promotion action. A future production request would require a separate environment record, independent seller and staff decisions, policy review and rollout approval. Never derive it by changing `environment` on a sandbox row. Do not modify [sales, package or recovery gates](../../backend/src/config/licenseRollout.ts), trigger external delivery, issue credentials, or alter customer use, support or paid updates. Stopping this control plane must not strand existing customers.

## Proposed persistence and transactions

Three new logical models; names and columns are review proposals, **not** Prisma declarations or executable DDL. Use non-null tenant IDs, UUID public identifiers, database timestamps and constrained state strings. No global slug or cross-tenant lookup.

| Model | Keys and data | Invariants and read paths |
|---|---|---|
| `LicenseApplication` | PK `(tenant_id,id)`; tenant-local canonical slug; personal user **xor** organization ID; product ID; `SANDBOX`; current revision, sequence and state | Unique `(tenant_id,slug)`. Immutable tenant, holder, product and environment. Index by tenant + holder and tenant + product. The current projection must agree with its latest committed event. |
| `LicenseApplicationRevision` | PK `(tenant_id,app_id,revision)`; author, representative membership, seller, configuration schema, normalized scopes, SDK, build/test profile and digest | Composite FK to application. Append only, one successor per version. Include revision in the digest so identical configurations cannot reuse earlier consent. |
| `LicenseApplicationEvent` | PK `(tenant_id,app_id,seq)`; revision, kind, prior/next status, actor kind and ID, reason code, opaque case reference, decision/run references, digest, relevant timestamps | Composite FK to revision. Write-once event ID; unique tenant/run for terminal attestations, one staff decision per submission, ordered history and tenant review queue index. Keep outcome summaries, not full payloads. |

Use deferred consistency checks for the parent pointer and initial event. Disallow updates/deletes of versions and events to runtime roles. No cascading deletion of historical evidence. Use bounded typed event fields; retain no raw SDK logs, contact details, secrets, files or free-form review text. Audit access is separate from modification history. A retention exception must be implemented through an approved maintenance process, not through ordinary application access.

**Write protocol:** resolve the tenant and purpose, then open one tenant-scoped transaction. Lock parent facts in a documented order shared with existing owners (identity and membership, product and digital product, application, revision and run). Re-read grants and authority under those locks. For creation serialize same-tenant slug claims by unique constraint. Reuse `LicenseRequest` only after confirming non-unit operation compatibility, retention and receipt semantics; it is not the permanent event log. Scope receipt to tenant, principal, operation and key, hash the normalized request including expected sequence, and point to the immutable event UUID. Recheck visibility before replay. Identical retry returns the original receipt without repeating the effect; different payload conflicts. Stale `If-Match` fails without writes. Append event, update projection by compare-and-swap and commit the receipt together. Never hold database locks while running an SDK or waiting on a reviewer.

**Reads:** always use the authenticated tenant context, explicit predicates and constrained projections. Partition developer, vendor and staff queries. Paginate by stable sequence or `(time,id)`; never return runner internals. Use private no-store responses. No generic admin proxy or reviewer-by-code API. Proposed command boundaries are registration/configuration, seller consent, job result, submission, staff decision and stop. HTTP routes, UI and deployment remain separate review items.

## Migration review at baseline 197

On 2026-12-13 the clean replay and populated local upgrade each had the same 197 finished, non-rolled-back migration names as the [contract](../../backend/prisma/migration-contract.json), ending at `20261214003000_license_enterprise_archive`. A [metadata-only query](../../backend/scripts/license-dashboard/governance-review.sql) in read-only transactions returned identical results on both PostgreSQL 17.10 databases. No application rows were scanned. This is a baseline inspection, **not** a migration rehearsal or verification of policy behavior.

| Existing relations | Tenant required | RLS enabled / forced | Unique `(tenant_id,id)` pair |
|---|---|---|---|
| `users`, `developer_accounts`, `developer_organizations`, `organizations`, `organization_members`, `products`, `digital_products` | No | Yes / no | No |
| `license_requests` | Yes | Yes / yes | Not applicable: composite receipt key, no `id` |

**Consequence:** a proposed composite foreign key cannot simply reference these parents today. A global ID alone does not check tenant equality. The recommended migration sequence, once authorized:

1. **Preflight.** Recheck migration contract, exact parent columns, indexes, null tenants, membership churn, product transfers, write rates and blocking transactions on an authorized copy. Do not assign a default tenant or backfill from gift-card approvals. Estimate disk, replication and lock costs. Agree parent deletion semantics with identity and commerce owners.
2. **Parent keys first.** For selected references only, prepare unique `(tenant_id,id)` indexes on users, organizations, memberships and products. Do not index unrelated developer tables. Use reviewed online builds outside transaction blocks where required; handle invalid/interrupted indexes explicitly. Validate the membership-to-organization and product-to-seller facts under lock, not by permanently freezing seller or membership history. A hard FK on a deletable membership can block offboarding: retain its historical ID as evidence and revalidate live membership instead unless directory owners approve a durable tombstone. Omit that parent index if no FK uses it.
3. **Empty child tables.** Add tenant-qualified constraints, non-null tenant FK, role-specific minimal privileges and forced RLS with matching `USING` and `WITH CHECK`. Missing tenant means no rows; no platform-role shortcut. Enforce append-only rules and projection/event consistency. Keep writers, readers and runner disabled. Zero historical imports. Use new migrations only; never rewrite the existing contract.
4. **Rehearse.** Run clean replay and populated upgrades, old-client coexistence, restricted-role tenant isolation including null contexts, parent transfer/offboarding, schema drift, repeated receipt, simultaneous approval/return and revoke/use races. Confirm one ordered outcome, no orphaned evidence and no change to gift cards, customer licensing or commerce. Kill the worker during teardown; no pass may be recorded. Restore a backup into isolation and reconcile projection to events before allowing readers.
5. **Rollback.** Disable positive decisions and new jobs first, preserve stops and historical reads. Reject late attestations. Revert application code without dropping event data. Repair forward; do not remove validated constraints, applied migrations or audit history during an incident. Rehearse recovery and obtain separate operational approval.

**Freeze impact:** this review adds zero counted business models, services, routes, operations or pages. The current branch still exceeds its ceilings by **10 models, 9 services, 21 paths, 29 operations and 1 page**. A future three-model persistence slice alone would raise the model count from 904 to 907 against 894 if nothing else changed. That is a forecast, not an approved exception. Recount service/API/UI scope separately before implementation.

## Executable review and limits

The [test-only model](../../backend/tests/fixtures/applicationGovernance.ts) and [decision tests](../../backend/tests/applicationGovernance.test.ts) evaluate trusted hypothetical facts. `CHECK` evaluates current sandbox readiness without writing an event; `stepUp` represents fresh actor assurance, including a workload check for the runner. `active`, `valid`, `eligible`, `passed` and `digest` summarize checks that do not yet exist as a persistent pipeline. The tests do not authenticate people, validate signatures, run SQL transitions, enforce RLS or prove race safety. Do not import the model into runtime code.

From `backend/`:

```sh
node_modules/.bin/vitest run tests/applicationGovernance.test.ts tests/licenseApplications.test.mjs tests/licenseConformance.test.ts
npm run -s db:migrate:baseline:check
```

**Next decision:** obtain written identity, seller, privacy, database and freeze-owner dispositions. Only then prepare an additive migration candidate and run the database acceptance plan. No production enrollment is part of this decision.

## D7.9 · Disposable registry rehearsal

**Test fixture only.** The local `registry` scenario exercises the proposal against PostgreSQL without adding a migration, a deployed service or a marketplace endpoint. Committed rows survive new connections **within one run**, not the destruction of the cluster. The temporary browser dashboard is unchanged and does not connect to this database.

### Run and verify

Use the [clean local host prerequisites](developer-sandbox.md#local-quick-start) with OpenSSL and the TypeScript worker. Run from `backend/`:

```sh
npm run -s license:sandbox -- registry
```

Require exit status 0 and this redacted final result:

```json
{"environment":"SANDBOX","productionAuthorized":false,"passed":["registry"],"reset":true}
```

`registry` is opt-in and must run alone. It is absent from the default three scenarios. The [launcher](../../backend/scripts/license-sandbox.mjs) provisions fresh loopback storage, replays the existing migrations, starts its queue and selects only the registry exercise. `reset:true` by itself records cleanup, not passing assertions. A failure at `scenarios` is a failed run even if teardown succeeds. The existing `WMPC_SANDBOX_TESTS=1` Vitest selection includes the scenario and checks the exact output.

### What is exercised

| Boundary | Test and required outcome |
|---|---|
| Installation | In the test cluster only, create tenant-qualified parent indexes on users, organizations and products and three tables in `registry_lab`. Roll back the entire batch, then apply it again successfully over the populated fixtures. No changes to the Prisma migration chain. |
| Isolation | Two synthetic tenants register the same slug independently. A duplicate in one tenant fails. Under the restricted runtime role each table shows only the selected tenant; no selection returns no rows. Reject a foreign product, a foreign tenant insert and any production environment. |
| Integrity | The root points to an event sequence. Read status and version from that event. Deferred checks reject missing or rewound heads and revisions lacking their opening event. Runtime clients cannot update historical revisions or events or delete any registry records. |
| Registration and consent | Concurrent registration retries return one ID; four identical seller consent calls return the same sequence. Changed payloads cannot reuse the receipt. Reject another seller. A lost seller relationship prevents new evidence without disabling staff revocation. |
| Personal application | Run the TypeScript source client on loopback HTTPS for the registered fixture's product, outside the registry transaction. Complete setup and eight more checkpoints including expiry, renewal, signed delivery, release and recovery. Record `LOCAL_HTTPS` only after the generator and its worker finish. Reject a failed, mismatched or unclosed result. |
| Review and amendment | An injected failure after appending approval must leave the original sequence available. Recheck eligibility on a fresh connection; loss of reviewer verification denies use. Suspension blocks use. Reopen and edit create separate drafts. An aborted edit leaves no orphan revision. Old evidence cannot qualify the new version. |
| Conflict and offboarding | Additional `MODELED` runs isolate concurrency from SDK behavior. A repeated run ID fails. Two competing review outcomes yield one committed result and one stale writer. A check concurrent with revoke can observe the previous approval only if ordered before the stop. Replacing an organization owner membership with a new row for the same user cannot restore the pinned scope. Revocation is terminal. |

### Evidence limits

The [SQL fixture](../../backend/tests/fixtures/applicationRegistry.sql) is not suitable for deployment. It builds ordinary indexes on tiny tables, not online indexes on a live catalogue. The [transaction driver](../../backend/tests/fixtures/applicationRegistry.ts) opens a new connection per action, takes locks on live parent facts and then the application, and reads the head again after acquiring the lock. It uses event-scoped receipts rather than extending the marketplace request journal. The database constrains tenant and ledger integrity; the [decision model](../../backend/tests/fixtures/applicationGovernance.ts) evaluates simulated capabilities. SQL alone is not an actor authorization layer.

The driver uses real synthetic user, membership, seller and product rows but supplies role capabilities, fresh confirmation and runner identity in the test. Neither profile proves a third-party build, validates a production attestation or authorizes access. The result marked `worker_closed` covers the SDK worker, not the outer database or queue. Only the launcher can confirm final disposal. No signed evidence ingestion, persistent UI, authority-generation tracking, durable audit retention, cross-replica workload, backup restore or online upgrade is claimed.

**Handoff:** review the outstanding decisions above before authoring a persistent migration. In particular, decide whether event-bound receipts are acceptable, how to preserve revocation across authority loss and restoration, and how a trusted runner will bind an approved build and full cleanup to a job. Do not copy the fixture schema into a migration or import local review evidence.

## D7.10 · Registry recovery

The [Registry lab](developer-sandbox.md#registry-lab) is a second consumer of the disposable fixture. The development adapter binds different browser handles to developer, seller, reviewer and operator roles. It consumes invitations once and serializes commands per worker. One revision can authorize at most one write. The runner is internal: the browser cannot supply a pass, identity, digest or attestation. This simulates separation of duties, not distinct humans or authenticated admin access.

Each live refresh with command budget opens a fresh tenant-scoped connection. One statement reads the application, revision bindings and events. The driver checks the original holder, membership, representative, seller, product and SDK scope. The [replay verifier](../../backend/tests/fixtures/registryAudit.ts) checks the head, consecutive sequence, expected role, predecessor, revision, worker completion and run continuity. Missing or inconsistent history stops projection. Approval also requires a fresh policy check. An expired budget permits only the last snapshot, leaving or ending the session.

| Failure | Expected result |
| --- | --- |
| Before submission commit | Injected exception rolls back writes. Replay still ends at Ready. A retry can submit. |
| After commit, before the reply reaches the tab | Refresh returns Submitted with one submission. The old revision cannot write again. |
| Two roles write at one revision | One write wins. The other receives a busy or stale conflict and must refresh. The independent D7.9 scenario exercises SQL-level races. |
| Worker or host lost | No durable resume. Discard the lab and start again; never import a downloaded snapshot as authority. |

The JSON export includes local readiness and redacted governance events, not the slug, accounts, invitation codes, receipt tokens or identifiers. Nine checks describe the current revision's source SDK run, not continued approval. Only an explicit successful host teardown verifies final cleanup. No migration, live identity, trusted build, durable approval or production enrollment is introduced.

## D7.11 · Operational readiness assessment

**Decision: ready for owner review, not for permanent storage or deployment.** On 2026-12-13 the isolated PostgreSQL drill restored and reconciled eight applications and 21 committed events across two tenants. The launcher confirmed disposal. The counts describe the snapshot, before the final authority-loss exercise. They are not throughput targets.

| Question | Local evidence | What remains unproven |
| --- | --- | --- |
| Can a writer restart safely? | A dedicated [consent writer](../../backend/tests/fixtures/registryWriter.mjs) exited by forced termination before commit, then again after commit. A third process found exactly one receipt. After restore, the ordinary driver replayed it without moving the approved head. | A full service restart, distributed job recovery, dashboard continuity or recovery of the SDK runner itself. |
| Can competing applications make progress? | Eight independent transactions contested four applications. Each pair produced one consent and one stale result. A separate blocked row lock timed out at a test setting of 100 ms. Consent succeeded after the lock was released. | Sustained load, pool sizing, multi-replica behavior, performance percentiles or a production timeout budget. |
| Can the registry be rebuilt without weakening tenant checks? | The [recovery drill](../../backend/tests/fixtures/registryRecovery.ts) captured a repeatable-read logical snapshot, emptied only the three fixture tables and replayed ordered events to reconstruct heads. It flushed deferred constraints under each tenant's row policy before switching tenants. An interruption in tenant two rolled back both tenants. | Recovery from loss of the cluster, parent accounts, products or schema. Those remain in place during the drill. No external backup is created. |
| Can we detect missing or stale history? | An older snapshot predating a revocation and a modified snapshot failed the latest SHA-256 comparison. Even with a recomputed checksum, a missing final event failed the reconstructed-head comparison. A valid restore matched the original snapshot and passed independent scoped event replay. The revoked application could not reopen. | The pin is held in the same process. It is not an independent trusted record of the latest state. A matching checksum alone cannot establish freshness or authenticity. |
| Does historical approval imply current authority? | One real TypeScript HTTPS run supplied the evidence. Advancing only the fixture policy clock beyond 24 hours denied submission and later denied effectiveness after restore. Disabling the reviewer denied effectiveness. Explicit suspension remained binding after reviewer eligibility returned. | A production evidence lifetime, authenticated identities, signed build provenance or permanent invalidation after authority loss **without** an explicit stop. |

### Owner review checklist

1. **Database and operations:** Agree on maximum tolerable data loss and recovery time. Specify how to restore parent facts and registry history to a consistent point, replay later revocations and verify independent freshness records before reopening access. Require a restore on a separate host and a sustained concurrency test before release.
2. **Identity and trust:** Decide whether loss of eligibility permanently invalidates earlier decisions. Define how to record authority changes and recheck reviewer, seller, organization and runner grants after recovery. Until then, treat unresolved authority as a denial.
3. **Privacy and SDK owners:** Specify snapshot encryption, retention, deletion, who may restore and audit, and which authenticated build and cleanup evidence is acceptable. The local aggregate report is not a grant or a backup.
4. **Architecture and freeze owners:** Resolve the [pending decisions](#decisions-before-implementation) against the exact candidate before authoring migrations or changing production routes. This drill does not alter the freeze or migration baseline.

[Run the drill and interpret failures](developer-sandbox.md#registry-resilience-drill). The local dashboard still has the lifetime and identity limitations described in [D7.10](#d710--registry-recovery).

## D7.12 · Two-cluster disaster recovery

**Local result: both tenants recovered with no missing checkpointed events.** The [standalone drill](developer-sandbox.md#two-cluster-recovery-drill) uses two independently initialized PostgreSQL systems on the same test host. The launcher checks distinct system identifiers and replays all 197 migrations on each. It stops and removes the source data directory before creating the destination. This is a cold recovery rehearsal, not live failover.

### Observations from one run, 2026-12-13

| Measurement | Observed | Interpretation |
| --- | ---: | --- |
| Recovery interval | 10,302 ms | From initiating source shutdown through deletion, target initialization, migration replay, recovery tests and launcher verification. Excludes source preparation, outage detection, traffic switching and final disposal. |
| Target fixture interval | 243 ms | Subset of recovery: read and validate backup, load selected parents, install test schema, exercise two failed restores, replay and reconcile. Not a separate time to add. |
| Snapshot / final ledger | 53 / 55 events | Two revocations committed after the snapshot, one per tenant, including an approved organization application. Both were recovered. |
| Missing events | 0 of 55 | Relative to the last independently checked heads of 25 applications. No writes after the checkpoint were simulated. This is not a guaranteed recovery point. |
| Concurrent writers | 4 processes, 4 database sessions | 240 synchronized rounds over 11,722 ms, paced with 40 ms between rounds. The test verified the four named sessions closed. |
| Receipt handling | 24 writes, 936 replays | Each group of four submitted the same consent receipt ten times for one application. All 960 requests completed; each receipt produced exactly one new event. |
| 95th percentile latency | 15 ms | Local parent-to-worker IPC and transaction round trip, excluding inter-round pacing. Not an HTTP or production capacity estimate. |

### Recovery checks

- The [fixture](../../backend/tests/fixtures/registryDisaster.ts) captures the registry and a fixed set of synthetic tenant, role, user, organization, membership, product and digital-product fields in one repeatable-read transaction. It does not back up account credentials, permissions, orders, payment records, licenses or key material. Recreated users have disabled password placeholders.
- The snapshot and later revocations are separate. The [launcher](../../backend/scripts/license-sandbox.mjs) holds their checksums and the final registry checksum outside both databases. Independently of the restore routine, it reads tenant-scoped application heads, decisions, revision and receipt digests before shutdown and compares them against the destination using a new connection. The launcher and both systems share a trust boundary, not an independent signing or off-host backup service.
- The destination verifies the selected parent fields and resets their ID sequences. Base registry replay and the revocation updates must commit together. Omitting one revocation or changing reviewer eligibility deliberately fails the comparison and rolls back the registry transaction. The correct replay must reconstruct all histories under tenant row policies. Neither a stale approval nor an incomplete restore is accepted as a pass.

**Remaining decision:** database, trust and operations owners must set recovery targets and approve independent checkpoint custody, off-host backup storage, replay of later changes to parent authority, write fencing during cutover and sustained representative load testing. There was no simultaneous serving from two clusters, live traffic, network partition, full host failure or production restore. No permanent persistence or freeze exception is implied.

## D7.13 · Streaming failover and continuity

**Local result: the registry test client resumed writes after a controlled primary failure.** Both tenants' histories matched after promotion and after the former primary endpoint rejoined. The drill lost none of the ten expected committed events. This is a same-host test of PostgreSQL physical replication, not a live marketplace switchover.

Unlike the independently initialized systems in D7.12, the two PostgreSQL instances in this drill share a physical database lineage. The [launcher controller](../../backend/scripts/license-continuity.mjs) copies a clean, stopped cluster after migration replay. One copy becomes a hot standby, and a second remains offline for rebuilding. The two running instances use separate data directories and loopback ports. The fixture has no external control endpoint.

### What the drill verifies

| Stage | Required observation |
| --- | --- |
| Normal operation | The [registry client](../../backend/tests/fixtures/registryContinuity.ts) completes the TypeScript HTTPS lifecycle for an organization application. The reviewer approves it. A second tenant consents to a personal application with the same slug. The standby accepts reads but rejects writes. |
| Replay lag | Pause WAL replay, revoke the personal application and disable the organization reviewer on the primary. The standby still shows the earlier ledger. The controller refuses the requested cutover. The original primary remains available. |
| Catch-up | Resume replay, verify both tenant histories and compare the standby's replay position with the primary's flushed WAL position. Promotion is refused while the primary is running, even when caught up. |
| Failure and fencing | Hold an uncommitted attempt to restore reviewer eligibility. Stop the primary in immediate mode. The client detects a connection error. The controller requires a completed stop, an absent server PID file, a refused connection to the old endpoint and sufficient replay before promotion. An attempted write to the old endpoint fails. |
| Reconnection | Promote once and redirect the registry fixture's new connections. A duplicate promotion request is refused. Compare the full registry snapshot and recheck both decisions. The revoked application cannot reopen, and the old approval is ineffective despite the interrupted reviewer change. An operator can still suspend it. Reinstating reviewer eligibility does not undo suspension. |
| Former primary | Discard the stopped node's stale files. Restore the clean offline seed at its original endpoint **as a standby**, then stream the promoted node's retained WAL. Verify the suspension, reject writes there and observe a subsequent reopen on the new writer. The rebuilt follower receives this later draft revision. Independent event replay ends at Draft without current evidence in one tenant and Revoked in the other. |

### Observed timings, 2026-12-13

| Report field | One local run | Measurement boundary |
| --- | ---: | --- |
| `detectedMs` | 27 ms | Test failure request to the existing PostgreSQL client's disconnect notification. |
| `promotedMs` | 222 ms | Immediate stop command to the controller confirming the promoted server is no longer in recovery. |
| `interruptionMs` | 308 ms | Failure request to the first successful registry write, including replay checks, fencing, reconnection and policy checks. |
| `rejoinMs` | 397 ms | Rebuild request to the former endpoint reaching the promoted writer's sampled flush position. The writer remains online during this stage. |

The first three intervals overlap. Do not add them or interpret them as a production availability target. The final ledger contained eight events committed before the interruption and two afterward.

**Operational limits:** the drill pauses new committed writes before sampling the final WAL position. Streaming is asynchronous; an uncontrolled crash during replication lag can lose writes. The process-level fence is valid only for the two local instances owned by the launcher. This does not validate network partitions, independent failure domains, a quorum or external fencing service, host loss, automatic marketplace connection-pool routing, or a sustained production workload. Rebuilding requires the clean seed and enough retained WAL. The test does not merge divergent timelines or automatically switch traffic back. [Owner decisions](#decisions-before-implementation) remain pending.
