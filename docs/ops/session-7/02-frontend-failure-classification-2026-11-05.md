# Session 7 — Frontend failure classification (15 unit tests)

**Status:** Classification complete. **No test expectation was changed.** No application code was changed.
**Date:** 2026-11-05 · **Branch:** `arena/bc854844-wmpc` · **Code under test:** HEAD `c5444309` (frontend source identical to `e035fadc` except the single file recorded in §1).
**Release status:** NOT_PRODUCTION_CERTIFIED (unchanged). Passing or failing unit tests do not establish production readiness.

---

## 1. Summary

| Measure | Branch HEAD `c5444309` | `origin/main` `0ce18adc` (complete export) |
|---|---|---|
| Test files | 175 (7 failed, 168 passed) | 175 (7 failed, 168 passed) |
| Tests | 1583 (15 failed, 1568 passed) | 1583 (15 failed, 1568 passed) |
| Failing tests | 15 | 15 |
| Failing-test names | — | **identical set** (verified by `diff`) |

- **All 15 failures are pre-existing on `origin/main`.** None were introduced by this branch.
- The only frontend *source* difference between the branch and `origin/main` is `frontend/src/components/search/PlatformAssistantPanel.tsx` (commit `30f117a8`, tenant-bound assistant sessions), which is not touched by any failing test.
- **Environment issues:** none found. Every failure reproduces deterministically, with the same error text, on two independent exports.

| Class | Count | Tests |
|---|---|---|
| Stale test (expectation or mock not updated after an intentional change) | 13 | FE-01, FE-03–FE-11, FE-13–FE-15 |
| Application defect (missing copy registry entries) | 1 | FE-02 |
| Unresolved intent conflict (owner decision required) | 1 | FE-12 |
| Environment issue | 0 | — |

**Correction to Session 5.** The Session 5 statement that the frontend failures were "identical to `origin/main`" was based on a frontend-only export (`/tmp/fe_main/frontend`). That export lacked `packages/wmpc-ui`, which `vitest.config.ts` aliases, so it produced invalid extra failures. That comparison is superseded by the complete-export comparison above. (Evidence: `docs/ops/evidence/session7/frontend-unit-origin-main-0ce18adc-failures.txt`; the earlier export produced 14 failed files, including `Button.test.tsx` failing on `Failed to resolve import "@wmpc/ui"`.)

## 2. How the run was executed

```
cd frontend && npx vitest run --reporter=verbose          # branch HEAD c5444309
# origin/main export: git archive origin/main | tar -x -C /tmp/full_main_0ce
#   + symlink frontend/node_modules (same installed dependencies)
cd /tmp/full_main_0ce/frontend && npx vitest run --reporter=verbose
```

- Node v22.22.3; vitest v5.0.5 (per `frontend/package.json` lockfile resolution).
- Raw logs were not committed (size). Extracts: `docs/ops/evidence/session7/frontend-unit-HEAD-c5444309-failures.txt` and `…origin-main-0ce18adc-failures.txt`.

## 3. Per-test classification

Columns: test file → test name · exact failure (abridged) · cause · class · severity · owner · recommended action.

### FE-01 · `tests/components/FoodQuickOrder.test.tsx` · "filters sample/invalid vendors and rejects invalid dish prices or IDs"
- **Failure:** `AssertionError: expected [ <h3>…, …(1) ] to have a length of 1 but got 2`
- **Cause:** The test expects demo ("sample") vendors to be filtered out. Commit `3ca5fbf9` ("Integrate persisted demo catalog across marketplace", 2026-10-31) changed `FoodQuickOrder.tsx` to keep sample vendors and label them `· DEMO` (line 117). The test was not updated. The assertion after the first one (no "Add" buttons for invalid dishes) never ran, so the invalid-dish rule is **currently unverified**.
- **Class:** Stale test. **Severity:** Medium (demo data on the public homepage is a product decision, see below).
- **Owner:** Product owner (decision), frontend (test).
- **Action:** Owner decides whether DEMO vendors may appear on the live food rail. If yes: update the test to assert the `DEMO` label and keep the invalid-dish assertions. If no: that is an application defect (filter removed) and the component must be fixed. Do not weaken the invalid-dish assertions in either case.

### FE-02 · `tests/components/GlobalFooter.test.tsx` · "registers every visible footer label and subtitle in EN_UI_COPY for 33-language translation"
- **Failure:** `expected [ 'Food vendors (legacy link)', 'Search flights', 'Flight checkout', 'My flight bookings' ] to deeply equal []`
- **Cause:** Four footer labels from `frontend/src/lib/siteCatalog.ts` (added in `040067ed` flights, 2026-10-31, and `e0e84cdd`) are not registered in `EN_UI_COPY` (`frontend/src/lib/uiCopy/en.ts`). The guard is correct: unregistered visible text would not be translated.
- **Class:** Application defect (translation registry gap). **Severity:** Low (English display is unaffected; translation coverage is incomplete). Also note: the label "Food vendors (legacy link)" is user-visible text describing an internal state; the owner should confirm it belongs in a footer at all.
- **Owner:** Frontend/i18n.
- **Action:** Register the four strings in the English source table through the normal copy process (check for a generator before hand-editing `full.ts`), then re-run this test. Owner to confirm the "(legacy link)" wording.

### FE-03 to FE-07 · `tests/components/ProductManagement.test.tsx` · five tests in "owner product editor with the supported core fields"
1. saves only supported core fields through the existing product endpoint
2. keeps unsaved edits and never reports a failed save as successful
3. rejects an unconfirmed success response instead of manufacturing a saved record
4. shows load failure and a working retry instead of an endless skeleton
5. offers applicable supplier transitions, never approval or feature overrides
- **Failure (all five):** `TestingLibraryElementError: Unable to find role="heading" and name "Owned test product"`.
- **Cause:** The fixture uses `product_type: 'PHYSICAL'`. Commit `56b954d2` ("complete product posting & management engine", 2026-10-31) routes PHYSICAL and DIGITAL products to the new `ProductWizard` (`frontend/src/app/vendor/products/[id]/edit/page.tsx`, lines 127–142). The tests target the classic editor, whose product-name `h1` is not rendered on the wizard path. The classic-editor save contracts are therefore **not exercised on the default path**.
- **Class:** Stale test. **Severity:** Medium (the honesty guarantees — "never reports a failed save as saved" — have no active test on the default route).
- **Owner:** Frontend + product owner (is the classic editor still a supported path?).
- **Action:** Decide the contract. Either (a) re-point these tests at the wizard's save contract, or (b) keep the classic editor covered by a fixture that uses the classic route (the classic route is reachable with `?classic=1`; jsdom needs `window.history.replaceState` in the test). Do not loosen the assertions.

### FE-08 · `tests/components/ProfessionalServices.test.tsx` · "lists repair services such as AC repair and phone repair"
- **Failure:** `expected '/search?q=AC%20repairer&entityType=se…' to be '/search?q=AC%20repairer'`
- **Cause:** Commit `e0e84cdd` (2026-10-31) intentionally added `&entityType=service` to the links. `frontend/src/components/search/UnifiedSearchResults.tsx` reads `entityType` from the URL (line 69), so the new link is functional. The expectation is stale.
- **Class:** Stale test. **Severity:** Low. **Owner:** frontend.
- **Action:** Update the expected href to include `&entityType=service` (and the same for "Phone repair"). This is a verified-intent update, not a weakening.

### FE-09 to FE-11 · `tests/components/ProfessionalServicesDirectory.test.tsx` · three tests
1. filters published listings to the provider-selected category
2. shows service categories and provider posting routes
3. stops the branded loader on failure and retries the request
- **Failure (all three):** `Unable to find an element with the text: AC repair`.
- **Cause:** The component (`frontend/src/components/services/ProfessionalServicesDirectory.tsx`, lines 32–39, changed in `e0e84cdd`) now calls `GET /products` with `{ department: 'services', limit: 100 }`. The test's mock filters listings on `params.productType`, which is now `undefined`, so it returns no listings. The backend `productDepartmentFilter` / `department.service.ts` accepts `department` (verified by grep).
- **Class:** Stale test (mock contract). **Severity:** Low–Medium (the service directory's rendering is not covered while the mock is stale). **Owner:** frontend.
- **Action:** Update the mock to the department contract (filter by `params.department === 'services'`) and keep every assertion. Confirm with one backend call that `department=services` returns SERVICE/BOOKING listings before relying on it.

### FE-12 · `tests/components/ServiceCardLinks.test.tsx` · "enterprise service cards lead to the services page, not product shopping"
- **Failure:** `expected href "/services", received "/products/27"`.
- **Cause:** Two deliberate intents conflict:
  - The test requirement "services lead to the services page, not product shopping" (test last changed `e1cec62e`, 2026-10-22).
  - Commit `3ca5fbf9` (2026-10-31) changed `frontend/src/components/enterprise-home/CommunitySections.tsx` line 26 from `href="/services"` to `href={`/products/${service.id}`}`. Commerce and Christmas cards still pass the test.
- **Class:** Unresolved intent conflict. **Severity:** Medium (user-facing navigation on the enterprise home).
- **Owner:** Product owner (decision). Engineering cannot resolve this without it.
- **Action:** Owner chooses one: (a) restore `/services` for enterprise service cards (one-line application fix, separately committed), or (b) accept product detail links and update the test with that requirement recorded. No change made in Session 7.

### FE-13 to FE-15 · `tests/components/VendorCatalog.test.tsx` · three tests
1. uses the authenticated numeric vendor ID and automatically loads the next page on scroll
2. does not offer a publish override for suspended or review-state records
3. does not report a failed status update as saved
- **Failure (all three):** `Unable to find an element with the text: Published test listing` (single run: the page renders `<div />`, after `TypeError: Cannot read properties of undefined (reading 'toLocaleString')` at `frontend/src/app/vendor/products/page.tsx:111` — nine occurrences).
- **Cause:** `frontend/src/lib/vendorProducts.ts` line 40 calls `GET /vendor-products/stats` and unwraps `response.data.data`. The test's catch-all mock returns the **product list** for every URL, so `stats` becomes an array; `stats.totalViews` is `undefined` and rendering throws. The backend stats payload does include `totalViews` and `totalUnitsSold` (`backend/src/services/vendorProduct.service.ts` lines 231–232), so the production contract is satisfied.
- **Class:** Stale test (incomplete mock) **plus** a robustness weakness in the application: one malformed stats response unmounts the whole dashboard (no guard). **Severity:** Medium (test coverage); Low (production impact, since the real endpoint returns the fields).
- **Owner:** frontend.
- **Action:** Make the mock return a full `VendorStats` object for `/vendor-products/stats` and keep the listing mock for `/products`. Separately, and only with owner approval, consider defaulting missing stats in the page (its own commit, with a test that a partial payload renders).

## 4. Recommended order of correction

1. **Owner decisions first (no code):** FE-01 (DEMO visibility), FE-12 (enterprise service link), FE-03–07 (is the classic product editor still supported?).
2. **Stale test updates with verified intent (test-only commits):** FE-08, FE-09–11, FE-13–15 (mock contracts), FE-01 once the owner decides.
3. **Application fixes (separate commits, each with its test):** FE-02 (copy registry), FE-12 if the owner chooses `/services`.
4. **Re-run** `npx vitest run` and confirm the failing set shrinks only by the tests whose expectations were justified above.

## 5. What this report does not establish

- It does not show that the 1568 passing tests verify behaviour in a real browser. Playwright and `e2e/` were not run in Session 7.
- It does not fix any failure. Expectations were not changed to make tests pass.
- Frontend `typecheck`, `lint` and `build` results are in `06-test-execution-report-2026-11-05.md`.
