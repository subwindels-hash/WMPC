# Windels digital licensing · architecture review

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

[D7.15 owner review](owner-review.md) · Six pending scope decisions, dependency inventory, persistent registry proposal and staging responsibilities. Release remains blocked.

**Start here for the current proposal:** [Global architecture, database design, dependencies and acceptance gates](global-architecture.md). This addendum is pending review. The approval and baseline below refer only to the original design.

[Developer sandbox design, dependency map and acceptance gates](developer-sandbox.md) · D7.1 local slice. [Launch the browser dashboard](developer-sandbox.md#dashboard-quick-start).

[Installation SDK readiness report](sdk-conformance.md) · D7.3 local HTTPS results, reproduction and diagnostics.

[SDK packaging and migration guide](../../sdk/release/README.md) · D7.4 local candidate workflow.

[Developer portal and local package verification](../../sdk/release/README.md#inspect-a-bundle-in-the-developer-portal) · D7.5 at `/developer/licensing/v1#sdk`.

[Guided SDK workspace](developer-sandbox.md#guided-sdk-workspace) · D7.6 disposable HTTPS checks and local diagnostics.

[Application management](developer-sandbox.md#application-management) · D7.7 temporary registration, readiness and simulated review.

[Persistent application governance review](application-governance.md) · D7.8 proposed permissions and migration plan, pending decisions only.

[Disposable registry rehearsal](application-governance.md#d79--disposable-registry-rehearsal) · D7.9 PostgreSQL integrity and decision races, test only.

[Registry lab](developer-sandbox.md#registry-lab) · D7.10 browser recovery, multi-role review and redacted governance report.

[Registry resilience and operational readiness](application-governance.md#d711--operational-readiness-assessment) · D7.11 isolated writer restart, logical restore and owner review checklist.

[Two-cluster recovery measurements](application-governance.md#d712--two-cluster-disaster-recovery) · D7.12 independent head checks, parent consistency and late revocations.

[Streaming failover and continuity](application-governance.md#d713--streaming-failover-and-continuity) · D7.13 lag refusal, controlled promotion and read-only rejoin.

[Release readiness dashboard](readiness.md#d714--release-readiness-dashboard) · D7.14 fresh local evidence, scope differences, owner decisions and downloadable reports.

**Design approved for development. Not a release approval.** Baseline `193464353c5362f001ebcb0af390e35e72b8b5b1`. See [implementation status](progress.md) for the tested subset. Read with the [data model, ERD and migration plan](database.md) and [v1 endpoint contracts](api.md). All behaviour below the audit is proposed.

**Expanded scope:** the [eight-engine development specification](expansion.md) adds the 15 systems and five marketplace capabilities, including explicit boundaries between existing behavior and proposed work. The original 13 implementation phases are not completion of this expanded scope.

**Release decision:** [Candidate review and merge blockers](release-candidate.md) · [Cross-wave readiness report](readiness.md) — local verification only; production remains blocked.

## What exists today

Paths below are relative to `backend/` unless marked otherwise. Inspection covered the following integration points, not a certification of every payment provider or client.

| Area | Evidence | Consequence |
|---|---|---|
| Product and seller | `prisma/domains/02_core_commerce_engagement_logistics.prisma`, `04_nigerian_services_store_builder_creator.prisma`, `src/controllers/creator.controller.ts`, `src/services/digitalProduct.service.ts` | `DigitalProduct` extends one `Product`. Seller is the owning `vendor_id` user. Keep pricing, inventory, categories and digital configuration here. `expiry_days` is for **delivery**, not permission to use software. |
| Keys and library | `src/routes/creator.routes.ts`, `digitalProduct.service.ts` (`mintLicenseKeys`, `grantAccess`, `verifyLicense`, `myLibrary`, `resolveDownload`) | Existing inventory uses 64 random bits, a unique plaintext key and an access snapshot. Grant deduplication by buyer/product collapses repeat purchases. Verification uses a platform context, not a paid-unit check. Library includes digital product fields; download returns a stored URL after checking a counter. Preserve legitimate access but replace these paths for managed products. |
| Money | `prisma/domains/01_identity_orders_escrow_wallet.prisma`, `src/services/order.service.ts`, `paymentGateway.service.ts`, `src/controllers/order.controller.ts` | Wallet checkout conditionally pays an order and writes a purchase debit. Gateway settlement verifies a reference and claims the order. Digital grants are best-effort. A generic order status change alone is not proof of payment. |
| Other routes to fulfillment | `src/services/auction.service.ts`, `checkoutEntitlement.service.ts`, `refund.service.ts`, `vendorSettlement.service.ts`, `subscriptionCommerce.service.ts` | Auction settlement also invokes order grants; bundles can call `grantAccess` directly. Route all licensed components through one contract. Provider dispute mapping and recurring mandates require separate confirmation before enabling those channels. |
| Actor and tenant | `src/middleware/{auth,rbac,tenant,databaseContext}.middleware.ts`, `src/config/database.ts` | Use existing `authenticate`, DB-backed `requireRoles`, `requirePermission`, transaction context and tenant stamping. Request header selects context, never ownership. See database review for actual local RLS flags. |
| Support | `src/routes/customer360.routes.ts`, `src/services/customer360.service.ts`, `prisma/domains/08_enterprise_platform_services.prisma` | `/api/v1/crm/support-tickets` provides create, mine, queue, update and escalation. Add licensed context and a participant thread, not another ticket system. |
| Audit, events, delivery | `src/services/{adminAudit,auditLog,notification,financialEvents}.service.ts`, `src/queue/{financialEvents,notification}.worker.ts` | Reuse audit, financial event delivery, BullMQ, notification preferences and transport. Async financial dispatch is optional today; a queue enqueue alone is not a commit guarantee. |
| Storefront | `frontend/src/app/` routes `products/[id]`, `checkout`, `library`, `creator`, `vendor/products/new`, `vendor/products/[id]/edit`, `support`, `dashboard/admin/support` | Extend these journeys, including older library clients; no separate checkout or seller identity. |

**Governance:** [roadmap](../ROADMAP.md) defers major modules through Phase B. Implementation requires lifting the freeze or obtaining a scoped exception under [the baseline](../ops/feature-freeze-baseline.json). Do not count this review as that exception or edit the baseline to pass a gate.

## Proposed boundary

One Windels-owned module in the existing Express application, using the same Prisma transaction client as commerce. No seller servers, public mint route or separate payment service. Stateless API replicas share PostgreSQL as the decision authority. Redis handles limits and public plan caching only. Neither browser state, read replicas, queue completion nor cached positive answers grant rights.

```mermaid
flowchart TD
  S[Vendor editor] --> P[Published plan revisions and private releases]
  P --> C[Product page and existing checkout]
  C --> O[Order line with immutable contract]
  O --> M[Verified gateway or wallet settlement]
  M --> G[Generator and lifecycle manager]
  R[Refund, cancellation or dispute] --> G
  G --> D[(PostgreSQL: unit rights, changes, audit, pending work)]
  B[Buyer or authorized installation] --> V[Verification API]
  V --> A[Activation manager]
  V --> E[Entitlement manager]
  A --> D
  E --> D
  E --> T[CRM ticket or private download]
  D --> W[Retryable workers]
  W --> N[Notifications and report projections]
```

### 1. Sale and issuance

1. Vendor publishes a revision within marketplace caps. Require approved digital content, dischargeable refund terms, support policy, environment rules and an approved base release for downloads. Paid, free and disabled are distinct. Disabling stops new sales, never edits old contracts. Include SaaS/API offerings without a file. A plan label is not an entitlement rule.
2. Quote through existing pricing, discounts, tax, currency and vendor splitting. Persist the selected revision, calculated amounts, terms digest, version, duration rules and optional target license with the order line. Reject changed terms before order acceptance. Honour accepted snapshots through the payment window. Do not merge cart lines with different revisions or targets. Block unsupported channels before taking money.
3. Generator runs **inside** the winning wallet/gateway transaction, after matching tenant, customer, order, paid amount/currency and ledger or verified payment reference, before commit. Include gift-card allocations in reconciliation. Never issue on initiation, client redirect, manual `PAID`, failed or cancelled orders. Zero-total orders require a separately authorized, finalized zero-price checkout, not a synthetic gateway success. Confirm free issuance policy before enabling.
4. Lock order then affected license IDs in ascending order. Create one license and three independent rights per base unit; paid changes modify the target instead. Persist library projection, evidence, audit and durable event together. Suppress old mint/grant hooks for those lines, including bundles and auctions. Unlicensed products retain existing behavior. Send ordinary order confirmation once and link to the library, never email keys.
5. If verification succeeded externally but local commit failed, retry from stored payment intent/reference via reconciliation, not another charge. Compare settled lines to fulfilled units and event IDs. Quarantine inconsistent amounts/ownership; surface paid-but-unfulfilled cases to operations. Bound synchronous unit counts at checkout; no external calls under row locks. Use pre-provisioned, rotated envelope keys rather than a remote KMS round trip per unit.

### 2. Verification and activation

- Generator uses 160 random bits encoded as `WIND-` plus eight groups of four Base32 characters. Enforce uniqueness, retry collisions using conflict-safe insertion. Keep a keyed digest for lookup and separately encrypted material for owner copy. No public key lookup, seller key export or unassigned inventory activation. Key reveals require recent account authentication, reason-coded audit, no-store and explicit customer action.
- Verification requires a Windels-authenticated owner or a scoped installation authorized by that owner. Never ask a plugin for a marketplace password. Initial installation pairing uses an authenticated web approval for the exact product, installation public key and normalized target; the license string alone is insufficient. Subsequent calls prove possession and bind request, time and nonce. See [protocol](api.md). Online decisions only; no indefinite offline grants. Sellers must integrate checks into their products; Windels cannot retract files already copied or force disconnected software to stop.
- Activation manager locks the license, rechecks financial standing, entitlement and owner, then counts open registrations and inserts under the same lock. An identical active binding is idempotent. Different key for an occupied target requires explicit owner release. Enforce host and installation uniqueness. Canonicalize DNS via IDNA, lowercase and strip final root dot; accept hosts only, not paths or arbitrary URLs. Subdomains, staging, development and localhost consume slots. Local/device identities require a stable installation ID. Do not infer domain control from a string; when required, bind a verified DNS challenge to the exact hostname. Software-only products use device bindings. No seller-controlled environment override beyond platform policy.
- Deactivation marks a row closed, invalidates its credential and releases exactly one slot even after expiry. Reset approval closes selected bindings; preserve history. Suspend blocks use without freeing seats. Revocation closes all. Record failures outside rolled-back writes using sanitized actor/product/request metadata, never raw keys. Unknown keys produce no seller-visible customer data.

### 3. Rights and lifecycle

A decision is a tuple, not one `active` flag. Use database UTC time and half-open intervals `[start,end)`; never use a nightly expiry job as the authority. Global fraud/financial blocks override all **new grants**. Normal use expiry alone does not cancel support or updates. Existing ticket history, deactivation and platform assistance remain accessible.

| Decision | Additional predicate |
|---|---|
| Use / activate | USE covers now; activation also requires environment, verified binding and spare capacity or exact repeat |
| Technical ticket | SUPPORT covers opening time. Existing accepted thread may continue until closed; reopening requires current coverage. CRM payment, safety and account cases never require it. |
| Update check / newer package | UPDATE covers now, release published, compatible and authorized. Expired coverage may show public release notes, not an update grant. |
| Base download | Purchased release, delivery window and remaining quota. No UPDATE required. Newer downloads require both delivery and UPDATE. Withdrawn unsafe artifacts are blocked; provide remediation via support. |

**Example:** purchased 2026-01-31 12:00Z with perpetual USE, five sites and 12 calendar months each of SUPPORT and UPDATE. At 2027-01-31 12:00Z both services stop; five installations remain valid. A support purchase on 2027-02-03 09:00Z restores SUPPORT until 2028-02-03 09:00Z. UPDATE stays expired. No new key, seat change or retroactive coverage.

- Persist administrative standing separately from derived UI state. Priority: revoked → suspended/financial hold → expired → inactive (explicitly released all) → pending activation (never bound) → active. Products without required activation are active while entitled. Pending renewal is a separate order badge, not a grant or denial. Report valid rights and installed licenses separately.
- Renew USE, SUPPORT or UPDATE from `max(current end, settled time)` only for that right. First separately sold term starts on settlement. Calendar months clamp to last valid day in UTC using the purchase anchor; days are 24 hours. Reject renewal of perpetual rights. Upgrades replace only disclosed fields; additive seat purchases preserve existing seats. No silent expiry shortening or downgrade below occupied capacity. Subscription invoices reuse consent, existing billing and a unique paid order line per cycle. Cancellation stops future billing; access runs to paid-through date. Do not assume recurring provider support.
- Serialize incompatible changes by reserving one open change order per license with a deadline. Reject stale quotes before payment; reconcile late money to fulfillment or refund, never silently discard. Support extensions require explicit permission and reason. Sellers may suspend, reinstate their own suspensions or request/perform justified revocation under policy; they cannot clear platform holds. Revocation is terminal; exceptional remediation is a separately audited replacement decision.
- Reversal writer shares settlement locks. Cancel before settlement: no issuance. Full base refund or confirmed lost dispute: revoke affected units. Open chargeback: financial hold; on win clear only that hold. Refund of a change: negate the referenced event and replay remaining changes in settlement order from the immutable base. If seat count would exceed revised limit, retain oldest allowed bindings and close excess with notice. Unallocated partial refunds, conflicting disputes and orphan events go to manual allocation with a scoped hold, not product-wide cancellation. Record reversal tombstones before replaying delayed settlement. Route each enabled provider's verified dispute outcomes to this writer before launch.

### 4. Storefront, operations and distribution

| Surface | Required behavior |
|---|---|
| Product → cart → checkout → confirmation | Show identical revision, seller, total price, site count, environments, three periods, separately sold terms, recurring consent, renewal/upgrade prices, delivery caps, terms, documentation and refund policy. Confirm per-line fulfillment state; link to library or recovery status. |
| Library → My licenses | Search product/order/seller. Show purchase, issue, reference, status, masked key/copy, installed vs latest version, remaining days and exact end for each right. Manage bindings/reset, updates, downloads/history, support thread/attachments, renewals, upgrades and seats. Explain unavailable actions and link to independent Windels help. |
| Vendor → Products → Licensing | Create/edit plan revisions, caps, duration presets/custom units, response policy, offers and release history. Inspect own buyers, domains, failures, tickets, extension requests, resets and reasoned actions. Keep prior contracts visible when unpublishing. |
| Admin → Marketplace infrastructure → Licensing | Permission-scoped customer/vendor/product/order search, activation timeline, holds/disputes, suspicious activity, ticket escalation, change and audit history. Require selected tenant for writes and record reason, actor, time and affected IDs. Platform totals via authorized aggregate reports, not a customer-facing global database client. |

Release uploads go directly to private quarantine storage. Validate ownership, size, digest, content type and scan result; promote immutable objects, sign manifest with Windels-managed signing key, publish changelog, security/fix/feature tags and minimum version. An authenticated, one-use download ticket authorizes a stream or private edge exchange after rechecking current rights. Count consumption, not abandoned ticket requests. No public `/uploads` fallback. Fail closed if storage or signing is unavailable. Recheck attachment access per ticket and scan before serving.

Notifications: transactional events → leased dispatcher → existing notify/email channels with per-recipient dedupe. Notify buyer on issue, activation, release/update availability, paid change, suspension, reinstatement, revocation and upcoming/actual expiry of each finite right. Schedule reminders 30/7/1 days before end, skipping elapsed thresholds and checking the current revision at send. Notify vendor on activation, suspicious bursts, support requests and renewals. Page release audiences by product; respect preferences, locale and transactional rules. No bearer links in messages.

Reports: UTC date ranges, tenant and seller/product breakdown, distinct buyers/sellers/products, issued and current status counts, registrations, support coverage, downloads, failures, disputes, renewal and upgrade amounts net of reversals by currency. Distinguish period activity from as-of balances. Derive from immutable events and daily projections with freshness watermark; never sum distinct counts across overlapping groups. Audit export requests and downloads. Restrict personal data to case work.

## Deployment, evidence and stop conditions

See the [operator runbook](deployment.md) for the default-closed sales control, preflight commands and recovery procedure.

1. Obtain scope approval, policy sign-off and provider matrix. Apply [expand/backfill plan](database.md). Deploy compatible readers and redaction before writers. Shadow decisions only, no duplicate delivery. Reconcile by tenant, payment path and line. Enable internal test tenant then opt-in products by channel; require a complete purchase-to-reversal exercise before broad rollout.
2. Monitor paid-line lag, unissued units, duplicate attempts vs duplicate rows, active-over-limit rows, cross-scope denials, outbox age/dead letters, verification latency, lock waits, scan backlog, rejected downloads and notification lag. Page immediately for duplicate rights, wrong-scope grants or over-cap licenses; proposed alert at oldest unfulfilled paid line >5 min. Use request/event IDs, not raw keys, domains or customer IDs as metric labels. On failure pause affected sales, preserve evidence, reconcile, replay by event ID, verify totals and resume gradually.
3. Rollback disables new plan purchases and change orders first. Drain accepted orders with compatible handlers. Keep denial checks, reversals, owner reads and digital delivery running on the last compatible build. Never switch managed units to legacy key validation or restore plaintext. Avoid destructive down migrations; restore to isolated DB for comparison, replay missing facts and reconcile externally captured payments before reopening.

### Acceptance evidence still required

The following are release criteria, not a list of passing tests. Run real Express requests against migrated PostgreSQL under the runtime role, Redis/BullMQ and private storage; use verified provider sandbox callbacks plus real wallet transactions. Save revision, topology, seed counts, timestamps, raw measurements, SQL invariants and failure artifacts with redaction.

| Suite | Required proof |
|---|---|
| Purchase and lifecycle | Failed/unpaid/manual status yields zero, gateway replay and wallet rollback, quantities and repeats, correct buyer/vendor/product/evidence, split tender, free eligibility, bundle/auction, renewal before/after expiry, upgrade, seats, cycle replay, cancellation, partial/full refunds and out-of-order dispute outcomes. |
| Activation and isolation | Invalid key, wrong product/owner, tenant mismatch and missing scope, second seller, service worker scope, environment rules, second domain, duplicate installation, nonce reuse, throttling, reset, suspension, reinstatement, revocation and audit immutability. Test through HTTP and directly as the restricted role. |
| Rights and files | Exact clock boundaries including leap years, separately sold support, extension and renewal, ticket ownership and attachment access, platform exceptions, release history, signed manifest, incompatible version, expired updates, base download and consumed/expired tickets. |
| Concurrency | Barrier-start 100 requests across ≥2 replicas for one and five slots, identical binding, last download, duplicate settlement, renewal/refund and activation/revocation races. Assert exact final grants, no negative capacity, one financial effect and reconstructable history. Crash between commit and queue delivery and verify recovery. |
| Scale | Proposed staging workload: 1M licenses across 1,000 sellers, skewed hot products, 30 min steady at 500 checks/s plus 50 activations/s and concurrent reporting, then 2× burst. Record p50/95/99, error rate, pool saturation, query plans, queues, signing and download throughput. Proposed p95 targets: 200 ms check, 400 ms activation in-region excluding user/network approval, <0.1% unexpected errors, zero rights violations. Calibrate with owners; these are targets, not results. |

## Review decisions

1. **Purchase unit:** approve one key per paid unit, not per user/product or one pooled key per order? Proposed: per unit, including each licensed bundle component.
2. **Policy:** approve independent clocks, all environments counting, base-release redownload after update expiry, and a delivery cap shared across releases? Confirm support-thread continuation and refund allocation rules.
3. **Integration:** approve online owner pairing, encrypted owner re-display and optional verified DNS requirement? Specify any offline obligations before SDK work.
4. **Rollout:** identify approving owners for freeze exception, permissible seller revocation powers, retention, provider disputes, zero-price finalization, recurring mandates and performance targets. Unsupported combinations remain unavailable until verified.
