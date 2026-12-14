# Logical schema and rollout · review draft

[Architecture](README.md) · [API](api.md). This is a proposed contract, not applied DDL. Use the multi-file Prisma layout under `backend/prisma/domains`; keep creator extensions with domain 04, order changes with 01, support with 08. Use SQL migrations for partial indexes, composite checks and policies Prisma cannot express.

## Relationships

```mermaid
erDiagram
  User ||--o{ Product : sells
  Product ||--o| DigitalProduct : extends
  DigitalProduct ||--o{ LicensePlanRevision : offers
  DigitalProduct ||--o{ ProductVersion : releases
  User ||--o{ Order : buys
  Order ||--|{ OrderItem : contains
  OrderItem ||--o{ LicenseLine : snapshots
  LicensePlanRevision ||--o{ LicenseLine : prices
  LicenseLine ||--o{ LicenseKey : issues
  User ||--o{ LicenseKey : owns
  DigitalProduct ||--o{ LicenseKey : identifies
  DigitalProduct ||--o{ DigitalAccess : lists
  User ||--o{ DigitalAccess : sees
  LicenseKey ||--|{ LicenseRight : carries
  LicenseKey ||--o{ LicenseActivation : binds
  LicenseKey ||--|{ LicenseChange : explains
  LicenseLine o|--o{ LicenseChange : funds
  FinancialDomainEvent o|--o{ LicenseChange : evidences
  LicenseKey ||--o{ ProductDownloadRecord : authorizes
  ProductVersion ||--o{ ProductDownloadRecord : delivers
  LicenseRight o|--o{ SupportTicket : qualifies
  SupportTicket ||--o{ TicketReply : contains
  LicenseKey o|--o{ LicenseDecision : evaluates
  LicenseChange ||--o{ LicenseDispatch : schedules
```

Diagram shows the managed subset; unassigned legacy inventory need not have a buyer, order or rights. `DigitalAccess` is a library projection, **not** the parent of a purchase. `LicenseKey` becomes the license aggregate rather than creating another `ProductLicense` table. `LicenseRight` rows model both support and updates. Renewal, upgrade, suspension and revocation are typed facts, not competing mutable tables.

## Conventions and invariants

- New rows require `tenant_id INT NOT NULL` referencing the existing tenant, creation time `timestamptz` and an internal ID. Retain existing integer IDs. Use `bigint` identities for high-volume history and opaque UUIDs for new public references. Serialize bigint as strings. Times in UTC. Match existing `decimal(12,2)` commerce amounts and `char(3)` currency; reject unsupported currency precision rather than rounding silently.
- Prefix all scoped unique indexes and foreign keys below with tenant unless marked global. Add unique `(tenant_id,id)` parent indexes where absent. Use compound references to enforce matching product, line, customer, seller and order; where existing parents cannot express a multi-hop constraint, validate with a deferred constraint trigger. In particular `PaymentTransaction.order_id` alone is insufficient evidence. No client-supplied tenant, seller, customer, total or rights.
- Historical references restrict physical deletion; review current `Product → DigitalProduct → LicenseKey` cascades and owner `SetNull` before enabling managed rows. Archive products instead. Retain accounting facts while pseudonymizing personal data per approved legal retention. Do not transfer old licenses on product reassignment; freeze affected management pending authorized review.

| Proposed object | Required data and checks | Keys and access paths (in addition to PKs) |
|---|---|---|
| `DigitalProduct` extension | `licensing_mode` LEGACY / DISABLED / FREE / PAID, `policy_version`, `delivery_kind` FILE / SERVICE. Map current `license_enabled` during transition. Permit absent legacy `file_url` only with private version delivery or service mode. | Keep product unique; seller authorization via owning Product. |
| `LicensePlanRevision` | Digital product, stable plan UUID, revision, draft/published/retired, type, offer kind, eligible source plan, target plan, price or existing variation reference, currency, term rules, environments, activation requirement, seat cap, optional seat delta, delivery window/cap, response policy, documentation, terms and refund policy snapshots/digests, renewal windows, actor and publication date. Support separately sold via SUPPORT offers. | Unique `(plan,revision)`; one published revision per plan via partial unique. `(digital_product_id,state)`. Immutable published terms. No upgrade across products. |
| `ProductVersion` | Digital product, display version, monotonic release sequence, published time, kind, notes, minimum version, platform/channel, private object ID, size, SHA-256, scan state, signed manifest, signing key version, withdrawn time. | Unique `(digital_product_id,channel,version)` and sequence within channel. Latest approved index by product/channel and descending sequence. Never replace bytes in place. |
| `LicenseLine` | Immutable accepted contract: item FK, component ordinal (0 direct), component digital product, units, seller, customer, revision FK, snapshot/hash, allocated amount/currency, base release if FILE, target key FK and expected revision only for changes. Operational fields: reservation deadline, fulfillment state, review reason. | Unique `(order_item_id,component_ordinal)`. One pending reservation per non-null target. Units positive; changes quantity 1. Sum allocations against accepted line, not order total per unit. |
| `LicenseKey` extension | Retain product, owner, created time and legacy status. Add public ID, scheme, base line, unit ordinal, original seller, effective revision, purchase/issue timestamps, standing, hold indicators, finite capacity or unlimited, delivery deadline/limit/used, last applied sequence, row version, digest, masked suffix, encrypted key envelope and key version. Managed rows require assigned buyer, paid or free evidence and **null legacy plaintext**. | Unique `(base_line_id,unit_ordinal)` for managed units; ordinal within line quantity. Global unique public ID and stable keyed fingerprint. Index `(assigned_to_user_id,issued_at,id)`, `(seller_id,issued_at,id)`, `(digital_product_id,standing,id)`. Check nonnegative downloads, positive finite capacity. |
| `LicenseRight` | License FK, kind USE / SUPPORT / UPDATE, start, exclusive end, mode NONE / FINITE / PERPETUAL, source revision, last change, version. NONE has neither date; FINITE requires end > start; PERPETUAL requires start only. USE cannot be NONE. | Unique `(license_id,kind)`. Deferred invariant: exactly three rows per managed license at commit. Partial `(kind,ends_at,id)` for finite rows. |
| `LicenseActivation` | License FK, installation UUID, binding fingerprint, encrypted canonical target for display, environment, device public key, installed version, opened/closed times, close reason and actors. | Separate partial unique indexes on `(license_id,installation_id)` and `(license_id,binding_fingerprint)` where open. `(license_id,opened_at,id)` history. Host fingerprint excludes environment, protocol and port. |
| `LicenseChange` | Append-only license sequence, event UUID, kind, source fact ID, optional funding line, financial event FK, gateway transaction or wallet ledger FK, allocated money, reversal-of FK, actor/service, reason, request ID, effective/recorded timestamps, typed delta and resulting revision. Include dispute case ID for independent concurrent holds. | Unique `(license_id,sequence)` and `(license_id,source_fact_id,kind)` plus one application per paid change line. Index `(financial_event_id)` and `(kind,effective_at,id)`. Match base line for issue. No update/delete by runtime. |
| `ProductDownloadRecord` | License/version FKs, requester, ticket digest, expiry, consumed time, outcome, optional stream correlation. Never store signed URLs. | Global unique digest; `(license_id,created_at,id)`; one consumption transition. Lock license, then ticket; recheck rights and count consumed rows via the partial usage index. The guarded consumed_at transition records a transfer start and charges quota atomically. The insert trigger checks buyer, seller, product and optional activation. No edits, deletes or automatic credits. |
| `SupportTicket` extension and `TicketReply` | Optional support right FK and opening change sequence, category, extension/reset request metadata if applicable. Resolve seller, product, order, customer and license through immutable links. Require ticket owner = license buyer and kind SUPPORT for technical cases. Preserve platform cases with no entitlement. Reply: ticket, participant, text, private scanned attachment references, time. | `(support_right_id,status,created_at)` and replies `(ticket_id,created_at,id)`. Reset/extension requests do not require active technical coverage. No credential attachments. |
| `LicenseDecision` | Verification/activation attempts: nullable license FK, product if known, actor or installation, timestamp, action, result code, request ID, pseudonymous source bucket. Invalid keys never persisted. | Monthly partitions; `(license_id,at)` and `(product_id,result,at)`. Restrict writes to append, retain under approved policy. Use existing `AuditLog` for seller/admin, reveal and owner actions with immutable correlation ID; include reason and redacted before/after. |
| `LicenseRequest` | Purpose-scoped idempotency record or pairing challenge: principal, operation, request digest, safe result reference, expiry, consumed timestamp, installation key/target binding for pairing. | Unique `(principal,operation,token_digest)`; expiry index. Never persist raw key, signature or plaintext result. Financial uniqueness is permanent, not dependent on this TTL. |
| `LicenseDispatch` | Durable pending notifications, reminders, projections and release fan-out. Source change or version FK, recipient/cursor, kind, due time, lease, attempts, dedupe key, sanitized failure. | Unique dedupe key per event/recipient/channel/threshold. Partial `(due_at,id)` for pending work. Claim bounded batches with `SKIP LOCKED`, recover expired leases. Reuse existing queue and channel workers. |

**Money linkage:** reuse `FinancialDomainEvent.event_key` (globally unique; namespace tenant, provider, event and effect). Use or add a transaction-aware event writer, not inline consumer dispatch in the payment transaction. ISSUE and paid changes require matching `SUCCESS` gateway transaction or `COMPLETED` wallet purchase debit and checkout allocations. For split tender reference existing gift-card redemption alongside primary evidence; full gift-card coverage needs verified redemption, not FREE. Store typed evidence FKs for each enabled tender on the change or an allocation join for multiple sources. FREE requires a zero-total finalized order and explicit eligibility event. Reversals identify the original effect and confirmed refund/dispute fact. Idempotency is based on the business effect even if callbacks have distinct delivery IDs. Out-of-order holds/reversals are retained against the financial event/order until the unit exists.

**Concurrency rule:** all writers use one transaction client; lock orders in ascending ID when needed, then license rows in ascending ID, then rights, bindings or tickets. For a new unit, serialize on its order and unique line/ordinal. After locking, reread state from primary, compute decision, write facts and projection in that transaction. Active count is the indexed count of open rows, not a mutable cache. Use bounded retries with jitter for deadlocks/serialization conflicts under the same business key. Fail closed on exhaustion. Verification is a consistent snapshot; every subsequent operation checks again.

## Tenant isolation review

Read-only inspection of local migrated PostgreSQL (`pg_class.relrowsecurity`, `relforcerowsecurity`, `pg_policy`, `pg_policies`) during this review:

| Tables | RLS enabled | FORCE | Policies per table |
|---|---|---|---|
| `digital_products`, `digital_access`, `license_keys`, `orders`, `order_items`, `payment_transactions`, `support_tickets`, `audit_logs` | yes | no | 1 |
| `financial_domain_events` | yes | yes | 1 |

Sampled `license_keys`, `digital_access` and `orders` read policies allow matching `app.tenant_id`, null-tenant rows in null context, or `app_is_super_admin()`; writes check tenant match or platform privilege. **This is metadata evidence only.** It does not prove runtime isolation or hosted parity. Table owners can bypass non-forced policies. No tenant-bound customer operation may fall back to a super-admin context.

Require a non-owner, non-BYPASSRLS runtime; enable and force RLS before grants on new tables, with non-null equality for both USING and WITH CHECK. Ensure existing permissive policies do not widen managed access; stage restrictive policies and FORCE on touched tables after testing legacy jobs. Pass verified tenant context through `withTenantContext` and stamp writes explicitly. Require a resolved matching tenant for managed users. Separate permissioned platform **aggregate** reads from per-tenant operations. Workers resolve trusted event ownership and enter a fresh scoped transaction per tenant. Test connection reuse after rollback. Keep action-specific owner/seller filters even with RLS. Audit privileged reads and writes; protect audit history with restricted write roles and external immutable copies.

## Expand → migrate → contract

1. **Inventory and restore drill.** Snapshot schema and encrypted backups, test point-in-time recovery. Count by tenant: blank tenant, assigned/available/revoked keys, access without payment, repeat paid lines, duplicate ownership, missing private files and legacy client versions. Preflight parent uniqueness, deletion paths, RLS role and lock budgets.
2. **Expand.** Add nullable compatibility columns, relax `LicenseKey.key` only behind scheme checks, add new tables and policies before enabling callers. Build large indexes concurrently outside migration transactions. Add heavy FKs/checks `NOT VALID` where supported then validate in batches. Keep writes off until SQL migrations, generated Prisma client and compatible readers run everywhere.
3. **Protect old surfaces first.** Restrict legacy verify/mint/grant, redact all library/product projections, stage private artifacts and reconcile digests. Replace raw file access with authorized exchange. Do not revoke old paid delivery before a working replacement exists. Keep non-managed clients on a versioned compatibility response.
4. **Backfill with checkpoints.** Derive tenant and owner by matching order, product, access and assigned key, never an arbitrary default. Preserve historical terms and revocations. Migrate verified legacy keys to encrypted/digest form without logging. Unassigned seller-visible inventory cannot become a managed secret. Quarantine ambiguous rows for supervised reconciliation; do not invent expiry dates, auto-charge, duplicate historical grants or silently remove access. Backfill jobs suppress issuance notifications.
5. **Reconcile and switch.** Per tenant compare eligible quantities vs unique units, three rights per unit, standing vs reversals, open count vs cap, monetary allocations and visibility. Shadow then canary. Stop on any unexplained variance. Keep managed routing sticky per accepted line through configuration changes.
6. **Contract only after recovery window.** Remove plaintext snapshots and obsolete readers for migrated rows once exports, logs, backups and support procedures are addressed. Validate constraints and rerun isolation suites. Execute [rollback procedure](README.md) by routing, not deletion; post-cutover rights must survive software rollback.

### Implemented wallet amendments

`20261213200000_license_changes` extends immutable, tenant-isolated `license_changes` with unique `change_order_id` and a JSONB `purchase` snapshot. Only the four paid amendment kinds use these columns. The insert trigger verifies order ownership, digital line, tenant, currency, buyer wallet and completed, unreversed debit. `license_change_paid` is also checked on subsequent decisions and list projections. An invalidated payment places the unit on financial hold for reconciliation; it does not erase installations or edit the original purchase. Automatic partial reversals are not implemented.

No long-lived reservation exists in this synchronous path. The license row lock serializes quote acceptance; the sale is repriced under shared catalog locks, then wallet payment, escrow, commission, tax invoice when applicable, entitlement mutation, sequence, request receipt and audit commit together. `withFreshCommerceContext` isolates the caller and propagates the new transaction to nested commerce services. A change order has `managed_units=0`: it modifies an existing unit and must never issue another. The preexisting paid line still owns the key. Roll out the migration before readers, and keep compatible readers on rollback.

### Transactional notification outbox

`20261213220000_license_notices` adds `license_notices` with forced tenant isolation and a partial due-job index. Database triggers schedule committed changes, finite-right deadlines and stable release fan-out. Ticket opens and activation bursts enqueue in the corresponding audit transaction. Jobs are unique by tenant, event key and audience; rollback removes pending jobs. The publication cursor advances in the same transaction as insertion of each page of 100 unit jobs. After rechecking eligibility, a unique recipient marker prevents duplicate announcements for the same buyer and version.

The worker enumerates active tenant IDs, then uses fresh tenant transactions. A conditional `SKIP LOCKED` claim creates a ten-minute lease. Inbox, notification-center projection, realtime invalidation and inbox checkpoint commit together. SMTP happens outside the transaction. Retry uses bounded exponential delay, fenced by lease UUID, with five attempts before `FAILED`. Provider acceptance immediately before a crash can produce a duplicate email. `INBOX` and `EMAILED` describe channel processing, not evidence the user read the message. Monitor oldest pending due time and failed counts by tenant. Review failed jobs before requeueing; preserve `inbox_done` and recipient markers. No automatic deletion policy or retrospective notification blast. Inventory and schedule future reminders for pre-migration contracts separately before any existing-unit rollout.

### Release compatibility snapshots

`20261213230000_release_compatibility` adds nullable JSONB `product_versions.compatibility` under the existing forced tenant policy. A database check enforces an object or SQL NULL. `preserve_compatibility` rejects updates even to drafts, using the existing immutable-history guard. No backfill or separate mutable copy on orders: `license_lines.purchased_version_id` identifies the accepted snapshot. The vendor editor uses the latest qualifying stable version as a product-level template. Before accepting new matrices, deploy the migration and all compatible readers, including manifest verification, checkout replay and workers. Do not roll readers back to versions that omit the matrix hash from signed manifests after publication.

### Product guides · additive migration 20261213233000

`product_guide_revisions` has FORCE tenant isolation and parent validation. Product-scoped writes lock the digital product, check ownership again and use the existing request receipt and audit trail. A guide UUID has sequential immutable revisions and partial unique indexes for one open draft and one current publication. Revising a draft retires it; revising a publication leaves it visible until replacement. The preservation trigger allows publication or retirement only, not editing or deleting history. Replacement uses the same timestamp for both transitions. Historical reads use `[published_at, retired_at)`; legacy access creation is not a release snapshot. No backfill, file migration, entitlement mutation or legacy enrollment. Retain table and history on rollback.

### Support ratings · additive migration 20261213234500

`support_tickets.was_resolved` records a technical resolution across CRM and seller status changes. Existing RESOLVED rows qualify directly; old CLOSED rows without evidence do not. No speculative backfill. `support_ratings` is separate from general CRM projections, with forced tenant policy, unique tenant/ticket key, composite ticket FK, score bounds and parent validation. The guard blocks deletion, reassignment, changes to response time or creation timestamp, non-sequential revisions and late score/note edits. Runtime code checks payment, roles, actor, edit and moderation transitions; the SQL guard does not replace those checks. Ticket and license locks serialize buyer submissions; the rating row lock and revision check coordinate staff decisions. Receipts and audit metadata commit with the change, without storing note text in audit metadata. Preserve both tables on rollback. Retention, erasure policy for private notes, reporting privacy and production query costs require review before rollout.

### Refund effects · migration 20261213235500

Existing order rows, completed refunds and wallet ledger credits are the local source of truth. No new funds ledger or callbacks. `license_refund_state` is invoker-scoped and compares decimal amounts; `license_amendment_clear` augments the existing amendment proof. These checks apply on decisions, listings and reports even while writes are paused. New `license_changes.refund_credit_id` is unique and nullable. `validate_refund` rechecks the evidence on insert; the existing history guard preserves the result. A partial unique index permits only one terminal refund/cancellation fact per license. Rights and original payment records are not rewritten.

The notice scheduler runs a tenant reconciliation pass before dispatch. At most 25 qualifying assigned units per tenant/pass, one transaction per unit. Re-read under the order and unit locks; lock refund evidence before writing. Staff allocation additionally serializes on the specific credit. Commit the sequenced fact, revoke the key, discard pending pairings, close open installations, audit and queue buyer/seller notices together. Retain earlier staff suspension and closed activation history. Later status repair or credit reversal never automatically reinstates a revoked key. A failed transaction leaves the source visible for retry. Investigate persistent failures promptly: the ordered batch can starve later work. This is polling, **not** a durable external event inbox. Rehearse concurrent provider corrections, partial allocations and history restore before rollout.

### Order dispute decisions · migration 20261213235900

The existing immutable `license_changes` history gains nullable `dispute_id` and `dispute_reviewer_id` references with a shape constraint and unique `(tenant_id,license_id,dispute_id,kind)` decision key. Previous changes need no backfill. The `dispute_action` trigger verifies tenant, order and party linkage, dispute phase and the earlier hold by a different reviewer for release. Role/permission and tenant enablement checks are application responsibilities. The reader `license_dispute_held` checks for any hold without its corresponding release, not just the last change on a unit.

Lock order: base order, unit, then the linked dispute for the transition. A committed decision, actor, audit, buyer/seller outbox records, pending pairing invalidation and request receipt share a transaction. Hold events use the post-lock decision timestamp so a waiting transaction cannot backdate the cutoff for outstanding grants. Release appends a fact; it never writes `license_keys`, modifies existing payments, extends time or opens installations. Committed holds remain enforceable during a writer pause. Do not delete or reassign disputes referenced by licensing history.

### Fixed packages · migration 175

`20261213235930_license_packages` adds nullable `order_items.license_revision_id` and `license_quote_digest`. Existing and single-price orders retain nulls. For fixed packages a unique order/product/revision key disambiguates equal prices and quantities without relying on nested insert ordering. The database protects pinned prices and validates the linked revision, amount, total and currency at license-line insertion. Checkout locks the digital listing and product while quoting; the digest covers product, revision, immutable terms (including price), stable release identity and compatibility. Historical replay uses the saved digest rather than rebuilding a current quote. No new table or backfill.

### Package upgrades · migration 176

`20261213235940_license_upgrades` adds `license_changes.upgrade_revision_id` and extends the paid-change shape. A partial unique index limits upgrades to one per tenant/unit. `verify_upgrade` links the new payment to the original fixed package, exact source revision and published target under the same product and seller and checks the NGN difference. `verify_amendment` still checks wallet evidence. `license_current_plan` projects the effective revision for access decisions and owner, seller and staff inventories. Original order items, license lines, key, activations and purchase history stay intact. Rights and capacity change in the existing wallet transaction. A reversed amendment holds the unit for review; no automatic downgrade, slot removal or second payment.

### Owner key replacement · no schema change

The existing unit lock serializes rotation with verification, pairing, entitlement changes and delivery. The transaction replaces only managed secret material, closes open bindings, removes pending challenges, and appends one `KEY_ROTATED` fact, request receipt, audit and buyer notice. The public ID, original owner, order, unit ordinal, paid amendments, rights and consumed download records stay unchanged. `key_version` still identifies the encryption format, not a rotation counter. The rotation time is sampled after acquiring the lock. Pending downloads are invalid through the latest dispute hold or rotation timestamp, including replay and post-staging checks. The last rotation alone determines the 24-hour cooldown. Existing reader checks must remain deployed when writes are paused.

### Recovery review · migration 177

`20261213235950_license_recovery_reviews` adds reviewer and verification references to immutable `license_changes`. A trigger checks the verified owner, tenant, case, deadline and distinct reviewers. Partial indexes enforce a single opening per case and proof, and one terminal decision. The existing license lock, sequence, request receipt, audit and buyer notice paths are reused. Expiry and cooldown are computed on read, not background writes. No document, code, key, address or copy of the receipt is stored on the change. The foreign key retains the referenced verification row: agree retention and deletion rules with identity and privacy owners before rollout.

### Wave C · Original ownership record

Migration `20261213235955_license_ownership` projects the immutable first ISSUE change through the read-only, caller-scoped `license_ownership_history` view. Each managed unit has one open interval from `purchased_at`; `recorded_at` is the original ISSUE timestamp, not the migration time. The line supplies the original payer and order. The key supplies the holder and ordinal. They must match the original purchase, product, seller and tenant. Status and payment reversals govern access separately and do not erase history.

Activation and download rows default to epoch 1. Unit-scoped receipts written after ownership resolution include the unit and epoch; old or unscoped receipts retain a null pair. Never infer a unit from the polymorphic resource ID. Composite foreign keys pin the sequence to the tenant and unit. The initial checks restricted epochs to 1; migrations 186–187 below replace them with current-interval validation. Do not edit the original purchase or assignee in place.

### Wave C · Named status readers

Migration 179 extends immutable `license_changes` with seat actor, user and membership IDs, agreement digest and deadline. `SEAT_INVITE` can transition to `SEAT_ACCEPT`, `SEAT_DECLINE` or `SEAT_REVOKE`; accepted seats can be revoked. The database checks event shape and predecessor identity. Membership is a snapshot rather than a cascading foreign key. Resolve the latest event per invitation **before** filtering by expiry. A reservation expires after seven days or at contract end, whichever is earlier. Accepted access ends at contract expiry or earlier withdrawal. The application serializes capacity checks under the unit lock, rechecks live organization and verified membership, and writes the event, receipt and audit together. Changes advance decision revision, never ownership epoch. Removed members lose future access; the original reservation remains visible for deliberate release by the owner.

### Wave C · Technical delegation scope

Migration 180 (`20261213235959_license_team_scope`) adds nullable `license_changes.seat_scope`. Null means status only on a seat event. `seat_scope_guard` rejects a response or revocation with a different scope from the original invitation. No invitation backfill or automatic promotion. Disconnect rechecks the open binding under the unit lock and current epoch, then records a `DEACTIVATE` change, a TEAM audit entry with the invitation, membership and activation reference, and a replay receipt in one transaction. The seat remains assigned. The environment is the classification recorded at pairing, not an independent attestation of how a site is used.

### Wave C · Shared capacity and billing scope

Migration 181 extends `seat_scope_shape` to permit `BILLING_REVIEW` while retaining immutable invite scope. The organization row serializes team actions before per-unit decisions. After waiting, a fresh statement counts the latest event per contract and invitation across configured agreements. Unexpired invitations and accepted assignments count once each, including paused seats, not once per distinct employee. The per-unit cap and installation count are independent. Billing reads use the immutable original plan revision and separately aggregate paid amendment snapshots with decimal arithmetic after the ordinary payment and rights checks. No change to payer, holder, payment method or ownership epoch.

### Wave C · Enterprise agreement evidence

Migration 182 adds `license_agreements`, with forced tenant RLS and a composite foreign key to the immutable plan revision, seller and digital product. Each agreement pins one original owner account and organization membership, organization, product, price before tax, currency, team capacity, database timestamps and a public UUID. The versioned digest covers the approved channel (including tenant and both parties), UUID, plan ID and terms, amount, currency, seats and response window. The negotiated price is overlaid only for this private view. Catalog terms are never rewritten.

`preserve_agreement` rejects deletion, changing commercial fields, reopening a terminal decision and late responses. API writes lock current participant and product rows and serialize competing decisions on the quote. Receipts, audit and the offer or decision commit together. An unanswered expired quote needs no worker. No license key, order, wallet entry or entitlement is linked or created by acceptance.

### Migration 183 — license_team_wallet

A unique agreement reference and checkout digest bind a single immutable managed line to accepted terms. Separate price guards preserve ordinary package validation. The security-invoker ownership view derives the organization and seats from this link, retains payer and operator separately and computes current authority. Always compare holder type as well as ID. Payment, order, issuance, commission, applicable tax invoice and audit use one tenant transaction. Do not delete a redeemed line to reverse a charge.

### Migration 184 — license_team_wallet_steward

Extends `seat_scope_shape` for `SEAT_STEWARD`. The `seat_steward_guard` trigger validates the paid organization, active operator and named ADMIN on invitation and acceptance. Decline and revocation remain possible without that eligibility check. Existing seat transition, scope and immutable event guards continue to apply. The team service serializes nominations and limits one pending or accepted steward per contract. Management reads are audited as `TEAM_STEWARD_VIEW`; invitation and release events retain the actual acting user. No payer, holder or ownership epoch is rewritten.

### Migration 185 — one-time organization operator succession

`SUCCESSOR` uses the existing immutable seat event chain. The partial unique index `one_license_successor` permits one acceptance per unit; `successor_guard` checks the original and incoming memberships, separate users and matching preceding rotation event. Application eligibility and serialization are also required. Team changes take the tenant team lock before reading contracts; succession additionally takes the checkout lock first. Approval, key rotation, immutable acceptance, receipt and audit commit in one transaction. The new membership changes the team contract, so the accepted nomination no longer consumes a seat.

The security-invoker ownership view derives `operator_id`, `owner_member_id`, `operator_changed_at` and live authority from the accepted event, preserving the organization, ISSUE epoch, payer, original assignment and payment evidence. The holder never changes; this is not a new holder epoch. Delivery and support insert guards reference the active operator rather than the immutable payer. There is no reassignment of old conversations or downloads. Never derive managed license access solely from `assigned_to_user_id`.

### Migrations 186–187 — personal holder intervals

`license_transfer` adds recipient, actor and expiry to immutable license changes. Offers use a UUID source fact and may end in one acceptance, cancellation or decline. The database serializes transitions on the unit, checks the parties, predecessor and deadline, and requires an adjacent key replacement for acceptance. A partial unique index permits at most one accepted transfer per unit. `license_transfer_receipts` prevents editing existing receipt bindings.

The caller-scoped `license_ownership_history` view closes the original interval exactly at acceptance and opens the new one at that instant. Current access queries require `effective_until IS NULL`. The new epoch is the immutable acceptance sequence (not necessarily 2), with predecessor 1. Payment proof always joins ISSUE, never the transfer. Neither the order nor the original assignee is rewritten. The health check verifies a single current interval and a consistent payer/holder relationship.

The order and license locks serialize mutations. Key replacement, closing installations, deletion of pending pairings, acceptance, audit and both inbox notifications commit together. The new epoch invalidates previous download grants. Activation and delivery history is filtered to the current interval; lifetime consumption still counts all intervals. New activation, download and unit receipt inserts must reference the current epoch. Acceptance retries read the outgoing receipt without inserting another one. Delayed holder-change notices are checked against their original sequence, not their retry time.

### Migration 189 · external webhook outbox

`20261213235959_license_webhooks` adds `license_hooks` and `license_hook_deliveries` with forced tenant RLS. No backfill. A partial unique index permits one non-disabled subscription per tenant, seller and product. The existing append-only `license_changes` ledger enqueues a unique `(hook_id,change_id)` in the same transaction, only for supported topics on active subscriptions. The external worker never reads the internal notice queue. Rows reference source changes, not serialized license data; the subscription stores a receiver fingerprint, not a destination or private key.

Claims use `SKIP LOCKED`, a 30-second lease and lease-conditional acknowledgement outside the network call. A process loss may cause a duplicate delivery. Crashes consume an attempt; an abandoned fifth attempt goes to `DEAD`. Restore the outbox with its source ledger and subscriptions. Keep outbound traffic closed during restore; retire restored subscriptions and require new grants and verification before enabling any dispatch. Review retention for disabled history and attempt aggregates before production. Do not edit applied migrations or replay old changes into new subscriptions.

### Wave E1 · wallet support cycle evidence

Migration 188, `20261213235959_license_wallet_support` adds `license_support_cycles` under forced tenant RLS, without backfill. An immutable snapshot and notice are saved per `(tenant, mandate, cycle)`; one open cycle per unit and one paid cycle per original support deadline. `SCHEDULED` / `RETRY` can close as `PAID`, `CANCELLED`, `EXPIRED`, `UNFUNDED` or `REVIEW`. Terminal rows cannot be rewritten. The settlement trigger checks the linked paid support amendment, cycle identity, payer, timing, currency, total and terms digest. Restore with wallet, orders, receipts, changes, rights, inbox and audits together.

Workers lock the wallet before the base order and unit, then reread the cycle and eligibility. The cycle UUID identifies the existing paid-change receipt. Payment, verified debit, commission, tax, support extension, terminal state, next notice and schedule share a commerce transaction. Failed transactions leave no partial debit or grant. A successful renewal restores the UTC anchor day after a short February. Neither use nor update rights are extended.

### Wave E2 · presentation revisions

`20261213235959_license_white_label` creates `license_brand_revisions` with forced tenant RLS, no backfill and one live row per tenant/seller/product. A trigger rejects deletes, modified content, skipped versions and invalid transitions. All rows start pending; staff approval or rejection records a separate reviewer. Approved or archived revisions may go live; live rows may be archived. Publication under the product lock archives the old revision and promotes its replacement in the same transaction. Audited changes use existing request receipts. Restore together with audits and approvals, with grants disabled until reviewed. Do not rebuild ownership, release permissions or financial state from presentation data.

### Wave F1 · declaration and review evidence

`20261213235959_license_workflow_compliance` adds `license_compliance_events` under forced tenant RLS with no backfill. Append-only rows reference the original purchased plan revision and unit. Each declaration snapshots the checkout digest, revision numbers, environment policy, current slot limit, declared usage and discrepancies. For non-package purchases the digest is reconstructed from the immutable plan and pinned release using the original checkout algorithm. Subsequent review and appeal rows retain the declaration snapshot. A separate per-unit sequence, not the entitlement sequence, orders events. Database guards check the purchased line, payer versus staff role in the workflow, previous event, independent appeal actor and exception deadline. Application permissions, product approval and policy comparison remain mandatory.

Writes serialize on the existing license lock; event, request receipt, audit and staff decision notification commit together. Response history is bounded to ten records; older evidence remains in the ledger. Restore together with purchase, release, ownership and audit records. Never convert historical discrepancies to suspension or fraud facts.

### Wave F2 · activity review evidence

`20261213235959_license_workflow_signals` adds `license_activity_reviews` with forced tenant RLS, an immutable event chain and a production activation index. No backfill. Snapshots contain a rule version, aggregate counts, license revision, observation window and signal categories; no copies of site identifiers, IP addresses, keys or installation records. The staff-reset count requires a matching `ADMIN_RESET` license change, not an owner-supplied close reason. The original unit lock serializes review actions, receipts, notices and audits. Triggers require a separate appeal reviewer, ordered events and unchanged evidence through resolution. Subsequent observations exclude activity already reviewed. Restore with audit, purchase, activation, receipt and notification evidence; do not replay a review as an entitlement event.

### Wave F3 · daily observations

Migration 193 (`20261213235959_license_workflow_snapshots`) adds `license_daily_observations` with forced tenant RLS, insert/select runtime access, immutable rows, aggregate bounds and one row per tenant/product/UTC day. Capture locks the product scope, reads rights, current ownership, funding, production activations and release data in one insert statement, and ignores duplicate inserts. A separate support cycle index covers unit/deadline lookups. Restore observed rows with their original timestamps; a gap cannot be repaired by projecting current balances backwards. Cohorts, support and payments are report-time queries, not stored snapshots.

### Wave F4 · evidence and export audit

No new table or migration. The product report reads tenant-scoped `vendor_settlements`, `bank_transfer_instructions`, `wallets` and `wallet_ledger` in the same statement as F3 purchase and refund checks. Settlement links, transfer rows and ledger postings are counted before matching to prevent join multiplication. Matching checks order, seller, gross, currency, nonnegative fee components, net arithmetic, completion dates, transfer amount, the `PAY-` transfer reference and the balance delta on the seller's `MERCHANT_SETTLEMENT` debit. Non-unit FX, ambiguous links and reversals cannot contribute to matched payout. No repair, transfer or entitlement mutation runs here.

`licensing.REPORT_EXPORT` in `audit_logs` records tenant, actor, role, applied filters, staff reason when applicable, export ID, observation time, byte length and SHA-256 of the serialized attachment. The response is sent only after commit. This proves generation, not receipt. No export bytes are retained server-side. Eligible application denials use `licensing.REPORT_EXPORT_DENIED` with a sanitized code; pre-handler failures, validation and rate limits are not generation records. Restore the audit and financial evidence together. Later report data cannot reproduce an earlier digest.

## Personal acceptance V1

Migration `20261214000000_license_acceptance` adds `accepted_at` (UTC instant at millisecond precision) and `acceptance_v1` (lowercase SHA-256) to `LicenseLine`. The existing immutable-line trigger protects them. The constraint allows both absent for pre-migration and negotiated lines or both present for personal checkout only. No default or historical backfill. The application requires acceptance on new personal orders; SQL shape checks alone cannot establish affirmative assent. Never allow an older writer during cutover.

`personalReceipt` in `backend/src/services/licensing.service.ts` hashes the canonical sorted-key JSON of the fixed English statement, profile, locale, tenant, order, item, original payer, seller, digital product, revision, quantity, release, database timestamp and verified offer digest. Personal offers use the historical checkout digest; fixed packages use the package digest. The immutable published revision and original pinned release are retained, not today's catalog selection. Each order line has one receipt shared by its ordinals. Creation rolls back with order creation. Settlement and idempotent replay do not manufacture another receipt.

This records a request under the authenticated buyer's authority, not a signed legal document, independent timestamp, screen capture, proof of reading, payment or authorization to use software. Preserve V1 text and canonicalization forever; a different presentation contract requires a new profile. Negotiated approvals, amendments and transfer acceptance remain separate facts. Localized presentation archives, structured policy approval and legal review remain outstanding.

## Structured review evidence (migration 195)

`20261214001000_license_policy_review` extends `license_plan_revisions`, not the generic approval ledger. `terms.legalPolicy` is part of the existing immutable JSON and terms digest. The nullable group `policy_decision`, `policy_reviewer_id` (users FK), `policy_reviewed_at`, `policy_digest` and `policy_reason` is either entirely absent or complete. No legacy decision or permission is backfilled.

`policy_draft_only` rejects pre-decided inserts. `immutable_revision` permits an existing undecided draft to receive one decision by the session actor, distinct from the seller, without changing terms or lifecycle fields. A structured publication requires approval. The application separately checks tenant, live staff authority, product ownership, enrollment and digest equality. A row lock serializes competing decisions; the existing receipt and audit writes share the transaction. The database does not interpret prose, certify authority outside the application or independently calculate the JSON digest. Restrict access to case reasons and reviewer identity, including exports and backups.

## Original text archive (migration 196)

`20261214002000_license_archive` adds nullable `license_lines.agreement_en_v1`. One document per structured personal order line, not per activation or license unit. The existing immutable-line trigger covers the new column. The check requires a personal receipt and 1–262,144 bytes when present. No backfill: absence can mean a valid pre-archive receipt. The order transaction compares the supplied document hash against server-rendered text before inserting the line. The receipt digest includes `agreementSha256` only when a document exists, preserving the previous hash input for every historical receipt. Verification hashes stored UTF-8 text without invoking a renderer. Database constraints alone do not validate cryptographic content.

Installation state queries omit the text. Payer history and authorized independent usage appeals fetch it separately. The immutable compliance event stores the document hash, not a duplicate of the text. The contract inventory recomputes receipts including any archive; a missing or changed document covered by a receipt counts as `invalidReceipt`. These internal integrity checks are not an independent digital signature or an offsite preservation guarantee.

## Enterprise offer evidence (migration 197)

`20261214003000_license_enterprise_archive` adds nullable `license_agreements.offer_en_v1` (1–262,144 bytes when present). The `enterprise_archive` guard requires text on insert and fresh acceptance. `preserve_agreement` already prevents later mutation of offer fields or deletion. Existing decisions remain valid; a pending legacy quote can be withdrawn or declined. No document is synthesized for an older agreement.

The V2 quote digest adds `offerSha256` over the stored UTF-8 bytes to the existing channel, revision, original plan, seats, negotiated currency/amount, reference and window. The original V1 digest is preserved for null archives. The payment preview binds the quote digest; the paid item retains that digest and the line references one unique agreement. No second personal receipt is created. The read-only inventory recomputes both versions; a changed or removed V2 document yields `invalidAgreement`. Retain original labels in restricted storage and include these bytes in restoration and privacy reviews.

## Paid amendments and recurring authorization evidence

No new migration or ledger. The existing `immutable_change` trigger protects `license_changes.purchase` JSON. A new archived charge includes `document` (English `TEXT_V1` text and its SHA-256), `acceptedAgreementDigest`, `acceptedAt`, the existing price and payment evidence, and the actual applied entitlement. The signed quote binds the offered document, license revision and previous entitlement. For coverage starting at payment, the final date is calculated against the paid order timestamp, not the preview clock. The original license line and receipt remain separate.

`license_support_cycles.consent` V2 adds the original authorization document and accepted hash to the existing economic and policy fields. The cycle guard prohibits editing consent. Each successor carries the original authorization and time unchanged. Workers verify the document against its saved hash and accepted reference and compare the current policy, price, tax, anchor and coverage eligibility before collection. Unverifiable V2 evidence stops collection at `REVIEW`. Original V1 schedules keep their existing comparison rules and do not acquire text retrospectively. Automated charges never use a fresh one-time document as evidence of buyer assent.

The owner history reads terminal cycles and the scoped STOP audit time, not raw audit metadata. Identity, tenant and license scope apply to both. These are application integrity checks, not independent signatures.

### Agreement reconciliation

`license-contracts.ts` invokes `license-reconciliation.ts` in the existing read-only tenant transaction. No new table, backfill, worker or public route. The [operator inventory](deployment.md#historical-contract-inventory) has three independent evidence paths:

1. `license_lines → orders → license_keys → ISSUE → wallet_ledger/wallets or payment_transactions`, plus USE, SUPPORT and UPDATE presence per unit. This checks issuance, not the current holder's standing or a replay of all original right values.
2. `license_changes → orders + license_plan_revisions + license_rights`, plus a reverse scan from `order_status_history`. Use the historical revision and approved digest for structured plans even after retirement, not today's quote. Check document bytes and accepted hash, amount, tax, credit and applied change. Use `license_change_paid` and `license_refund_state` for active payment and reversal classification. A later grant can exceed the promised floor. For continuous monthly renewals allow restoration of a longer month's day after month-end clipping; current start dates can have reset after a lapse.
3. `license_support_cycles → predecessor/successor + paid change`. Compare mandate, payer, consent, original acceptance time, coverage boundaries, successor notice time and settlement references. Report V1 separately. Missing V2 bytes or one-sided hashes are not legacy. Without an independent historical marker a fully absent optional one-time archive cannot be distinguished from a pre-archive transaction.

Results indicate internal consistency, not independent signatures, external collection, legal sufficiency, or completeness after coordinated deletion. No rows are repaired on read.

### Linked installation recovery · existing storage only

No migration. Continue using `license_activations` for challenges and registrations. Ordinary challenge digests are unchanged. A linked digest includes a replacement profile, the challenge, source activation UUID and destination environment. Only a closed row in the current tenant/unit/ownership epoch can be selected. Issuance audits the association but does not claim the source. The existing unit lock serializes redemption, and the `license_requests` primary key arbitrates the one-successor link: principal `INSTALLATION:0`, operation `REPLACEMENT_V1`, token = source activation ID, resource = successor activation ID, with unit and ownership epoch. Preserve these receipts for the life of the activation history; do **not** treat them as temporary retry records. Any future receipt cleanup must account for the link before rollout. No retention job or historical inference is added.

`licensing.INSTALLATION_REPLACED` stores prior/current activation IDs and the new environment, not a host, key, response or signature. The ordinary activation fact and its webhook remain the only new activation, not two changes. Closing the successor does not reopen its predecessor. A later move starts from the latest closed activation. This pilot is separate from ownership transfers, support recovery reviews and key rotation.
