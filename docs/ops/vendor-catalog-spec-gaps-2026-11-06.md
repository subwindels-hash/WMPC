# VendorCatalog: spec gaps for owner review (2026-11-06)

Status: **open, owner decision required.** Both failing assertions were left as written.
No assertion, test, or product behaviour was changed to make them pass. Nothing here
invents a spec. Each item lists what the test asserts, what the page does today, and
the question the owner must answer.

- Test file: `frontend/tests/components/VendorCatalog.test.tsx`
- Page under test: `frontend/src/app/vendor/products/page.tsx`
- Client: `frontend/src/lib/vendorProducts.ts`
- Last test-owner commit: `38bdc5d` ("Apply owner decisions for food rail, enterprise services and vendor catalog tests")
- Full frontend run on HEAD `f6d6c4d3` (last full run): 1581 passed, 2 failed (the two tests below); the only failing file is `VendorCatalog.test.tsx`.
- **Corrected 2026-11-06 (see `vendor-catalog-decision-pack-2026-11-06.md`):** two statements in the first version were wrong and are fixed below (A2 pager, B3 failure display).

## Failing test 1: "uses the vendor product engine (/vendor-products) and loads the next page on scroll"

Failure: `TestingLibraryElementError: Unable to find an element with the text: /Draft and review-state inventory requires an approved/`

| Assertion in test | Current page behaviour | Gap |
|---|---|---|
| `GET /vendor-products` called with `limit: 20, page: 1` | Satisfied (list client calls `/vendor-products`). | None. |
| Text matching `/Draft and review-state inventory requires an approved/` is shown | No such copy exists in `frontend/src` or in the design docs. `docs/design/b2b-redesign-report.md` (around line 299) lists "Approve an owner inventory contract if full drafts/review-state inventory is required" as an open gate. | **Spec gap A1:** the exact wording, the condition under which it appears (for example when Drafts or Pending Review rows exist, or always), and its location on the page are not defined. The owner has not approved the inventory contract that this copy would describe. |
| No button named `load more`, `next` or `previous` | **Corrected:** the page renders `← Prev` and `Next →` buttons (`page.tsx` lines 259–260) whenever the list renders. This assertion would fail even after the A1 text is fixed. | Covered by A2. |
| `fireEvent.scroll(window)` triggers a fetch of `page: 2` and renders "Second page vendor listing" | `page.tsx` does not import `useInfiniteScroll` (`frontend/src/hooks/useInfiniteScroll.ts` exists but is unused here). Pagination is not tied to window scroll. | **Spec gap A2:** does the catalog use infinite scroll (window or sentinel-based) or explicit page controls? The test asserts both "no next/previous button" and "auto-load on scroll". The owner must choose one. |
| Page 2 is requested with `page: 2` and the first page row stays visible | Pagination is driven by `pagination` state from `/vendor-products`. Behaviour after scroll is not wired. | Follows from A2. |

Because A1 needs owner approval of a new inventory contract, this test cannot be made to pass
without inventing copy and a contract. That would violate the owner instruction.

## Failing test 2: "does not report a failed status update as saved"

Failure: `TestingLibraryElementError: Unable to find an accessible element with the role "button" and name "Set draft"`

| Assertion in test | Current page behaviour | Gap |
|---|---|---|
| A button named exactly `Set draft` exists on an ACTIVE row ("Published test listing") | No button with this label exists in `frontend/src`. The row action on ACTIVE/PUBLISHED/FEATURED rows is labelled **Unpublish** (`page.tsx` around line 246, `rowAction(row, 'unpublish')`). | **Spec gap B1:** is there a "set to draft" action at all? If yes, its label (`Set draft`, `Unpublish`, or other) and which rows show it are not defined. The existing suite already asserts (test 2, "does not offer a publish override for suspended or review-state records") that `Set draft` is absent on SUSPENDED rows, so the owner must also state the allowed states. |
| Clicking it calls `PUT /products/8` with `{ status: 'DRAFT' }` | The page's status-changing calls go through `vendorProducts.ts` actions, for example `POST /vendor-products/:id/publish` and `api.put('/admin-products/:id')` (`vendorProducts.ts` around line 147). No `PUT /products/:id` status write exists in the vendor catalog. | **Spec gap B2:** which endpoint and payload a vendor uses to move a listing to DRAFT is not defined. The test's `PUT /products/8` path does not match the engine the owner chose in test 1 (`/vendor-products`). |
| An alert `role="alert"` whose text contains `not saved` is shown after a rejected update | **Corrected:** a rejected status update shows a **toast** (`toast.error`) with the server's message or `Action failed` (`page.tsx` lines 63–78). `role="alert"` (line 192) is used only for a failed catalogue load. No "not saved" copy exists in the vendor catalog. | **Spec gap B3:** the exact failure copy and element for a rejected status update are not defined. |
| `mocks.put` rejected with `Error('denied')` leads to a visible failure, not a success state | Not reached: the button is missing. | Follows from B1 to B3. |

## Questions for the owner

1. **A1:** Approve the wording and display condition for the "Draft and review-state inventory" notice, or confirm the notice should not exist. This also depends on the inventory contract listed as gate 1 in `docs/design/b2b-redesign-report.md`.
2. **A2:** Infinite scroll or explicit pagination for the vendor catalog?
3. **B1:** Is there a vendor action to move an ACTIVE listing to DRAFT? If so, its label and allowed states.
4. **B2:** Which endpoint and payload performs that change (the `/vendor-products` engine, or `PUT /products/:id` as the test expects)?
5. **B3:** The exact failure message when a status change is rejected.

Until these are answered, both assertions stay failing. No test or product change is proposed here.

## What is not affected

- Test 2 of the same file ("does not offer a publish override for suspended or review-state records") passes.
- No API contract was changed. The `/vendor-products` engine decision (owner decision for test 1) is respected.
- Production status: NOT_PRODUCTION_CERTIFIED (unchanged).
