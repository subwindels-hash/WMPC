# VendorCatalog decision pack: A1, A2, B1, B2, B3 (2026-11-06)

Status: **open. Owner decision required for every item.** Nothing here is approved.
Both failing assertions remain as written in `frontend/tests/components/VendorCatalog.test.tsx`.
No test, assertion or product behaviour has been changed. This pack describes options. It does
not invent requirements. The "Recommendation" column is the implementing agent's suggestion for the
owner to accept or reject. It is not a decision.

Files reviewed (HEAD `d7cb0364`):
- Test: `frontend/tests/components/VendorCatalog.test.tsx`
- Page: `frontend/src/app/vendor/products/page.tsx`
- Client: `frontend/src/lib/vendorProducts.ts`
- Backend: `backend/src/services/vendorProduct.service.ts`, `backend/src/controllers/vendorProduct.controller.ts`, `backend/src/services/productApproval.service.ts`

Owner decision already recorded (commit `38bdc5d`): the catalog uses the `/vendor-products` engine.

## What the failing tests actually assert, in order

Test 1 (`uses the vendor product engine (/vendor-products) and loads the next page on scroll`), in order:
1. `GET /vendor-products` called with `limit: 20, page: 1`. **Passes.**
2. Text `/Draft and review-state inventory requires an approved/` is shown. **Fails here today (A1).**
3. No button matching `/load more|next|previous/i`. **Would fail even after step 2 is fixed, because the page renders `Next →` and `← Prev` buttons (A2).**
4. `fireEvent.scroll(window)` loads page 2 and shows "Second page vendor listing". **Not implemented (A2).**
5. `GET /vendor-products` last called with `page: 2`.

Test 2 (`does not report a failed status update as saved`): a button named exactly `Set draft` on an ACTIVE row, which calls `PUT /products/8` with `{status:'DRAFT'}`, and a rejected update must show an alert containing "not saved". **Fails at the first step (B1).**

---

## A1: "Draft and review-state inventory requires an approved…" notice

**Current implementation.** No such copy exists in `frontend/src` (search confirmed). The page shows:
- Stats cards from `GET /vendor-products/stats` (`drafts`, `pendingApproval`, `rejected`, and others).
- Status tabs (`DRAFT`, `PENDING_REVIEW`, and others).
- A sidebar listing up to 5 saved wizard drafts from `GET /vendor-products/drafts`.

The design gate is listed in `docs/design/b2b-redesign-report.md` (around line 299): "Approve an owner inventory contract if full drafts/review-state inventory is required". That contract has not been approved.

**Endpoint and payload.** `GET /vendor-products/stats` returns `{ total, published, pendingApproval, drafts, rejected, scheduled, archived, suspended, outOfStock, lowStock, totalViews, totalUnitsSold }`. `GET /vendor-products/drafts` returns `[{ id, title, product_id, step, updated_at }]`. Neither returns any "requires approval" text.

| Option | What it means | Consequences |
|---|---|---|
| A1-a | Approve the exact wording, the display condition (for example "when Drafts or Pending Approval rows exist"), and the location. | Requires the inventory contract (gate 1) to be approved first. Adds new vendor-facing copy. The test passes only if the copy matches the approved wording exactly. |
| A1-b | No notice. The assertion is changed to match. | Needs owner approval of the assertion change. Removes the test's dependence on undefined copy. Nothing is shown to vendors about review-state inventory. |
| A1-c | Show the notice always. | Simplest to test. Shows the copy to vendors with no drafts or pending items, which may be noise. Still needs the contract. |

**Recommendation (for owner to accept or reject):** A1-b, or A1-a only after the inventory contract is approved. Do not add copy until the contract exists.

---

## A2: Pagination model (scroll vs. explicit pages)

**Current implementation.**
- Explicit pager: `← Prev` and `Next →` buttons (`page.tsx` lines 259–260), with "page N of M" text. They are disabled at the ends. They render whenever the list renders.
- No window-scroll loading. `useInfiniteScroll` (`frontend/src/hooks/useInfiniteScroll.ts`) exists and is used by `ProductCatalog` (marketplace) and `InfiniteProductFeed`, but **not** by the vendor catalog.

**Endpoint and payload.** `GET /vendor-products?status=&search=&productType=&sort=&page=&limit=20` returns `{ data: { data: [...], meta: { pagination: { total, totalPages, page, limit } } } }`. The catalog requests `limit: 20`.

**Correction to the earlier spec-gap doc.** That document said the page "has no such control". That is wrong: the Prev and Next buttons exist. Corrected in `vendor-catalog-spec-gaps-2026-11-06.md`.

| Option | What it means | Consequences |
|---|---|---|
| A2-a | Explicit pagination. Keep the Prev/Next pager. | Test 1 step 3 passes, but step 4 (scroll loading) and step 5 must be removed or rewritten. Needs approval of the assertion change. Simplest and most accessible. |
| A2-b | Infinite scroll with a sentinel (the `useInfiniteScroll` pattern). Remove the Prev/Next pager. | Test 1 step 3 passes. Steps 4–5 need a sentinel and a mocked intersection observer, or a changed test. Product change: loses page numbers and the "page N of M" text. |
| A2-c | Both: a pager and infinite scroll. | Test 1 step 3 **fails** (the Next button matches `/next/i`). The assertion must be changed. Duplicate navigation. |

**Recommendation (for owner to accept or reject):** A2-a. It needs the test-1 step 3–5 assertions to be changed, which the owner must approve. Keeping the test as written with the pager would require removing the pager, which is a product change.

---

## B1: Is there an action to move an ACTIVE listing to DRAFT?

**Current implementation.** Row actions on the page (`page.tsx` lines 243–247):
- Duplicate (all rows).
- Publish (`publish_now`) on `DRAFT`, `APPROVED`, `INACTIVE`, `REJECTED`.
- Submit (`submit_review`) on `DRAFT`.
- Unpublish (`unpublish`) on `ACTIVE`, `PUBLISHED`, `FEATURED`. This moves the row to `INACTIVE`, not `DRAFT`.
- Archive (all except `ARCHIVED`).

There is no "Set draft" control anywhere in `frontend/src`. The `rowAction` union type does not include a draft action.

**Backend transition rules** (`productApproval.service.ts` `APPROVAL_TRANSITIONS`): `ACTIVE` may go to `PUBLISHED`, `FEATURED`, `ARCHIVED`, `INACTIVE`, `SUSPENDED`. **`ACTIVE → DRAFT` is not allowed.** `INACTIVE → DRAFT` is allowed. `PUBLISHED → DRAFT` is allowed.

**Two backend routes can set DRAFT:**
- Single listing: `POST /vendor-products/:id/publish` with `{ action: 'save_draft' }` (`vendorProduct.service.ts` `publishAction`). It checks the transition table, so `ACTIVE → DRAFT` returns `400 INVALID_TRANSITION`.
- Bulk: `POST /vendor-products/bulk` with `{ productIds, action: { kind: 'draft' } }`. It runs `updateMany(... data: { status: 'DRAFT' })` (`vendorProduct.service.ts` around lines 917–918) **without the transition table**. An ACTIVE listing can therefore become DRAFT through bulk, but not through the single-listing route.

**Inconsistency for the owner's attention (not part of the test):** the bulk `draft` action bypasses the state machine that the single-listing route enforces. This is a separate issue from the test. It needs its own decision.

| Option | What it means | Consequences |
|---|---|---|
| B1-a | No direct ACTIVE → DRAFT. Vendor uses Unpublish (→ INACTIVE), then "Save as draft" (the single-listing `save_draft` is then allowed). | No backend change. The test's `Set draft` on an ACTIVE row must be removed or changed (needs approval). The two-step path needs a UI control for INACTIVE → DRAFT, which does not exist today. |
| B1-b | Allow ACTIVE → DRAFT in the approval table, and show "Set draft" on ACTIVE rows. | A **state-machine change in production code**. Changes what vendors can do to live listings. Needs security and product review. Must also decide whether bulk `draft` stays unchecked. |
| B1-c | Keep the bulk `draft` action only, and add nothing to the row menu. | The test cannot pass. Requires an assertion change. Leaves the bypass in place. |

**Recommendation (for owner to accept or reject):** B1-a, and separately decide whether the bulk `draft` bypass should be routed through `canTransitionStatus`. The test's `Set draft` on ACTIVE rows conflicts with the current transition table. Changing either side needs owner approval.

---

## B2: Which endpoint and payload moves a listing to DRAFT?

**Current implementation.**
- The vendor catalog's status changes go through `vendorProductsApi.publish` → `POST /vendor-products/:id/publish`.
- The test expects `PUT /products/8` with `{ status: 'DRAFT' }`. That is the legacy product route (`backend/src/routes/product.routes.ts:24`, `requirePermission('products','update')`). It is not the `/vendor-products` engine the owner chose for test 1.
- The admin catalog (`/admin-products/:id`, `PUT`) is a separate, admin-only engine, not used by the vendor catalog.

**Endpoint and payload options.**

| Option | Endpoint and payload | Consequences |
|---|---|---|
| B2-a | `POST /vendor-products/8/publish` with `{ "action": "save_draft" }` | Consistent with the owner's engine decision. Subject to the transition table (see B1). The test must change its expected path and payload (needs approval). |
| B2-b | `PUT /products/8` with `{ "status": "DRAFT" }` | Keeps the test's path. Uses the legacy engine, which contradicts the owner's `/vendor-products` decision. Bypasses the vendor engine's quality and history handling. Not recommended. |
| B2-c | A new endpoint, for example `POST /vendor-products/:id/status`. | Needs backend design, tests and owner approval. New API surface. Not recommended without a spec. |

**Recommendation (for owner to accept or reject):** B2-a, matching B1-a.

---

## B3: Failure copy for a rejected status update

**Current implementation (corrected).** A failed row action (`rowAction`, `page.tsx` lines 63–78) shows a **toast** (`toast.error`) with the server's `error.message`, or the fallback text `Action failed`. It does not use `role="alert"`, and it does not say "not saved". The list is refreshed only on success, so a failed change does not alter the row.

The `role="alert"` on the page (line 192) is used only for a failed **catalogue load**: "Your product catalogue could not be loaded. Please retry."

The phrase "Status update was not saved" appears only in `frontend/src/app/dashboard/delivery/page.tsx`, not in the vendor catalog.

The earlier spec-gap document said the page shows `role="alert"` with the raw error. That was wrong, and it is corrected in `vendor-catalog-spec-gaps-2026-11-06.md`.

| Option | What it means | Consequences |
|---|---|---|
| B3-a | Keep the current toast. Owner accepts that the assertion (`role="alert"`, text "not saved") is changed to match. | Needs the assertion change approved. Vendors see the server message or "Action failed". |
| B3-b | Owner supplies exact copy, for example "Status update was not saved. Nothing changed. Try again.", shown as a persistent `role="alert"` in addition to the toast. | Needs the exact wording from the owner. Adds a new UI element. The test passes only if the copy contains the approved phrase. |
| B3-c | Show the server message verbatim (current) and add the word "not saved" to the fallback text only. | Partial. The rejected-update test still needs `role="alert"` unless the assertion changes. |

**Recommendation (for owner to accept or reject):** B3-b, with the owner's exact wording. The agent must not choose the wording.

---

## Summary of decisions needed

| Item | Decision needed | Depends on |
|---|---|---|
| A1 | Notice wording and condition, or no notice (and assertion change) | Inventory contract (gate 1) |
| A2 | Pagination model, and the matching change to test 1 steps 3–5 | None |
| B1 | Whether a vendor can move ACTIVE → DRAFT; whether bulk `draft` is routed through the state machine | Product and security review of the state machine |
| B2 | Endpoint and payload (recommended: `POST /vendor-products/:id/publish` `save_draft`) | B1 |
| B3 | Exact failure copy and element | Owner wording |

Until these are answered, test 1 and test 2 stay failing. This pack does not change the tests.
