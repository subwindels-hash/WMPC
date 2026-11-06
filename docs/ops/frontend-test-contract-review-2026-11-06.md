# Frontend test-contract changes: review (2026-11-06)

Status: **for owner decision. Nothing here is approved or reverted.** The changes below are
still on the branch, as the owner asked (they are not silently retained or reversed).
Evidence: HEAD `d7cb0364`. Original assertions taken from `ed2d833`.

Method: each changed test was run against its original assertions on the current code. A
diagnostic copy (`/tmp/fe-orig`, not in the repo) with only the four test files restored to
`ed2d833` gave **10 failed, 13 passed** (`/tmp/fe_orig_assert.log`).

| Test file | Changed by | Owner decision recorded? | Original tests failing on current code |
|---|---|---|---|
| FoodQuickOrder | `38bdc5d` | **Yes** (demo kitchens visible, labelled DEMO) | 1 |
| ProductManagement | `35a0d307` | **No** | 5 |
| ProfessionalServices | `35a0d307` | **No** | 1 |
| ProfessionalServicesDirectory | `35a0d307` | **No** | 3 |

The `35a0d307` commit message says "Not changed (owner decisions): FoodQuickOrder allowSamples,
enterprise ServicesSection link, VendorCatalog API contract." None of the three files below
appears in that list. They were updated by the implementing agent, and the owner has not
approved them.

---

## 1. ProductManagement (5 tests)

**Change (3 lines added, no assertion changed):** `beforeEach` now runs
`window.history.replaceState({}, '', '/vendor/products/9/edit?classic=1')`, and two comment lines
were added. The commit says "assertions unchanged". The diff confirms this.

**Original expectation:** the edit page opens the classic product editor for a product.

**Current implementation (base code, not changed on this branch):** `frontend/src/app/vendor/products/[id]/edit/page.tsx` lines 127–142. For `PHYSICAL` and `DIGITAL` products the page renders `ProductWizard`. The classic editor is shown only for other product types, or when the URL has `?classic=1`. The code comment cites `docs/product-management-engine-report.md`.

**Tests affected (original assertion fails on current code):**
- `saves only supported core fields through the existing product endpoint`
- `keeps unsaved edits and never reports a failed save as successful`
- `rejects an unconfirmed success response instead of manufacturing a saved record`
- `shows load failure and a working retry instead of an endless skeleton`
- `offers applicable supplier transitions, never approval or feature overrides`

**Consequences.**

| Choice | Effect |
|---|---|
| **Accept** the `?classic=1` change | The five tests pass and test the classic editor's save, failure and retry behaviour. **Coverage gap:** no test in the repository covers `ProductWizard`, which is the default editor for physical and digital products. Searching `frontend/tests` for `ProductWizard` finds only a comment in this file. |
| **Revert** the change | The five tests fail on current code. To make them pass without the URL, the product would have to switch the default back to the classic editor. That is a product change that contradicts the documented wizard default. Not recommended without a product decision. |
| **Add** wizard coverage (new tests) | Recommended alongside accepting. It adds coverage rather than changing existing assertions. Needs approval as new scope. |

**Recommendation (for owner to accept or reject):** accept the `?classic=1` change, and approve a
separate task to add `ProductWizard` coverage.

---

## 2. ProfessionalServices (1 test)

**Change:** the two expected hrefs changed from `/search?q=AC%20repairer` (and `phone%20repairer`) to
`/search?q=AC%20repairer&entityType=service` (and the same for phone). Comment lines were added.

**Original expectation:** the link has only a query.

**Current implementation (base code):** `frontend/src/components/marketplace-home/ProfessionalServices.tsx` line 68 builds `/search?q=…&entityType=service`. The unified search supports `entityType` (the test comment cites `UnifiedSearchResults ENTITY_TYPES`).

**Consequences.**

| Choice | Effect |
|---|---|
| **Accept** | Test passes. Search from service links is scoped to services, as the component intends. |
| **Revert** | Test fails. To pass, the component must drop `entityType=service`. That makes service-link searches return all entity types, which changes search behaviour. Not recommended. |

**Recommendation (for owner to accept or reject):** accept.

---

## 3. ProfessionalServicesDirectory (3 tests)

**Change (25 lines):**
- A new `respond(path)` helper answers each endpoint separately: `/products` returns listings, `/search/unified` returns `{ vendors: [] }`, `/products/categories` returns `[]`. Any other path rejects.
- The old mock filtered `listings` by `params.productType`. The new mock ignores parameters.
- The retry test changed. **Original:** every API call fails for the first two calls, and the test expects `calls` to be 4. **New:** only the first `/products` call fails, `listingCalls` is counted for `/products` only, and the test expects 2.

**Original expectation (both mock and retry count).** The mock filtered by `productType`, and the retry expected 4 calls from a two-call-per-attempt design.

**Current implementation (base code, unchanged on this branch):** `frontend/src/components/services/ProfessionalServicesDirectory.tsx` lines 31–40. Each load attempt makes **three** requests: `GET /products` with `{ department: 'services', limit: 100 }`, `GET /search/unified` (`entityType: 'vendor', vendorType: 'SERVICE'`, caught and degraded to `[]`), and `GET /products/categories` (`department: 'services'`, caught and degraded to `[]`). The page no longer sends `productType`, because the department-separation decision of 2026-10-31 selects services at the API level.

**Tests affected:** `shows service categories and provider posting routes`, `filters published listings to the provider-selected category`, `stops the branded loader on failure and retries the request`.

**Why the original fails.** The original mock filters by `params.productType`. The current request has no `productType`, so the list is empty and the assertions for "AC repair" fail. This is an outdated mock, not a component defect.

**Retry test: is the change a weakening?** Yes, partly. The new test injects one failure instead of two, and it no longer rejects the other two requests. Two things are now not asserted by this test:
- that the page still renders when `/search/unified` or `/products/categories` fails (in the original, those calls failed too, but the test did not assert on that);
- the count of 4.
The behaviour the test is named after (loader stops on failure, then a retry succeeds) is still asserted. No other test in the file covers graceful degradation of the two secondary requests.

**Consequences.**

| Choice | Effect |
|---|---|
| **Accept** the new mock and retry | Three tests pass. Retry behaviour is still tested. Degradation of the two secondary requests is not tested. |
| **Revert** to the original | The three tests fail on current code. Passing them would require the component to request `productType` again, which reverses the 2026-10-31 department-separation decision. Not recommended. |
| **Accept, plus add** a test that the page renders when `/search/unified` and `/products/categories` reject | Closes the gap. Needs approval as new scope. |

**Recommendation (for owner to accept or reject):** accept the mock change. Accept the retry change
only with the owner's explicit approval, because it reduces the injected-failure scenario. Approve the
added degradation test as a separate change.

---

## 4. FoodQuickOrder (1 test, already owner-decided)

**Change (`38bdc5d`):** the assertion expects 2 "Abuja Grill House" headings (was 1), and adds
`getAllByRole('heading', { name: /DEMO/ })` with length 1. The comment says "Owner decision: demo
kitchens stay visible on the homepage rail, labelled DEMO." The quick-add assertion (`queryByRole('button', { name: /^Add / })` not in the document) is unchanged.

**Owner decision recorded in commit `38bdc5d`:** "Homepage food rail keeps demo kitchens visible with
DEMO label (owner decision); test asserts the label and still rejects invalid dishes."

**Current implementation:** matches the decision. Demo kitchens render with the DEMO label.

**Observation for the owner (not changed):** the test name is still `filters sample/invalid vendors and
rejects invalid dish prices or IDs`. The test now asserts that the sample vendor is **shown**, so the
name is misleading. A rename is cosmetic and was not made, because renaming a test is a change the owner
should approve.

**Recommendation:** record as decided. Optionally approve a rename to something like `shows labelled demo kitchens and rejects invalid dish prices or IDs`.

---

## Owner sign-off record (blank until the owner completes it)

| Test file | Decision: Accept / Revert / Accept with added tests | Owner name | Date |
|---|---|---|---|
| ProductManagement | | | |
| ProfessionalServices | | | |
| ProfessionalServicesDirectory (mock) | | | |
| ProfessionalServicesDirectory (retry count) | | | |
| FoodQuickOrder | Already decided in `38bdc5d` (record only) | | |
