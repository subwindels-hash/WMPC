# Owner decision request: Express Checkout persistence under feature freeze

**Status: REQUESTED / OWNER DECISION PENDING. No exception, implementation, production activation or deployment is approved by this document.** Branch: `arena/73f0f8cb-wmpc`; base: `145699e86034d37b013fc0e1bc42c508f9d35b2c`. The user requested no change or bypass to `docs/ops/feature-freeze-baseline.json`. This document is a review proposal, not an authorization. Owner decision requested in [GitHub issue #221](https://github.com/subwindels-hash/WMPC/issues/221); it is open and has no decision yet.

## Why a decision is needed

An order key only identifies one vendor order. A durable server-owned record of the complete multi-vendor attempt and its group-to-order links is needed to resume safely after interruption and across devices. Neither `Order` nor an individual order idempotency key records the original whole cart. `CartSession` is mutable, used by cart recovery and service integrations, and has only one `converted_order_id`; repurposing it could damage those flows. `ApiIdempotencyKey` is scoped to a developer `api_key_id`, endpoint and expiry and stores an API response, not an authenticated customer's recoverable group state. Neither is established as suitable without disruptive changes. See `express-checkout-journal-design.md` in this directory for unimplemented invariants.

The existing freeze gate already reports 906 versus 904 Prisma models and 544 versus 539 service files; the seven net drift items and their provenance are documented in `freeze-drift-investigation.md`. This request does **not** approve, incorporate or resolve that existing drift.

## Proposed minimum protected surface for owner review

The following is an exact *proposal*, not an implemented or finally approved design. Its assumptions and deltas must be reviewed against the OpenAPI generator and freeze census before any implementation:

| Surface | Proposed delta | Purpose |
| --- | ---: | --- |
| Prisma models | +2 | `CheckoutAttempt` and `CheckoutAttemptGroup` for immutable attempt identity/material and one row per vendor group. |
| Prisma enums | 0 | Use constrained text states with database `CHECK` constraints, subject to schema review. |
| Backend service/route modules | 0 | Initially extend existing order service/controller and order router; do not conceal a new service in another path to evade the gate. Owner may require a separate module and corresponding exception instead. |
| OpenAPI paths | +3 | Under the existing authenticated orders router: `/orders/checkout-attempts`, `/orders/checkout-attempts/{attemptId}`, `/orders/checkout-attempts/{attemptId}/resume`. Must be registered before the generic order-id route. |
| OpenAPI operations | +4 | POST and GET on the collection, GET on the attempt, POST on resume. |
| Frontend pages | 0 | Extend existing checkout and recovery entry points without layout redesign. |

The collection POST would bind a complete canonical request to a server-generated attempt ID; GET would list the authenticated customer's recoverable attempts. The single-attempt GET would return authorized state and order links; resume POST would resume under server control. Naming and status semantics require API, RBAC and UX review. This proposal does not itself make legacy `/orders` and external integration flows subject to the journal; compatibility and migration need explicit decisions.

## Proposed persistence and migration boundaries

- `CheckoutAttempt`: opaque server-generated ID; required tenant/customer owner; optional scoped client retry token; immutable versioned canonical request material/fingerprint; attempt state; created/updated timestamps. Unique scoped retry-token binding (with defined null behavior), owner/status discovery index, bounded material size, and a reviewed sensitive-data retention policy are required. No claim that a client token alone supports cross-device recovery.
- `CheckoutAttemptGroup`: tenant and attempt reference; vendor/group identity and immutable group snapshot reference; guarded state and nullable unique linked `Order` reference; timestamps and payment-reconciliation state/reference as required by reviewed rail design. Unique `(attempt, vendor)` only if the final contract guarantees one group per vendor. Composite tenant-aware referential constraints and RLS must prevent cross-tenant links, and owner authorization is mandatory on reads/writes.
- A forward-only additive development migration must create tables, constraints, indexes, ownership/tenant RLS and grants, with no updates, deletes or speculative backfill of existing orders. Validate clean install, idempotent migration runner behavior, privilege/tenant isolation, restore and an operational rollback plan. Schema and migration need review together. Explicitly define nullable-tenant compatibility and service-account access; do not weaken existing RLS.
- Within one PostgreSQL transaction, lock the attempt/group and atomically create each group order and its link; rollback leaves neither. Retrying after a committed group must recover the linked existing order. Legacy orders may be attached only with independently verifiable ownership and an unambiguous original attempt; otherwise surface safe manual/history recovery. Never rewrite existing order content.
- Wallet, gift-card and gateway effects are currently separate from order creation. A durable uniquely identified financial action plus authoritative reconciliation is required per enabled rail; unknown outcomes must not trigger blind retry. Whether existing records/constraints suffice or require additional protected schema is **not yet established**, so +2 models is a proposed minimum, not a guarantee that the whole acceptance scope fits it. Do not activate or call real financial services.

## Decisions requested

1. Does the freeze owner approve investigation/implementation of the proposed protected surface above, and through which authorized mechanism can that disposition be recorded **without violating the user's instruction not to change the baseline**? If the gate requires a baseline exception, obtain an explicit user/governance decision rather than silently editing or bypassing it.
2. Separately, what is the disposition for the pre-existing 2-model/5-service drift and prior pending approvals? Do not approve these items by implication.
3. Confirm retention, ownership/RLS, canonical snapshot contents, customer recovery UX and legacy/integration scope; determine whether payment-reconciliation schema adds surface beyond this proposal.
4. Reject and provide an alternative approved persistence/API architecture if these deltas are not acceptable.

No code is authorized by a pending request. A draft review pull request does not authorize implementation or deployment. Do not deploy, start capability 02, or mark Express Checkout complete until the owner disposition, implementation, independent review and required checks are complete.
