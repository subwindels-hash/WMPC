# Windels licensing infrastructure · expanded development specification

**Scope:** eight coordinated engines, 15 additional systems and five marketplace capabilities. This extends the [original design](README.md), not the production approval. “Existing” means implemented for the managed subset in this branch, not externally certified. “Proposed” means work still to build and independently test. The [progress record](progress.md) and [deployment gates](deployment.md) remain authoritative for release decisions.

**A key identifies a license. It cannot prevent copying downloaded source code.** Sellers may choose a product-specific integration: verify a right before serving a hosted feature, pair installations for online checks, verify signed release manifests, or deliver files only against a protected entitlement. Customers must see the required connectivity, data collected, outage behavior, installation limits and offline window before purchase. A signature establishes provenance, not secrecy. A download count is neither an installation nor proof of use. No marketing, SDK or seller control may claim otherwise.

## Eight engines, one decision model

These are responsibilities inside the existing Windels commerce boundary, not eight new services. Use the existing identity, tenant context, PostgreSQL transactions, orders, wallet, providers, escrow, CRM and audit. No seller-side minting, independent balance or parallel checkout. Each row defines a test gate that can fail independently of the others.

| Engine | Owns and shares | Independent acceptance gate |
|---|---|---|
| 1. License Generation | Converts one settled line unit into a durable unit, initial rights and issue fact. Recovery can rotate its secret without reissuing the purchase. | Concurrent settlement, retry and rollback yield one unit per ordinal or none. No readable keys in logs, seller views, event payloads or analytics. |
| 2. License Verification | Resolves authenticated account, organization grant or signed installation to one tenant/product/unit. Delegates decisions to engine 4. Owns the optional offline format. | Wrong principal, tenant, product, installation, revision or expired proof never yields a usable decision. A missing dependency is not a positive result. |
| 3. Activation Management | Pairs installations, accounts for active slots, records releases and resets. An employee seat is not an installation slot. | Race identical and distinct targets at the final slot, revoke during activation, then reconcile open bindings, events and available capacity. |
| 4. Entitlement Management | Evaluates independent USE, SUPPORT and UPDATE clocks, financial standing, scope, delivery policy and holds at database time. | Boundary tests at start and exclusive end. Support expiry cannot terminate lifetime use. Loss of update coverage alone cannot remove the purchased release. |
| 5. License Lifecycle | Coordinates ownership, recovery, amendments, disputes, reversals, cancellations, mandates and expiry. Owns ordered change facts, never edits the original contract. | Competing accept, renew, cancel and refund events converge on one owner, one financial effect per fact and a reconstructable history. |
| 6. Digital Distribution | Maintains release metadata, compatibility, documentation, private files, manifests and Update Center. Calls engine 4 before granting and consuming access. | Unpublished, unscanned, withdrawn, altered or wrong-product bytes are never delivered. Repeat the check after staging bytes. Verify support files separately. |
| 7. Developer Integration | Versioned APIs, SDKs, documentation portal, webhooks and limited enterprise presentation. Translates decisions; never creates them. | Shared cross-language contract tests, event authenticity, duplicate delivery, revoked subscription, tenant isolation and outage tests. |
| 8. License Intelligence | Read-only activity and revenue projections, compliance cases, abuse signals and support quality. Submits recommendations to lifecycle review. | Reconcile totals with immutable financial facts and distinct actors; test role separation, redaction, false positives and successful appeals. No automatic punishment from a score. |

### Shared contracts and ownership prerequisites

1. **Keep purchase evidence immutable.** `LicenseLine.customer_id` is the payer, not a field to overwrite when someone changes owner. Keep the original payer, effective holder, authorized operator and installation separate in queries, payment checks, grants, notices and reports. Preserve ordinary single-owner behavior during migration. Never infer ownership from possession of a key or access to an email address alone.
2. **Ownership ledger:** [Original issue](database.md#wave-c--original-ownership-record) now supports organization operators and a second personal holder interval in the V1 pilot. Target for reassignment: tenant/unit, owner type and ID, effective interval, ownership epoch, initiating case and predecessor. One current holder; no overlapping intervals. Delegations have their own scopes, issuer, expiry, withdrawal and membership evidence. Requests, grants and offline leases reference the epoch. Update all consumers and RLS policies together before exposing transfer. Keep historical invoices and old private ticket conversations with the original participants.
3. **Decide at the point of action.** Resolve trusted scope, validate the payment and reversal chain, verify the subject's current authority, evaluate requested right and policy, then check capacity or delivery constraints. Return a reason, effective revision, decision time and expiry, not a transferable authorization flag. An unavailable verifier must not mint new access. Online denials take effect on the next decision; offline revocation has a bounded delay.
4. **Commit changes once.** Use the commerce transaction and consistent resource lock order. Preserve the wallet-before-eligibility ordering for wallet amendments. Idempotency binds tenant, actor, operation and request digest; a conflicting replay fails. Append changes and outbox entries in the same transaction. Proposed event envelope: opaque event ID, tenant, unit reference, type, sequence, schema version, timestamp, causation and approved fields only. A notification failure cannot undo payment or issue another unit.
5. **Operate internationally.** Pin currency and monetary precision with the order and tax allocation; never aggregate unlike currencies. Do not assume all currencies have two minor digits. Use UTC for decisions, localized dates, currencies and translated accessible content for presentation. Review jurisdiction-specific consent, renewal reminders, cancellations, refunds, tax invoices, residency and retention before opening a market. Windels support remains available regardless of seller support coverage.

## Additional systems · delivery and acceptance

Numbers match the requested systems. Unless marked existing, the described contract is proposed.

### Account protection and lifecycle

| ID / system | Required behavior | Release test |
|---|---|---|
| 1 · Transfer management | Opt-in, versioned plan policy. Verified owner steps up, names one verified recipient in the same tenant, sees consequences and confirms. Pending → accepted, declined, expired or cancelled. Enforce cooldown and transfer count; block disputed, unpaid, organization-controlled or mandate-bound units. Acceptance atomically changes holder, rotates key, retires old bindings and outstanding authority, keeps remaining clocks and quota, and notifies both parties. | Race acceptance, cancellation and refund. One winning decision, no double ownership. Former holder loses future grants, reveal and updates. Recipient cannot see prior invoices or tickets. Require outstanding offline leases to expire first. |
| 2 · License recovery | **Local pilot:** authenticated Library, masked keys, audited reveal and [verified-owner key replacement](api.md#wave-c--compromised-key-replacement-local-pilot) with a separate confirmation, 24-hour cooldown and buyer notice. **Local staff review:** [two-person receipt review](api.md#wave-c--purchase-review-for-identity-support) after verified-channel identity support. **Still required:** independently governed exceptions for customers without their registered channel and end-to-end identity restoration. Never send a raw key in email or support chat. | Non-owner and unverified claimant receive no ownership disclosure. Expired proof or repeated request cannot rotate twice. Rotation invalidates old online authority without duplicating units. |
| 3 · Dispute management | **Local first slice:** [order-linked unit holds](api.md) for base and amendment disputes, reasoned staff decisions and independent release. **Still required:** extend CRM with access-specific cases, evidence, deadlines, customer-facing written decisions, appeals and closure. Separate seller technical support from a Windels appeal. Prevent interested staff or sellers deciding their own case. | Test participant-only evidence, late provider events, simultaneous appeal and reversal, and release of only the resolved hold. A seller cannot revoke an appeal. |
| 4 · Refund and cancellation | **Local first slice:** [wallet refund evidence and cancellation](api.md), exact staff-confirmed credit allocation by line/unit, ambiguity and amendment holds, release of affected bindings, notices and tenant reconciliation. **Still required:** external financial event inbox, provider and chargeback replay, multi-credit and tax/discount allocation, amendment unwinding and independent finance review. Full reversal ends future access; ambiguous partial reversal holds affected units for review. A subscription stop is not a historical refund. | Duplicate or reordered events produce one effect. A partial refund of one unit must not cancel another. Recovery from a dispute must not undo a separate refund or staff hold. |
| 5 · Abuse detection | **Local pilot:** [staff-initiated activity review](api.md) alongside limits, audit and burst notices. **Broader acceptance requires:** versioned signals for repeated resets, concurrent distinct targets and unusual activation velocity. Minimize data; separate staging, shared networks and enterprise fleets. Escalate with evidence, human review and appeal. | Simulate legitimate migrations and sharing patterns. Measure false positives. No cross-seller data, automatic permanent revocation or denial based only on IP. |

### Product integration and enterprise operations

| ID / system | Required behavior | Release test |
|---|---|---|
| 6 · Offline validation | Explicit approval per product. Issue a signed, installation-bound, short-lived USE lease only after online eligibility. Bind issuer, audience, product, unit, installation key, ownership epoch, revision, issue time, expiry and signing key ID. End no later than the use deadline or approved maximum. No offline grants for downloads, support, pairing or billing. | Verify wrong binding, expiry, clock anomaly, key rollover, reconnect and revocation lag. Document mutually exclusive transfer and offline windows. No indefinite fallback or promise of instant offline revocation. |
| 7 · License SDK | Extend the existing `sdk/` languages, starting with PHP/WordPress and TypeScript, then Python, Java and .NET. Provide pairing, signed checks, release, entitlement results, manifest verification and controlled download. Keep installation keys in platform storage, never ship Windels private signing keys or require customer account tokens in distributed plugins. | One versioned set of positive and negative vectors per language. Require interoperability, timeouts, idempotency, redacted errors and documented compatibility policy. |
| 8 · Developer documentation portal | Publish a versioned developer site generated from reviewed OpenAPI and SDK examples. Include onboarding, scopes, signing, activation lifecycle, renewal, sandbox fixtures, error recovery, webhook delivery, offline constraints, deprecations and changelog. Separate integration docs from seller installation docs. | CI compiles examples and checks API parity and deprecated-version warnings. Public examples use synthetic data; drafts and private seller docs remain protected. |
| 9 · Webhooks | Separate external subscriptions from internal notices. Verified HTTPS destinations, explicit tenant/product/topic grants, per-subscription signing and rotation, delivery IDs, bounded retries, failure queue, audited redelivery and rapid disable. At-least-once, not exactly-once. No keys, pairing secrets, raw targets, buyer email or download tickets. | Test authentic delivery, duplicate and out-of-order events, destination restrictions, recipient revocation, retry exhaustion and scope change between enqueue and dispatch. |
| 10 · White-label configuration | **Local pilot:** [buyer documentation panel](api.md). Approved enterprise sellers may configure validated logos, colors, localized labels, documentation and help links. Version, preview, review, publish and roll back. Windels controls issuer, identity, checkout, legal terms, disputes, receipts and security messaging. No custom executable templates. | Test contrast, unapproved branding, malicious content rejection, safe defaults and tenant-separated caches. Branding cannot change any right or obscure Windels support. |
| 11 · Enterprise management | **Local pilot:** [named status readers](api.md#wave-c--team-status-seats-development-only) and [technical administrators](api.md#wave-c--technical-administrators-local-pilot) plus [shared inventory and billing review](api.md#wave-c--organization-inventory-and-billing-review) for an existing purchaser and organization. **Negotiation:** [private quotes](api.md#wave-c--private-enterprise-quotes) record pre-tax terms without checkout. **Still required:** Organization-owned purchases, named administrators, billing contacts, teams, employee invitations, role-scoped assignments, reassignment and offboarding. Contract distinguishes member count, concurrent use and installation cap. Enforce both organization and product limits. | Race the last seat across teams. Removed staff lose future access, not organizational purchase history. Keep billing permissions separate from installation management. |
| 12 · Subscription billing | **Local pilot:** [opt-in monthly NGN wallet support](api.md) alongside unchanged one-time purchases. **Wider rollout requires:** explicit mandate and consent snapshot, interval, price, currency, tax, renewal notice, billing anchor, cancellation, grace, dunning and reauthorization for material changes. Unique cycle identity; extend only purchased clocks after verified payment. No automatic conversion of one-time purchases. | Race cancel, callback and retry. One debit and one extension per cycle, no advance on failed payment. Test month-end, leap year, mandate withdrawal, refunds and grace expiry without removing perpetual rights. |
| 13 · Compliance management | **Local pilot:** [advisory declarations and independent appeal](api.md). Record accepted policy revision, declared usage scope, exceptions and expiry. Explain violations, allow remediation, preserve evidence and appeal, and restrict enforcement to authorized reviewers. Separate contractual enforcement from fraud indicators. | No retroactive application of newly edited terms. Reproduce decisions from the historical contract. Prevent seller access to other sellers' evidence or platform-wide actions. |
| 14 · Software distribution | **Existing:** private versioned releases, scan requirements, signed manifests, pinned base and one-use grants. **Extend:** quarantine and promotion, multipart resumable ingestion, regional private delivery, withdrawal propagation, object-version recovery and capacity monitoring. Bind release metadata to immutable bytes. | Verify revoked release denial, entitlement recheck, partial transfer accounting, object restore and signature verification under real storage and scanner conditions. Local protocol tests are not hosted certification. |
| 15 · Analytics and intelligence | **Local pilot:** [daily observations, reported adoption, monthly support cohorts, reply performance and single-line wallet gross/refund/net by currency](api.md) alongside current balances, activity and amendment totals. Audited JSON exports and internal settlement, transfer and wallet matching are available in the local pilot. **Extend:** full churn, provider chargebacks, broader allocations and independent finance validation. | Reconcile to orders, reversals and settlement ledger. Deduplicate retries, distinct units and users separately. A download is not an installed update. Demonstrate seller isolation and bounded report cost. |

## Five customer and seller capabilities

### A · Digital Product Update Center — initial slice implemented

`/library/licenses?view=updates` compares the latest published stable release with the purchase, not an inferred installed version. Customers can search across managed purchases, filter newer releases or latest security updates, inspect release notes, update period and minimum installed version, and open the existing release history and delivery controls. Show separate rows for different contracts on the same product: one may have coverage while the other does not. Opening the index never consumes quota. See [API details](api.md#update-center).

Next: report installed versions per authorized installation with last-seen dates, identify unknown/stale observations, distinguish compatible update paths from missing prerequisites, allow opt-in beta tracking and surface relevant security advisories even when a later feature release supersedes a security release. No forced install. Legacy files without managed release history stay in Digital Library.

### B · Product compatibility management — implemented for managed releases

The current seller editor copies the latest visible stable snapshot as the product default. A new draft can change or remove requirements; existing releases cannot be edited in place. Buyers can compare entered values locally, without uploading a machine inventory. This is a disclosure, not a license condition or an automatic installer decision. See the [compatibility contract](api.md#product-compatibility).

A seller edits a product default and publishes an immutable snapshot per release. Model each requirement as platform or dependency identifier, version constraint, required/optional, applicability and tested date. Cover PHP versions, WordPress core versions, operating systems and architectures, browsers, named extensions/libraries and their dependencies, and minimum runtime resources (memory, storage, CPU or hosting features, with units). Distinguish **tested**, **unsupported** and **unknown**; an omitted field never proves compatibility. Preserve the existing minimum installed product version separately.

Show the matrix before checkout, on release pages and in the Update Center. Evaluate submitted environments only with consent; send no machine inventory by default. Test inclusive/exclusive version boundaries, missing dependencies, unknown platforms and conflicting ranges. A missing requirement must not remove a buyer's historical rights or silently label a build compatible.

### C · Product installation documentation — local first slice

**Implemented:** [guide contract](api.md) and seller editor, public reader, My Licenses and legacy library. Plain text only; attachments and embeds are disallowed, not scanned or rendered. Browser language matches rank first within each page, retaining all other languages. Captions are seller-attested, not externally verified. Legacy history is limited to unversioned instructions. Independent accessibility, multilingual fallback, moderation/takedown and hosted isolation review remain open.

**Target:**

Support every digital product, including non-managed products. Version and localize installation guides, configuration guides, captioned video tutorials with transcripts, API references and troubleshooting articles. Bind each to seller, product and optional release range. Support draft, preview, publish, retire and historical access. Separate public prerequisites from buyer-only instructions. Sanitize rich text and links, restrict embeds, scan attachments and never render seller scripts. Keep documentation available independent of paid support where the purchase promises it. Test unpublished drafts, cross-owner requests, historical release matching, locale fallback and keyboard access.

### D · Product support rating — local first slice for managed technical cases

**Implemented:** [case ratings and private feedback](api.md) with four independent scores, 48-hour edits, a separate first-reply metric, a five-distinct-buyer minimum, staff note review and second-reviewer appeal. Comments remain private; no seller moderation or individual score feed. The threshold is a local default, not a guarantee against inference from changes over time. No eligibility backfill for already closed cases without resolution evidence. Independent policy, abuse and privacy review remain open.

**Target:**

One verified customer rating per resolved technical case, not per reply. Capture four independent 1–5 scores: response time, problem resolution, technical knowledge and customer experience. Show measured first-response duration separately. Allow optional moderated comments and a limited edit window, not seller edits or suppression. Reopening a case must not create an extra vote. Exclude self-rating, duplicates and unverified cases. Display sample size and per-dimension aggregates separately from product reviews; hide small cohorts until policy permits. Test participant scope, concurrent submissions, reopen, moderation audit, appeals and protection of private ticket text.

### E · License Marketplace — fixed-price pilot and proposed negotiated quotes

**Local upgrade pilot:** Sellers can offer a one-step, price-difference upgrade between compatible fixed packages. The existing owner amendment flow preserves extra slots, installations and longer paid coverage. See [eligibility and quote rules](api.md#wave-b--one-step-package-upgrades-local-pilot).

Default plans still match the listing price. The local, opt-in NGN wallet pilot supports separate published prices above a required listing-price package. Other currencies, provider settlement for independent prices and negotiated quotes are not enabled. Example only; sellers configure each plan separately:

| Package | Example USD price | Websites | Technical support |
|---|---:|---:|---|
| Basic | $29 | 1 | 6 months |
| Professional | $79 | 5 | 12 months |
| Business | $149 | 20 | 12 months |
| Enterprise | Quoted | Negotiated | Negotiated |

Each package has independent publication state, price or approved quote, currency, site/installation policy, environments, usage, updates, support, delivery limits, renewal/add-on offers and transfer policy. An enterprise quote must bind the approved customer or organization, negotiated limits, total and expiry. Custom is not zero price or unlimited. Disclose update rights rather than inferring them from support. Show a comparison and selected price at every step; use a truthful starting price for listings.

Use a cart-line identity containing product **and** package revision; separate package lines on one order must not merge. Replace the current one-line-per-managed-product checkout assumption deliberately. Server-side pricing must feed discounts, tax, commissions, escrow, provider verification, invoices and refund allocation. Pin the accepted terms and quote digest; refuse stale quotes before debit. Test two packages of the same product, mismatched currency, quantity, seller price changes during checkout, enterprise quote scope, replay after retirement and unit-specific partial refund. Preserve legacy and single-price paths behind independent rollout controls.

## Phased delivery and release authority

| Wave | Deliverable | Exit requirement |
|---|---|---|
| A · Discovery and trust | Update Center first slice, then compatibility, installation documentation and ratings | Independent distribution and privacy tests; current release metadata cannot confer access. |
| B · Financial correctness | Line-specific cancellation/refund reconciliation, dispute holds, independently priced packages, upgrade quotes | Finance verifies allocation through reversal, including mixed baskets and gateway replay. |
| C · Ownership | Recovery and rotation, ownership ledger, enterprise delegation, then opt-in transfers | All owner readers and writers migrated and tested; no old grant survives reassignment. |
| D · Integration | Documentation portal, SDKs, external webhooks, then separately approved offline leases | Independent interoperability tests and written acceptance of offline revocation delay. |
| E · Enterprise billing and branding | Subscription mandates and lifecycle, white-label configuration | Regional legal, payment, accessibility and isolation acceptance. |
| F · Intelligence | Compliance workflow, abuse signals, historical analytics and exports | Begin collecting minimized facts in earlier waves. Reconcile independently before enforcement or broad reporting. |

Each wave needs an owner, threat and privacy review, versioned contract, migration and recovery plan, disabled-by-default writes, independent test fixtures and rollback rehearsal. Separate engineering evidence from reviewer sign-off. Record release SHA, scope, observations, failures and approver for every engine affected. Run the existing [release matrix](README.md#acceptance-evidence-still-required) in addition to these tests. No new model, route, service, page, provider mutation or production enablement is approved merely by inclusion here. Pending policy decisions include transfer cooldown, offline lease duration, enterprise seat semantics, partial-refund allocation, subscription grace, retention and regional obligations.

### Wave C update — organization checkout

The separate local wallet pilot now redeems private agreements with explicit final-total approval and organization-owned issuance. See deployment limits and API steps. Controlled ownership transfers and owner succession remain pending.

### Wave C — limited administrative handover

A verified organization owner can now hand off ordinary reader-seat management to one consenting administrator per purchased unit, subject to ongoing owner authority. This is reversible delegation, not succession. A departing owner's replacement and personal license transfers still need independent approval, historical separation and retirement of prior access.

### Wave C — single-unit organization succession

Implemented one-time, two-party operator succession between existing verified co-owners for a narrowly eligible purchased organization license. See [pilot limits](deployment.md#single-unit-succession). This supersedes the earlier pending status only for this case. Personal ownership transfer, multiple units, previously used licenses and unavailable-owner recovery remain separate work. Do not reuse the unchanged organization holder epoch for an actual change of holder.

### Wave C — personal transfer V1

[One-time personal reassignment](api.md#personal-license-transfers-v1-developmenttest) now works locally for explicitly approved single-site revisions under the [pilot limits](deployment.md#personal-transfer-pilot-v1). This supersedes earlier pending status only for that scope. Broader plan policies, commercial resale, offline use, repeated transfers, enterprise holder changes and production approval remain out of scope.

### Wave D — developer documentation preview

`/developer/licensing/v1` is the first integration slice. Ten reviewed operations, local synthetic decisions and a TypeScript decision reader are available in development. This is not a signing client or a hosted sandbox. Offline leases need separate written approval. No rollout gate changed.

### Wave D — installation SDKs, five runtimes

[TypeScript, PHP/WordPress, Python, Java and .NET](../../sdk/licensing/README.md) now implement online activation, verification, release and verified package retrieval. Shared synthetic cases exercise all five clients against the server's request schemas and proof verifier. Follow-up work: native transport and live host acceptance, plus external licensing webhooks. No offline or production approval is implied.

### Wave D — external webhook pilot

The separate [webhook outbox](database.md#migration-189--external-webhook-outbox), seller controls and [receiver contract](api.md#receiver-contract) are implemented for operator-approved development/test integrations. At-least-once processing with a finite failure queue, not exactly-once delivery. Live TLS, independent interoperability, retention, restore and production approvals remain open. No offline authorization was implemented; the offline revocation window still requires separate written approval.
