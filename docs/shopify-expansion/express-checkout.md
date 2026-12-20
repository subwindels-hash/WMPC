# Express Checkout — capability record

Status: **partially implemented; not complete or certified**. A mobile address-privacy stabilization fix is present; the broader Express Checkout capability remains incomplete.

## Existing functionality discovered

Web checkout lists, selects and optionally saves delivery addresses; uses vendor-group checkout idempotency keys and server delivery quotes. Mobile has an existing checkout and address storage.

Initial code inventory: frontend/src/app/checkout/page.tsx; frontend/src/lib/checkout.ts; backend/src/routes/delivery.routes.ts; backend/src/services/delivery/address.service.ts; backend/src/controllers/order.controller.ts; mobile/src/screens/checkout/CheckoutScreen.tsx

## Further checkout trace and risks

- Web `frontend/src/app/checkout/page.tsx` gets delivery addresses via the authenticated delivery API, lets the customer select an address, requests per-vendor options/quotes and posts vendor-group orders. The address service resolves tenant context and checks user ownership for reads/mutations. These controls have not been verified against a live database here.
- `frontend/src/lib/checkout.ts` derives one retry key from cart, coupon and payment method; it does not include the address, quote, gift card code, prescription or all option fields. `backend/src/services/order.service.ts` returns an existing same-customer order before fresh quote validation and calls `checkLicenseReplay`; full material-payload replay equivalence needs investigation. A partial multi-vendor retry with changed delivery inputs could replay some prior orders while creating others under new inputs. Simply changing key derivation could instead double-charge a previously completed group; remediation requires an explicit retry and reconciliation design, not a superficial key change.
- The former device-wide plaintext address cache and logout retention defect were reproduced and addressed: `mobile/src/api/storage.ts` now discards the unattributed legacy cache, stores an account-and-tenant-scoped envelope in SecureStore without a plaintext fallback, and clears it when tokens are cleared. `mobile/src/screens/checkout/CheckoutScreen.tsx` passes the signed-in user ID. Storage failure makes saving unavailable rather than falling back to plaintext. Real-device verification and broader lifecycle/race review remain outstanding. Mobile `placeOrders` does not pass the web checkout's delivery quote fields, so shipping/quote parity needs end-to-end verification.
- The inspected order controller handles wallet/gift-card paths and creates external payment intents best-effort after the response; do not treat order creation as payment confirmation. No provider token vault for saved cards was established by this limited search. Saved payment preferences require provider-specific consent, token lifecycle, ownership and privacy review; never store raw card credentials.

## Variation retry — current implementation slice

`frontend/src/lib/checkout.ts` now includes `variationId` in the local signature, retains an existing key on a signature mismatch, and fails closed with an order-history recovery message if storage is corrupt or unavailable. `frontend/src/app/checkout/page.tsx` displays the recovery error; no visual design changes were made. A focused regression test first failed on the original collision and now passes. Older pending signatures containing options may no longer match the new signature and will conservatively require recovery rather than being overwritten. The key is removed only after all vendor requests complete successfully as before.

**This is not the requested end-to-end fix.** The local guard is scoped to one sessionStorage tab and does not bind address, quote, gift card, prescription or all other material inputs. It cannot handle cleared storage, another tab/device, concurrent first attempts, direct API calls or a changed mobile retry. Mobile still silently replaces a changed key. The server only checks individual order keys; it has no whole-attempt record, invariant or atomic preflight covering all vendor groups. Merely adding variation to a key or looking up individual vendor orders cannot prevent a changed second group from being created during a partial retry or race. A backend-owned, tenant/user-scoped attempt identity and immutable canonical payload, concurrency control and a safe recovery lifecycle must be designed and reviewed, including migration/rollback and existing-attempt behavior. Do not claim no duplicate order or financial records until concurrent, multi-vendor, database-backed and recovery tests prove it. Feature-freeze governance remains unresolved for any new persistent surface.

## Local database and risk reproduction

See [local checkout evidence](local-checkout-evidence.md). A fresh local PostgreSQL migration run applied all 203 existing migrations and reran idempotently. Checkout entitlement and delivery database suites passed 35 tests, with Redis unavailable. Two temporary targeted tests originally failed: a mobile checkout address remained in mocked device storage after logout, and different variation IDs produced the same web checkout signature. The mobile address issue and a same-tab web variation guard now have focused regression tests; cross-client/server variation and concurrent retry integrity remain open. A migration-only RLS census also found several core checkout tables enabled but not FORCE RLS. This is an important security blocker, not a claim about hosted configuration.

## Missing functionality and dependencies

Determine actual accelerated checkout requirements and provider-supported, consent-based payment-token lifecycle; verify default address behavior and web/mobile parity without storing card data. Validate order idempotency, ownership and delivery-quote revalidation.

These are investigation and acceptance items, not a completed gap analysis; deeper code, schema, API and operational review is required. See [the matrix](README.md) for shared governance blockers and execution order.

## Changes, migration and rollback

Changed `mobile/src/api/storage.ts`, `mobile/src/screens/checkout/CheckoutScreen.tsx`, `frontend/src/lib/checkout.ts`, `frontend/src/app/checkout/page.tsx`, `frontend/tests/lib/checkout.test.ts`, and added `mobile/__tests__/checkoutAddressPrivacy.test.ts`. No database migrations changed; no migration rollback is required. Rolling back these mobile changes restores the prior insecure device-wide address cache behavior and is not recommended. Future migrations need a tested, data-preserving rollback or explicit forward-recovery plan before release.

## Backend and frontend integration

Existing paths listed above are starting points for review, not evidence of an end-to-end working integration. Preserve existing UI, order flows and integrations.

## Security and permission verification

Mocked mobile storage tests cover same-user reuse, other-user and other-tenant denial, legacy-cache discard, sign-out clearing, and fail-closed storage. Real-device storage, races, server authorization, tenant isolation, RBAC, auditability, privacy and replay controls remain to be verified before completion.

## Tests and regression evidence

Latest focused verification (this retry slice):

- Frontend checkout/delivery Vitest: 31 passed; frontend typecheck and targeted ESLint passed.
- Mobile checkout-address/cart Jest: 12 passed; mobile typecheck passed.
- Backend idempotency/entitlement/delivery unit suites: 39 passed, 12 DB cases skipped. With fresh local PostgreSQL and the repository's in-memory Redis substitute, checkout entitlement and delivery DB suites: 35 passed. These are existing integration tests, not the requested new concurrent attempt tests.
- Backend typecheck timed out after 180 seconds at project 13 of 273; it did not pass or fail. `npm run freeze:check` still fails at 906/904 models and 544/539 services. See [freeze drift investigation](freeze-drift-investigation.md).

Earlier verification:

- `cd mobile && npx jest __tests__/checkoutAddressPrivacy.test.ts __tests__/cartSlice.test.ts __tests__/screens.render.test.tsx --runInBand`: 82 passed (including 5 address-privacy tests). `npm run typecheck` and targeted ESLint: passed.
- `cd frontend && npx vitest run tests/lib/checkout.test.ts tests/lib/delivery.test.ts`: 29 passed.
- `cd backend && npx vitest run tests/orderIdempotencyScoping.test.ts tests/checkoutEntitlement.test.ts tests/deliveryEngine.test.ts`: 39 passed, 12 skipped; the skipped cases are database-gated checkout entitlement tests.
- `npm --prefix backend run db:generate:offline`: passed schema validation and generated the local Prisma client; it did not itself apply or test migrations; the later local migration run is documented above.

These focused tests and the later PostgreSQL test run are not proof of complete RLS coverage, provider payment, mobile privacy or end-to-end behavior. Unit, integration, migration, security and regression verification for the complete required outcome remains outstanding.

## Blockers and next steps

Resolve the pre-existing feature-freeze gate failure without bypassing governance; complete detailed capability-specific discovery and acceptance criteria. Provider credentials, external certification or approvals may also be required; do not infer provider readiness from adapters. For finance, no activation or real transaction is authorized.

## Commit and production status

Expansion implementation commit: none (working tree changes only). Audit baseline: `145699e86034d37b013fc0e1bc42c508f9d35b2c`. Production readiness: **not certified**; no certification or deployment performed.

## Backend integrity investigation — ongoing

A limited replay check now compares stored and requested product, variation and quantity when either contains a variation, including unique-conflict recovery. It rejects inconsistent top-level and options variation identifiers. It does **not** bind the whole checkout, prevent a new vendor group/key, compare every material field, or establish cross-device recovery. Existing orders without variation are intentionally not fully compared by this slice. Mobile still needs a compatible attempt protocol and variation handling. This is not the requested journal.

The WINDELS service-authenticated checkout is another relevant path: `windels.gateway.service.ts` groups the current cart and creates orders and payment intents sequentially; its `runIdempotent` cache is in-process and populated only after completion. Its key is not a durable whole-attempt journal. Checkout read and refresh endpoints operate on individual orders. Any shared design must assess this separate integration and its authorization semantics. No payment rail was activated in this investigation.

### Proposed journal design (not implemented or approved)

Introduce a tenant- and customer-scoped server-generated attempt identifier and persistent immutable normalized snapshot/fingerprint covering all vendor groups and material order, delivery, pricing and payment inputs, plus per-group state and order links. Enforce scoped uniqueness and foreign keys in a reviewed migration, use transaction locks/unique constraints for concurrent creation and compare the original snapshot on every retry. Persist progress atomically with order creation where feasible; explicitly model and reconcile the separate payment boundary using existing payment idempotency and authoritative records, never assuming database rollback covers external side effects. An authenticated recovery endpoint must return only the caller's attempts and linked existing orders, including a safe strategy for legacy orders; clients must resume the server identity rather than silently re-key. Compatibility, tenant RLS, ownership, retention, migration/backfill, authorization, amount/quote expiry and provider reconciliation require independent design and tests. Feature-freeze governance approval is needed before persistence changes; no baseline or gate was changed.

### Latest local checks

- Disposable PostgreSQL 17 on port 55434: 203 migrations applied. After correcting test fixture cleanup, delivery workflow suite passed 19/19, including concurrent identical replays of a *pre-existing* variation order and a changed-variation rejection. This does not test concurrent first creation, multi-vendor interruption, restart, cross-device recovery or financial duplicate prevention. A corrected filter checks the customer's wallet-ledger row count, but does not establish safety across all financial paths.
- The first run failed 12/19 because the new test left product variations on a shared fixture, causing cascading workflow failures; fixture rows were cleaned up and the suite reran successfully. Initial root-directory Vitest run for the mocked suite failed configuration; correct backend-directory run passed 11/11. Frontend checkout/delivery 31/31 and mobile privacy/cart 12/12 passed. Targeted backend ESLint passed.
- Full backend typecheck failed at project 31/273 (p242): `src/services/search.service.ts:477` TS2345, argument not assignable to `never`; downstream projects did not run. This is outside the edited checkout files, and its pre-existing status has not been independently established. Freeze failure remains unresolved (906/904 models, 544/539 services). This capability remains **IN PROGRESS – NOT CERTIFIED**, with no implementation commit.

### Per-order routing guard and payment boundary follow-up

The existing-order replay path now also rejects a changed vendor or payment method with `409 IDEMPOTENCY_KEY_CONFLICT`, before the controller can select a different payment branch. The same check was added to the unique-conflict recovery branch. Identical existing-order retries still replay. This deliberately preserves the original payment method even if a user wants to change it; a separate, safe recovery/new-attempt workflow remains necessary. The test for this discrepancy failed before the guard. The new code is still only per-order and does not protect new keys or bind the whole cart. Recovery after a concurrent first-create conflict has not been proven; the conflict handler performs its lookup inside the transaction in which the unique error occurred, so PostgreSQL transaction-abort behavior must be tested directly rather than assuming the branch succeeds.

The order controller creates the order before its wallet/gift-card work; a failure or interruption between them can leave a pending order. Wallet payment conditionally debits and transitions PENDING→PAID in the same scoped database transaction; the loser can receive a conflict rather than a successful replay. The non-wallet intent is created after the HTTP success response. Intent creation uses a deterministic per-order key with a uniqueness constraint, but its check-then-create and handling of concurrent unique errors have not been verified; the helper returns null on an already-existing 409 rather than the existing intent. None of this demonstrates whole-attempt or provider-level exactly-once behavior.

New disposable PostgreSQL run on port 55435: 203 migrations applied; checkout entitlement plus delivery workflow suites passed 36/36, including changed vendor/payment method on a previously existing order. Mocked backend idempotency/entitlement/delivery suites: 44 passed, 12 DB tests skipped. Frontend checkout/delivery 31 passed, mobile privacy/cart 12 passed; frontend/mobile typechecks and targeted lint for all three clients passed. The full backend typecheck's failing `search.service.ts` signature was verified present in branch base `145699e86034d37b013fc0e1bc42c508f9d35b2c`; it was not changed as part of checkout work. A scoped backend order-service typecheck reached project 43/43 but its TypeScript compiler ran out of memory (SIGABRT); it did not pass and is not a full backend check. Freeze gate still fails 906/904 models, 544/539 services.

### New first-create concurrency finding

A real PostgreSQL diagnostic now exercises two simultaneous first submissions for one per-order key. In two local runs, one succeeded and one returned Prisma `P2002` with no `meta.target`; the database contained one order and a later sequential replay succeeded. The diagnostic intentionally accepts this failed response, so its passing status does not satisfy the requirement for safe, seamless concurrent retry. The existing conflict recovery checks `meta.target`; its transaction behavior needs a carefully verified fix. This is not a whole-attempt, changed-composition, or payment test. See [local evidence](local-checkout-evidence.md).

### Latest continuation: per-order race and mobile safeguards

The previous first-create concurrency finding above is historical. `createOrder` now acquires a PostgreSQL transaction-scoped advisory lock derived from its existing globally unique per-order key before the first replay lookup. A real DB test failed with `P2002` before the change; afterwards both identical concurrent calls returned the same order. A conflicting payment-method race produced one order and one 409, and an outer transaction rollback left no order and released the lock for a later retry. The unique index remains the final constraint. This is a limited improvement for cooperating callers using the **same per-order key**, not a durable checkout attempt, whole-cart conflict check, or guarantee for direct/non-cooperating inserts. Hash collisions serialize unrelated keys; contention, lock order and the existing transaction timeout need load and operational review. No payment was called by the new race tests.

On mobile, an existing local attempt key is no longer silently replaced when its signature changes; malformed/unreadable/unwritable state fails closed with order-history/support guidance. Signatures include `options.variationId` when present, and incomplete order responses preserve the key rather than clearing it. Existing pending signature compatibility and device storage availability can conservatively block checkout. The mobile product selection path has not been shown to populate canonical variation IDs in all cases. The signature still omits material fields, is device-local and cannot provide cross-device or whole-attempt guarantees. The UI was not rearranged.

A type-only correction replaced the pre-existing uncallable `never[]` search dependency signature in `backend/src/services/search.service.ts` with `Prisma.ProductFindManyArgs`; six search tests passed. An earlier complete backend check progressed beyond the search project before another failure; the earlier scoped checkout check OOM was not a pass. See the later successful rerun below. See [proposed journal design](express-checkout-journal-design.md) for invariants, governance decision and required acceptance tests; it is not implemented.

Latest verification: disposable PostgreSQL 17 with 203 migrations and a local Redis substitute: delivery and entitlement suites 39/39; a broader offline backend run 285 passed and 25 skipped; mobile checkout/privacy/cart 16 passed, typecheck passed and targeted lint had two existing `array-type` warnings; frontend checkout/delivery 31 passed, typecheck and targeted lint passed. Docs check and diff whitespace check passed. Freeze remains failing at 906/904 models and 544/539 services. No baseline change, deployment, real payment or commit.

### Governance request and legacy interruption characterization

The prior full backend typecheck exited unsuccessfully: project p215 exceeded its 2560 MiB V8 heap and terminated with SIGABRT; downstream projects were not checked. The next 3072 MiB full check failed on controller type errors before a subsequent correction and successful rerun, recorded below. The earlier search type error no longer appeared before the OOM. Neither failed outcome was a full typecheck pass.

An explicit [freeze owner decision request](express-checkout-freeze-request.md) now proposes two journal models and three paths/four operations as a **minimum proposal**, with exact ownership, constraints, RLS, migration and financial-path questions. It identifies that existing drift requires a separate disposition and that additional financial schema may be needed. [GitHub issue #221](https://github.com/subwindels-hash/WMPC/issues/221) was opened to request the owner decision; it has no approval or comments as of this record. The user's instruction not to change the freeze baseline remains in force. No protected schema or API was implemented while the request is pending.

On fresh disposable PostgreSQL 17 (port 55437; 203 migrations, local Redis substitute), checkout entitlement and delivery tests passed 40/40. A new legacy-path test simulated an interruption between two per-vendor `createOrder` calls, retried the first key, and verified its order and items were unchanged in the fields returned by Prisma while exactly one order per key existed. It used a locally retained caller key, did not exercise an attempt journal, process restart, HTTP/client flows or payment, and does not establish whole-checkout recovery. Backend `security:check`, targeted backend lint, documentation check and `git diff --check` passed. Freeze still fails 906/904 models and 544/539 services. No real transaction, deployment or commit was performed.

### Owner-review planning follow-up

Prepared [migration, rollback and concurrency verification plan](express-checkout-migration-verification-plan.md) without creating protected schema or changing the freeze baseline. It distinguishes pre-write code rollback from post-write reconciliation and prohibits dropping journal evidence or reverting to an unaware legacy writer while outcomes are unresolved. It includes owner/tenant isolation, repeated retry, fault injection, restart, cross-device and financial-record assertions as future acceptance tests, not results.

The owner-decision request remains [issue #221](https://github.com/subwindels-hash/WMPC/issues/221). An attempt to add the planning summary as a GitHub issue comment failed with `Resource not accessible by integration`; the issue itself was created successfully and the detailed review plan is included with this work. No owner approval is inferred. The exact pre-existing drift provenance remains in [freeze drift investigation](freeze-drift-investigation.md).

### GitHub access investigation

`gh auth status` reported a logged-in account; repository metadata and issue #221 were readable, and repository metadata reported broad repository permissions. Issue #221 remained open with no comments at the time checked. The earlier issue-comment mutation returned `Resource not accessible by integration`, despite issue creation having succeeded. The repository-installation diagnostic endpoint returned HTTP 401 saying it requires a decodable app JWT; this endpoint is not a valid general test of this session's configured token, so its failure alone does not establish that the account is disconnected. The exact missing integration permission or policy is not established. GitHub connection/integration access needs owner attention; reconnect GitHub in Arena and have the owner review integration permissions before relying on issue comments. No approval was inferred, and no further comment was posted.

### Definitive full backend typecheck result

The full rerun (`WMPC_TSC_HEAP_MB=3072 WMPC_TSC_KEEP_CACHE=true npm run typecheck`) **failed**, exit 1, at project 263/273 (p010). TypeScript reported `TS2339` in `backend/src/controllers/aiAssistant.controller.ts` at 158:85 and 159:86 (`product_type` does not exist on type `{ url: string }`) and 168:96 (`title` does not exist on type `{ url: string }`). Downstream projects were not run. This controller has no working-tree difference from branch base; this observation does not by itself establish the origin of the inferred type or prove whether the failure is pre-existing. The prior search error and 2560 MiB OOM did not recur before this failure, but there is no full backend typecheck pass. No additional unrelated application changes were made in this follow-up.

### Type inference correction and consolidated blockers

A type-only annotation in `backend/src/controllers/aiAssistant.controller.ts` preserves the `Record<string, unknown>` index signature when a trusted `url` is added. The original source pattern and lockfile versions were present at the branch base; a minimal reproduction and the retained p010 project failed before the annotation, and p010 passed after it. Assistant multimodal/payload, order idempotency and search tests passed 33/33, and targeted lint passed. The complete backend rerun passed, exit 0: 1,110 source files across 273 projects, including downstream projects. See the [consolidated blocker report](express-checkout-blocker-report.md) and the separate [freeze drift owner decision record](freeze-drift-owner-decision.md).

### Completed backend typecheck rerun

After the type-only controller correction, `WMPC_TSC_HEAP_MB=3072 WMPC_TSC_KEEP_CACHE=true npm run typecheck` passed with exit 0: all 1,110 backend source files across all 273 dependency-aware projects. This supersedes the earlier in-progress and failed full-check entries as the latest typecheck result. It does not resolve the unimplemented journal, freeze failure, GitHub permission issue or missing independent certification.

### Independent mobile interruption regression

A mocked test now covers a first vendor response followed by a failed second request: changing the vendor composition is rejected before another request and the original local attempt is retained; retrying the original inputs reuses both vendor keys and only clears the key after the simulated successful responses. Focused mobile Jest passed 17/17, mobile typecheck and targeted lint passed. The initial attempt to run Jest failed because local dependencies were absent; after `npm ci --no-audit --no-fund`, the documented run passed. This proves only client behavior under the test doubles, not a backend attempt journal, restart/cross-device recovery or financial uniqueness.

**Review status:** Subsequent to the historical entries above, the work was prepared for a draft pull request at the user’s request. This is not a completion, freeze exception or journal approval.
