# Dashboard & header audit — 2026-10-29

Follows `docs/DASHBOARD_AUDIT_2026-10-25.md`. Everything below was measured against
a **running backend on a seeded database** and a **production Next.js build**, not
inferred from reading source. Every number is reproducible with the commands in
section 7.

## 1. Scope

| Surface | Size |
| --- | --- |
| Dashboard pages built (`page.tsx`, all roles) | **174 static dashboard routes** verified live × 2 viewports |
| Pages in the app manifest | 288 |
| Shared header (dashboard + public) | 8 components rebuilt |
| Backend HTTP surface exercised by the workflow audit | 88 end-to-end checks |
| Frontend API calls checked against mounted routes | 757 web calls / 947 sites, 199 mobile calls / 220 sites |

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

### 2.3 Header (user-reported)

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

## 4. Results

| Gate | Result |
| --- | --- |
| `audit-dashboards.mjs` (desktop 1440×1000) | **174/174 routes, 0 failures**, 0 overflow, all documents HTTP 200 |
| `audit-dashboards.mjs --mobile` (390×844) | **174/174 routes, 0 failures**, 0 overflow, all documents HTTP 200 |
| `audit-dashboard-workflows.mjs` | **9/9 passed**, 0 runtime errors, 0 failed responses |
| `api-workflows.mjs` | **88/88 checks passed** |
| `api-contract-audit.mjs` | 757 web + 199 mobile calls — **all resolve to mounted routes** |
| `route-links-audit.mjs` | 290 pages, 784 link files — **0 dead internal links** |
| Backend vitest | **289 files / 3744 passed, 0 failed**, 584 skipped |
| Frontend vitest | **150 files / 1428 tests passed** |
| Frontend eslint + `tsc --noEmit` | clean |
| `next build` | **304/304 static pages** |
| `inventory:check` | **11/11 values verified** |

Workflows covered end-to-end (create → reload → persist → reject): feature flag,
AI model, managed document, B2B account/team with non-owner denial, localization
numeric conversion, IAM elevation, technology radar render, newsletter preview
isolation, and vendor boost with a numeric vendor id.

## 5. Capability gates (not failures)

Three routes intentionally receive HTTP 503 from a documented gate because the
environment has no Paystack credentials and no local model weights:

| Route | Endpoint | Code |
| --- | --- | --- |
| `/dashboard/gift-card-trading` | `GET /gift-card-trading/payouts/banks` | `GIFT_CARD_TRADING_DISABLED` |
| `/ai-agent` | `GET /ai-agent/runtime/health` | `AI_RUNTIME_UNAVAILABLE` |
| `/ai-agents` | `GET /ai-agent/runtime/health` | `AI_RUNTIME_UNAVAILABLE` |

Both pages degrade explicitly instead of breaking: gift-card trading shows a
`role="status"` amber notice beside the bank form, and the AI agent shows
"Local model unavailable" plus a banner stating that tools still work but
generated language responses are degraded. `audit-dashboards.mjs` now records
these under `capabilityGatedRoutes` (with the code) instead of mixing them into
`failures`; an unknown 4xx/5xx on any path — including a 500 on these same
paths — still counts as a failure. Cancelled same-origin RSC prefetches are
recorded separately as `abortedPrefetches`.

## 6. Remaining issues / limitations

1. **Backend `tsc` cannot run in this container.** `npm --prefix backend run
   build` is OOM-killed at every heap size tried (1200–3584 MiB, 1 and 8 shards,
   2.5–3.1 GiB free, no swap). Compensation: backend vitest (3744 passing),
   frontend typecheck, and `tsx` runtime execution of the changed services.
2. **Five dynamic editors** (`/dashboard/invoices/[id]`, `/dashboard/store-builder/[id]`,
   `/dashboard/vendor/invoices/[id]`, `/dashboard/vendor/invoices/[id]/edit`,
   `/vendor/products/[id]/edit`) cannot be swept by literal URL; they are covered
   by the workflow suite and were exercised through their create→edit flows.
3. **Paystack payouts and the local AI model** are unavailable in this sandbox
   (see section 5). Their paths are wired and tested up to the provider boundary.
4. **Not deployed.** All evidence is from local staging (API `:5000`, web
   `:3100`); production deployment was intentionally not performed.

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

cd ..
API=http://127.0.0.1:5000/api/v1 node tools/audit/api-workflows.mjs
set -a && . backend/.env.local && set +a && \
  API=http://127.0.0.1:5000/api/v1 node tools/audit/api-contract-audit.mjs
E2E_BASE_URL=http://127.0.0.1:3100 node tools/audit/route-links-audit.mjs

cd backend && npx vitest run
node scripts/verify-inventory.mjs --backend-tests --frontend-tests
```
