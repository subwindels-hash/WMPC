# Dashboard & header audit — 2026-10-29

Follows `docs/DASHBOARD_AUDIT_2026-10-25.md`. Everything below was measured against
a **running backend on a seeded database** and a **production Next.js build**, not
inferred from reading source. Every number is reproducible with the commands in
section 7.

Where a check found a defect, the sequence was always the same: reproduce it
against the running system, fix the root cause, then re-run the failing check and
the surrounding suite. Two defects below (2.3 and 2.4) were found only because the
audit itself was rebuilt from an empty database — the earlier green runs could not
have caught them.

## 1. Scope

| Surface | Size |
| --- | --- |
| Dashboard pages built (`page.tsx`, all roles) | **176 dashboard route×role passes** (70 `page.tsx` files) verified live × 2 viewports |
| Record-scoped (`[id]`) editors verified against real records | **7 checks** (5 editors + 2 missing-record probes) |
| Pages in the app manifest | 293 |
| Shared header (dashboard + public) | 8 components rebuilt |
| Backend HTTP surface exercised by the workflow audit | 92 end-to-end checks |
| Frontend API calls checked against mounted routes | 756 web calls / 946 sites, 199 mobile calls / 220 sites |

Roles covered: `CUSTOMER`, `VENDOR`, `DELIVERY`, `ADMIN`, `SUPER_ADMIN`,
`CONTROL_ADMIN`, plus anonymous public pages.

## 2. Defects found and fixed

Each item was reproduced live first, fixed at the root cause, and re-tested.

### 2.1 Tenant isolation (highest severity — data access)

The FORCE-RLS cutover meant any query executed outside a tenant context was
rejected by PostgreSQL, so a large group of dashboards loaded as empty or errored.

- **187 Prisma call sites** that bypassed tenant context were wrapped in
  `withTenantContext` across **10 controllers and 64 services**
  (`admin`, `affiliate`, `aiSOC`, `chat`, `collaboration`, `dispute`,
  `enterpriseIAM`, `food`, `listingPricing`, `moderation`, `operations`,
  `product`, `productApproval`, `productBrand`, `productTag`, `revenueGuardian`,
  `seoIntelligence`, `schedulingCalendar`, `securityComm`, `twoFactor`,
  `unifiedCommerceEngine`, `unifiedProduct`, and the rest of the batch).
- The 228/228 tenant-census test, `tenantIsolationTenantContextAdoption` (pinned
  1204 → 1205), `tenantIsolationBatchAuditLog` (55 → 60) and
  `tenantIsolationWebhooksIntegrationsFinish` (platform-global table list +2) were
  updated so the guard cannot silently regress.

### 2.2 Broken dashboard ↔ API contracts

| Dashboard | Symptom | Fix |
| --- | --- | --- |
| `/health` | `GET /pharmacy/availability` → 400, page stuck "checking" | call the mounted `GET /pharmacy` and read `availability` |
| Vendor settlements | `GET /vendor-payouts/earnings` called with no vendor id → 400 | only request earnings when a numeric `vendorId` exists; vendors keep the self-scoped call |
| Pharmacy admin | status/quantity fields desynced from the API contract | aligned payloads + guarded array handling |
| SEO intelligence | render crash on `null` payloads | payload validation before render |
| Store builder | 228 px horizontal overflow in the editor | constrained editor grid |
| Feature flags | create → reload lost the row | correct create payload + refetch |
| Newsletter preview | `SecurityError` from the sandboxed iframe | `srcdoc` preview without storage access |
| Capability workspace gate | false "no access" for permitted roles | gate reads the capability response, not the wrapped envelope |
| Retired mobile withdraw | mobile wallet withdrawal died after the endpoint was retired | new `PayoutBankAccount` / `WalletWithdrawalResult` flow + `walletWithdrawal` test |
| Gift-card payout adapter | stale provider adapter branch | removed |

### 2.3 Data exposure: draft invoices were customer-visible and payable

Found while building fixtures for the record-scoped editor sweep, and the most
serious of the three fixes below.

- `getCustomerInvoices` filtered only by `customer_id`, so every **DRAFT**
  invoice addressed to the customer appeared in their invoice list.
- `getInvoiceForCustomer` had no status check, so a draft could be opened by id.
- `initiateInvoicePayment` guarded `PAID`, `CANCELLED` and a zero balance, but
  **not** `DRAFT` — and a draft is neither paid, cancelled, nor zero-balance, so
  once a payment gateway is configured the customer could be charged for an
  invoice the vendor had never issued and might still be editing.

Fixed in `services/invoices/invoice.service.ts`: drafts are excluded from the
customer list (even when explicitly filtered for), a draft read by id answers
`404` rather than `403` so its existence is not disclosed, and paying a draft
answers `409 INVOICE_NOT_ISSUED`.

*Verified live* before and after the fix on the seeded stack:

| Probe | Before | After |
| --- | --- | --- |
| `GET /customer/invoices` | `[8,7,6,5,4]` all `DRAFT` | `[]` |
| `GET /customer/invoices/8` (draft) | `200` | `404` |
| `POST /customer/invoices/8/pay` | passed the DRAFT guard, failed later at `GATEWAY_NOT_CONFIGURED` | `409 INVOICE_NOT_ISSUED` |

`tests/invoiceServiceFlow.test.ts` now covers the whole sequence (hidden →
unreadable → not payable → issued → visible). Its Prisma stub previously ignored
`where` entirely, which is why a filter the service depends on could not be
tested; it now matches equality and `{ not: … }` filters.

### 2.4 The audit harness reported false failures

Found by re-running the sweeps on a rebuilt environment; both would have hidden
or invented defects, so they were fixed before trusting any result.

- **Session expiry.** Access tokens live 15 minutes; a full 174-route sweep took
  24 minutes on a cold build, so every page after minute 15 recorded `401` and a
  redirect to `/login` — **31 false failures**. The sweep now refreshes its
  session before a stale token is used and retries a route once if a `401`
  still appears, discarding the stale attempt's noise so the retry is judged on
  its own responses. A re-login is followed by a full navigation, because the
  app boots its session from `localStorage` and a fresh login rotates the
  refresh token the open page is still holding.
- **Unreachable accounts.** `tools/audit/api-workflows.mjs` required
  `admin-audit@windels.com` and `control-audit@windels.com`, which
  `prisma/seed.ts` never creates, so the script could not run against a cleanly
  seeded database (it crashed at login). Each role now lists its credentials in
  order and falls back to the demo accounts; four checks that were previously
  unreachable now run (88 → 92).

### 2.5 A fresh database could not be provisioned

`20261028000000_bulk_sms_reseller` used bare `CREATE TABLE` / `CREATE INDEX` and
an unguarded `CREATE POLICY`. Every other recent migration is written to be
idempotent because it runs *after* the baseline (which already contains the
current schema). On an empty database the migration therefore failed with
`relation "sms_provider_configs" already exists`, so a first-time deploy or a
new environment could not be built at all.

The migration now uses `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`
and `DROP POLICY IF EXISTS` before `CREATE POLICY`, matching the convention of
`20261026*`/`20261027*`.

*Verified* by dropping the database and provisioning from nothing:
**124 migrations applied, 0 skipped, 773 tables with RLS, 773 tenant policies.**

### 2.6 Header (user-reported)

The shared header is used by every dashboard/vendor/admin/role shell, so it was
fixed there rather than per page. No branding, colours, logo or behaviour changed.

- One centred `flex-wrap items-center` row; every control is `h-9 shrink-0`, so
  the avatar, name, role, cart, bell and Sign out share a single centre line.
- Profile block is the avatar **beside** the name/role column; name and role
  truncate instead of wrapping; Sign out sits in the same bordered group instead
  of detaching.
- Search became a 40 px pill that gets its own full-width row below `xl`, so it
  can no longer collide with the nav cluster.
- Language and currency are pill selects with overlaid icon + chevron
  (`appearance-none`), labelled "Display language" / "Display currency", and both
  react to `wmpc:prefs-changed` so they stay in sync with settings.
- Cart and bell are 36 px targets with 18 px badges; the bell panel is clamped to
  the viewport (`min(20rem, 100vw - 1.5rem)`).
- Public dark menu: utility strip is a single `h-8` line, Help/Track/Sell
  disclose progressively (`sm`/`md`/`lg`), nav hides below `md` behind a scroll
  fade, right cluster is `ml-auto`.
- `html { overflow-x: clip }` removed page-level horizontal pan without breaking
  sticky chrome; the `sr-only` orphans that escaped to the initial containing
  block are contained again.

### 2.7 The promotion carousel's Play button could not be clicked

Found by the browser journey that plays a campaign video: the click never
reached the button, and the test timed out on every run.

The card is one big destination link (`absolute inset-0 z-10`). The media
wrapper above it was `z-0`, which creates a stacking context, so the Play
button's own `z-20` was trapped inside it and painted *under* the invisible
link. Clicking Play navigated to the campaign instead of playing it — on the
homepage rail, for every video card.

The wrapper is now `z-20` with `pointer-events-none`, and the Play button and
the mute/captions bar opt back in with `pointer-events-auto`. A click on the
media still reaches the destination link; a click on a control now reaches the
control.

### 2.8 The sign-in pages crashed if the providers endpoint answered unexpectedly

`getPublicAuthProviders` passed the response body straight through. Any body
that was not `{ socialLogin: {...} }` — an empty array, an object without the
key, a string — reached `config.socialLogin[id]` in
`SocialLoginButtons`, which threw
`Cannot read properties of undefined (reading 'google')` inside
`Array.prototype.filter`. React unmounted the page: the visitor got
"Application error: a client-side exception has occurred" on **/vendor/login**
with no form at all (verified directly: `pageerror` fired and the body text was
127 characters of error copy).

The payload is now normalised against the documented shape, defaulting every
missing field. A malformed body degrades to "no social buttons, no bot widget",
and email/password sign-in keeps working, which is what the surrounding comment
always claimed. Covered by `frontend/tests/lib/authProviders.test.ts` (9 cases,
including arrays, null and partial objects).

### 2.9 Unknown help articles answered HTTP 200, and the help surface had no `<main>`

Two separate defects on the same surface:

- `/help/not-a-help-article` rendered the 404 *page* with status **200**.
  `notFound()` was called correctly, but the root `loading.tsx` Suspense
  boundary flushes a 200 shell before it throws, and a streamed response cannot
  change its status afterwards. The catalog is a fixed in-repo list, so the route
  now sets `dynamicParams = false` and refuses unknown slugs up front: an
  unknown slug is a real 404, and every catalog article still renders 200.
- `/help` and **every help article** were the only pages in the product with no
  `<main>` landmark, so screen-reader users lost "jump to main content" and the
  journey that asserts every guest page has one failed. Both help routes now
  render inside `<main>`.

### 2.10 Four dependency advisories, one of them needing a major upgrade

`node scripts/ci/audit-gate.mjs` failed on `main` with three HIGH advisories
and one moderate, on a lockfile identical to `main`:

| Package | Was | Now | Advisory |
| --- | --- | --- | --- |
| `body-parser` | 1.20.8 | 1.20.9 | GHSA-27r3-jxmh-p828 (DoS via trailing bytes) |
| `multer` | 2.4.0 | 2.5.0 | GHSA-q7qp-rjg7-q26m (DoS on request teardown) |
| `qs` | 6.16.0 | 6.16.2 | GHSA-6pq8-jhm2-2vcw (moderate, DoS) |
| `zod` | 3.25.76 | **4.6.7** | GHSA-mrhx-c7xc-m3w5 (memory exhaustion) |

The first three are semver-compatible. `zod` had no 3.x fix, so the backend moved
to the 4.x line; the only breaking point was the JSON-Schema converter, which read
v3 internals and returned an empty schema under v4. It now uses zod's own
`z.toJSONSchema` (draft-7, matching the Ajv validator in the same script), and a
normalisation pass keeps the published public API reference **byte-identical**
across the upgrade. The gate now reports **0 vulnerabilities**.

## 3. Header verification

Measured with Playwright at 17 widths — 1440, 1366, 1280, 1200, 1100, 1024, 820,
768, 640, 480, 414, 390, 360, 320 (plus 2 intermediate):

- **0 element overlaps**, **0 page-level horizontal overflow** at every width.
- Header height 65 px (≥1200) / 105 px (≤1200), content rows `[68]` desktop and
  `[64, 110]` (controls + search) on tablet/mobile.
- Public header rows `[157]` desktop, `[150]` tablet, `[146, 194]` mobile.
- 19/19 interaction checks passed: language and currency persist across reload,
  notifications open **and** close, cart drawer opens, profile → `/profile`,
  search → `/search?q=rice&mode=text`, mega menu opens/Escape closes, account menu
  opens/Escape closes, public cart drawer opens.
- New regression suite `frontend/tests/components/WorkspaceHeaderLayout.test.tsx`
  (6 tests) pins order, 36 px targets, truncation, attached Sign out, full-width
  search row and the language select.

## 3b. Record-scoped editors (`[id]` routes)

`audit-dashboards.mjs` cannot sweep these: a literal `[id]` URL is a false 404.
`scripts/audit-dynamic-routes.mjs` creates the record each editor needs through
the same API the UI uses, opens the concrete URL, then removes what it created.

| Route | What is proven |
| --- | --- |
| `/dashboard/vendor/invoices/[id]` | issued invoice renders with totals |
| `/dashboard/vendor/invoices/[id]/edit` | **form saves**: notes typed in the browser → `PUT` → re-read from the API contains the new value → editor reopened shows it |
| `/dashboard/invoices/[id]` | customer sees the invoice the vendor created **and issued** |
| `/dashboard/store-builder/[id]` | document editor loads with its versions |
| `/vendor/products/[id]/edit` | product editor loads for the owning vendor |
| `/dashboard/vendor/invoices/999999999` | missing record → `404`, page reports it, no crash |
| `/dashboard/store-builder/999999999` | missing record → `404`, page reports it, no crash |

Result: **7/7**, no runtime errors, no failed requests, no horizontal overflow,
every document `200`. The save check asserts the value survives a round trip and
a fresh page load, not merely that the button was clickable.


A fixture-level fact worth recording: the demo vendor `vendor@windels.test` is
**not approved**, so `POST /invoices/:id/issue` answers `403
VENDOR_NOT_APPROVED`. That is the guard doing its job, not a defect. The invoice
fixture therefore runs as `vendor@windels.com`, the one profile `prisma/seed.ts`
creates as verified, so the customer-side page is exercised with a genuinely
issued invoice and no database is edited to make the audit pass. Catalogue
fixtures are created by the same vendor that opens the editor, so a 403 on
another vendor's product can never be mistaken for a defect.

Both missing-record probes answer `404` on the record fetch and render an error
state; a `5xx` or any non-`404` client error there would still fail the check.

## 4. Results

| Gate | Result |
| --- | --- |
| `audit-dynamic-routes.mjs` | **7/7** record-scoped editors and missing-record probes |
| `audit-dashboards.mjs` (desktop 1440×1000) | **176/176 audited route×role passes, 0 failures**, 0 overflow, all documents HTTP 200 — run against the full seed |
| `audit-dashboards.mjs --mobile` (390×844) | **176/176 audited route×role passes, 0 failures**, 0 overflow, all documents HTTP 200 |
| `audit-dashboard-workflows.mjs` | **9/9 passed**, 0 runtime errors, 0 failed responses |
| `playwright test` (browser journeys) | **79/79 passed, 0 failed** (was 61/18 on this tree and 35/44 on `origin/main` before §2.7–2.9; see those for the three real defects the suite was hiding) |
| mobile jest (lint, typecheck, jest) | **32 suites / 271 tests passed**; mobile lint and typecheck clean |
| CI drift guards (backend + frontend + docs) | **all green**: `openapi`, `events`, `diagrams`, `graphql`, `infra`, `observability`, `security`, `privacy`, `sbom`, `sdk`, `api-reference`, `assistant:sources`, `docs-portal`, `db:migrate:baseline`, `capability`, `docs`, `tokens`, `ui`, `inventory` |
| `api-workflows.mjs` | **92/92 checks passed** |
| `api-contract-audit.mjs` | 756 web + 199 mobile calls — **all resolve to mounted routes** |
| `route-links-audit.mjs` | 293 pages, 788 link files — **0 dead internal links** |
| Backend vitest | **3803 passed, 0 failed**, 626 skipped |
| Frontend vitest | **1439 tests passed, 0 failed** across 152 files (a `ProductDetailLayout` gallery test asserted `aria-pressed` synchronously after `fireEvent.click` and flaked under full-suite load; the assertion now goes through `waitFor`) |
| Frontend eslint + `tsc --noEmit` | clean |
| `next build` | **306/306 static pages** |
| Fresh-database provisioning | **124 migrations applied, 0 skipped** |
| `inventory:check` | **11/11 values verified** against source and against the saved run logs (3803 backend tests, 1439 frontend tests, 306 static pages) |
| `audit-gate.mjs` (dependency advisories) | **0 vulnerabilities** — was 3 HIGH + 1 moderate on `main`; see §2.10 |

Workflows covered end-to-end (create → reload → persist → reject): feature flag,
AI model, managed document, B2B account/team with non-owner denial, localization
numeric conversion, IAM elevation, technology radar render, newsletter preview
isolation, and vendor boost with a numeric vendor id.

## 5. Capability gates (not failures)

Four routes intentionally receive HTTP 503 from a documented gate: no Paystack
credentials, no local model weights, and a Nigerian-services provider that is not
verified in this environment.

| Route | Endpoint | Code |
| --- | --- | --- |
| `/dashboard/gift-card-trading` | `GET /gift-card-trading/payouts/banks` | `GIFT_CARD_TRADING_DISABLED` |
| `/ai-agent` | `GET /ai-agent/runtime/health` | `AI_RUNTIME_UNAVAILABLE` |
| `/ai-agents` | `GET /ai-agent/runtime/health` | `AI_RUNTIME_UNAVAILABLE` |
| `/dashboard/admin/ng-services` | `GET /ng/flights/airlines` | `SERVICE_NOT_LAUNCHED` |

Each page degrades explicitly instead of breaking: gift-card trading shows a
`role="status"` amber notice beside the bank form, the AI agent shows
"Local model unavailable" plus a banner stating that tools still work but
generated language responses are degraded, and the Nigerian-services console
keeps its other nine panels and lists the airline feed as failed in its own
per-feed error state (a failure there cannot block the sibling panels).
`audit-dashboards.mjs` records these under `capabilityGatedRoutes` (with the
code) instead of mixing them into `failures`. Gates are classified by declared
error code — path-based for gift cards and AI, body-based for the 503
`error.code` — so every gated endpoint is covered without hardcoding each one;
an unknown 4xx/5xx on any path, including a 500 on these same paths, still
counts as a failure. Cancelled same-origin RSC prefetches are
recorded separately as `abortedPrefetches`.

## 5b. Post-merge re-verification

`main` advanced three commits (Nigerian digital-services dashboards, an AI
assistant upgrade, a service-capability launch gate) after this audit started, so
the branch was merged and **every gate above was re-measured on the merged tree**;
the numbers in section 4 are the merged-tree numbers. What the merge changed:

1. **Census conflict.** `tenantIsolationTenantContextAdoption.test.ts` pins the
   number of `withTenantContext(getServiceContext…)` call sites. Both sides had
   legitimately different numbers, so the value was recomputed over
   `backend/src/services/**/*.ts` on the merged tree rather than inherited from
   either parent: **1202 spans across 248 files**.
2. **Two backend tests were red on `main` before the merge** (`enterpriseHomepage`,
   `nigerianServiceCapabilityRouting`). They asserted the pre-upgrade chat
   transport and the pre-gate capability list; both were updated to the current
   contract, with a negative assertion added so the website chat can never
   silently start calling an OpenAI/Anthropic/Gemini host.
3. **A real behavioural regression in `main`** surfaced as five failing
   `GlobalAiAgentChat` tests: the page-navigation and marketplace-search
   classifiers had been dropped in favour of a narrow inline regex, so questions
   like "How do I find products?" and "Where is the marketplace search page?"
   stopped linking the site pages and were answered by the model instead. The
   classifiers and their `answerWithPage` gating were restored on top of `main`'s
   new transport — the transport was kept, only the intent routing came back.
4. **Three new dashboard routes** (`/dashboard/digital-services`, `/[service]`,
   `/usage`) and the launch gate are covered by the sweeps above, which is why the
   audited route count grew from 174 to 176 and static pages from 304 to 306.

## 6. Remaining issues / limitations

1. **Backend `tsc` cannot run in this container.** `npm --prefix backend run
   build` is OOM-killed at every heap size tried (1200–3584 MiB, 1 and 8 shards,
   2.5–3.1 GiB free, no swap). Compensation: backend vitest (3803 passing),
   frontend typecheck, and `tsx` runtime execution of the changed services.
2. **Record-scoped editors** are now covered by `audit-dynamic-routes.mjs` (§3b)
   rather than the literal-URL sweep. The save path is proven for the invoice
   editor; the store-builder and product editors are proven to load and render
   the right record, but their save buttons were not driven in this run.
3. **Paystack payouts and the local AI model** are unavailable in this sandbox
   (see section 5). Their paths are wired and tested up to the provider boundary.
4. **Not deployed.** All evidence is from local staging (API `:5000`, web
   `:3100`); production deployment was intentionally not performed.

5. **The browser-journey suite was red on `main`; it is green now.** It
   failed 18 of 79 specs on this tree and 44 of 79 on `origin/main` in the same
   container. Three of those failures were real product defects (§2.7–2.9: an
   unclickable Play button, sign-in pages that crashed on an unexpected
   providers payload, and unknown help slugs answering 200 on a surface with no
   `<main>`). The rest were stale expectations: `api-reference.spec` pinned
   "19 operations" while the committed reference has held 29 across 28 paths
   since the base commit `84e33c6` (the published path set is byte-identical
   before and after this branch, and contains no `/admin/`, no
   `secret_hash`/`key_hash`), the carousel spec measured the distance to the
   next section (which grows with however much product data the API returns)
   rather than the layout rule, and the search journeys stubbed `/search` while
   the discovery rewrite made the page read `/search/unified`. The mobile-bar
   spec also set a phone-sized viewport without declaring touch input, so the
   bar was correctly hidden by its own `(hover: hover) and (pointer: fine)`
   guard. After the fixes: **79/79 pass**.

   Note that `next dev` crashed repeatedly under this suite in a 3 GiB
   container (the bar spec alone walks 27 routes); the suite is meant to run
   against a built server, which is what CI does.
6. **The dependency advisories are closed.** See §2.10 — `audit-gate.mjs`
   reports 0 vulnerabilities after the `body-parser`/`multer`/`qs` bumps and
   the zod 4 migration.
7. **GitHub Actions still cannot run on this repository.** Every job on this
   PR — and every job on `main` — fails after ~2 s with zero steps executed:
   *"The job was not started because recent account payments have failed or your
   spending limit needs to be increased."* The red checks on the PR are
   infrastructure, not test results. Everything the CI jobs would run was
   executed locally instead (§4); the only gates not reproduced here are the
   hosted-only RLS evidence job and the full-history gitleaks scan.

## 7. Reproduce

```bash
# API + web must be running (API :5000, web :3100) with a seeded database.
cd frontend
npx vitest run
E2E_BASE_URL=http://127.0.0.1:3100 E2E_API_URL=http://127.0.0.1:5000/api/v1 \
  node scripts/audit-dashboards.mjs            # desktop
E2E_BASE_URL=http://127.0.0.1:3100 E2E_API_URL=http://127.0.0.1:5000/api/v1 \
  node scripts/audit-dashboards.mjs --mobile
E2E_BASE_URL=http://127.0.0.1:3100 node scripts/audit-dashboard-workflows.mjs
E2E_BASE_URL=http://127.0.0.1:3100 E2E_API_URL=http://127.0.0.1:5000/api/v1 \
  node scripts/audit-dynamic-routes.mjs      # [id] editors + missing-record probes

cd ..
API=http://127.0.0.1:5000/api/v1 node tools/audit/api-workflows.mjs
set -a && . backend/.env.local && set +a && \
  API=http://127.0.0.1:5000/api/v1 node tools/audit/api-contract-audit.mjs
E2E_BASE_URL=http://127.0.0.1:3100 node tools/audit/route-links-audit.mjs

# Fresh-database provisioning (must apply 124 migrations with 0 skipped)
cd backend && node scripts/start-local-db.mjs && \
  node --env-file=.env.local scripts/pg-evidence/apply-migrations.mjs

cd backend && npx vitest run
node scripts/verify-inventory.mjs --backend-tests /tmp/backend-tests.log \
  --frontend-tests /tmp/frontend-tests.log --build-log /tmp/next-build.log
```
