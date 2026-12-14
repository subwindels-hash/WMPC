# Windels Digital Product Licensing System · global architecture

**Design for review · 13 December 2026 · baseline `b56fe32253498de70fa833840c92be6c21cccb40`.** This is the mandatory addendum to the [original design](README.md) and [eight-engine specification](expansion.md). It defines ten independently releasable divisions, not ten new services. This review does not approve or certify production capabilities. Local work now includes a [read-only inventory](deployment.md#historical-contract-inventory), the [first personal checkout receipt](api.md#personal-checkout-acceptance--local-implementation) and [structured seller policy review](api.md#structured-policy-review) for enrolled development products. [Original agreement text and evidence-backed usage appeals](api.md#agreement-archive-and-usage-appeals) are now tested locally for a subset of personal purchases. The [negotiated offer archive](api.md#negotiated-offer-archive) uses the existing private seller–organization channel, independently of personal receipts. The [amendment and monthly authorization archives](api.md#amendment-and-monthly-authorization-archives) attach to the existing paid change and support cycle, not to the original purchase line. The [tenant reconciliation pass](database.md#agreement-reconciliation) reads these records alongside marketplace settlement, entitlement and refund evidence in the same snapshot. Only aggregate findings reach the operator; no output feeds verification, collection or revocation. The broader legal and rollout gates remain open.

**Decision requested:** approve the boundaries, historical contract model, test gates and sequence below before implementation. Decide market-specific legal terms, retention periods, outage guarantees and billing authority separately. [PR 206](https://github.com/subwindels-hash/WMPC/pull/206) merged the local pilots; [hosted checks](https://github.com/subwindels-hash/WMPC/actions/runs/49122863342) did not start due to account billing limits. The [freeze decisions](../ops/owner-tickets/FF-2026-12-13-licensing.md) remain unresolved. Keep sales paused and pilot restrictions intact.

## One purchase, one decision authority

A seller publishes an offer, a customer accepts a particular revision, and commerce proves payment. A key identifies one purchased unit. Neither a key, an invoice, a badge nor a cached API response independently grants access. The same entitlement decision governs the Library, installations, technical support and package delivery.

```mermaid
flowchart TD
  V[Seller dashboard] --> P[Plans, terms, guides and releases]
  A[Staff with scoped permissions] --> R[Policy and certification review]
  R --> P
  P --> C[Storefront and existing checkout]
  U[Customer or organization buyer] --> C
  C --> O[Order item, licensed line and acceptance]
  O --> M[Wallet or verified provider settlement]
  M --> G[Generation and lifecycle]
  F[Refunds, disputes and paid amendments] --> G
  G --> DB[(Tenant PostgreSQL: contracts, rights, changes and pending work)]
  U --> L[My Licenses and organization console]
  L --> B[Identity, membership and ownership]
  I[Installation SDK] --> X[Versioned verification and activation API]
  X --> B
  B --> E[Entitlement decision at action time]
  E <--> DB
  E --> T[CRM technical support]
  E --> D[Private delivery and Update Center]
  D --> S[Scanned versioned objects]
  U --> H[Windels help and appeals]
  H --> T
  A --> H
  H --> F
  DB --> W[Leased workers]
  W --> N[Notices and signed developer webhooks]
  DB --> J[Redacted activity, finance and health projections]
  J --> A
  A --> F
```

Arrows show requests or committed facts, not permission inheritance. Help and appeal intake bypasses paid support eligibility; opening a case does not impose a hold. Staff decisions go through lifecycle commands, never direct edits. The [API contract](api.md) stays the integration surface. Use the current Express routes, tenant middleware, Prisma transaction client, PostgreSQL and workers. See [the existing schema](database.md) for the original model and [progress](progress.md) for subsequent pilots.

### Communication and consistency contracts

| Boundary | Request or event | Required result and failure behavior |
|---|---|---|
| Catalog → checkout | Product, selected revision, quantity, served terms digest, release, buyer and optional organization quote | Resolve trusted identity and recompute the offer in the transaction. A superseded selection requires fresh review before a **new** order. A retry returns the original order or a conflict, never a replacement contract. |
| Commerce → generation | Committed wallet or verified payment fact, order, allocation and ordinal | Issue once per paid unit with three rights and ordered change history. Use the commerce transaction where shared; otherwise durably record the fact for idempotent reconciliation. Never issue on a browser success page. Quarantine unmatched reversals. |
| Lifecycle → verification | Current tenant, product, unit, principal, binding, ownership epoch and requested action | Consult the authoritative writer at database time, including payment, holds and exclusive end dates. Distinguish `allow`, `deny` and `unavailable`. Scope reasons to the caller. No replica or analytics read grants access. |
| Verification → CRM or distribution | Requested right, release or ticket context and current authorization | Evaluate USE, SUPPORT and UPDATE separately. Opening a seller case requires eligibility, not reading one's previous case. Recheck at download consumption after private bytes are staged. Preserve base release rights independently of update expiry. |
| Lifecycle → integrations | Commit change, audit, notice and applicable hook work together | Lease after commit, authorize again at dispatch, retry boundedly, surface dead letters. A receiver failure never rolls back a payment. Consumers deduplicate stable event IDs and reconcile out-of-order sequences. |
| Operations → administration | Tenant-scoped projections, policy evidence, version, correlation ID and incident status | No secrets, private URLs or customer content in metrics. Require separate review for enforcement, contract publication and badge decisions. Reconcile money to the ledger by currency, not dashboard counts. |

All mutating calls bind an idempotency identifier to tenant, principal, action and canonical payload; changed payloads conflict. Preserve existing wallet-first lock order for paid changes, then lock affected aggregates in stable order. A failed transaction must leave no orphan acceptance, seat, debit or notification. Never hold the commerce transaction open while calling a developer endpoint.

## Division dependencies and implementation roadmap

The table is a dependency map for **new work**. References to existing capabilities mean local code, not production readiness. The eight engines remain internal responsibilities: generation and verification share D1, activation is D2, lifecycle spans D3/D5/D8, entitlements serve D4/D6, integration is D7 and intelligence serves D9/D10.

| Division | Reuse from the merge | Increment to deliver | Prerequisite gates |
|---|---|---|---|
| D1 · License generation and verification | Managed lines, unit issuance, rights, scoped checks | Authoritative decision contract, reconciliation, outage behavior | Foundation |
| D2 · Activation and installation management | Pairing, installation checks, slot accounting, release and [linked recovery pilot](developer-sandbox.md#run-the-recovery-scenario) | Revocation, reset, hosted recovery and binding continuity across replicas | D1 |
| D3 · Customer and seller license management | Plan revisions, Library, personal transfer and enterprise quote pilots | Legal approval, acceptance receipts, history, ownership changes and dispute evidence | D1; transfer cutover after D2 |
| D4 · Support and update entitlement management | CRM, coverage clocks and Update Center | Enforce historical terms across technical cases, updates and amendments | D1, D3 |
| D5 · Renewals, subscriptions and upgrades | Wallet changes, support cycles, cancellation and refund pilots | Provider reconciliation, mandate changes, allocation and dunning | D3, D4 |
| D6 · Digital product distribution | Versioned private packages, manifests, compatibility and grants | Real storage recovery, withdrawal and regional delivery checks | D2, D4 |
| D7 · Developer APIs, SDKs and webhooks | v1 API, five source clients, WordPress example, hook outbox and [local scenarios, console and dashboard](developer-sandbox.md#dashboard-quick-start), [TypeScript and Python sandbox integration](developer-sandbox.md#run-the-sdk-checks), [native PHP and WordPress single-site/network lab](developer-sandbox.md#run-php-and-wordpress), [five-client local HTTPS matrix](sdk-conformance.md) | Hosted sandbox, published package compatibility, WordPress scheduler, recovery and host certification, version lifecycle | Sandbox shell after foundation; full scenarios after D2, D5, D6 |
| D8 · Enterprise and team licensing | Organization membership, agreement checkout, ownership view and scoped seat pilots | Durable invitations, multiple administrators, assigned inventory, billing and renewal batches | D2, D3, D5 |
| D9 · Security, fraud prevention and compliance | Advisory activity review, appeals, compliance events and rotation | Reviewed signals, credential lifecycle and independent product certification | Recovery after D2/D3; certification after D6/D7; team signals after D8 |
| D10 · Administration, analytics and infrastructure operations | Staff tools, daily observations, monitoring and restore drills | SLOs, retention, governance, recovery, availability and cost controls | Foundation first; final evidence across D1–D9 |

**Delivery order:** each numbered gate below is a review point, not one combined release. Split each division into a separate change and test run. Keep enrollment off by default.

1. **Foundation (D10 minimum):** settle freeze scope, restore hosted CI, capture current schema, reconcile old contracts read-only, agree on legal and privacy owners, introduce isolated test infrastructure and establish baseline telemetry. No new sales.
2. **Rights:** D1 → D2 → D3. First customer-facing increment: show the exact accepted agreement and distinguish old purchases lacking proof. Stop before allowing new policy writers if any historical decision changes unexpectedly.
3. **Commerce and delivery:** D4, then D5 and D6 independently. Test financial and delivery failures separately before enabling developer scenarios.
4. **Integrations:** complete D7 and D8 independently. Require representative third-party products in the sandbox and two distinct organizations before widening scope.
5. **Trust and operations:** finish D9, then D10 recovery, privacy and incident exercises. Review a single tenant/product/channel canary under the [deployment gates](deployment.md). A successful canary does not authorize another market.

At each gate record dependency versions, exact commit, test case IDs, fixture scope, pass/fail/skip counts, evidence location, rollback result and accountable reviewer. Pause new writers first on regression. Preserve compatible readers, historical contracts, pending settlements, holds and reversal processing. Never roll back to code that ignores an active restriction.

## Database design and contractual evidence

**Logical changes only.** Extend the existing Prisma domains and use additive PostgreSQL migrations, not another licensing database in production. In this diagram `PolicyReview`, `Acceptance`, `Invitation`, `SignalWindow` and `ProductAssessment` are proposed logical records; the other names refer to existing models or the ownership view.

```mermaid
erDiagram
  LicensePlanRevision ||--o{ PolicyReview : reviewed_by
  LicensePlanRevision ||--o{ LicenseLine : pins
  LicenseAgreement o|--o| LicenseLine : prices
  LicenseLine ||--o| Acceptance : evidences
  LicenseLine ||--o{ LicenseKey : issues
  LicenseKey ||--|{ LicenseRight : carries
  LicenseKey ||--o{ LicenseChange : records
  LicenseKey ||--o{ OwnershipHistory : projects
  LicenseKey ||--o{ LicenseActivation : binds
  Organization ||--o{ Invitation : invites
  Organization ||--o{ OrganizationMember : contains
  LicenseKey ||--o{ SignalWindow : observed_in
  LicenseKey ||--o{ LicenseActivityReview : reviewed_in
  ProductVersion ||--o{ ProductAssessment : assessed_by
  PlatformCertification ||--o{ ProductAssessment : anchors
  PlatformCertification ||--o{ CertificationChecklist : requires
```

### Agreement lifecycle

1. A seller drafts an immutable revision per plan and market. Store schema version, original localized text, seller identity, territory, permitted commercial/client use, redistribution and resale rules, transfer eligibility/count/cooldown, seat and installation limits, enterprise scope, support and update windows, renewal consent, termination grounds, notice, cure and appeal. Record the prior revision and readable change summary. Reject conflicting structured and displayed terms; do not interpret free text as executable policy.
2. A separate reviewer approves the exact digest. Publish under a plan lock at the effective time; require one current approved revision per offer scope. Retirement stops new selection, not prior rights. A private `LicenseAgreement` supplies negotiated scope and price, not an alternative source of unreviewed terms. State which approved overrides apply. Block conflicting offers.
3. Before payment require affirmative acceptance of the exact displayed version for **each** managed line, including enterprise signatory capacity. Persist the receipt with order creation. One receipt covers all ordinals on that line. Require the same evidence on every supported checkout path; reject unsupported managed bundle, auction or other bypass paths. An accepted pending order settles against its pinned terms within its validity window; expired quotes require a new order, never substitution.
4. A later amendment adds a linked accepted delta and funding fact; never replace the base. A transfer requires recipient assent to the pinned contract and a new holder event. Keep invoices with the payer and prior private conversations with their participants. Show buyers their receipts and current holders the applicable terms and amendments without revealing prior payer details.
5. Staff reconstruct a disputed decision from the receipt, ordered changes and financial facts as of the disputed time. Use CRM evidence, written outcome, reason, deadline and independent appeal. An authorized termination follows the pinned grounds and notice process; enforcement is a new scoped fact, not a seller edit. A score, takedown or badge withdrawal alone cannot rewrite rights.

### Storage and constraints

All new records require a non-null tenant, tenant-matched composite references, UTC timestamps, scoped RLS for runtime reads and writes, and opaque public IDs. Require non-null matching tenant evidence on older nullable platform parents. Use restricted audit access, immutable evidence with protected references, and no cascading deletion of legal history.

| Logical record | Data and integrity rules | Query or retention boundary |
|---|---|---|
| Policy review | Extend `LicensePlanRevision.terms` with a versioned schema; append review decisions unique by revision and sequence with digest, effective interval, reviewer and reason. Prevent overlapping active scopes. | Index product, plan, market and effective time. Freeze published bytes and canonicalization version. |
| Acceptance | Unique tenant/line; actor, capacity, org membership proof when applicable, server time, locale, presentation version, revision, quote, quantity, release, display artifact hash and checkout digest. Archive exact displayed bytes by digest. For changes, attach a unique receipt to the amendment or transfer fact instead, with exactly one subject per receipt. | Require receipt at commit for new eligible lines and changes. Index by actor/time and revision. Restrict amendments to append-only links. Hash alone cannot reconstruct missing text. |
| Ownership and seats | Keep `LicenseLine.customer_id` as payer and `license_ownership_history` as a security-invoker view. Extend ordered `LicenseChange` facts for holder epochs, scoped assignment, expiry and removal. Lock organization then unit; enforce one holder and one live assignment per member/unit/scope. | Index organization, member and unit. Count distinct occupied seats separately from active installations. Validate membership on every privileged action. |
| Invitation and billing | Reuse organization onboarding; add scoped invitation metadata only where missing: intended member, purpose, expiry, one-use digest and accepted/revoked time. Link billing groups to existing orders and allocations, unique by organization, mandate, cycle and unit. | One open invitation per target/scope. No parallel balance. Group only compatible seller, legal entity, tax treatment and currency. |
| Signal window | Aggregate counts by tenant, unit or pseudonymous subject, interval, rule version and coarse approved region. One row per window/key. Link review snapshot to `LicenseActivityReview`, relevant compliance events and existing incident case. | Index due reviews and expiry. Unattributed failures stay aggregate; never assign evidence to an unverified owner. |
| Product assessment | Bind existing certification checklist to seller, product, release digest, approved terms digest, API profile, test suite version, environment, evidence digest, reviewer, decision and expiry. Unique run ID; one effective award per exact scope. | Query live award by product and digest. Platform certification alone is not a product badge. Never expose private test evidence publicly. |
| Operations | Extend existing audit, `RetentionPolicy`, `PrivacyRequest`, `IncidentCase` and FinOps records with licensing scope and versioned decisions. Keep credential version identifiers, not secret material, in history. | Index due actions by tenant, category and deadline. Restrict exports and record access. No duplicate case, ticket or finance ledger. |

**Migration gate:** inventory historical lines as evidenced, reconstructable terms only, or unresolved. A matching `checkout_digest` is not proof of an affirmative click. Never synthesize prior consent, overwrite old `terms`, or suspend a legacy buyer because of missing evidence. Preserve the original evaluation path and route ambiguities to human review. Add nullable references first, deploy compatible readers, compare decisions in shadow, then enforce the new write boundary. Rehearse empty replay and populated upgrade, verify old and new RLS behavior, reconciliation, sequence state and [migration contract](release-candidate.md#migration-verification). Do not rewrite historical SQL.

## Developer and enterprise boundaries

**Sandbox is a deployment, not an installation label.** Run the same licensed build and migrations on a distinct origin, account, database, queues, object store, identity audience, signing roots, SDK profile and telemetry namespace. No production data import, payment credentials, production receivers or shared sessions. A production installation marked `DEVELOPMENT` is not a sandbox. Bind issuer and environment to signed material, use visibly prefixed test credentials and watermark UI, exports, receipts and events. Reject cross-environment inputs before mutation. Promotion moves reviewed software and configuration only, never test licenses.

A developer creates a quota-limited workspace and synthetic product, then simulates a credited order through a sandbox-only payment adapter. The normal generator issues the test unit. Supply a controllable workspace clock for business deadlines only, never identity or transport security. Test activate/check/release, advance to expiry, renew, refund, replay and observe signed notifications in an isolated receiver with configurable failures. Support reset and automatic expiry of synthetic workspaces. Do not add a production mint route or a request header that switches environments.

**API and SDKs.** Extend the [v1 installation guide, working examples and runtime requirements](../../sdk/licensing/README.md) and [endpoint contracts](api.md). Maintain Node 22+ JS/TypeScript, PHP 8.1+ with Sodium, Python 3.9+ with cryptography, Java 17 with Gson and .NET 8 with native libsodium. Build WordPress as an installable adapter over PHP, not a separate verifier. Publish tested WordPress core/PHP combinations, single-site and multisite behavior, per-site storage, admin consent, uninstall and unavailable-state handling. The PHP example is not a plugin; the separate [development ZIP](../../sdk/wordpress/README.md) exercises administration, signed downloads and [opt-in core updates](../../sdk/wordpress/README.md#opt-in-core-updates) on synthetic inactive targets. Scheduled and live-host behavior remain separate gates. Require a runnable example, signed package provenance, versioned fixtures and native CI per supported target before calling any package official.

Keep v1 additions optional and test old clients against new servers. Breaking changes require a parallel major version, migration guide, sandbox parity and proposed minimum 180-day overlap. Track active versions by aggregate counts, issue deprecation and sunset notices, and require an owner to approve retirement after migration evidence. Distinguish unsupported profile from revoked license. Document exceptional emergency action and recovery separately.

**Webhook contract.** Preserve `LicenseHookDelivery`, versioned Ed25519 signatures over timestamp, key version and exact body, bounded retries and dead-letter review. Publish stable event ID, timestamp tolerance, receipt deduplication and schema rules. Verify endpoint ownership and consent, recheck subscription scope before sending, and exclude buyer secrets. Rotate signing versions with an explicit transition window and receiver confirmation; disable compromised versions immediately. Replay retains event identity with fresh delivery proof. No delivery success is required for entitlement validity.

**Enterprise authority.** The organization holds the purchased units, not the employee who paid. Allow multiple verified administrators with independent scopes: membership administrator, seat steward, technical operator, billing approver and employee. Prevent last-admin removal without verified succession. Inviting does not allocate. Acceptance verifies membership, then assignment checks purchased organization and unit caps atomically. Removal ends delegated rights and employee bindings, not company ownership. Central inventory must reconcile seats, installations, pending invitations and expiry. Billing staff approve consolidated invoices and opt-in renewal batches through existing commerce; a seat steward cannot approve spend. Reconcile each paid unit and each failed line independently.

## Customer protection, monitoring and recovery

Proposed licensing objectives, **not measured service levels**. Use the [existing DR targets and automation](../ops/disaster-recovery-runbook.md) and [observability pipeline](../ops/observability-runbook.md). Do not claim international availability from local tests.

| Objective | Measurement and response |
|---|---|
| Verification 99.95%; activation and release 99.9% | Rolling 30 days per served region and globally. Good = valid request receives a correct decision within 2 seconds. Legitimate denials count as decisions. Timeouts, unavailable, unexpected throttles and incorrect decisions fail. Exclude malformed traffic; include maintenance. Probe independently every minute. Missing data is unknown, never green. |
| Performance | At [staging load](deployment.md), verification p95 ≤200 ms and activation p95 ≤400 ms; retain p50/p95/p99 and error rates by operation. Page on two consecutive failed regional probes or sustained error-budget burn. Pause expansion on exhaustion. |
| High availability | At least two stateless API replicas across failure zones per active region, health-based routing, automatic replacement and leased worker recovery. One authoritative writer per tenant; fence the old writer before failover. Keep residency boundaries, drain connections and reconcile pending writes before reopening. |
| Recovery | Continuous database PITR plus encrypted daily backups and approved cross-region copies. Database RPO ≤15 min/RTO ≤60 min; private objects ≤24 h/≤4 h; API and worker recovery ≤30 min subject to dependencies. Monitor recovery-point age, backup completion and object version coverage. Never substitute an unverified build for missing bytes. |

**Unavailable is not revoked.** On transport or dependency failure preserve the installation binding, local data, existing files and access to administration, export and support. Display degraded state and retry with bounded jitter. Never erase a site, consume quota on a failed authorization, silently extend a right or grant new activation, update, paid service or download. A definitive denial is not an outage. Existing v1 clients cannot manufacture a grace period. For products requiring uninterrupted licensed execution, require an independently approved bounded continuity profile before onboarding; specify its maximum revocation delay, expiry cap and customer disclosure. No offline proof or cached positive authorization is approved here.

**Recovery exercise.** Automate backup verification and isolated restore validation, not unattended promotion. Run a monthly restore and quarterly zonal failure exercise, also before material storage changes. Quarantine workers and egress, verify migration history, tenant isolation, sequences, event watermarks, contract hashes, scoped rights, object digests and signing key availability. Reconcile payments, post-snapshot revocations, privacy deletions and pending notifications before resuming. Measure actual recovery point and elapsed time through successful customer verification. Require operator authorization to switch traffic; discard failed targets. Keep dated evidence and notify on missed drills.

## Trust and operational governance

- **Investigation only.** Distinguish rolling activation volume from short bursts and rapid installation churn. Review unexpected coarse region changes where lawful, repeated verification failures, unusual transfer chains and combined recovery/binding anomalies indicating possible compromise. Use minimum sample sizes, per-plan baselines, rule versions and human-readable reasons. Treat travel, VPNs, deployments and missing location as uncertainty. A signal opens review, never a suspension, transfer denial or automatic loss of access. Record dismissal, escalation, customer explanation, appeal and independent outcome.
- **Recovery and rotation.** Step up a verified holder or require independent identity recovery review. Atomically retire compromised key material, invalidate affected bindings and grants, rotate the existing unit credential, notify the owner and require revalidation. Keep original issue, payer, rights, expiry, seat caps, quota and amendment history. Reconcile an uncertain attempt by operation ID. Separate installation, webhook, package signing and service credentials. Use protected versioned key storage, planned rollover, emergency revocation, audit and a tested replacement path. Never email raw keys.
- **Verified Licensing badge.** Seller submits an exact release. An independent runner exercises the product itself in the sandbox; a reviewer independent of the seller checks evidence. Require all seven controls below, no weighted override. Publish only a current, unexpired award labeled **Windels Verified Licensing** for matching scope. Hide on expiry, withdrawal, material policy/profile change or unresolved integrity failure. New bytes need a fresh run. Allow reasoned appeal and retest; this attests to the tested integration, not software quality generally.
- **Admin workbench.** Extend the existing dashboard with deployed API/worker/schema/SDK versions, deprecation deadlines, maintenance windows, incident ownership, compliance and dispute queues, recovery results, service availability and cost by region/service/currency. Reuse audit, CRM, incident management and FinOps. Link redacted errors and alert events by correlation ID. Show stale data explicitly. Review unusual spend and unit cost per thousand checks; budget alarms must not revoke rights. Operators manage infrastructure, independent reviewers decide cases, privacy officers handle requests and finance reconciles spend.
- **Privacy.** Configure policy versions by data category, jurisdiction, action and duration. Separate short-lived operational evidence from contracts and statutory financial records. Run a scoped preview, review legal holds and process eligible batches idempotently. Missing rules block destruction and raise review. Handle verified export, correction, restriction and deletion via `PrivacyRequest`; redact third parties and document lawful exceptions. Reapply deletion records on restore. Never expose raw installation identifiers or credentials through seller analytics.

## Independent acceptance and integration tests

**Required tests, not results.** Execute through the real routes with a migrated PostgreSQL runtime role, enforced tenant isolation, two tenants, real workers and relevant storage/queue adapters. Use two API processes for competing writes. Use provider test environments for provider claims and actual supported runtimes for SDK claims. Assert committed records, audit, notification deliveries and absence of forbidden side effects, not just HTTP status or screenshots. Include unauthorized roles, cross-tenant requests, retries, rollback and legacy purchases in each applicable suite. Existing [local evidence](readiness.md) is a regression baseline, not acceptance of this addendum.

| Gate | Integration exercise | Required outcome |
|---|---|---|
| D1.1–2 | Settle a two-unit order concurrently, retry, reverse one unit and interrupt the writer during verification. | Two units, six rights, one issue per ordinal. Only reversed unit loses future access. Dependency loss returns unavailable, never a false decision. |
| D2.1–2 | Race the last slot across replicas, repeat activation, release twice, then replace a compromised key during a pending download. | Capacity never exceeded; one release effect. Retired authority cannot open new access. Revalidation restores only unchanged rights and remaining quota. |
| D3.1–2 | Buy revision A, publish B, replay A, submit a stale new cart, then buy B. Repeat with enterprise terms and a legacy line lacking proof. | A remains byte-reproducible; new order requires B and explicit assent. Record actor, capacity and approved clauses. No fabricated legacy consent. |
| D3.3 | Race allowed transfer with cancellation and refund; try a prohibited resale and a disputed termination. | One holder, no leaked invoice, pinned restrictions honored, written case and independent appeal, no silent rights edits. |
| D4.1 | Cross support and update expiry independently while using CRM and delivery. | Prior thread and Windels help remain accessible; only eligible technical cases and releases proceed; perpetual use survives. |
| D5.1–2 | Replay provider events out of order, upgrade, cancel at month-end, fail a debit and partially reverse a mixed cart. | One financial effect and extension per paid cycle. No advance on failure, no unrelated unit reversal. Reconcile tax, currency and settlement. |
| D6.1 | Stage private bytes then withdraw or replace the object; restore the original version and retry concurrent grant exchange. | Reject missing, altered and withdrawn content. Verify signatures and digest. At most one authorized start per grant with correct quota. |
| D7.1 | Generate a sandbox purchase, activate, release, expire, renew and reset. Try test artifacts at a separate production-profile fixture and vice versa. | Correct lifecycle, explicit test markings, no cross-environment acceptance, billing, messages or residual workspace access. |
| D7.2–3 | Execute all six client targets against old/new APIs, including WordPress multisite. Exercise receiver downtime, duplicate delivery, rotation, exhaustion and authorized replay. | Same decisions and update bytes, isolated sites, clear sunset behavior, authentic events, one receiver effect and visible dead-letter recovery. |
| D8.1–2 | Two admins invite staff and race final assignments across teams. Offboard an employee, attempt last-admin removal, renew a consolidated invoice with a partial failure. | No excess seats or installations, no former access or unauthorized spend. Organization retains ownership; allocations reconcile per unit. |
| D9.1 | Replay each of the six signal families plus travel and planned reinstall controls. Exercise review, appeal and service credential rollover. | Explainable scoped evidence, no automatic sanctions, independent resolution, no secrets in logs and no unrelated access loss. |
| D9.2 | Certify a real sample product, then fail each control in isolation: activation, verification, cap, update entitlement, private download, declared compatibility, basic security (signed packages and secret-free logs). | Seven passing controls plus independent approval required. Every negative run withholds the badge. Changing release digest or expiry removes public display. |
| D10.1–2 | Stop one replica and a worker, simulate dependency loss, restore a populated backup and reconcile pending work. Interrupt telemetry. | Automatic service replacement, no duplicate effects, outage contract respected, stale alerts delivered, measured objectives met or rollout blocked. |
| D10.3–4 | Run a scoped privacy export and retention batch with legal hold, replay after restore, schedule maintenance, retire an API profile and reconcile cost alerts to billing data. | Holds preserved, no deleted data resurrected, redacted output, approval history and notices present, costs traceable without entitlement changes. |

A skipped integration, missing evidence, failed threshold or UI-only implementation leaves that gate open. Require independent review and rerun dependent gates when shared contracts change. **Review the foundation evidence and resolve outstanding decisions before enabling any new policy writer.**
