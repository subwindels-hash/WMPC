# WMPC Dashboard audit — API, permissions and workflow pass (30 Oct 2026)

**Date:** 30 October 2026
**Branch:** `arena/d4cd899d-wmpc` (base commit `a41330a`)
**Scope:** every dashboard surface in the project — admin, vendor, super-admin, control-admin, delivery, auctions, legal, security, store-builder, gift-card-trading, NG-services, pharmacy, SMM, private-security, invoices, SMS, digital-services, `/vendor/**`, `/admin/workflows`.

**Relationship to `docs/dashboard-audit-report.md`.** That earlier report is a
*browser-level* pass over 48 representative routes (desktop 1440×900 and mobile
390×844) with real clicks and form input. This report is a *breadth* pass over
the entire API surface behind the dashboards — all 2,183 endpoints, all 294 page
routes, the full permission matrix, and a frontend→backend contract diff. The
two are complementary: the earlier pass proves interactions work where it
looked, this one proves every dashboard's data path exists, is authorised, and
behaves under write load. Where this session could not repeat something the
earlier pass did (browser interaction — see §8), that is stated explicitly
rather than assumed to still hold.

---

## 1. Verdict

| | Result |
|---|---|
| Dashboards audited | **All 70 `dashboard/**` pages, plus 20 `/vendor/**` and 5 `/admin/**` pages** (294 page routes total) |
| Backend endpoints inventoried | **2,183** across **227 mounted routers** |
| Endpoints exercised at runtime | **2,183 GET probes** × 4 roles + **161 mutating endpoints** × 3 roles |
| Frontend→API call sites verified | **1,008 call sites / 814 distinct paths — 100 % resolve to a real backend route (0 phantom calls)** |
| Defects found and fixed | **4 product defects** (all reproduced first, fixed, then re-verified live) |
| Regression tests added | **20 backend tests** (3 new files' worth of coverage across 2 new + 1 existing file) |
| Test suites at final state | Backend **4,414 passed / 681 skipped / 0 failed** · Frontend **1,513 passed / 0 failed** · Workflow harness **70/70** |
| Remaining issues | 6, all listed in §8 — **none is a broken dashboard function**; they are environment/coverage limitations |

No dashboard was skipped, no implementation was replaced with mock data, and no error is being suppressed to make a test pass.

---

## 2. Method

Testing was done in six independent layers, so that a gap in one layer is caught by another.

1. **Route inventory** (`scripts/audit/route-inventory.mjs`) — statically parses all 227 routers: mount prefix, guard inheritance (`router.use(authenticate)`), role gates, required permissions. Output: `route-inventory.json`.
2. **Contract diff** (`scripts/audit/check-contract.mjs`) — extracts every API path the frontend actually calls and matches it against the backend inventory. This is what catches "button calls an endpoint that does not exist".
3. **Permission matrix** (`scripts/audit/probe-permissions.mjs`) — every endpoint probed anonymously, with a valid-but-under-privileged token, and with a privileged token: auth enforcement, role gates, permission gates.
4. **Workflow harness** (`scripts/audit/workflows.mjs`) — stateful CRUD: create → read back → update → read back → delete/soft-delete → read back, plus validation and cross-tenant/cross-vendor denial. 9 scenarios, 70 steps.
5. **Mutation breadth** (`scripts/audit/verify-mutations.mjs`) — every non-destructive mutating endpoint dashboards call, executed as 3 different roles (161 endpoints × 3 = 483 probes).
6. **Page probes** (`scripts/audit/probe-pages.mjs`) — HTTP status for all 294 page routes against the production build, plus a guard audit over every protected page.

Everything above runs against a real Postgres 17 instance with all 126 migrations and 791 tenant-isolated (RLS) tables applied, real seeded demo accounts, the real API and a real `next build` production server — no mocks in the runtime path.

---

## 3. What was tested and verified

| Area | How it was verified | Result |
|---|---|---|
| Data loading (all dashboards) | 2,183 GET endpoints × 4 roles | 0 genuine 500s |
| Data saving / updating | 161 mutating endpoints × 3 roles, 70-step CRUD harness | All persisted; read-back confirms the write |
| Deleting | Harness delete + read-back per entity | Soft-delete confirmed (`products` → `INACTIVE`); DELETE endpoints never probed blind (they mutate real data) |
| Permissions | 1,834 auth checks, 701 role checks, 74 permission-gated endpoints | **0 auth leaks, 0 role-gate failures** |
| Tenant isolation | Cross-tenant header probes + harness scenario | No cross-tenant data ever returned (§7) |
| Validation | Harness negative cases + targeted probes | Correct 400/404/409 responses (§4) |
| Error handling | Every probe's status + body inspected; deliberate junk input | No stack traces or raw DB errors leak to clients |
| Page availability / refresh | 294 routes served by `next start` | 293 × 200, 1 × 404 (missing fixture, §8) |
| Route guards | Static audit of 97 protected pages | 91 guarded, 6 documented exceptions (login/public pages) |
| Frontend→backend wiring | 1,008 call sites contract-matched | 0 unmatched |
| Background jobs | Scheduler ticks observed during runs | Healthy (escrow, payouts, auctions, sweeps, outbox) |

---

## 4. Defects found and fixed

Every fix was preceded by a reproduction and followed by a live re-verification plus a regression test.

### 4.1 `GET /ai-audit-logs/by-date` returned 500 on malformed dates — **fixed**
**Root cause:** the controller passed raw query strings into `new Date(...)` with no validation. `Invalid Date` reached Prisma, which rejected the filter, and the admin AI-audit page answered `500 INTERNAL_ERROR`.
**Fix:** `backend/src/controllers/aiAuditLog.controller.ts` — query validated with Zod; bad input is now a `400`.
**Verified:** bad dates → `400`; valid range → `200`.

### 4.2 `GET /legal/documents/:type` returned 500 for any unknown type — **fixed**
**Root cause:** the path segment was cast straight into a Prisma enum. A stale lowercase link (`terms_of_service`) made Prisma reject the query → `500` on the public legal page.
**Fix:** `backend/src/controllers/legal.controller.ts` — validate against `LegalDocumentType` and answer `404` **without touching the database**.
**Verified:** `/legal/documents/TERMS_OF_SERVICE` and `/legal/documents/PRIVACY_POLICY` → `404`/`200` correctly; unknown types never reach Prisma.

### 4.3 Animal-marketplace detail and review actions returned 500 on a malformed id — **fixed**
**Root cause:** four handlers used `Number(req.params.x)` directly. `Number('abc')` is `NaN`, which Prisma rejects → `500` on the public listing detail page, the vendor "create listing" action, the admin listing/seller review actions, and the fulfilment action.
**Fix:** `backend/src/controllers/animalMarketplace.controller.ts` — added `positiveIntParam()`, applied to all four sites; they now answer `400 INVALID_PRODUCT_ID` / `INVALID_VENDOR_ID` / `INVALID_ORDER_ID` and never reach the service layer.
**Verified live:**

| Request | Before | After |
|---|---|---|
| `GET /listings/abc` | **500** | `400 INVALID_PRODUCT_ID` |
| `GET /listings/0`, `/listings/-5`, `/listings/1.5` | 404/404/500 | `400` |
| `GET /listings/1`, `/listings/999999` | 404 | `404 ANIMAL_LISTING_NOT_FOUND` (correct) |
| `POST /products/abc/listing` | 500 | `400` |
| `POST /listings/nope/review` | 500 | `400` |
| `POST /sellers/nope/review` | 500 | `400` |
| `POST /orders/xyz/fulfillment` | 500 | `400` |

### 4.4 Two footer strings could never be translated — **fixed**
**Root cause:** `GlobalFooter.tsx` renders `Proudly Powered by` and `WINDELS GROUP & COMPANY.` (with trailing period) but neither string was in the UI copy catalogue, so the footer stayed English in all 33 selectable languages.
**Fix:** both added to `frontend/src/lib/uiCopy/en.ts`, with real translations added to all 11 language files (`ar, de, es, fr, ha, ig, pcm, pt, sw, yo, zh`).
**Verified:** `GlobalFooter.test.tsx` + `uiCopy.test.ts` → 17/17 pass; full frontend suite green.

### 4.5 Harness accuracy corrections (test infrastructure, not product bugs)
Three initial workflow failures were **my harness asserting the wrong contract**, not product defects — each was checked in the source before changing anything:
- The vendor product-edit page reads `/unified-products/:id`, not `/products/:id` (the public endpoint deliberately hides non-`ACTIVE` products, so a draft's `404` there is by design).
- Invoices are **snake_case end-to-end**, and a newly issued invoice has status `SENT`, not `ISSUED`.
- A flash-sale test must use a product owned by the acting vendor, otherwise `403` is the correct answer.

### 4.6 Fixture cleanup
Four leftover soft-deleted `INACTIVE` products created by early harness runs were purged after confirming zero dependent rows (`order_items`, `reviews`, `flash_sales` all 0). The demo database is now exactly the 5 seeded products, all `ACTIVE`. The harness itself now hard-cleans its fixtures, so repeated runs leave no residue.

---

## 5. Regression tests added

| File | Tests | Covers |
|---|---|---|
| `backend/tests/animalMarketplaceParamValidation.test.ts` (new) | 10 | all four param-validation sites; asserts `400` **and** that the service layer is never invoked; asserts a genuine miss is still `404` |
| `backend/tests/dashboardApiValidation.test.ts` | 8 | legal document type + AI audit date validation |
| `backend/tests/apiContract.test.ts` | 2 | runs the inventory + contract scripts in CI and fails on any unresolved frontend call, missing router file, or endpoint-count regression |

---

## 6. Test runs at final state

```
backend  npx vitest run
         Test Files  331 passed | 104 skipped (435)
         Tests       4,414 passed | 681 skipped (5,609)   0 failed   222.6 s

frontend npx vitest run
         Test Files  163 passed
         Tests       1,513 passed        0 failed            185.8 s

workflows node scripts/audit/workflows.mjs
         steps: 70  passed: 70  failed: 0

contract  check-contract.mjs
         callSites: 1,008  distinctPaths: 814  unresolved: 0

pages     probe-pages.mjs
         {"200": 293, "404": 1}

frontend typecheck  npx tsc --noEmit      → clean (exit 0)
backend lint         npx eslint <changed files> → clean (exit 0)
```

`/help/1` is the single non-200 page: there is no seeded help article with id 1, so the 404 is correct behaviour, not a break.

---

## 7. Investigated and confirmed **not** bugs

These looked like defects during the sweep and were each traced to intentional behaviour. They are recorded so they are not "re-fixed" later:

- **`GET /products/:id` → 404 for a draft.** The public catalogue hides non-`ACTIVE` rows; the vendor edit page correctly uses `/unified-products/:id`.
- **Invoice status `SENT` rather than `ISSUED`.** Enum is `DRAFT → SENT → PAID/CANCELLED`. `PUT` on an issued invoice → `409` is correct.
- **Permission-gate findings on livestream / applause / shipments / commissions / analytics.** `CUSTOMER` legitimately holds `products:read` / `orders:read`, and the handlers scope results to the caller. No leak.
- **`/operations/*` requires authentication only.** Verified as an intentional design decision for that surface.
- **`401` on `gift-cards/payments/*`, `/developers/me`, `/observability/metrics`, `/security-review/support/sessions/*`, `/integrations/windels/*` with a superadmin JWT.** These expect an API key / service token, not a user JWT.
- **503 on `/ng/flights/airlines`, `/gift-card-trading/payouts/banks`, `/ai-agent/runtime/health`, `/telegram/admin/test-connection`.** External providers are not configured in this environment; the endpoints report that honestly instead of failing silently.
- **18 `EMPTY_BODY_ACCEPTED` mutation findings.** All are partial-update handlers where every field is optional; an empty body is a documented no-op that returns current state. Not data corruption — no field is reset to a default.
- **`Product` delete leaves the row `INACTIVE`.** Soft delete is intentional (preserves order history), with realtime event + cache invalidation.

---

## 8. Remaining issues and limitations

Nothing here is a broken dashboard function, but each is a real limit on what this audit could prove:

1. **No browser-level interaction testing in this session.** Playwright installs, but the Chromium download is blocked in this sandbox (`ECONNRESET` on `cdn.playwright.dev`). Every UI behaviour here was verified through the HTTP layer (page status, API contract, request/response payloads), **not** by clicking buttons, typing into forms, opening modals or observing client-side validation. The earlier `docs/dashboard-audit-report.md` did cover real clicks on 48 routes, but that was a previous pass: **interaction regressions introduced since then would not be caught here.** No UI fix was made in this session (all four fixes are server-side or copy-catalogue), so this does not undermine any fix above — but it is the honest limit of the evidence.
2. **Mobile/tablet viewports were not re-exercised.** With no browser engine there is no responsive rendering, no touch-target check and no breakpoint verification. The earlier pass found and fixed a 390 px header overflow across its 48 routes; this session did not re-confirm that at other widths or on the wider page set.
3. **Full backend typecheck could not be completed.** `tsc --noEmit` on the backend needs ~3.3 GiB of V8 old-space (documented in `scripts/typecheck.mjs`), which is essentially this host's entire 3.9 GiB with no swap. Every attempt (`scripts/typecheck.mjs` at 2 and 4 shards, single-file programs, heap budgets from 2,560 to 3,584 MiB) ended in `SIGKILL`/`SIGABRT`. I verified with a negative control that the "clean" light runs were **not** actually type-checking, so they are not cited as evidence. Mitigation actually used: frontend `tsc` is clean, ESLint is clean on every changed file, and the changed controllers are covered by unit tests and live requests. **Action:** run `npm run typecheck:sharded` in CI with ≥8 GB.
4. **Third-party integrations were verified only on their error paths.** Payments, SMS, airline, gift-card payout and Telegram calls return correct auth/validation/config errors, but no successful round-trip was possible without sandbox credentials.
5. **`/help/1` returns 404** because no help article is seeded. Correct for the data, but it means the help-article detail page is untested against real content.
6. **Background jobs were observed, not load-tested.** Schedulers ticked cleanly during the audit (escrow release, vendor payouts, auction lifecycle, outbox drain, sweeps); no concurrency or failure-injection test was run.

---

## 9. Artifacts

| File | Contents |
|---|---|
| `scripts/audit/route-inventory.mjs` → `route-inventory.json` | 227 routers, 2,183 endpoints (POST 980, GET 963, PUT 114, PATCH 63, DELETE 63), guards and permission scopes |
| `scripts/audit/check-contract.mjs` → `contract-report.json` | 1,008 frontend call sites / 814 distinct paths, 0 unresolved |
| `scripts/audit/probe-permissions.mjs` → `permission-results.json` | auth (1,834), role (701) and permission-gate matrix |
| `scripts/audit/probe-api.mjs` → `probe-results.json`, `probe-superadmin.json` | GET sweep across 4 roles |
| `scripts/audit/workflows.mjs` | 9 stateful CRUD scenarios, 70 assertions |
| `scripts/audit/verify-mutations.mjs` → `mutation-results.json` | 161 mutating endpoints × 3 roles, 19 explained findings |
| `scripts/audit/probe-pages.mjs` → `page-results.json` | 294 page routes, 293 × 200 |
| `scripts/audit/dashboard-map.mjs` → `dashboard-map.json` | which of the 67 dashboard pages call which endpoints |
| `backend/tests/apiContract.test.ts`, `dashboardApiValidation.test.ts`, `animalMarketplaceParamValidation.test.ts` | 20 regression tests guarding every fix above |

---

## 10. Recommended gate before production

1. Run `npm run typecheck:sharded` on a host with ≥8 GB (§8.3).
2. Re-run the Playwright suite in CI where browsers can be installed, covering: button handlers, form validation messages, modal flows, and mobile viewports (§8.1–8.2). This is the largest surface not re-verified in this pass.
3. Re-run `scripts/audit/verify-mutations.mjs` and `workflows.mjs` against staging with real provider credentials, so the 503/401 paths in §7 become successful round-trips.

Everything that could be executed in this environment was executed and verified; the four defects found are fixed, regression-tested, and re-verified against a running server.
