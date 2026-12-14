# D7.15 · Licensing owner review

**13 December 2026 · Development only · Release blocked.** Product and engineering need to decide which of six expansions belong in the candidate. The working tree exceeds five freeze limits. No exception, permanent registry, staging trial, production enrollment, permission grant, external delivery or offline lease is authorized here.

**Recommendation:** review financial reconciliation (B), holder continuity (C) and contract evidence (G) together before any paid trial. Keep new transfers, recurring collection, outbound hooks, exports and public package distribution off the critical path. Review the sandbox registry design separately; the SDK and recovery rehearsals do not require permanent application records.

## What changed against the freeze

These are differences from the **approved ceilings**, not the diff from the last merge. Each row needs an explicit include, defer or revise decision on the [freeze ticket](../ops/owner-tickets/FF-2026-12-13-licensing.md). All six are pending. Migration numbers are one-based positions in the [migration contract](../../backend/prisma/migration-contract.json), not a proposed deployment order.

| ID · accountable team | Migrations | Models | Services | Paths | Operations | Pages | Required review |
|---|---|---:|---:|---:|---:|---:|---|
| A · Marketplace | 170–172 | 2 | 1 | 7 | 8 | 0 | Privacy, support and seller operations: publication, rating eligibility, moderation and small groups |
| B · Finance | 173–176 | 0 | 0 | 0 | 1 | 0 | Payments, risk and orders: allocate and reverse a mixed basket exactly once; prove dispute holds |
| C · Identity | 177–187 | 1 | 3 | 5 | 9 | 0 | Enterprise, finance, privacy and support: current holder, old access removal, succession and wallet authority |
| D · Developer platform | 189 | 2 | 1 | 1 | 2 | 1 | Privacy, release engineering and operations: seller consent, delivery limits, package provenance |
| E · Billing | 188, 190 | 2 | 2 | 4 | 5 | 0 | Finance, legal, accessibility and brand reviewers: stop collection, isolate branding, preserve terms |
| F · Trust | 191–193 | 3 | 2 | 4 | 4 | 0 | Privacy, support, finance and analytics: appeal independence, suppression, retention and audit |
| **Unapproved** | | **10** | **9** | **21** | **29** | **1** | **No change to ceilings** |
| Measured / ceiling | | 904 / 894 | 536 / 527 | 2,089 / 2,068 | 2,583 / 2,554 | 354 / 353 | Enums 115 / 115; route modules 240 / 240 |

**188 is wallet support; 189 is webhooks.** Both have the same timestamp prefix. Use full names and checksums, not alphabetical wave labels. B adds POST on the existing payments path. F reuses reporting endpoints. G changes existing tables and handlers; a zero count does not mean zero release risk.

## Implementation and deferral decisions

A feature can be deferred for **use** without being removable from the **merge**. In particular, a disabled pilot still counts. If a wave is declined, prepare a smaller patch, map all callers and old stored states, replay clean and populated upgrades, regenerate clients and recount. Never edit applied SQL or drop functioning readers to meet a ceiling.

| Boundary | Can wait independently | Keep together or prove a replacement first |
|---|---|---|
| Foundation · 159–169 | New managed sales and outbound email | Plan snapshots, order binding, wallet and gateway settlement, issuance, activation, private delivery, support, renewal, notices and reporting. Accepted orders can settle after sales pause. Keep tenant isolation, shared Redis, key versions and private storage available. |
| A | Guide publication and ratings can each wait; review compatibility separately | `productGuide` and `ProductGuideRevision` depend on product visibility and buyer rights. `SupportRating` depends on resolved support cases and moderation. Release compatibility snapshots are not download grants. |
| B | New packages and upgrade quotes can wait | `order` and `paymentGateway` call `licensing`; staff payments and refund sweeps must agree on unit allocation. Keep dispute holds, replay and reversal effects for already sold lines, including changes. Never infer external settlement from wallet tests. |
| C | Separate rotation, linked recovery, delegated seats, organization purchases and transfers. Defer transfers first. | `licenseTeam`, `licenseAgreement` and `licenseTransfer` share current-holder checks. `LicenseAgreement` binds negotiated terms. Transfers require B, holder intervals and removal of old bindings across support, download, activation and billing. A status seat is not spending authority. |
| D | Guide page, SDK release, WordPress updater, webhook delivery and registry are separate decisions | `licenseWebhook`, `LicenseHook` and `LicenseHookDelivery` couple subscription consent to the outbox and scheduler. Preserve replay and withdrawal state. Keep the signed installation contract compatible even when publication is deferred. |
| E | Branding (`licenseBrand`, `LicenseBrandRevision`) does not require monthly collection | `licenseMandate` and `LicenseSupportCycle` require payer authority, consent, renewal pricing, notices, wallet settlement, STOP and reconciliation. Pause new collections without losing previous obligations. |
| F | Defer daily capture or export separately from case intake. Signals are advisory only. | `licenseCompliance` and `licenseActivity` persist `LicenseComplianceEvent` and `LicenseActivityReview`. Close or hand off appeals before disabling access or transferring. `LicenseDailyObservation` is historical, not current entitlement or settlement proof. |
| G · 194–197 | Defer new structured offers, not evidence for accepted ones | 194 personal acceptance → 195 independent policy review → 196 archived personal text and appeals. 197 enterprise offer text depends on C. Preserve amendment and recurring consent versions, prior readers, hashes and retry results. Never synthesize missing historical consent. |

**Shared code to review:** [licensing routes](../../backend/src/routes/licensing.routes.ts) cover 69 paths and 81 operations. The [policy router](../../backend/src/routes/policyManagement.routes.ts) also dispatches `LICENSE_PLAN` on existing version and approval endpoints. Review product detail, checkout, library, vendor, staff and developer clients together. The [scheduler](../../backend/src/jobs/sweeps.job.ts) runs mandate, notice/refund and webhook work separately from history capture. An empty sales allowlist is not a worker stop. See [storage and reconciliation](database.md), [architecture](global-architecture.md) and [rollout controls](deployment.md).

### Reproduce the review inventory

From the repository root, with locked dependencies installed:

```sh
npm --prefix backend run -s license:owner-review
npm --prefix backend run -s db:migrate:baseline:check
npm run -s freeze:check
npm --prefix backend run -s license:release-review
```

The [inventory generator](../../backend/scripts/license-review/owners.mjs) prints JSON with per-wave models, services, paths, methods and pages, SQL hashes for 159–197, all licensing operations, direct imports and setting **names** for selected backend files, UI files, tests and tooling. It compares the ticket with the working tree, generated OpenAPI and current ceilings. A null wave means an operation is not charged to the expansion, not that its behavior is unchanged. This is a source inventory, not a transitive dependency audit or a record of tests executed.

Inventory exit 0 means the attribution balances, **not** that freeze passed. Exit 1 means investigate drift or unavailable inputs. Review the actual diff for substitutions with equal counts. On this tree the last two commands exit 1: freeze fails; the historical D7.14 collection at 19:59 UTC had six local passes, one freeze failure and five pending controls. [Release readiness](readiness.md) now also checks the enterprise database restore. Refresh before relying on it. Do not treat that working-tree fingerprint as a signed release SHA.

## H · Persistent registry proposal — no migration requested for execution

Use the [governance design](application-governance.md) for schema and authority details. The disposable SQL fixture is not a deployable migration. The proposed three models alone would bring the count to **907 against 894**, before any service or HTTP expansion. Recount separately if a distinct receipt store is required.

1. **Architecture and identity:** choose a personal user or an organization represented by a current OWNER, never both. Require distinct seller consent, controlled runner, independent reviewer and stop authority. Recheck live membership, product ownership and grants even on replay. Sandbox approval never creates a production principal.
2. **Database:** before authoring SQL, agree parent deletion semantics, index space, lock and replication budgets. Existing parent tenant columns are nullable and lack unique tenant/ID pairs. Validate selected references on an authorized copy. Plan online unique parent indexes with interrupted-build cleanup. Never guess tenant IDs or block offboarding with an unreviewed membership reference.
3. **After written authorization only:** propose empty `LicenseApplication`, immutable `LicenseApplicationRevision` and append-only `LicenseApplicationEvent` with tenant-qualified keys, forced row security, minimal privileges and a checked sequence head. Commit event, projection and idempotency receipt together. No lab import. Keep jobs and access disabled. Bind a run to revision, consent, build and expiry; fail closed on stale evidence or lost authority.
4. **Acceptance and reversal:** rehearse clean replay, populated upgrade, old clients, missing tenant, conflicting decisions, revoke versus use, interrupted teardown and isolated restore. Compare every head to independent checkpoints. On failure stop jobs and positive decisions, reject late results, retain stops and history, and repair forward. No destructive downgrade.

## Decision register

**All A–N pending.** The six A–F rows above concern scope. The five dashboard controls group related decisions below; they do not replace the six votes. The inventory is read-only and never accepts approvals.

| ID | Accountable owner and reviewers | Evidence or decision required | Dashboard link |
|---|---|---|---|
| G | Commerce with legal, privacy, finance and database | Exact text, retry, appeal, retention, authorized retrieval and restored reconciliation for 194–197 | Release prerequisite |
| H | Architecture with database, identity, trust, privacy and freeze owners | Approve, revise or defer the design and separate migration scope above | Architecture |
| I | Privacy with trust, identity, legal and SDK | Name consent, review, suspension and revocation authorities. Specify evidence lifetime, audit retention, erasure, access logging and exceptions. The lab's 24 hours is not policy. | Authority |
| J | Release engineering with maintainers and independent build reviewer | Unblock hosted CI; verify installed TypeScript, Python, PHP, Java and .NET 8 packages and attest digests. Review WordPress separately. Local alternate compilers and intercepted HTTP are not certification. | Packages |
| K | Operations with database, incident lead and finance | Set recovery time/data-loss targets, backup custody and failover thresholds. Demonstrate off-host restore, single-writer routing, reconciliation and rollback under load. | Operations |
| L | Product and engineering with affected domain owners | Record A–G dispositions against the exact patch; authorize only reviewed exceptions, rerun governance, then decide merge | Freeze, separately measured |
| M | Release owner with operations, finance, privacy and provider owners | Authorize an isolated trial only: candidate, window, approved fixtures, channel, limits, stop owner and evidence destination | Release |
| N | Release owner with product, engineering, operations, finance, trust and privacy | Review completed staging evidence and residual risks; issue a separate written go/no-go with expiry and rollback authority | Release |

For each ID record **disposition, exact commit and artifact digests, scope/environment, named accountable person, independent reviewers, UTC date, evidence location, conditions, expiry and follow-up owner**. Use the controlled decision record, not generated JSON. Missing evidence, unresolved objections or a changed candidate require review again.

## Staging acceptance and rollback responsibilities

Only after M, use the [operator runbook](deployment.md) and [SDK checklist](sdk-conformance.md). These are proposed acceptance tests, not observed staging results.

| Responsible team | Pass condition | Stop and recovery action |
|---|---|---|
| Release engineering and database | Pin revision/images; prove backup restore, migrations, config/schema/tenant health, identical worker settings and compatible previous readers before writes | Halt rollout on drift or lock-budget breach. Drain old writers and retain compatible readers, schema, audit records and keys. |
| Finance and payments | Independently reconcile each currency, mixed basket, retry, chargeback, hold, renewal, STOP and reversal. No unexplained difference or duplicate debit. | Pause affected sales, changes and collection. Preserve settlement callbacks and receipts; reconcile accepted work before any retry. |
| Identity, privacy and support | Deny wrong tenant, former holder, expired approval and self-review. Verify revocation, redaction, appeal access and restricted exports. | Stop affected intake, jobs, exports and outbound delivery. Preserve revocation, case handling and protected evidence. Escalate disclosure immediately. |
| Operations and performance | ≥1M synthetic licenses, ≥1,000 sellers, ≥2 replicas, hot products and concurrent reports. Complete ≥500 checks and ≥50 activations/s for ≥1,800 s, steady p95 ≤200/400 ms; then ≥1,000/100 per second for ≥60 s. Each stream/window <0.1% errors, zero rights violations. | Stop on any violation, missed target or missing telemetry. Retain time series and inspect queues, plans and replica lag. A workload schedule is not measurement. |
| Incident lead and database | Meet agreed recovery targets in an independent failure domain. Prove old writer isolated, new routing verified, no lost revocations and reconciled checkpoints. | Hold writes if authority is uncertain. Restore into isolation, compare rights, decisions and settlement with independent records. Never reconnect competing writers. |

**Resume only by explicit decision.** Record trigger, timeline, affected tenants, last known good point, unresolved work, reconciler and authorizer. Local same-host cold recovery and streaming drills do not establish off-host resilience. A successful offline evidence check only recommends human review.
