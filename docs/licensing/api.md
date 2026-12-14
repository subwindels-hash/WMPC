# Windels licensing API · v1 review contract

[Architecture and decisions](README.md) · [Database](database.md). Proposed additions under **`/api/v1/licensing`** unless absolute. Existing creator, CRM and checkout endpoints keep their own prefixes. This document describes the target contract. See [implementation status](progress.md) for the implemented operations and differences, including required headers. The canonical generated route inventory is `backend/docs/windels-platform.openapi.yaml`.

## Wire rules

- HTTPS only. JSON, strict Zod objects, reject unknown fields, positive integer existing IDs, UUID new public IDs, RFC 3339 UTC instants, ISO currency codes, decimal amounts as strings. IDs in examples are illustrative. Never put credentials in URLs. Responses containing rights or customer data: `Cache-Control: private, no-store`. No raw Prisma rows.
- **Public** requires resolved storefront tenant. **Owner** uses existing `authenticate` and record ownership. **Vendor** adds `requireRoles('VENDOR')`, `requirePermission('licensing', action)` and ownership of that product and snapshot seller. **Staff** requires explicitly granted admin role and licensing permission for the operation; individual records require tenant selection. `X-Tenant-ID` cannot override identity. **Installation** is a delegated, revocable single-binding proof, never a shared seller API token. No anonymous key oracle.
- `Idempotency-Key` UUID on writes, scoped by tenant, actor, route and object. Retain request digest and safe resource reference ≥24h; same request returns same effect after fresh authorization, changed input → `409 IDEMPOTENCY_CONFLICT`. Never repeat secret-bearing responses from a cache. Reissue short-lived grants only after new authorization; reveal requires fresh step-up. Payment and unit uniqueness have no TTL. Require `If-Match` revision for vendor edits, moderation and extensions; `412 STALE_REVISION` returns current safe version. Staff case reads/exports require a reason code and case reference, writes additionally a reason in body. Audit actor, tenant, request ID, target, timestamp, outcome and reason, including denials.
- `200` reads/actions, `201` creation, `202` asynchronous jobs. Success `{ "success":true,"data":{...} }`; failure `{ "success":false,"error":{"code":"ACTIVATION_LIMIT","message":"Deactivate a site before adding another."} }`. Echo `X-Request-ID`. Collection `data:{items,nextCursor}` uses stable `(createdAt,id)` seek, default 25, max 100, cursor bound to filters/actor. Reporting dates `[from,to)` UTC; interactive range ≤366 days.
- `400 VALIDATION_ERROR`, `401 UNAUTHORIZED` or `INVALID_PROOF`, `403 NOT_PERMITTED`, `404 NOT_FOUND` for unknown or out-of-scope resources including mismatched keys/products, `409 ACTIVATION_LIMIT|BINDING_CONFLICT|CHANGE_PENDING|REPLAY`, `410 GRANT_EXPIRED`, `422 ENTITLEMENT_EXPIRED|NOT_INCLUDED|LICENSE_BLOCKED|INCOMPATIBLE_VERSION`, `429 RATE_LIMITED` with `Retry-After`, `503 DECISION_UNAVAILABLE` (never interpret as valid). An authorized check of a known expired license returns `200` with explicit negative decisions; attempting a denied action returns an error. No raw key echoes except owner reveal.
- Proposed distributed limits per minute: 5 reveals/owner, 10 pair or activation attempts/owner and 30/source, 60 checks/installation, 10 download grants/license, 5 exports/staff member. Combine tenant, actor, source and installation buckets with existing middleware. Tune with load tests. Fail closed for privileged operations when replay or rate state is unavailable. Redact bodies, headers, traces and analytics on sensitive routes.

## Personal checkout acceptance · local implementation

The existing `POST /api/v1/orders` now requires an affirmative `licenseAcceptance` for **new personal managed lines**, including fixed packages. An item example (illustrative identifiers; use the exact current offer digest):

```json
{
  "productId": 85,
  "productName": "Studio",
  "quantity": 2,
  "unitPrice": 49,
  "licenseRevisionId": 37,
  "acceptedTermsDigest": "25dcb3a6c3ad6ab896f9fb75e263e8cefc46835f625087789efc5df665488664",
  "licenseAcceptance": "PERSONAL_V1"
}
```

Only submit after the customer selects the unchecked statement **“I accept these license terms and refund policy for each unit.”** Never derive the field from a quote, stored cart, previous purchase or default. The English profile covers the selected offer and line quantity. Clear it on cart or offer changes. Retain the exact submitted selection for retries. Wrong profile fails request validation; missing assent or stale personal terms reject new checkout with `REQUOTE_REQUIRED`. Replaying a different assent profile conflicts with the original order. Older orders replay using their original request without the field. Ordinary non-managed purchases and negotiated organization checkout use their existing contracts.

`GET /api/v1/licensing/me/licenses/:licenseId/activations` adds `purchaseRecord` only for the original personal payer who still has access. The record has `revision`, `units`, original `terms` and `status`. `PERSONAL_V1` includes `acceptedAt` (server time), `statement` and a 64-character `digest`. `HISTORICAL` means no separate receipt; `REVIEW` means a mismatch. Neither is an entitlement decision. Preserve the separate effective `terms` after upgrades. No receipt disclosure to transferees, installations, sellers or organization operators through this field. See [storage and limitations](database.md#personal-acceptance-v1).

## Catalog and checkout

| Method and path | Caller | Contract |
|---|---|---|
| `GET /products/{productId}/plans` | Public | Published eligible offers and terms only; disabled → empty. Vary cache by tenant/product/currency/locale/revision. |
| `PUT /vendor/products/{productId}/policy` | Vendor manage | `{mode,deliveryKind}`; validate digital ownership, permitted category and readiness. Disabling does not disable purchased rights. |
| `POST /vendor/products/{productId}/plans` | Vendor manage | `PlanInput` → draft plan ID and revision. |
| `GET /vendor/products/{productId}/plans` | Vendor read | Revisions, inventory of offers, status and validation issues. |
| `POST /vendor/plans/{planId}/revisions` | Vendor manage | `PlanInput` → successor draft. Never rewrite accepted orders. |
| `POST /vendor/plans/{planId}/revisions/{revision}/state` | Vendor publish | `{state:PUBLISHED or RETIRED,reason}`; atomic predecessor retirement and cache invalidation. |
| `POST /quotes` | Owner | `{productId,planId,revision,quantity,targetLicenseId?}` → quote reference, currency, line totals, expiry, summary, terms digest and effect preview. Target required only for changes; verify current plan, eligibility and owner. |
| `POST /api/v1/orders` **extend existing** | Owner | Add `licenseQuoteId` and `acceptedTermsDigest` to applicable existing items, explicit recurring consent when required. Server reprices, validates, reserves target and snapshots in order transaction. `409 REQUOTE_REQUIRED` if stale. Continue normal payment flow. |
| `GET /orders/{orderId}/fulfillment` | Owner | Per item/component `{state:PENDING_PAYMENT or PROCESSING or READY or REVIEW or REVERSED,licenseIds,libraryPath}`. Status is never a mint command. |

`PlanInput` example, hosted software with independent support and update terms:

```json
{
  "name":"Studio five sites",
  "type":"MULTI_SITE",
  "offer":"BASE",
  "price":{"amount":"49.00","currency":"USD"},
  "activation":{"required":true,"limit":5,"unlimited":false,"environments":["PRODUCTION","STAGING","DEVELOPMENT","LOCALHOST"]},
  "use":{"mode":"PERPETUAL"},
  "support":{"mode":"FINITE","unit":"MONTH","count":12},
  "updates":{"mode":"FINITE","unit":"MONTH","count":12},
  "delivery":{"maxDownloads":10,"days":null},
  "responsePolicy":"First response within two business days",
  "terms":"One organization, five installations.",
  "documentationUrl":"https://example.org/studio/docs",
  "refundPolicy":"Published marketplace digital goods policy applies."
}
```

Types: `SINGLE_SITE`, `MULTI_SITE`, `DEVELOPER`, `EXTENDED`, `ENTERPRISE`, `UNLIMITED`, `SUBSCRIPTION`, `LIFETIME`. Finite positive `DAY` or `MONTH` counts within platform policy; annual = 12 months. `NONE` permitted for support or updates. Single site requires limit 1; unlimited requires explicit permission and null limit. Lifetime requires perpetual USE; subscription requires finite use, interval and renewal disclosure. Delivery days/maximum nullable for no limit. Plan price feeds normal server-side pricing, not a second charge.

Offers: `BASE`, `RENEW_USE`, `RENEW_SUPPORT`, `RENEW_UPDATE`, `ADD_SEATS`, `UPGRADE`. Changes specify `sourcePlanId`, renewal `term` and before/after expiry rules, positive `seatDelta` or `targetPlanRevisionId` respectively, and price. Reject unrelated entitlement fields. Upgrade quote enumerates changed rights, preserved dates and resulting capacity. Return only eligible offers for an owner. All changes use the same quote → order → payment route. No `renew=true` client shortcut.

## Owner and installed software

| Method and path | Caller | Input → output |
|---|---|---|
| `GET /me/licenses` | Owner | `status,productId,orderId,q,cursor` → masked summaries. |
| `GET /me/licenses/{id}` | Owner | Product, seller, order reference, issue/purchase dates, key suffix, plan, revision, terms, documentation, `Decision`, delivery remaining, pending changes and available offers. |
| `POST /me/licenses/{id}/reveal` | Owner, recent step-up | Explicit copy action → `{key}`. No prefetch or listing. |
| `POST /verify` | Owner | `{productId,key}` → `Decision` for exact assigned owner and product only. This does not register an installation. |
| `POST /me/licenses/{id}/pairings` | Owner | `{productId,key,installationId,publicKey,environment,host?,installedVersion?}` → `{pairingId,challenge,expiresAt,canonicalTarget}` after approval. No slot reserved yet. |
| `POST /activations` | Approved pairing + key proof | `{pairingId,challenge,installationId,productId}` signed by paired installation → `{activationId,decision}`. Consume challenge and claim seat in one transaction. |
| `POST /installations/check` | Installation | `{productId,installedVersion?}` → current binding-specific `Decision`; reject closed or mismatched binding. |
| `GET /me/licenses/{id}/activations` | Owner | Current bindings and paginated history including dates, target, environment, version, close reason. |
| `POST /activations/{activationId}/deactivate` | Owner or same installation | `{reason}` → `{closedAt,used,limit}`. Previously closed owner request is a no-op. |
| `POST /me/licenses/{id}/requests` | Owner | `{kind:RESET or SUPPORT_EXTENSION,activationIds?,reason}` → linked service request. Does not grant rights or require current technical coverage. |
| `GET /me/licenses/{id}/history` | Owner | Sanitized changes, purchase references, renewal amounts, effective dates and remaining terms. |

**Pairing protocol.** The product generates an installation-specific Ed25519 key pair in local secure storage and presents the public descriptor to the customer. The customer approves that descriptor and target in an authenticated Windels page, entering the key there or transmitting it from the product via an authorized owner flow. Do not embed a vendor secret, marketplace session or license string in a redirect. Return a single-use random 256-bit challenge by explicit pairing handoff, valid 5 minutes and bound to customer, tenant, key ID, exact target and installation public key. Recheck ownership, status and payment on redemption. A disconnected automatic updater cannot create a binding.

Use TLS plus HTTP Message Signatures (RFC 9421, Ed25519) covering `@method`, `@target-uri` at canonical public origin, `content-digest` (SHA-256 of exact bytes), `x-tenant-id` and `idempotency-key` for writes. Signature parameters include `keyid` = pairing or activation ID, `created`, `expires` (≤60 s later), `nonce` ≥128 random bits. Restrict clock skew to 30 s. Atomically consume nonce per key for ≥150 s, reject repeats. Retry with a fresh signature/nonce and same business idempotency key; a lost pairing response may return the same still-open binding to the same proof holder only. Resolve external origin from trusted config. On key loss use owner deactivation and pair again. Host policy requiring DNS proof adds a Windels-generated TXT challenge before pairing, never a user-directed HTTP probe.

`Decision` example **after a support-only renewal** (a binding-specific check):

```json
{
  "success":true,
  "data":{
    "licenseId":"7820413f-1545-4f76-8e4d-651124d53a67",
    "productId":42,
    "asOf":"2027-02-03T09:01:00Z",
    "status":"ACTIVE",
    "revision":4,
    "activation":{"used":5,"limit":5,"canAdd":false,"bindingValid":true},
    "use":{"allowed":true,"mode":"PERPETUAL","endsAt":null},
    "support":{"allowed":true,"endsAt":"2028-02-03T09:00:00Z","daysRemaining":365},
    "updates":{"allowed":false,"endsAt":"2027-01-31T12:00:00Z","reason":"EXPIRED"}
  }
}
```

For owner-only checks `bindingValid` is null, not evidence that a specific installation is authorized. Days remaining round up positive 24-hour periods; exact end governs access.

## Releases, delivery and tickets

| Method and path | Caller | Contract |
|---|---|---|
| `POST /vendor/products/{productId}/versions` | Vendor release | `{version,channel,kind,changelog,minimumVersion?,size,sha256,contentType}` → version ID and scoped expiring quarantine upload. No arbitrary public URL. |
| `POST /vendor/versions/{versionId}/publish` | Vendor release | `{releaseAt}` → published or scheduled after scan and signature; reject unapproved bytes. |
| `POST /vendor/versions/{versionId}/withdraw` | Vendor release | `{reason}` → block new grants, preserve history, notify affected users. |
| `GET /me/licenses/{id}/versions` | Owner | Purchased, reported and latest release, compatibility, changelog history, per-release eligibility and reasons. |
| `POST /updates/check` | Installation | `{productId,installedVersion,channel}` → latest, availability, eligibility and signed manifest when permitted. Verify Windels signature, product, sequence and file digest before installing. |
| `POST /downloads` | Owner or installation | `{licenseId,versionId}` → single-use grant, relative exchange path, digest and expiry ≤60 s. Recheck purchased vs newer release. |
| `POST /downloads/consume` | Same principal | `{grant}` → authorized binary stream, not JSON on success. Bind principal and version; deny consumed, expired or withdrawn grants. |
| `GET /me/licenses/{id}/downloads` | Owner | Time, release, result, remaining quota. |
| `POST /api/v1/crm/support-tickets` **extend existing** | Owner | `category=PRODUCT_TECHNICAL` requires `licenseId,subject,description`; derive all links inside entitlement transaction. Ordinary CRM cases do not enter seller queue. |
| `GET /tickets` and `GET /tickets/{ticketId}` | Participant | Linked cases only, filter by status/license. Include reply history. Seller sees only own product cases; staff escalation uses CRM permissions. |
| `POST /tickets/{ticketId}/attachments` | Participant | `{size,sha256,contentType}` → private upload grant, attachment ID; scan before linking. |
| `POST /tickets/{ticketId}/replies` | Participant | `{message,attachmentIds?}` → reply; attachments must belong to this case and author. |
| `POST /tickets/{ticketId}/attachments/{attachmentId}/access` | Participant | Recheck scope and scan → short-lived private download. |
| `PATCH /tickets/{ticketId}` | Vendor support or staff | `{status,reason}` for linked cases; existing CRM escalation remains staff-controlled. |

## Seller and staff operations

In this table `{scope}` means two distinct endpoint families, `vendor` and `admin`. Each requires the corresponding permission and filters every lookup, count, export and child record. Staff cannot clear a payment hold by reinstating a seller suspension.

| Method and path | Permission | Input → output |
|---|---|---|
| `GET /{scope}/licenses` | read | Filters customer, product, order, domain, status, coverage, dates, seller (staff only) → masked rows. |
| `GET /{scope}/licenses/{id}` | read | Contract, permitted customer contact, dates, registrations, changes, disputes, service requests and linked cases. No secret. |
| `GET /{scope}/licenses/{id}/events` | audit | `kind,from,to,cursor` → activation, denial, renewal, support and moderation history; redact unrelated identities. |
| `POST /{scope}/licenses/{id}/actions` | action-specific | `{action:SUSPEND or REINSTATE or REVOKE,reason,caseId?}` → standing and revision. Reject terminal transitions and seller action on platform blocks. |
| `POST /{scope}/licenses/{id}/extensions` | extend support | `{term,reason,requestId?}` → updated SUPPORT only. No paid renewal via this endpoint. |
| `POST /{scope}/requests/{requestId}/resolve` | resolve | `{decision:APPROVE or DENY,reason,term?}` → atomically release identified seats or apply a permitted extension once, link effect to request. |
| `GET /{scope}/reports` | report | `from,to,groupBy,currency,productId?` → balances, flows, reversals, renewal/upgrade revenue, watermark. Staff aggregate mode requires separate platform permission. |
| `POST /{scope}/exports` and `GET /{scope}/exports/{jobId}` | export | Report filters, reason → queued job; recheck actor and scope for retrieval, private expiring CSV, neutralize spreadsheet formulas. |
| `GET /admin/review` | investigate | Filter `kind=DISPUTE`, `ACTIVATION_ANOMALY`, `FULFILLMENT` or `AUDIT` → case references, redacted evidence, severity and status. Financial resolution stays in the existing dispute/refund workflow. |

## Internal contracts — never browser commands

| Transactional operation | Authority and dedupe | Result |
|---|---|---|
| `fulfillSettledLine(tx,lineId,evidence)` | Verified checkout writer; tenant + accepted line + component + unit | Existing or new license IDs, rights, library, audit and pending notifications. |
| `applyPaidChange(tx,lineId,evidence)` | Same checkout writer; unique paid change line + target | Renewal, subscription cycle, upgrade or seats on the same license, with prior revision recorded. |
| `applyFinancialDisposition(tx,eventId,allocations)` | Confirmed cancellation, refund or provider dispute handler; canonical event + unit + effect | Hold, release, reversal, review or revocation. |
| `reconcile(eventId)` | Scoped recovery worker with verified facts | Retry same commands; no arbitrary grant or payment mutation. |

Compatibility: route existing `/api/v1/creator/licenses/verify` through the same owned decision for managed keys with required product context. Prevent legacy `/creator/digital/mint-licenses`, library serialization, direct grants and old download endpoints from bypassing managed policy. Roll out updated clients before cutover and serve safe migration guidance to outdated ones.

### Seller dashboard reads (implemented, Phase 6)

Base `/api/v1/licensing/vendor`; authenticated VENDOR, `licensing:read`, resolved tenant and current product ownership. Pages return at most 25 items; pass `nextBefore` as `before` or `nextCursor` as `cursor` to continue, null ends pagination. No seller identifier from the client. Never use these projections for authorization.

| GET | Parameters and response |
| --- | --- |
| `/products` | Optional `productId`, product-name `q` (≤100 characters), `before`. `items`, `nextBefore`, `permissions`, `selected` (explicit product or first match) and `counts` (published plans, issued units, open installations and open/in-progress technical tickets). No matches: null selection and counts. Only saved DIGITAL records with a digital deliverable. No file location. Ticket count withheld without support permission. |
| `/licenses` | Required `productId`; optional `before`, `q` (≤100 characters, literal substring of customer display name, order reference or public UUID). Returns `items` with numeric paging id, public `licenseId`, `customer`, `orderNumber`, `plan`, `purchasedAt`, summary `standing`, `capacity`, `used`, `supportMode`, `supportEnd`; `nextBefore`. Inspect `/licenses/{id}/activations` for current payment-backed decisions and revision. No key, email or payment credential. |
| `/licenses/{id}/events` | Public license UUID and optional `before`. `items` with id, time `at`, action and denial `code` when applicable; `nextBefore`. Only allowlisted license events, including failed activations attributable after verified proof. No raw audit metadata. |
| `/products/{productId}/versions` | Optional UUID `cursor`. `items` newest drafts first, including publication, withdrawal, minimum version, SHA-256 and scan state, `nextCursor`. No package bytes, signed manifests or storage paths. |

Technical ticket lists also accept `productId`, applied alongside participant checks. A capability shown in the browser is informational: every mutation independently enforces its own permission and ownership.

### Storefront and customer library (implemented, Phase 7)

All paths below are relative to `/api/v1`. The two discovery APIs are projections, never authorization to charge, issue a key or download a package.

- Public `GET /licensing/products/{productId}/plans?before=…`: the public catalog resolves the active product's tenant, honors an explicit tenant scope and rechecks the listing, enabled managed delivery, tenant status, seller and publication in tenant-only context. `items` contain `{licenseRevisionId,revision,terms,termsDigest}`. Follow `nextBefore` (10 revisions scanned per page; incompatible prices and invalid offers are omitted). No drafts, retired terms, private files or key data. No eligible managed product: 404. The product detail `digital_product.managed_licensing` flag is informational. Public product and typed-product reads project only digital metadata.
- Authenticated `GET /licensing/me/managed-products?ids=7,9`: up to 100 numeric IDs per request, returning the subset of active managed digital product IDs for this tenant. Used even for reorders and carts created outside the product detail page. No user-supplied customer/seller ID.
- Existing `POST /orders`: each new personal managed item must include `licenseAcceptance: "PERSONAL_V1"`, `licenseRevisionId` and `acceptedTermsDigest` from the explicitly accepted offer, alongside the normal product, quantity and price fields. Server recomputes price, validates publication, amount, currency, tenant, seller and digest, and freezes the purchase before settlement. `409 REQUOTE_REQUIRED` requires reloading and accepting again. Reuse the checkout key on a retry. A different managed revision, digest or quantity cannot be paid against the original checkout key (`409 IDEMPOTENCY_KEY_CONFLICT`). A matching retry still recognizes the original revision after retirement. The initial order response is not proof of payment; use owner reads after confirmation.
- Authenticated `GET /licensing/me/licenses`: optional `q` (literal substring of seller business name, product name or order number, max 100), numeric `orderId` and public UUID `cursor`. Up to 25 items and `nextCursor`. Purchase and issue times, seller, product, order, plan, summary status, activation cap and key suffix only. `GET /licensing/me/licenses/{id}/activations` adds the owner's purchased `terms` and plan `revision` alongside `decision` (including separate mutable license revision), installation page and `nextCursor`. Summary status must not substitute for the payment-backed decision.
- `POST /account-security/step-up` with `purpose: REVEAL_LICENSE_KEY`, password and TOTP if enabled precedes `POST /licensing/me/licenses/{id}/reveal` with `X-Step-Up-Token`. The UI discards the displayed key on close, visibility loss or after 30 seconds; this does not erase the OS clipboard. `POST /licensing/me/licenses/{id}/pairings` returns `tenantId`, `productId`, `installationId`, `pairingId`, `challenge`, `canonicalTarget`, `expiresAt` to hand back to the software. Only the signed redemption consumes a slot. Owners release slots through `/licensing/activations/{activationId}/deactivate` with a reason. CRM and version APIs are unchanged.

### Phase 8 · Private package delivery (implemented)

Under `/api/v1/licensing`, use a fresh UUID `Idempotency-Key` for each distinct POST. Authenticate both requests as the buyer, or sign each independently as the same open installation (include `activationId` in both signed bodies, fresh nonce per attempt). Never place the grant in a URL, analytics or persistent client storage.

1. `POST /downloads` with `{licenseId,versionId}` returns `data.{grant,expiresAt,sha256,size,version,exchangePath}`. A receipt retry with the original request key can recover a still-valid grant, not extend it. Maximum lifetime 60 seconds; at most ten requests per unit per minute, in addition to user and IP budgets.
2. `POST /downloads/consume` with `{grant}` returns a full `application/octet-stream` attachment with `Content-Digest` and `private, no-store, no-transform`. Verify length and SHA-256 before saving. No ranges (416), public object paths or automatic retries. A grant is not a reservation. Check history after interrupted delivery.
3. Owner `GET /me/licenses/{id}/downloads?cursor=<record UUID>` returns up to 25 items, `nextCursor` and `quota` (consumed, limit, remaining, endsAt, reason). Null limits mean uncapped. `PENDING` describes an unspent, unexpired grant, not guaranteed access; `EXPIRED` never counts. `STARTED` means authorized for transmission, **not** proof the client received the bytes.

Payment, standing, delivery window and quota apply to every release. The pinned purchase does not need UPDATE; other releases require active UPDATE and, if pinned, a strictly higher numeric version. Without a pinned release there is no permanent base exception. Installation delivery enforces the recorded minimum version; manual downloads show compatibility requirements. USE and SUPPORT do not control delivery. Unavailable or mismatched grants/releases return 404, used grants 409, expired grants 410, coverage/limit failures 422, transient private storage or verification problems 503.

An already-authorized exchange competing with the same grant in this process returns `409 GRANT_IN_PROGRESS` before a second storage read. This does not prove the first transfer completed. A consumed grant returns `409 GRANT_USED`. Four distinct deliveries may hold slots per process until socket completion; another distinct grant can still return `503 DELIVERY_BUSY`. Storage or verification failure returns `503 FILE_UNAVAILABLE`. Neither failure charges that attempt. Never automatically replay the exchange. Check owner history and remaining quota first. Cross-replica exclusivity still depends on the final transactional claim, not on the local slot set.

### Phase 9 · Paid changes (implemented subset)

This is a single-unit, synchronous wallet purchase. Unlike the proposed multi-line `/quotes` and `/orders` extension above, the owner endpoint creates **and pays** an ordinary amendment order within one transaction. Do not pay the resulting order a second time. There is no recurring charge, external payment session, upgrade, coupon, split tender, FX conversion or shipping.

- Seller drafts accept optional `addOns` on BASE terms. At most one per kind. `RENEW_USE`, `RENEW_SUPPORT` and `RENEW_UPDATE` take `{kind,amount,unit,count}` with 1–120 MONTH or 1–3650 DAY. `ADD_SEATS` takes `{kind,amount,count}` with 1–10000 slots. Amount is a positive two-decimal string in the plan currency. A new publication replaces available offers for existing units **of that stable plan**; it never rewrites a purchased contract. Retiring the revision stops new sales.
- `GET /api/v1/licensing/me/licenses/{id}/renewals?before=<sequence>`: owner only. Returns `offers`, historical payments `items` (25, descending), `nextBefore`. Offers include `quoteId`, `termsDigest`, `expiresAt`, `offer`, `preview`, `currency`, `tax`, `inclusive`, `total`, `terms`, `refundPolicy` and `document`. Quotes are valid for five minutes, not reservations. Renewal dates shown before payment are estimates. Perpetual rights, unlimited capacity, inactive listings and financially blocked licenses cannot be sold corresponding changes.
- `POST` to the same path, UUID `Idempotency-Key`, body `{quoteId,expiresAt,kind,acceptedTermsDigest,acceptedAgreementDigest}` copied from the explicitly accepted quote (`offer.kind`, `termsDigest`, `document.sha256`). No client amount or target override. Returns the order reference, payment time, revision, price breakdown, offer and applied before/after values. A lost response can be replayed with **the same key and body**. A changed request on the same key conflicts. `409 REQUOTE_REQUIRED` means refresh, review and obtain new consent, not automatic retry. Insufficient funds and currency mismatch make no order or entitlement change.

### Phase 10 · Staff console (implemented)

Relative to `/api/v1/licensing/admin/licenses`. ADMIN and SUPER_ADMIN only, explicit numeric `X-Tenant-ID` of an active tenant, no platform-wide query. ADMIN uses the existing `licensing` permission resource. SUPER_ADMIN retains the platform permission bypass but must select a tenant. Every GET requires an `X-Case-Reason` (3–500 characters; use a short ASCII case reference, not a key or personal details). Successful reads are audited. Do not record request headers or search strings in operational logs.

| Method, suffix | Action | Behavior |
|---|---|---|
| GET collection | `read` | Search `q` by public UUID, buyer, seller, product or order (including amendment orders). Optional `customerId`, `sellerId`, `productId`, `status` (ASSIGNED, EXPIRED, SUSPENDED, REVOKED, ON_HOLD), `before`. Returns the current role's available controls and 25 results. List standing is for triage, not authorization. |
| GET `/{id}/activations` | `read` | Rechecks the license. Includes decision, revision, suspension source, payment validity, download starts, denied activations over 24 hours, five recent ticket summaries and activation history (`cursor`). No installation credentials, ticket bodies or attachments. |
| GET `/{id}/payments` | `reconcile` | Initial and amendment order references, methods, **whole order** totals, dispute statuses and current evidence results. `before` is a change sequence. Read-only; no transaction references or payment override. |
| GET `/{id}/events` | `audit` | License audit entries, actor ID, role, UTC time, action, denial code, revision and selected redacted staff reasons; `before` is an audit ID. No raw metadata. |
| POST `/{id}/activations/{activationId}/reset` | `reset` | `{reason}` closes one open registration and invalidates pending pairings. Other active seats are retained. The owner sees the generic closure code, not internal case notes. |
| POST `/{id}/actions` | `suspend`, `reinstate`, `revoke` | `{action,reason}`. Revocation is terminal. Reinstatement cannot override financial holds or expiry. |
| POST `/{id}/extensions` | `extend_support` | `{term,reason}` complimentary support only. No payment or changes to use, updates or seats. |

POSTs require a UUID `Idempotency-Key`, quoted numeric `If-Match` revision and a reason in the body. A stale revision returns 412; inspect the current decision before a new action. A repeated reset with identical receipt inputs never closes another seat. Do not issue audit or reconciliation permissions just to let a reviewer inspect registrations.

### Phase 11 · Reporting and notifications (implemented)

`GET /api/v1/licensing/vendor/reports` and `GET /api/v1/licensing/admin/reports` require `licensing:report` and the corresponding portal role. Supply `from` and `to` as inclusive UTC `YYYY-MM-DD` dates, 1–366 days, optional `productId`, and for staff optional `sellerId`. Staff must select a numeric tenant and send `X-Case-Reason`; vendor scope is derived from the authenticated seller. In the UI, opening the workspace also requires its existing read permission. No cross-tenant totals, personal records, raw payment details or file export. Reads are audited.

- `asOf`, `balances`: live counts at the statement snapshot, **not** balances at the end of the selected range. Distinct owners, sellers, products, all managed units, valid usage, current support and updates, expired use, suspensions, revocations, financial holds and open installations. Categories overlap; an installation may remain registered while a license is suspended.
- `activity`: period purchases by unit and distinct buyer, openings, denied activations, started downloads, support tickets, disputes on related orders and paid changes. A purchase stays in activity even if subsequently refunded.
- `revenue`: change-order counts and decimal strings `gross`, `excluded`, `verified` by currency and change kind. Original paid amendment totals (including tax) are checked against current payment evidence; invalidated orders are excluded in full. Not base-product revenue, payout, net profit or partial-refund accounting. Do not add amounts across currencies or sum distinct counts across reports.

In-app delivery uses the existing authenticated notifications and `/api/v1/notification-center/inbox` APIs. Only a known workspace code is mapped to a local navigation link. No license key, installation target, support message body, grant, private URL or payment credential is copied to the notification. License email is independently gated by `LICENSE_EMAIL_ENABLED=true`, a verified account email and channel preferences. Content is English with UTC deadlines.

### Operational pause (Phase 13)

The [sales allowlist](deployment.md) applies only to new commerce. An enrolled product without a permitted base channel returns an empty public plan page, not a legacy listing. Managed product discovery is unchanged. New checkout on any excluded channel returns 409 `LICENSE_SALES_PAUSED`. Without `CHANGE`, renewal history remains visible with empty offers, fresh purchases against previously issued quotes return 409 `REQUOTE_REQUIRED`, and matching committed receipts still replay. Accepted base orders retain their original fulfillment path.

### Update Center

`GET /api/v1/licensing/me/licenses` retains its original result when `view` is omitted. `view=updates` adds a `release` summary for every matching managed license. `view=newer` filters to a stable sequence later than the contract pin (publication after purchase if no pin exists). `view=security` further requires that the latest release is a SECURITY release. This is not a list of all historical advisories. Scope, search (`q`), `orderId`, and owner-checked `cursor` still apply. The cursor follows license creation order, not publication time. Filters apply before pagination.

`release` includes `purchasedVersion`, `version`, `newer`, `publishedAt`, `kind`, `minimumVersion`, `summary` (first 300 characters), `coverage` (`NOT_INCLUDED`, `SCHEDULED`, `FINITE`, `EXPIRED`, `LIFETIME`) and `endsAt`. Latest metadata is null without a qualifying stable release. No manifests, package locations or grant tokens are included. Coverage describes the UPDATE clock only, not financial standing, quota, compatibility or current installation state. Use the existing per-unit versions, downloads and renewal controls for authoritative decisions. No grants on list or detail views.

### Product compatibility

`POST /api/v1/licensing/vendor/products/:productId/versions` accepts an optional `compatibility` object alongside the existing metadata. Example:

```json
{
  "rules": [
    {"kind":"PHP","min":"8.2","before":"9","status":"TESTED"},
    {"kind":"WORDPRESS","min":"6.5","before":"6.7","status":"TESTED"},
    {"kind":"OS","name":"Ubuntu","min":"22.4","status":"TESTED"},
    {"kind":"BROWSER","name":"Firefox","before":"120","status":"UNSUPPORTED"},
    {"kind":"DEPENDENCY","name":"ext-curl","status":"TESTED","optional":false}
  ],
  "memoryMiB":512,"storageMiB":2048,"cores":2,"testedOn":"2026-12-01",
  "notes":"64-bit hosting required."
}
```

- Supply `rules` (0–32 entries). Include at least one rule, minimum or note. `name` is required for OS, browser and dependencies only. Dependencies default to required. Version bounds use one to four numeric components without leading zeros, padded with zeros for numeric comparisons; `min` is inclusive and `before` exclusive. Both absent means all versions. Ranges cannot overlap for the same kind and case-insensitive name, and dependency optionality must agree. `testedOn` is a calendar date no later than today UTC. Notes are plain text up to 600 characters. No report means unknown, not tested or unsupported.
- The seller version list includes `stable`, the current published, scanned, non-withdrawn stable snapshot for this seller and product. The seller UI copies it into new drafts; API clients must explicitly include any desired matrix. Omission means no declaration. Publishing a future or beta release does not change the current stable default.
- Public plan discovery includes `stable: {version, compatibility}` when a matching plan and release exist. Use the **returned** `termsDigest` for acceptance. When compatibility is present this digest covers the plan terms, pinned release ID and declaration. A change before binding requires a fresh review; replay uses the original pin. No matrix preserves the original plan-only digest.
- Seller and owner release history, Update Center summaries and signed update checks include the corresponding `compatibility` or null. For a declared matrix the signed manifest contains `compatibilitySha256`, a lowercase SHA-256 of the UTF-8 compact JSON serialized with recursively sorted object keys, preserving array order. Existing manifest bytes are unchanged for null. The update API's `compatible` flag still refers only to the minimum installed **product** version, not an assessment of the machine. The setup check runs entirely in browser memory. It does not read machine information, send comparison inputs to the server or alter entitlement decisions.

### Wave A · Product guides (local)

Paths below are relative to `/api/v1/licensing`; `productId` is the catalog ID. Reads return `items`, `nextBefore` (pass as `?before=`; ten per page, descending revision row ID), and for readers `version` or null. Private, no-store. No attachment access, download grant or quota change.

- `GET /products/:productId/guides`: published PUBLIC content on an active digital listing, matched against the stable release or legacy product version. Unknown versions match unbounded guides only.
- `GET /me/products/:productId/guides?licenseId=<UUID>&edition=purchase`: owner only, PUBLIC and BUYER. Default `purchase` reads current revisions for the purchased release; `original` selects revisions published and not retired at purchase. `latest` requires `hasUpdate` (newer stable release and update entitlement). Valid payment, assignment and standing required, not paid support. For non-managed digital access omit `licenseId`: nonexpired, nonrevoked grant required; linked orders checked for owner, seller and status. Legacy grants have no pinned release: current uses the product version; original returns only unbounded guides as of grant creation. No latest option there.
- `GET /vendor/products/:productId/guides` requires seller ownership and `licensing:read`. Includes all states and `canRevise` on the newest revision. `POST` on the same path requires UUID `Idempotency-Key`. `licensing:manage` creates a `DRAFT`; include `previousId` to revise the head. `licensing:publish` accepts `{"action":"PUBLISH","id":123}` or `{"action":"RETIRE","id":123}`. Returns `{saved:true}`; refresh the list. A stale edit returns 409; never silently rebase it.

```json
{"action":"DRAFT","audience":"BUYER","locale":"en-NG","fromVersion":"1.0.0","beforeVersion":"2.0.0","content":{"kind":"INSTALLATION","title":"First run","body":"Open Settings and choose your preferred language."}}
```

Optional bounds are numeric `[fromVersion,beforeVersion)` triples. Create separate translations. `INSTALLATION`, `CONFIGURATION`, `API`, `TROUBLESHOOTING` and `VIDEO` take plain text title (1–140) and body (1–16000). VIDEO requires transcript in body, `captionsConfirmed:true` and `videoUrl` (direct HTTPS YouTube watch/short or Vimeo numeric link only). No embeds, HTML rendering, arbitrary links or server fetch. External hosts, not Windels, control viewing of the video itself. Do not publish secrets. Retirement preserves historical access and is not a content takedown mechanism.

### Wave A · Verified technical support ratings (local)

Relative to `/api/v1/licensing`. These endpoints use the same tenant, rate limits, private/no-store response and UUID Idempotency-Key for writes as other license actions. One vote per resolved managed technical ticket, **not** a product review or a vote per reply.

- `GET /tickets/:ticketId` includes `feedback` for the owner only: null if ineligible and unrated, otherwise `{responseSeconds,editable,rating}`. Measured duration is wall time from opening to first seller reply, independently of pagination; null means no reply recorded. A saved rating includes its `revision`, `editUntil`, four scores, private `note` and `review` state. Seller threads and lists do not return individual feedback.
- `POST /tickets/:ticketId/rating` with `{"action":"RATE","response":4,"resolution":5,"knowledge":5,"experience":4,"note":"Clear explanation"}`. All scores required, integer 1–5. Plain note optional, 1–500 characters, private to customer and authorized Windels reviewers. Do not include sensitive details. An edit replaces the scores and note (omit to clear). Omit If-Match on create; send quoted `If-Match: "1"` etc. for edits and appeals. Writes return `{saved:true}`; refresh thread. Stale version, second creation, expired edit or key conflict returns 409; ineligible rating 422. No active support requirement after resolution. The case must be resolved or closed after a recorded resolution, with verified payment and an assigned, unsuspended unit owned by the original customer. Self-rating is excluded. Reopening pauses edits, never resets the 48-hour window or removes a vote.
- `GET /products/:productId/support-ratings` for an active managed listing returns `{summary:null}` below five distinct verified buyers. Otherwise `summary` contains `count` (cases), four case-weighted means rounded to one decimal, and `meanSeconds` rounded to whole seconds only if at least five distinct buyers have answered cases. No ticket text, notes, customer IDs or custom filters. Eligibility is verified when scoring; later seller actions, note decisions and payment reversals do not silently rewrite historical scores.
- `GET /admin/support-ratings?before=<id>` requires selected numeric `X-Tenant-ID`, `X-Case-Reason` and `licensing:review_feedback` for admin staff. Up to 20 notes with ticket reference, revision and review state, `nextBefore` for pagination. No scores or ticket bodies. `POST /admin/support-ratings/:ticketId` requires selected tenant, quoted revision and `{"accept":false,"reason":"Policy reference"}`. Reasons are audited: never copy the note there. No new staff grant is seeded. Admin console inventory additionally needs `licensing:read`.
- Notes progress from PENDING to ACCEPTED or DECLINED. The buyer may submit `{"action":"APPEAL"}` on the rating endpoint for a declined note even after edits close. APPEALED requires a different reviewer, yielding ACCEPTED or FINAL. Notes cannot be edited while appealed or after final decline. Replacement notes reset review. Moderation never changes scores or publishes comments. There is no public comments feed.

### Wave B · Refund reconciliation (local first slice)

The existing admin **Payments** view now separates ledger evidence from unit standing. Relative to `/api/v1/licensing`:

- `GET /admin/licenses/:id/payments` with `X-Tenant-ID`, `X-Case-Reason` and `licensing:reconcile` returns `refundState` per payment, plus `refund: {state,orderItemId,unit,revision,enabled,credits}` for the base purchase. `unit` is the immutable 1-based ordinal within that line. Eligible credits are `{id,amount,currency}` (at most 50). A matching amount does **not** prove which unit the customer returned. No assignments are inferred from customer notes, returns, product ID or price alone.
- `POST /admin/licenses/:id/payments` requires ADMIN/SUPER_ADMIN, `licensing:reconcile` and `licensing:allocate_refund` (normal super-admin bypass), an authorized tenant, numeric `X-Tenant-ID`, UUID `Idempotency-Key`, quoted license revision in `If-Match`, and e.g. `{"creditId":57,"orderItemId":91,"unit":2,"reason":"FIN-42 verified returned unit"}`. The staff member cannot be either party. Use only after independent finance confirmation of the exact unit. Success `{saved:true}`; matching replay returns the same result even after pausing. 409 paused, conflicting receipt or not allocatable, 412 stale revision. No amount, currency, refund status or actor supplied by the client. No new staff permission seeded.
- Only one **existing**, completed, unreversed customer wallet REFUND credit can be bound to one unit of a still-funded wallet order. Exact tenant, order, item, account, currency, snapshot price and quantity required. No tax, shipping or discount apportionment. An ambiguous partial credit holds all managed units on the order until all credits are accounted for. The assigned unit is permanently revoked; unaffected units still have to pass every other standing check. No change to balances, orders, invoices or refund processing.
- `PARTIAL_REFUND` indicates an outstanding partial credit, not necessarily allocatable. `REFUND_REVIEW` includes terminal status without matching settlement and inconsistent totals. `ORDER_REFUND` requires REFUNDED plus a single whole-order credit; `ORDER_CANCELLED` requires a paid CANCELLED order with cancellation timestamp. `UNIT_REFUND` identifies the credited unit. A reversed amendment continues to hold its unit for finance rather than guessing which purchased time or slots to remove. Owner history exposes `paymentHold` without staff notes or ledger identifiers.

### Wave B · Order dispute holds (local)

Opening a marketplace dispute, including one opened by a seller, does **not** suspend a license. Staff must explicitly select the license and the disputed base or paid amendment order. This endpoint does not decide the underlying dispute, move money or change ownership. All paths below are relative to `/api/v1/licensing`.

- Staff inventory `GET /admin/licenses?status=DISPUTED` selects units with at least one unreleased dispute hold, even when another suspension or revocation takes precedence in `standing`. `GET /admin/licenses/:id/payments` adds `revision`, `disputeWrites` and per-order `disputeId`, `dispute`, `holdState` (`NONE`, `HELD`, `RELEASED`) and `heldByMe`. A payment can be verified while access is paused. The staff audit trail includes the dispute ID and decision reason, not the case evidence.
- `POST /admin/licenses/:id/actions` accepts `{"action":"DISPUTE_HOLD","disputeId":57,"reason":"CASE-57 purchase under review"}` or `DISPUTE_RELEASE` with the same fields. Use a UUID `Idempotency-Key`, numeric `X-Tenant-ID` and quoted current license revision in `If-Match`. ADMIN requires `licensing:reconcile` and `licensing:manage_disputes`, with the platform's normal SUPER_ADMIN permission bypass. The console also needs `licensing:read`. No role grants are seeded. Neither customer, seller nor opener can decide. No vendor action accepts a dispute transition.
- A hold requires an assigned license and OPEN, UNDER_REVIEW or ESCALATED dispute. RESOLVED or CLOSED is necessary but insufficient for release: a **different** authorized reviewer must explicitly release this dispute on this unit. One hold/release pair per dispute and unit. A release may clear an outstanding hold on a revoked unit without reinstating it. The result is the current license decision, including on identical replay. 403 second reviewer required or missing privilege, 404 unrelated case/unit, 409 paused, invalid transition or conflicting receipt, 412 stale revision.
- `GET /me/licenses/:id/activations` exposes `disputeHold` separately from `paymentHold`, not private case details. While held, online rights, pairing, key reveal, download grants and consumption, buyer-only guides, support actions and amendment quotes are unavailable. Existing installations stay registered and report denied rights. Pending pairings are discarded; pre-hold download grants require replacement even after release. Existing receipts, case history, and license clocks are preserved. Reports distinguish `balances.disputeHolds` (units) from `balances.holds` (payment holds) and `activity.disputes` (orders in the period).

### Wave B · fixed packages (local implementation)

The existing public plans endpoint returns `packages: true` for an opted-in listing with sales enabled. It returns at most ten current revisions sorted by amount. An empty list is not a free offer. Sellers use the existing plan editor, draft and publication endpoints: publish a positive NGN plan at the listing price before publishing higher prices. Each price change needs a new revision. Losing the advertised floor closes the package catalog until restored.

In `POST /api/v1/orders`, send one item per `(productId, licenseRevisionId)` with `licenseAcceptance: "PERSONAL_V1"` and `acceptedTermsDigest` from the matching offer's `termsDigest`, `quantity`, `productName` and the displayed `unitPrice`. The server checks that amount but charges from the published terms. Use WALLET, NGN and the same checkout idempotency key on retry. No `licenseQuoteId` is needed for these fixed prices. Repeated units belong on the same line; the entire order is limited to 50 managed units. No product options, variation, wholesale, active flash pricing, gift card or special-price override. A stale selection returns `REQUOTE_REQUIRED`; remove retired lines, choose again and explicitly accept each line. A committed order keeps its terms even if a later publication or rollout pause changes the catalog.

### Wave B · one-step package upgrades (local pilot)

Vendor plans return `upgradeSources` separately from paged revision history. An eligible seller can opt a **target** package into upgrades from one exact published source via `upgradeFromRevisionId` on a new draft. Publication rechecks the seller, product and source. The target must cost more, allow more finite activations, preserve perpetual use, environments, terms, service/refund policies and delivery limits, and never shorten included support or updates. Only same-type changes or single-site to multi-site qualify. No new path or separate checkout.

`GET /api/v1/licensing/me/licenses/:id/renewals` returns eligible `UPGRADE` offers with source/target names, list prices, original revision, slot delta, before/after coverage and existing five-minute quote fields. Only original, undiscounted NGN wallet package purchases with both packages still published are eligible. The price is the target amount less the original unit price, taxed by the existing amendment engine. Not a cash credit or time-based proration. Additional paid slots carry over. Finite coverage is measured from the original purchase; later paid-through dates and perpetual coverage win. Expired new benefits are not sold.

POST to the same path with an idempotency key and `{kind:"UPGRADE",quoteId,expiresAt,acceptedTermsDigest,acceptedAgreementDigest}`. Never send a price, seat count or expiry override. Review and accept a new quote after `REQUOTE_REQUIRED`. A lost response can be replayed with the original request and token. The returned receipt records the order, revision, applied capacity and coverage. Only one upgrade per original unit is supported. Subsequent add-ons use the current publication of the target plan. Retirement stops new offers but does not remove paid entitlements.

### Wave C · compromised-key replacement (local pilot)

This is for **signed-in owners**, not lost-account recovery or a transfer. Open My Licenses → select a license → Replace compromised key. The owner activation history includes `keySuffix`, `decision.revision` and nullable `rotation: {verified, availableAt}`. `availableAt` is the earliest next replacement in UTC, or null if never rotated. A null `rotation` means the option is unavailable. Use `decision.revision`, not the package revision.

1. Explain that all installations must pair again. Ask for explicit confirmation. Request the existing account-security step-up with purpose `ROTATE_LICENSE_KEY`, the selected `licenseId`, password and authenticator code if enabled. Only the identity endpoint receives account credentials. The rotation approval expires after five minutes.
2. `POST /api/v1/licensing/me/licenses/{id}/rotate` with the authenticated session, `X-Step-Up-Token`, UUID `Idempotency-Key`, quoted `If-Match` and exactly `{"confirmDisconnect":true}`. Requires the active, email-verified owner and a unit in good standing. No vendor, staff or installation override. The response is only `{rotated:true, revision}`. Reuse the original request ID and revision after an uncertain outcome; fresh verification is still required. Refresh for a 412, and respect `ROTATION_COOLDOWN` or `ROTATION_PAUSED` on a 409.
3. Refresh the license. Use a **new** `REVEAL_LICENSE_KEY` approval to view the replacement, then pair each installation again. Neither the rotation response nor buyer notice contains the key. Already downloaded files cannot be recalled. Never ask customers to paste a key into a ticket.

### Wave C · purchase review for identity support

This is a **purchase attestation, never account authorization**. The public password-help page links to support without looking up an account, purchase or license. Use the normal password-reset process where possible. If the registered email is unavailable, stop here and refer to identity support; this pilot has no manual bypass. Never put passwords, license keys, codes, payment credentials or identity documents into the licensing form.

1. An authorized reviewer uses the existing Security Review email verification for the account owner, under a unique reference `LIC-` plus 6–24 uppercase letters or digits. Review requires an active owner with verified email. Use the same reference as the case reason in Admin → Licensing → Payments. `GET /api/v1/licensing/admin/licenses/{id}/payments` adds `recovery` for authorized staff using that reference. There is no claimant-facing lookup.
2. The staff member who initiated verification submits `RECOVERY_OPEN` through the existing `POST /api/v1/licensing/admin/licenses/{id}/actions`, with tenant, quoted license revision (`If-Match`) and UUID idempotency headers. Body: `action`, `reason` (case reference), `reviewed: true`, `orderNumber`, `paidDate` (UTC YYYY-MM-DD), `currency` and `total` (whole original order, two decimal places). Use the claimant's original receipt, not a copied dashboard value. Staff comparison of the document itself is a human control; matching fields alone cannot prove identity.
3. A different reviewer submits `RECOVERY_CONFIRM` with independently checked receipt fields or `RECOVERY_DECLINE` with only `action`, `reason`, `reviewed: true`. Both steps require the original unexpired verification. A payment reversal, active dispute or ineligible unit prevents confirmation. A stale revision requires refresh. A successful replay returns a historical receipt, not live approval. The buyer notice and decision are recorded without changing account access, ownership, keys, installations, rights or funds. A new case requires a new verification and a 24-hour wait after the last recorded review action on the unit.

### Wave C · Original ownership record

`GET /api/v1/licensing/me/licenses/{id}/activations` includes `data.ownership` with `cause: ISSUE`, `holderType: USER`, `epoch: 1`, `unitOrdinal`, `effectiveFrom`, `recordedAt`, `isHolder` and `isPurchaser`. The corresponding case-scoped admin endpoint (`/api/v1/licensing/admin/licenses/{id}/activations`) provides `holderId` and `payerId` instead of those two flags. Vendor and installation responses omit the record. For later ownership intervals and organization delegation see the local pilot sections below.

The ordinal identifies a unit within its purchase line. The ownership epoch is not the decision revision: a renewal, key replacement or hold does not change it. Check `decision` for current access. Missing or inconsistent ownership evidence fails closed; a key is not proof of account ownership.

### Wave C · Team status seats (development only)

`GET /api/v1/licensing/me/licenses` may advertise `teamSeats: true` to members of a configured organization. `GET /api/v1/licensing/me/team-seats` returns `data.team`, null for an unassigned verified member. The original holder must also be the named organization OWNER. Only this person sees the roster, eligible members, reservations and capacity. An invited member sees the organization, product and invitation deadline. Accepted readers see current license status, installation counts and support/update availability. No device IDs, billing, key, file, ticket or management rights are delegated. A hold hides member access but does not delete reservations. Invitations appear in the unfiltered My Licenses view, not email.

`POST` to the same path requires a UUID `Idempotency-Key`, the displayed `contract` digest and integer `revision`. Owner: `action: INVITE` with `memberId` (organization membership, not user ID), or `REVOKE` with `inviteId`. Recipient: `ACCEPT` or `DECLINE` with `inviteId`. Success returns `{saved:true}` in `data`; reload after writing. Identical retries acknowledge the earlier operation without regranting access. Refresh after 409. Disabled, expired or unauthorized targets are unavailable (404). Release then invite to reassign. Seats do not increase the simultaneous installation limit.

### Wave C · Technical administrators (local pilot)

The existing `/api/v1/licensing/me/team-seats` endpoint supports an optional `TEST_ADMIN` scope. The organization owner selects an eligible member (`canManageTests: true`) and explicitly supplies `scope: TEST_ADMIN` on `INVITE`. The named recipient must send the same scope on `ACCEPT`. Omission on both remains status-only. To change roles, revoke and re-invite. Neither the organization role alone nor a status seat implies technical permission.

An accepted technical administrator sees the reader summary and `bindings` containing only active `LOCALHOST` and `STAGING` activation references, environments and registration timestamps. The owner and administrator can compare the last eight characters of the activation reference in My Licenses. The server uses the full UUID, not the displayed suffix. `POST` with `action: DISCONNECT`, `inviteId`, `activationId`, `confirm: true`, `contract`, `revision` and the normal idempotency header releases one matching test slot. It also cancels pending **test** pairings for the same target or installation. Unrelated pairings and production installations are not touched. No pairing, download, host disclosure, key, ticket, billing, transfer or roster authority is conferred.

### Wave C · Organization inventory and billing review

`GET /api/v1/licensing/me/team-seats` keeps `data.team` as the first visible assignment or null. If more than one is visible, `data.teams` includes **all** visible entries, including the first. Render that array instead of adding it to `team`. Owners see each unit's ordinal, installations, installation limit, reservations and the same organization-wide `orgUsed` and `orgLimit` on each unit. Count these shared values once. A member sees only their own invitations and assignments. POST targets one agreement by its full `contract` digest and `revision`; stale capacity returns 409 even if a different unit took the last seat.

`BILLING_REVIEW` is an alternative to technical or status permission, not an additional privilege. The owner must select an eligible `canReviewBilling` member and supply the scope on `INVITE`. The recipient must echo it on `ACCEPT`. The accepted view contains product, purchase date, original contracted unit price and paid change counts and totals grouped by kind and currency. The price is not an invoice, order total or net settlement. No order number, payer, wallet, receipt, seat roster, installation list or payment action is delegated. Access requires current eligible usage and membership. Each successful billing read is audited.

### Wave C · Private enterprise quotes

The development pilot uses `/api/v1/licensing/vendor/products/{productId}/agreements` (seller with licensing publish permission) and `/api/v1/licensing/me/agreements` (named, verified organization owner). Both accept GET with optional `before` pagination (20 items, `nextBefore`) and POST with a UUID `Idempotency-Key`. Only configured participants can see the private offer; the public catalog price is unchanged. The plans and library lists advertise `enterpriseAgreements` to configured actors. The agreement endpoints recheck membership and product ownership independently.

- The seller's GET supplies `channel` and `available` published ENTERPRISE revisions on an active managed product. One license per quote, fixed activation limit and NGN only. POST `{action: "OFFER", channel, revisionId, amount, seats, validDays}`. `amount` is a positive two-decimal **pre-tax** string. Team seats (1–100) do not change activation slots. The response window is 1–30 days from database time. The seller cannot supply a different recipient in the body.
- The recipient reviews the negotiated price, seat count, activation policy, coverage and policies. POST `{action: "ACCEPT", agreementId, digest, offerSha256}` or `{action: "DECLINE", agreementId, digest}`. Use the exact `document.sha256` for acceptance only. The seller may instead submit `WITHDRAW` with the same reference and digest. A successful POST returns `{agreementId}`. Refresh to see the effective state. An unchanged retry acknowledges its receipt, not a second decision. Changed or conflicting input returns 409.
- `OFFERED` can become `ACCEPTED`, `DECLINED` or `WITHDRAWN` once. `EXPIRED` is derived for unanswered offers at the deadline. `UNAVAILABLE` denotes an ineligible plan/product; only withdrawal or decline is permitted while unavailable and before expiry. Accepted history remains visible even after plan retirement.

Acceptance is not payment, issuance, organization enrollment, or checkout authority. These quotes cannot be redeemed in the existing cart. The separate wallet pilot below is the only redemption path.

### Negotiated offer archive

The existing enterprise quote lists return `document: {format, locale, text, sha256}` for new offers. The English `TEXT_V1` template preserves the original organization and product labels, quote reference, negotiated price before tax, response deadline, seats, activation limit, coverage, seller text and refund policy. The embedded plan uses the agreed price, not the public list price. It is an offer, **not evidence of acceptance or payment by itself**. Check `state`, `decidedAt` and `redeemed` separately. The release and taxes are reviewed at payment, not promised by the offered text.

The named owner and seller can download the verified UTF-8 document in Enterprise quotes while their access remains valid. It does not become a personal purchase receipt or a team member permission. Send the document hash and the separate quote digest only after the owner confirms the offer. Missing or mismatched hashes on a new acceptance return 409. Preserve the original payload and key for an already recorded decision. Pre-archive records have no `document`; an unanswered historical offer must be reissued before acceptance, not reconstructed or silently accepted. A prior acceptance remains recorded.

### Organization wallet checkout (local pilot)

1. For an accepted offer with `canCheckout`, POST `{action:"REVIEW_TOTAL",agreementId,digest}` to `/api/v1/licensing/me/agreements`. Use a new UUID Idempotency-Key per operation. Display `amount`, `tax`, `total` (decimal strings), `currency`, stable `version` and `expiresAt` (at most five minutes, never past the offer deadline). Review does not reserve funds.
2. Only after explicit payer approval POST `{action:"PAY_WALLET",agreementId,digest,expiresAt,checkoutDigest,confirm:true}`. Never supply a price. The original verified owner pays from their personal NGN wallet; the organization holds the unit. Success returns `orderId`. Retry an ambiguous payment with the identical body and key or reload the list. Both parties see `redeemed`; only the buyer sees the order link. While wallet and party checks still pass, the exact successful request and key can recover that order ID after plan retirement. No fresh payment or preview is authorized on a retired revision. On 409 reload and review again before authorizing.
3. Ownership history distinguishes `holderType: ORGANIZATION` and `teamSeats` from the purchaser. Loss of owner authority blocks operation, not historical payment attribution. Refunds block use and delegation; they do not reopen the offer. No personal amendments or transfers.

### Seat administration handover (local pilot)

Use `/api/v1/licensing/me/team-seats` with the existing contract, revision and idempotency header. For a purchased organization unit, its owner can choose one `canManageSeats` administrator and submit `INVITE` with `memberId` and `scope: SEAT_STEWARD`. The nominated administrator must explicitly `ACCEPT` that scope with the `inviteId`, or `DECLINE` without scope. A pending or accepted nomination reserves one seat. Only one may be open per unit. The owner retains control and can `REVOKE` either state.

A steward receives the unit's `capacity`, total `reserved`, ordinary unassigned `MEMBER` candidates, and only the ordinary members' status seats (including pending invitations). Never infer available capacity from the filtered seat list. Stewards can `INVITE` those candidates without scope and `REVOKE` visible reader seats. They cannot grant other permissions, change the organization directory, inspect billing, see installations or access keys. Owner withdrawal stops future management; existing reader assignments and pending invitations remain with the organization for owner review. Refresh after conflicts. This is not a change of owner or an emergency replacement for an unavailable owner.

### Organization license operator succession (development/test pilot)

The organization remains the holder and the original purchaser remains the payer. This is a one-time change to the **operator of one license**, not a directory role change, an account recovery path or an individual license transfer. The current operator and successor must both be verified active OWNER members of the same active organization. The seller cannot succeed the operator.

1. In My Licenses, open **Hand over license management** for the eligible unit. `GET /api/v1/licensing/me/team-seats` exposes `licenseId` and marks eligible candidates `canSucceed`. Confirm the membership ID, not just a first name. The operator and nominee each obtain their own `/api/v1/account-security/step-up` grant with `purpose: LICENSE_SUCCESSION`, `licenseId`, `password` and `totpCode` when required. A grant expires after five minutes and cannot reveal or rotate a key independently.
2. POST to the team endpoint with a UUID `Idempotency-Key`, `X-Step-Up-Token`, current `contract` and `revision`, `action: INVITE`, `memberId`, `scope: SUCCESSOR` and `confirm: true`. The reservation lasts at most 24 hours, capped by the team deadline. Other invitations are blocked. The operator retains control pending acceptance. The owner may `REVOKE` or the recipient `DECLINE` with the current contract, revision and `inviteId` without scope or step-up.
3. The recipient reviews **Take over license management**. Submit `ACCEPT` with `inviteId` instead of `memberId`, the refreshed contract and revision, same scope, confirmation and the recipient's own grant. On a lost response retry with the same key and body. On conflict reload both the library and seats, not a blind retry. Payment holds, changed roles, prior use or additional purchases can block acceptance after nomination.
4. Acceptance replaces the key and changes the management contract. The former operator loses license access and retains their order. For the successor, library `orderId` and `orderNumber` are null and order filters cannot address that unit. The successor must separately reauthenticate to reveal the new key. Ownership shows `operatorChangedAt`; case-scoped staff also see `operatorId`. The original issue, price, rights, expiration and seat capacity remain unchanged.

### Personal license transfers V1 (development/test)

In **My Licenses → Overview**, `GET /api/v1/licensing/me/licenses/{id}/activations` returns `transfer: {canOffer:true}` when eligible or `{offerId,expiresAt}` for a pending invitation. Use `decision.revision` rather than the plan revision. A library response with `personalTransfers:true` enables the incoming panel, even if the account owns no licenses.

All decisions use `POST /api/v1/licensing/me/transfers`, a UUID `Idempotency-Key`, the `licenseId` UUID and integer `revision`. For **OFFER** and **ACCEPT**, independently obtain a five-minute `LICENSE_TRANSFER` grant using `/api/v1/account-security/step-up` with the same license ID, account password and authenticator code when enabled. Send the grant as `X-Step-Up-Token`, never as a transfer field. A rotation or organization succession grant does not qualify.

| Action | Additional JSON fields | Effect |
| --- | --- | --- |
| `OFFER` | `customerId` (six-digit string), matching `email`, `confirm:true` | Reserves a single invitation for 24 hours. No charge, ownership change or access for the recipient yet. |
| `CANCEL` | `offerId` | Original holder withdraws a pending offer. |
| `DECLINE` | `offerId` | Intended recipient refuses a pending offer. |
| `ACCEPT` | `offerId`, `consumed` (exact reviewed download count), `confirm:true` | Permanently changes the holder once. Retires previous access, replaces the key and notifies both accounts. |

`GET /api/v1/licensing/me/transfers` lists the next 20 unexpired invitations to this account by deadline. Review product, terms, refund policy, remaining coverage, delivery deadline, download limit and usage. This is not a new purchase or an extension. An offer can become unavailable after review. Refresh after 409, including changed usage or revision. For a lost response repeat the identical body and key. Success returns `{saved:true,offerId}`. Expiry is derived from the database clock, not a background task. Pending offers can still be declined or cancelled while new transfers are paused.

Accepted units expose `cause: TRANSFER`, a new `epoch` and `isHolder:true, isPurchaser:false` to the recipient. The recipient must separately verify to reveal the replacement key. Previous installation and download entries, order identifiers and invoices are not shared. The original payer retains their financial records. A later refund or hold can suspend the recipient's license; it does not undo the transfer.

## External licensing webhooks v1 (development/test)

`GET /api/v1/licensing/vendor/products/{productId}/webhooks` requires the current VENDOR with `licensing:publish` for this tenant's digital product. Returns `approved` (the operator-approved HTTPS URL, opaque `receiver` fingerprint and permitted `topics`), `subscription` (id, state, topics, publicKey, keyVersion) and `items` (latest 25 jobs for the current subscription). `failed=1` selects exhausted jobs. Supply `nextBefore` as `before` for the next page. No general developer or gift-card subscription is consulted. No private keys, grants, addresses, responses or arbitrary license metadata in the history.

`POST` on the same path requires a new UUID `Idempotency-Key` per command. Repeat an identical command with the same UUID only to reconcile an uncertain result. A successful command returns the subscription ID. Refresh the overview after each change.

- `SUBSCRIBE`: supply `receiver` from the approved configuration and a nonempty unique subset of `topics` (`ISSUE`, `ACTIVATE`, `DEACTIVATE`, `SUSPEND`, `REINSTATE`, `REVOKE`). No wildcard or custom URL. One pending/active subscription per seller/product. Only managed products qualify.
- `ROTATE` and `DISABLE`: include `subscriptionId` and the current numeric `keyVersion`. Rotation immediately changes the key for subsequent sends. Disable cancels outstanding jobs and retires the subscription. An already dispatched request cannot be recalled. A changed receiver requires a new subscription and verification.
- `REDELIVER`: also include `deliveryId`. Requeues a sent or exhausted event, or an exhausted verification for a pending receiver. Up to three manual replays per job. Actions are audited. No replays from disabled subscriptions.

### Receiver contract

Pin the raw Ed25519 `publicKey` (unpadded base64url), key version and scope independently through the authenticated dashboard. See `sdk/typescript/src/webhook.ts`. Verify `X-WMPC-Signature: ed25519=<standard base64>` against the UTF-8 bytes of **`X-WMPC-Timestamp` + period + `X-WMPC-Key-Version` + period + unmodified body**. Accept a maximum five-minute clock difference and the pinned version only. Check the signed version, subscription, tenant, product and topic before acting. Keep clocks synchronized. Signatures authenticate, not encrypt.

Each signed HTTPS POST has JSON fields `version: 1`, `subscriptionId`, `deliveryId`, `tenantId`, `productId`, `topic`. `VERIFY` adds a fresh random `challenge` on each attempt. Return the exact challenge in `X-WMPC-Challenge` with a 2xx status, including on retries. Only events committed while active are eligible; no retrospective or pre-verification backfill. A license event instead adds `licenseId` (public UUID), `sequence` (unit revision) and `occurredAt` (UTC). No personal contact fields, keys, activation targets, download tickets, payment data or reasons.

Use `(subscriptionId, deliveryId)` for durable duplicate detection in the same transaction as processing. Events may be late or out of order, and filtered sequences need not be contiguous. Track the highest applied sequence per license, acknowledge duplicates and reconcile using a fresh authorized online read. A webhook is not an entitlement. Acknowledge only after durable acceptance. All non-2xx responses, missing verification echoes and timeouts retry after 1, 5, 15 and 60 minutes, subject to scheduler latency. The fifth failure enters the failure queue. Replays preserve the delivery ID; current signing key and timestamp apply. Verification retries require a new echo even when the delivery ID repeats.

### Wave E1 · monthly wallet support (development/test only)

`GET /api/v1/licensing/me/licenses/{id}/renewals` keeps one-time offers and receipts. `supportRenewal` is null when there is no proposal or prior personal schedule. `last` describes the latest cycle (mandateId, cycle, state, due, end, consent); `offer` is a separate opt-in proposal. The versioned snapshot includes the published revision, terms and refund policy, monthly support offer, currency, tax and total, UTC anchor day, notice, cancellation and retry policy. Only the original verified individual wallet purchaser of one single-site perpetual-use unit with active finite support and a matching monthly NGN offer is eligible. Pending transfers, holds and irregular calendar anchors block enrollment. Active mandates block transfer.

`POST /api/v1/licensing/me/licenses/{id}/support-mandate` requires owner authentication and a UUID `Idempotency-Key`. Reuse that key only for the identical request. Returns `{mandateId}`. Refresh the GET after a response or conflict.

- `START`: send `{action:"START", confirm:true, authorization, expiresAt, acceptedAgreementDigest}` from the separate proposal with `X-Step-Up-Token` for `LICENSE_SUPPORT_MANDATE` and that license (five minutes). The proposal binds the current quote, policy and previous cycle. No immediate debit, implicit enrollment or conversion of an existing purchase.
- `STOP`: send `{action:"STOP", mandateId}`. No step-up or available offer required. Stops future charges only. A concurrent payment that wins the unit lock remains paid; STOP then cancels its successor. A stale mandate cannot cancel a new one.

The in-app inbox receives a notice when each cycle is scheduled, at least seven days before the first attempt. Billing begins 72 hours before support ends. Insufficient available funds allow two further attempts at least 24 hours apart, strictly before expiry. No grace in this fixture. Expiry or insufficient funds does not revoke perpetual use. A changed offer, tax, coverage end, financial hold or frozen wallet stops collection at review; new terms require fresh consent. A separate one-time support payment changes the coverage end and will not be charged again for that period. A refund of a settled amendment follows the existing financial hold process, not STOP. No provider callbacks or external mandates are accepted.

### Wave E2 · enterprise documentation branding (development/test only)

Under `/api/v1/licensing`, an operator grant identifies an approved enterprise seller, managed product, tenant and external host. All responses are private/no-store. Writes require a UUID `Idempotency-Key`; repeat only the identical operation and body. Refresh after a write or a 409 conflict. Version and ID are integers. All lists return up to eight items with `nextBefore` for `?before=`.

- `GET /vendor/products/{productId}/branding` requires the owning vendor with `licensing:publish`. Returns the approved host, live revision or null, and revision history. `POST` to the same path with `{action:"SUBMIT",content}` creates a pending revision for independent review. Preview uses the normalized stored image, never the original bytes. No new submission replaces the live panel automatically.
- `content` is a closed object: `name`, `color` (#RRGGBB with at least 4.5:1 contrast against white), optional `logo` (plain base64 PNG, 64 KiB maximum decoded, up to 512 × 512, re-encoded as a 96 × 96 PNG), `docsUrl`, `helpUrl`, and `labels` (one to six unique `{locale, docs, help}` objects, including `en`). Use two lowercase language letters and optional uppercase region, e.g. `yo-NG`. Labels and name use 2–48 characters of plain text. Both links must be HTTPS on the exact approved host, with simple slash-separated paths. No query strings, credentials, fragments, custom HTML, scripts, stylesheets or templates.
- `GET /admin/branding` requires staff role, `licensing:review_brand`, numeric `X-Tenant-ID` and `X-Case-Reason`. `POST /admin/branding/{id}` with `{action:"APPROVE"|"REJECT",reason}`, tenant header and `If-Match` quoting the row version. The reviewer cannot be the seller. Rejection is terminal. Approval does not publish. Staff reasons and identities stay out of buyer and seller payloads.
- Seller `POST` actions `PUBLISH` (approved), `ROLLBACK` (previously live) and `RESET` (current live) require `id`, `version`, `liveId` and `liveVersion`. Supply null for both live fields when nothing is live. Reset restores Windels defaults. No operation modifies entitlement or purchase evidence.
- Only the authenticated, eligible managed-license branch of `GET /me/products/{productId}/guides?licenseId=…` returns `brand` (live content or null). No public or legacy branding. Browser locale falls back to language and then English. Links open externally without a referrer. The Windels issuer and support link are fixed. The panel has no control over identity, payments, receipts, disputes, terms, security or rights.

### Wave F1 · advisory usage review (development/test only)

This workflow compares a personal buyer's declaration with the **purchased** single-site or multi-site plan and paid slot limit at declaration. It does not count installs from downloads, infer intent, apply newer terms, score fraud or enforce restrictions. No billing, access, ownership, manifest or activation decision depends on a review. Agreements, organizational holders and transferred units are outside the pilot. New declarations require good standing, a finite slot limit and the original package; upgrading does not rewrite earlier evidence.

`GET /api/v1/licensing/{me|admin}/licenses/{id}/activations` can include `compliance` with purchased terms, accepted digest, original and current capacity, license revision, **separate** compliance version, status, allowed actions and ten recent events. Absent when unavailable. Seller histories and ordinary staff histories omit the entire projection. Only authorized staff see actor IDs and internal reasons. Admin inventory `GET /api/v1/licensing/admin/licenses?pendingUsage=1` filters the scoped result to declarations and appeals awaiting review. Staff reads still require numeric tenant and case reason headers.

Both writes require a UUID `Idempotency-Key` and `If-Match` quoting the **compliance version** (starts at 1). Return `{eventId}`. On a 409, refresh rather than applying the action to a later record.

- `POST /api/v1/licensing/me/licenses/{id}/compliance`: `DECLARE` with `confirm:true`, `acceptedDigest`, `licenseRevision`, `usage:{installations,environments}`. Supply 0–1,000,000 installations and distinct environment names (`PRODUCTION`, `STAGING`, `DEVELOPMENT`, `LOCALHOST`); empty only for zero. No targets, customer notes, credentials or files. A replacement declaration supersedes the prior review, including any exception, without deleting it. After `FINDING` the owner can instead `APPEAL` with `grounds` of `PURCHASE_RECORD`, `SCOPE_INTERPRETATION` or `PRIOR_EXCEPTION`. Declarations are locked while an appeal is pending.
- `POST /api/v1/licensing/admin/licenses/{id}/compliance`: active authorized staff, explicit tenant, `licensing:read` and `licensing:review_compliance` (or super admin). Include an internal `reason` of 3–160 characters, no credentials. `CLEAR` only when no discrepancies exist. For `LIMIT` or `ENVIRONMENT` mismatches choose `FINDING` or `EXCEPTION` with `days` (1–30). Exceptions expire at the exclusive UTC deadline; refresh to see `EXPIRED`. A different reviewer may `UPHOLD` or `OVERTURN` an appealed finding. Decisions notify the buyer in-app without exposing internal notes. A temporary exception is advisory, not a grant of new rights.

### Wave F2 · advisory activity review (development/test only)

`GET /api/v1/licensing/admin/licenses/{id}/activations` may include `activityReview` for authorized reviewers. This is an **on-demand** preview on a selected license, not a background scan or a finding. Staff must be active, scoped to the selected tenant or platform-wide, with `licensing:read` and `licensing:review_activity` or super-admin authority. The numeric tenant and case reason are required. `GET /api/v1/licensing/admin/licenses?pendingActivity=1` filters inventory to existing escalations and appeals, not unreviewed candidates. Activity review and usage compliance have separate permissions, versions and outcomes.

Rule set v1 uses only successful production activations of one eligible unit. The window starts after the later of 24 hours ago or the preceding reviewed observation. Staff see counts of activations, distinct production targets in that window, currently active production targets, verified administrative resets and paid slots. Prompts cover repeated staff resets, high activation velocity across distinct sites and concurrent sites with substantial changes in deployment. No IP addresses, shared-network assumptions, failed attempts, raw host names, installation IDs, staging or local activity are used by the signal calculation. The existing activation history remains subject to its own permissions. No preview or decision changes billing, access, compliance or rights.

Writes require a UUID `Idempotency-Key` and `If-Match` quoting **activityReview.version**. Repeat identical requests only; refresh on conflict. Returns `{eventId}`. All reasons are structured categories, not free-form evidence.

- `POST /api/v1/licensing/admin/licenses/{id}/activity-review`: `DISMISS` (migration, reinstall, expected use or insufficient evidence) or `ESCALATE` (unexplained) with the current preview `digest`. Counts, rules and license revision are rechecked under lock. Dismissals are staff-only. Escalation notifies the owner and preserves the exact summary. `RESOLVE` closes an escalation without an appeal. After an appeal, only a different reviewer may `OVERTURN` or `UPHOLD` the concern. No action here suspends a unit.
- `GET /api/v1/licensing/me/licenses/{id}/activations`: current owner sees only the latest non-dismissed outcome when it is the newest event, its aggregate snapshot and available actions, not staff identities or live previews. `POST /api/v1/licensing/me/licenses/{id}/activity-review` with `{action:"APPEAL",reason}` where reason is `MIGRATION`, `REINSTALL`, `TRANSFER_SUPPORT` or `OTHER`. One appeal per escalation. Sellers cannot see these records.

### Wave F3 · historical product reports

Existing audited `GET /api/v1/licensing/{vendor|admin}/reports` takes inclusive UTC `from` and `to` dates (1–366 days), optional `sellerId` and `productId`. Sellers remain self-scoped; staff require tenant, report permission and case reason. `balances` remain live, `activity` is date-filtered and `revenue` still covers only paid amendments. `asOf` is report time. Do not add the two payment series together.

`insights` is null unless a single managed product is enrolled and in scope. Historical observations are scoped to the current seller, not a previous seller's portfolio. No keys, customer lists, ticket bodies, device identifiers or per-installation timelines.

* `daily` is newest first by actual UTC observation, not an end-of-day reconstruction. `active` counts usable units with at least one open production installation in the current ownership epoch. `reporting` requires a reported version. `adopted` requires at least one match to the latest published, scanned, non-withdrawn stable release at capture. This is a last reported value, not proof of installation, compatibility or update eligibility. Below five distinct holders, activation and release fields are null. Adoption additionally requires five distinct reporting holders and a stable release.
* `cohorts` groups reached monthly support deadlines by UTC month within the selected interval, newest notice per unit and deadline. At least five distinct owners are required per group. Renewed means a paid cycle with currently valid evidence; lapsed means expired or unfunded. Cancellation, unresolved outcomes (including reversed payments) and lapse are separate, not customer churn. Manual purchases are not automatic renewals.
* `support` counts tickets opened in range, ever resolved, answered, and mean hours to first seller reply among answered tickets (null without replies). Later outcomes can change this view. Fewer than five distinct customers yields null.
* `sales` uses payment dates, not reversal dates, grouped by currency and BASE or CHANGE. Monetary strings include tax, before fees. The report counts single-line orders once regardless of quantity, checks the completed buyer wallet debit, and subtracts confirmed full order refunds as of report time. `unallocated` counts excluded orders, including mixed baskets, mapped unit credits, uncertain payments and partial reversals. No estimated split or FX conversion. Disputes are not chargebacks. This is not a settlement or payout report.

### Wave F4 · controlled report export and settlement checks

`GET /api/v1/licensing/{vendor|admin}/reports` retains the F3 date and scope rules. An interactive response includes `data.canExport`. To request a fresh JSON attachment, repeat the applied filters with `format=json` and one `productId`. Seller access is restricted to owned products. Staff still supply `X-Tenant-ID` and `X-Case-Reason`. In addition to `licensing:report`, the requesting role needs `licensing:export_report` (existing super-admin exception); both product pilots must allow the request. The server checks access again for every download. A portfolio, a disabled pilot or missing export authority cannot fall back to an unrestricted attachment.

The attachment is UTF-8 `application/json` with `schema: "license-report.v1"`, random `exportId`, `tenantId`, applied `filters` and aggregate `data` including its own `asOf`. It is not the interactive success envelope. The server never exports the case reason, individual transactions, license secrets, bank references or customer lists. Suppression is identical to the report. The browser saves the returned bytes without reformatting. Requests use private no-store responses and are limited to five export attempts per tenant/user per minute in addition to ordinary report budgets. Maximum file size is 512 KiB; narrow the dates on 413. Each request is a new read, not a replay of an old artifact.

`insights.reconciliation` groups **allocated wallet orders only** by currency. Each order contributes once. The five counts sum to `orders`:

| Field | Interpretation |
|---|---|
| `missing` | No settlement record for a non-refunded purchase. Not a zero payout. |
| `pending` | A consistent pending, eligible or approved settlement without a transfer, payout posting or hold. |
| `refunded` | Confirmed full order refund with no settlement or an unpaid cancelled/held settlement fully adjusted to zero without transfer or posting. |
| `matched` | One consistent completed settlement, completed transfer and unreversed seller wallet debit. |
| `review` | Other states, including duplicate links, conflicting amounts, holds, incomplete or reversed transfers, and refunds with conflicting payout evidence. |

`matchedPayout` is a decimal string summing only matched settlement net amounts. It differs from sales net, which is before fees. Review does not change sales. Unknown allocations remain in `unallocated`, outside the five counts. These internal evidence checks do not confirm bank receipt, fee policy, external chargebacks or settlement completeness across the marketplace.

## Structured policy review

Development only. The existing plan editor and revision API return `policyRequired` for enrolled products. Each new draft for such a product must include `legalPolicy` alongside the existing written terms, price, limits and refund policy. Do not infer permissions from missing fields on historical plans.

| V1 field | Required value |
|---|---|
| `version` | Integer `1` (format, not the seller's revision number) |
| `commercialUse` | `PROHIBITED`, `OWN_BUSINESS` or `CLIENT_WORK` |
| `redistribution` | `PROHIBITED` or `EMBEDDED_ONLY`; the latter requires client work |
| `resale` | `PROHIBITED` |
| `transfer` | `PROHIBITED` or, on single-site only, `ONE_GIFT_AFTER_30_DAYS`. Separate eligibility checks and transfer enrollment still apply. |
| `enterprise` | `NAMED_MEMBERS` for commercial enterprise plans; `NOT_INCLUDED` otherwise. Structured enterprise sales require the negotiated agreement channel. |
| `termination`, `noticeDays`, `cureDays` | Written grounds (10–1,500 characters) and integer periods of 1–365 days. Cure cannot exceed notice. Disclosure only: no automatic termination or deadline enforcement. |
| `changeSummary` | 5–500 characters describing this revision |

**Review by number.** The seller shares the `licenseRevisionId` shown on the draft through the existing staff case process. It is not a plan UUID or revision ordinal. Use an authenticated, active, non-seller administrator with `licensing.read` and `licensing.review_policy` or a super-admin under existing tenant rules. The following routes are under `/api/v1`, not the licensing prefix. Both require numeric `X-Tenant-ID`.

1. `GET /policies/policies/{policyId}/versions?subject=LICENSE_PLAN` with `X-Case-Reason` returns the selected revision, product, seller ID, complete terms, `termsDigest` and previous publication of that plan if present. Inspection is audited. Compare written terms, disclosures, limits and pricing. Reject conflicts; do not treat validation as legal clearance.
2. `POST /policies/approvals` with UUID `Idempotency-Key`, `If-Match` containing the quoted revision ordinal, and JSON `{subject: "LICENSE_PLAN", policyId, digest, decision, reason}` (field notation). Use the **review** digest, not a checkout quote. Decision is `APPROVED` or `REJECTED`; use a case reference of 3–500 characters without private data. The server resolves the actor. Exact replay returns the revision; a stale digest or conflicting decision returns 412. Neither generic approvals nor a supplied approver ID authorize a publication.
3. The seller separately publishes the approved draft via the existing plan state action. An unapproved structured revision fails with 409. Retire a rejected draft and create another revision; never rewrite the recorded decision. Customers see permissions and terms, not the internal reason. Publication changes new quotes, not rights already purchased.

## Agreement archive and usage appeals

**Scope:** new structured personal plans and fixed packages in the development pilot. `GET /api/v1/licensing/products/{productId}/plans` includes `agreement` on each eligible item: `format: TEXT_V1`, `locale: en`, `text` and `sha256`. English describes the Windels template; seller text is preserved as supplied, not translated or language-certified. The text includes permissions, limits, written terms, refund policy, the plan and compatibility record and the assent statement. It is the plain-text agreement, not a screenshot of checkout or the payment invoice.

Show the full document before affirmative acceptance. Send `acceptedAgreementDigest` equal to the lowercase SHA-256 of its exact UTF-8 bytes, **in addition to** the existing per-item revision, quote digest and `licenseAcceptance: PERSONAL_V1`. Do not send agreement text or silently add the hash to old requests. Missing, changed or unexpected hashes on new managed orders require a fresh quote (409). Replay the original fields on an idempotent retry. A retry uses the stored text, not a new rendering; a changed hash conflicts. No hash is required on older non-archive plans.

The eligible original personal payer receives the verified `purchaseRecord.agreement` in license history and can download that same text from My Licenses. The document hash differs from the order-specific receipt reference. An older receipt can legitimately omit the archive. A mismatching receipt is marked `REVIEW`; do not serve an unverified document, recreate it from current terms or change access in response.

### Evidence for a disputed usage finding

Use the existing declaration → finding → customer appeal → independent decision flow. This is **not** a general contract challenge, payment dispute or termination workflow. During an enrolled, pending appeal the eligible second usage reviewer can inspect `compliance.agreement` in staff license history with tenant and case headers. The first reviewer, ordinary readers and sellers cannot use this path to retrieve the document. A receipt verification failure returns `evidenceUnavailable` and no decision actions. Escalate rather than deciding from the latest policy.

When an archive is present `POST /api/v1/licensing/admin/licenses/{id}/compliance` requires its `agreementSha256` alongside `UPHOLD` or `OVERTURN`, the internal reason, quoted compliance version, idempotency key and tenant scope. A missing or mismatched reference returns 409. Do not supply a hash for a legacy appeal without an archive. The advisory event and audit retain the reference; customers see the decision and hash, not the internal reason. Neither decision changes billing, ownership, limits, installation access or the acceptance record.


## Amendment and monthly authorization archives

The existing owner-only `GET /api/v1/licensing/me/licenses/{id}/renewals` returns distinct English `TEXT_V1` documents (`text`, `format`, `locale`, `sha256`). Display the actual document before consent. Hash references are lowercase SHA-256 of the UTF-8 bytes. Do not supply text, prices, billing dates or replacement rights in a payment request.

- **One-time:** send the selected `offers[].document.sha256` as `acceptedAgreementDigest` on the renewal POST. This is separate from `acceptedTermsDigest`, which pins the published revision. Covers use, support, software updates, additional activation slots and eligible package upgrades. The document specifies the duration and start rule, not a promise of the estimated end. `items[].applied` records the actual entitlement before and after settlement. Upgrade documents include the price credit, activation delta and coverage comparison. These charges never enroll the owner in recurring billing.
- **Recurring:** for `START` on `/support-mandate`, send `supportRenewal.offer.document.sha256`, never the one-time support digest. The owner must separately opt in and complete step-up. The document records the initial dates, monthly price, tax, month anchor, notice, retry, cancellation and refund terms. Each authorized payment carries the **original** document and `acceptedAt`, with a distinct cycle, paid time, order and applied end. `STOP` still needs only the mandate ID and action, plus the normal request headers. No authorization hash or new offer is needed to cancel.
- **History:** `items` retains paginated payments. `supportRenewal.last` shows the latest cycle, and `supportRenewal.history` shows up to ten recently closed mandates (`CANCELLED`, `REVIEW`, `UNFUNDED`, `EXPIRED`). `stoppedAt` is the earliest matching STOP audit time for a cancellation when available, not the last paid date. The original payer can download archived text from My Licenses while authorized. No document is fabricated for a legacy receipt. `evidenceUnavailable` indicates a verification problem: suppress the document and seek review, not revocation.

New payment and enrollment requests with missing or mismatched hashes fail with 409. Exact historical retries use their original bodies and keys. Never automatically accept a refreshed quote. Only the existing NGN wallet monthly **support** pilot is recurring; this is not a general-purpose subscription engine.

## Linked installation recovery · development/test pilot

Owner remote release is **already** available at `POST /activations/{activationId}/deactivate` with a reason. It works without the original installation, closes that binding, and cancels all pending challenges for the unit. It does not remove another open site, restore expired rights, refund downloads or rotate the license key. Never automatically release on an outage. If a key was exposed use the separate key replacement process.

`LICENSE_INSTALLATION_RECOVERY_V1` accepts a comma-separated list of exact `tenant:catalogProduct` numeric pairs in test/development only. Unset or invalid lists enable nothing. This pilot adds optional fields to existing v1 operations, not a new remote reset privilege:

1. Owner `GET /me/licenses/{id}/activations` returns `replacedBy` only on released rows for participating products. `null` means no linked successor has redeemed a challenge. A UUID points to the successor activation, which can be on a different page. Absence is not permission. Sellers and staff do not receive this projection.
2. The owner checks the source installation UUID and destination public descriptor, then posts the usual pairing fields plus `replacesActivationId` (the **closed activation UUID**, not the installation UUID). The source must have been active on this unit in the current ownership epoch. A reused source installation ID or public key is rejected. Target and environment rules still apply. The response adds `replacement: {activationId, environment}` for the source activation and destination environment. Pairing never reserves capacity.
3. An aware client checks that environment against local configuration and includes `replacement` unchanged in the signed `POST /activations` body. The challenge digest binds both values. Missing, changed or downgraded links cannot redeem the grant. Normal proof, payment, rights, ownership and capacity checks still apply. The rollout gate is checked again. A winning activation writes the link atomically with the normal activation and audit trail. Retry the **identical** body and request ID with a fresh signature following a lost response.
4. Refresh history on a conflict; never assume an old approval will work. A competing receipt or already linked source returns 409. A missing or out-of-scope source returns 404. Do not silently switch to unlinked pairing. Ordinary pairings remain independent, subject to the same seat limits, and do not retroactively create recovery links.

Use the [WordPress handoff](../../sdk/wordpress/README.md#recover-a-lost-or-moved-installation) only with an aware client. The current TypeScript, Python, PHP, Java and .NET installation clients validate and sign the extension when present. Ordinary requests omit it. If an older service rejects a linked request, stop and check server support; do not retry without the link.
