# FF-2026-12-13 · Managed license issuance

Development scope approved in this branch after [architecture review](../../licensing/README.md). This exception covers four models (`LicensePlanRevision`, `LicenseLine`, `LicenseRight`, `LicenseChange`) and `licensing.service.ts` extending existing digital commerce. The approved activation milestone adds `LicenseActivation`, `LicenseRequest`, one activation service, one licensing router and 12 paths/operations. The support and update milestone adds `TicketReply`, `TicketAttachment`, `ProductVersion`, three services and 23 operations on 21 additional paths; the existing CRM case creation endpoint is extended in place. The seller milestone adds one vendor product page and one service with four read operations on three additional paths. The customer milestone adds one authenticated library page and two GET operations on two paths for active public terms and checkout discovery, reusing the existing cart and checkout. Private delivery adds ProductDownloadRecord, a download service and three operations on three paths in the licensing router. One-time wallet renewals and seats extend LicenseChange with paid order evidence and add a service with GET and POST on one licensing path. Staff administration adds one dashboard, one service and four operations on four paths within licensing. No admin permission grants are seeded. Notifications and reporting add LicenseNotice, two services and two GET operations on two paths. No report permissions or email delivery are enabled by the seed. The feature freeze stays active. No production activation, rollout or migration of existing keys authorized by this exception. See [status and test limits](../../licensing/progress.md).

## Decision requested · pending expansion only

**Status: pending. No new exception recorded.** Product and engineering owners: decide whether to include each wave below in the proposed merge, defer it, or request changes. These are incremental counts above the existing branch ceilings, **not** the total feature footprint. The numbers below do not confer authority to deploy, sell, send external traffic, grant permissions or issue offline leases.

| Wave and review boundary | Models | Services | Paths | Operations | Pages | Decision |
|---|---:|---:|---:|---:|---:|---|
| A · Product guides and technical support ratings | 2 | 1 | 7 | 8 | 0 | Pending |
| B · Refund reconciliation on the existing payments path | 0 | 0 | 0 | 1 | 0 | Pending |
| C · Key rotation, teams, agreements and personal transfers | 1 | 3 | 5 | 9 | 0 | Pending |
| D · Developer guide, client integration and webhook outbox | 2 | 1 | 1 | 2 | 1 | Pending |
| E · Monthly wallet support and brand review | 2 | 2 | 4 | 5 | 0 | Pending |
| F · Compliance, activity review, daily observations and report exports | 3 | 2 | 4 | 4 | 0 | Pending |
| **Unapproved delta** | **10** | **9** | **21** | **29** | **1** | **Pending** |
| Existing ceiling | 894 | 527 | 2,068 | 2,554 | 353 | Unchanged |
| Measured working tree | 904 | 536 | 2,089 | 2,583 | 354 | Not approved |

No extra router or enum allowance is requested. B adds only a POST to a path already counted. F3 adds a model, not a new endpoint; F4 reuses existing reports. The monitoring and migration checks add no measured business surface. A zero in a column does not waive domain review.

### Review assignments and decision record

- **A · Marketplace and privacy:** approve content publication, rating eligibility, appeal handling and small-group privacy. Review `ProductGuideRevision`, `SupportRating` and `productGuide.service.ts`.
- **B · Finance:** confirm unit allocation, idempotent reversal and dispute evidence. Review mixed baskets and external chargebacks separately from wallet evidence.
- **C · Identity, enterprise and finance:** decide owner continuity, revocation, cooling periods, seat delegation and wallet authority. Review `LicenseAgreement` and the team, agreement and transfer services. Transfer depends on the ownership history and refund controls.
- **D · Developer platform and privacy:** review the developer page, `LicenseHook`, `LicenseHookDelivery`, webhook service, disclosure rules, consent, replay and native SDK acceptance. Offline rights are excluded.
- **E · Billing, legal and accessibility:** review `LicenseSupportCycle`, `LicenseBrandRevision`, mandate and branding services, withdrawal, collection limits and brand review separation.
- **F · Trust, support and finance:** review `LicenseComplianceEvent`, `LicenseActivityReview`, `LicenseDailyObservation`, compliance and activity services, evidence retention, export privileges and reconciliation. Advisory signals are not approval for automated enforcement.

For each decision record **wave, disposition, exact reviewed commit, accountable owner, required domain reviewers, evidence link, conditions, date and follow-up owner**. No decision is implied by silence. See the [candidate review](../../licensing/release-candidate.md) and [acceptance criteria](../../licensing/expansion.md#phased-delivery-and-release-authority).

If any scope is deferred, review dependencies and recount the actual smaller patch. Turning a flag off does not remove code from the freeze census. Do not delete applied migrations or remove existing functionality to lower a count. Only after documented authorization should maintainers record narrowly scoped exceptions and reconcile the governance tests. Repeat the freeze check on the reviewed revision. Production and staging authorization remain separate decisions.

## Reconciliation for owner review · D7.15

Use the [owner packet](../../licensing/owner-review.md) for dependencies, deferral choices, staging criteria and sign-off responsibilities. The table above attributes the **existing** branch variance, not the incremental size of a new pull request. The migration contract orders `license_wallet_support` before `license_webhooks` under their common timestamp. The historical labels below have been corrected to **188 for wallet support** and **189 for webhooks**; no SQL was renumbered or changed. Migrations 194–197 also require review even though they add no counted model or operation. No wave has been approved by this reconciliation.

## Detailed review history

### Pending owner review — product documentation (not an approved exception)

Wave A development adds one Prisma model (`ProductGuideRevision`), one backend service (`productGuide.service.ts`), three OpenAPI paths and four operations. No new router or page. Covers both legacy and managed digital products. See [contract](../../licensing/api.md) and [test limits](../../licensing/progress.md). The approved ceilings remain unchanged. Explicit owner disposition is required before merge; no rollout requested.

### Pending owner review — technical support ratings (not an approved exception)

Wave A ratings add one Prisma model (`SupportRating`), four paths and four operations to the existing licensing router, no service or page. Includes buyer submissions, privacy-threshold summaries and private note moderation with appeals. Together with pending product documentation this is +2 models, +1 service, +7 paths, +8 operations above approved ceilings. No policy, permission seed, release state or baseline change requested automatically. Keep merge blocked pending owner review.

### Pending owner review — refund reconciliation (not an approved exception)

One additional POST operation on the existing staff payments path; no new model, service, router or page. Includes an additive migration, tenant-gated cancellation worker and terminal unit allocation for a verified existing wallet credit. Cumulative pending delta including guides and ratings: +2 models, +1 service, +7 paths, +9 operations. Requires owner and finance review. No changes to approved ceilings or production grants.

### Pending owner review — compromised-key rotation (not an approved exception)

One new POST path and operation on the existing licensing router. No new service, model or page. Uses the existing step-up endpoint with a separate purpose and license scope. Review owner verification, cooldown, authority retirement, notice delivery and restore handling. Default-off `LICENSE_ROTATION_TENANTS`. Cumulative measurements: 896 models, 528 services, 2076 OpenAPI paths, 2564 operations. No freeze ceilings changed.

### Pending owner review — team status readers (not an approved exception)

One service, one path with two operations, no new model or page. Development/test only, no organization-owned sale or change to activation rights. Review directory evidence, named-seat limits, event retention and contract expiry. Cumulative measurements: 896 models, 529 services, 2077 paths, 2566 operations. No change to freeze ceilings.

### Pending owner review — technical team delegation

Extends the existing team endpoint and license changes with explicitly accepted test-only disconnects. No additional route, model, page or service. Review directory authority, environment classification, pause and rollback. Development/test only, default off. Existing freeze ceilings unchanged.

### Pending owner review — organization inventory and billing review

Extends the existing team endpoint with shared organization seat accounting and a separately enabled billing review scope. No new page, service, route or model. Review commercial disclosure, cross-unit locking, agreement persistence and privilege separation. No authority to pay, transfer or enroll production tenants. Freeze ceilings unchanged.

### Pending owner review — enterprise agreements (not an approved exception)

Private negotiation adds `LicenseAgreement`, `licenseAgreement.service.ts`, two paths and four operations to existing licensing surfaces. No new router or page. Review confidentiality, named participant lifecycle, quote retention and the boundary between acceptance and commerce. Measured 897 models, 530 services, 2079 paths and 2570 operations. The approved ceilings stay unchanged. Development/test only; no merge or production approval.

Migration 183 adds private wallet settlement and organization-held issuance under existing agreement routes (development/test only). Review financial reconciliation, authority loss and 365-day delegation before any rollout. Freeze remains active: 897 models, 530 services, 2079 paths, 2570 operations. No ceiling change requested by this implementation.

Migration 184: local seat stewardship uses existing team routes and event storage. Review directory visibility and the policy that reader seats survive steward revocation. No change to freeze ceilings, production access or license ownership.

Migration 185 adds one-time organization operator succession in development/test only. Review co-owner eligibility, consent, notification policy, recovery after operator loss and immutable payer separation before expanding. Existing team routes only; production approval and freeze exception still outstanding.

Migrations 186–187 and `/api/v1/licensing/me/transfers` GET/POST introduce a local-only one-time personal transfer pilot. Review plan consent, customer identification, 30-day minimum age, 24-hour invitation expiry, remaining rights, notification privacy and post-transfer refund handling. Measured totals: 897 models, 531 services, 2080 paths, 2572 operations. Freeze ceilings unchanged; no production activation.

Wave D adds `/developer/licensing/v1`, five installation SDKs, migration 189, the external delivery service and GET/POST `/api/v1/licensing/vendor/products/{productId}/webhooks` for a development/test-only pilot. Review external disclosure, endpoint ownership, outbound networking, key rotation, history retention, replay and restore before rollout. Measured 899 models, 532 services, 2,081 paths, 2,574 operations and 354 frontend pages. No freeze ceiling change. Offline leases require separate approval.

Wave E1 adds migration 188, a support mandate service and POST `/api/v1/licensing/me/licenses/{id}/support-mandate` for opt-in development/test wallet support. Review authorization, withdrawal, retry and notice timing, grace, reconciliation, accessibility and regional acceptance before rollout. Measured 900 models, 533 services, 2,082 paths, 2,575 operations and 354 frontend pages. All five freeze ceilings remain unchanged and exceeded. No production approval.

Wave E2 adds migration 190, a branding service, GET/POST vendor branding and tenant-scoped staff queue/decision routes. Product- and seller-specific development/test grants only. Review enterprise eligibility, brand rights, review separation, external destination risk, accessibility, revocation and restore before rollout. Measured 901 models, 534 services, 2,085 paths, 2,579 operations and 354 pages; no freeze ceiling changes or production approval.

Wave F1 adds migration 191, an advisory compliance service and two POST operations under owner and staff license details. Read projections reuse activation history and admin inventory. Review evidence privacy and retention, contractual interpretation, appeal continuity, independent reviewer availability and recovery. Current totals: 902 models, 535 services, 2,087 paths, 2,581 operations, 354 pages. Freeze ceilings unchanged; no production activation or enforcement.

Wave F2 adds migration 192, an advisory activity service and two POST operations. Activity previews, staff decisions and independent appeals do not alter rights. Review false positives, reviewer separation, data retention, transfer continuity and operational cost before rollout. Totals: 903 models, 536 services, 2,089 paths, 2,583 operations, 354 pages. All five freeze ceilings remain unchanged and exceeded. No production approval.

Wave F3 adds migration 193 and extends existing audited reports without new routes or services. Review observation retention, small-cohort disclosure, scope continuity, capture cost, order attribution, refunds, chargebacks and settlement before wider access. Totals: 904 models, 536 services, 2,089 paths, 2,583 operations, 354 pages. All five ceilings unchanged and exceeded. No production approval.

Wave F4 reuses the two report endpoints and existing audit and payment tables for separately granted aggregate JSON exports and read-only settlement checks. Review role grants, export retention, disputed payments, provider evidence and independent financial reconciliation. No new route, service, model or page. Freeze ceilings remain unchanged and exceeded. No production approval.
