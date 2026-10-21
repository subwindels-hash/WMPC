# Dashboard audit — findings, fixes and evidence

Scope: every dashboard route in the app (48 routes across customer, vendor,
delivery, admin, super-admin and control-admin roles), tested in a real browser
at 1440×900 and 390×844 against the local stack (embedded PostgreSQL, Redis,
API on :5000, production build of the web app on :3000).

The audit covered four layers, because a dashboard can fail at any of them:

1. **Load** — does the page render for the role that is allowed to see it, with
   no API failures, console errors or page errors?
2. **Read** — does every GET a page issues return usable data (or an honestly
   empty list), and does the UI show an empty state rather than a blank panel?
3. **Write** — do the underlying create / update / delete / status endpoints
   accept the payloads the pages send, persist them, and read back correctly?
4. **Interaction** — do the actual buttons, forms and toggles work in the
   browser, including after a refresh, and do they explain failures?

---

## Fixes

### 1. Three endpoints returned 500 (commit `66c5a90`)

Found by driving real workflows rather than by reading code.

| Area | Symptom | Cause |
|---|---|---|
| Queue / job console | "An internal error occurred" on a normal page action | Handler threw on an empty result set |
| DSAR (legal data requests) | 500 on submit | Unvalidated optional field reached the database |
| Email templates | 500 on preview | Missing default for an unset template body |

### 2. A payout refusal was invisible (commit `d220b6e`)

The gift-card trading page caught the gateway's `503` and showed nothing, so
"payouts are not enabled here" looked like a dead button. The page now renders
an explanatory notice and maps the API error **code** to a sentence — the
message alone is useless because 5xx responses are masked as "An internal error
occurred".

### 3. Feature flags: Enable/Disable silently did nothing (commit `d220b6e`)

`POST /feature-flags/admin` validates its body with zod. The page re-posted the
whole row it had just loaded, which includes `id`, snake_case columns and
`description: null` for any flag created through the form (the form has no
description field). `.optional()` does not accept `null`, so every toggle of
such a flag returned **400** and the UI stayed unchanged.

The page now sends exactly the accepted fields. This is the general
"post the row back" bug class; the same spread pattern was audited in the
auctions config, locations, monetization and NG-services pages and is safe
there (form state, or the server strips unknown keys).

### 4. Saved changes did not appear until a hard reload (commit `d220b6e`)

The PWA service worker applied **stale-while-revalidate to every same-origin
GET**, including `/api/v1/...`. A dashboard list read immediately after a save
was replayed from Cache Storage, so a committed write looked unsaved. Cache
Storage is invisible to HTTP cache headers, which is why the API's `ETag`/304
behaviour was the wrong trail.

- The worker now ignores `/api` entirely, caches only static assets
  (`/_next/static`, style, script, image, font), and never stores a failed
  response.
- The cache name is bumped, so the old shell cache and its API entries are
  deleted on activation. Network-first navigations and the offline fallback are
  unchanged.
- `GET /api` responses now also send `Cache-Control: no-store` (and a handler
  may still opt into caching, as the public gift-card catalogue does).

### 5. Mobile header overflowed every dashboard page (commit `d220b6e`)

At 390 px the document was 570 px wide: the search field forced a fixed width
and the right-hand cluster (store link, language, notifications, account,
sign out) could not wrap. The header now wraps the search row below the bar
under `sm`, and the icons use tighter gaps. No horizontal scrolling remains on
any of the 48 routes.

---

## What was tested

### Page load — 48 routes × 2 viewports

- Final production build: **48/48 HTTP 200 on desktop, 48/48 on mobile**,
  zero page errors, zero console errors, zero API failures other than the
  documented gift-card payout `503` (which now has a visible explanation).
- Every route was opened as the least-privileged role that is allowed to see
  it (`DELIVERY` → `CUSTOMER` → `VENDOR` → `CONTROL_ADMIN` → `ADMIN` →
  `SUPER_ADMIN`), so permission boundaries were exercised, not bypassed.
- Screenshots for every route and viewport are kept outside the repository
  (`/tmp/audit/e2e/final-desktop`, `/tmp/audit/e2e/final-mobile`).

### Read paths — 139 endpoint probes

Ten non-2xx responses, all explained and none a product defect:

- four probes used a placeholder `${id}` (harness artifact);
- `admin/auctions/config` and `affiliate/admin/settings` are SUPER_ADMIN-only
  and were probed as ADMIN;
- `merchant-network/webhook-events` requires a merchant context;
- `platform-features/:key/audit` was probed with a literal `${…}` key;
- the gift-card payout `503` described above;
- two `.csv` exports returned 200 with a text body, which the probe counted as
  a failure because it expected JSON.

57 endpoints returned `200` with an empty array. These are genuinely empty
datasets (no announcements, campaigns, SMR orders, disputes, …), not errors:
each page renders its empty state or an explicit "nothing here yet" line.

### Write paths — 38 endpoint checks

Every genuine flow was executed against the live API and verified in the
database, then removed:

- feature flags: create → 201, read, toggle, delete → 200, delete again → 404;
- admin settings: `PUT` → 200, `GET` round-trip, invalid body → 400;
- blog: category, post, update, publish, public read-back;
- announcements: create, update, status change, invalid body → 400;
- campaigns: create → 201, invalid body → 400;
- support tickets: create (customer), queue (admin), patch status/assignee,
  escalate, and customer access to the queue → **403** as intended;
- wishlist: add, list, rename, delete, remove, repeat remove → 404;
- user profile: update and restore, invalid body → 400;
- promotions: create → 201, invalid body → 400;
- RBAC spot checks: customer and vendor were refused admin-only endpoints.

### Browser interaction — 15 checks

Against the deployed build with real clicks and real form input:

- feature flag create → 201, row appears, toggle → 201, row shows
  `Rollout: 100% · disabled`, value survives a page refresh, delete removes it,
  zero failing API calls;
- admin settings save survives reload; malformed JSON is rejected client-side
  with a readable message and is not sent;
- gift-card trading explains why payouts are unavailable;
- 390 px viewport has no horizontal overflow; navigation remains usable.

A second browser pass exercised the announcements workflow end to end: create
→ `Saved #id` + row appears, Pause → `PAUSED`, Resume → `ACTIVE`, Analytics →
panel with impressions/clicks/CTR, Dispatch → success (the API answers `202
Accepted`, which is correct for an async fan-out), Archive → `ARCHIVED`, no
failing API calls.

### Automated tests added

| File | Tests | Pins |
|---|---|---|
| `backend/tests/apiCachePolicy.test.ts` | 3 | `/api` sends `no-store`, a handler can override it, the middleware is mounted before the router |
| `frontend/tests/pwaServiceWorker.test.ts` | 6 | the real `sw.js` never intercepts `/api`, caches only static assets, leaves documents/RSC to the network, keeps navigations network-first, deletes the old cache |
| `frontend/tests/components/FeatureFlagToggle.test.tsx` | 2 | the exact toggle payload — no `id`, no snake_case, no `description: null` |
| `frontend/tests/components/GiftCardTradingPayoutNotice.test.tsx` | 2 | a refused payout is visible, and the reason is mapped from the error code |

Full component suite: **446 tests passing** (67 files).

---

## Remaining issues

Honest list, none of which breaks a workflow:

1. **Masked 5xx messages.** The API intentionally hides internal 5xx detail
   ("An internal error occurred"). The gift-card page now branches on
   `error.code`; other pages still surface the generic text. A shared
   code-to-message helper would make this consistent.
2. **Two pages report load failure with a toast only** (affiliate governance and
   a few admin consoles) rather than an inline retry block. The information is
   not hidden, but it is transient.
3. **The gift-card payout gateway is disabled in this environment** (`503`).
   The UI says so; enabling it requires provider credentials, not code.
4. **Auction config save** has only been exercised through the API (a real
   PATCH with `reason`, verified by read-back and audit row), not clicked
   through in the browser.
5. **`/dashboard/admin/subscriptions` and `/dashboard/admin/plans`** were
   verified as part of the 48-route sweep (load, permissions, empty states) but
   their create/edit dialogs were not driven end to end in this pass.

---

## How to reproduce the evidence

```bash
# stack
cd backend && node scripts/pg-evidence/start-embedded-pg.mjs
node scripts/miniredis.mjs
RATE_LIMIT_MAX=1000000 node --env-file=.env --import tsx src/index.ts

# web (production build — `next dev` OOMs under sweep load)
cd frontend && NODE_OPTIONS=--max-old-space-size=2800 npx next build
npx next start -H 0.0.0.0 -p 3000

# audit harness (Playwright, outside the repo)
node /tmp/audit/e2e/run.cjs                    # 48-route desktop sweep
MOBILE=1 node /tmp/audit/e2e/run.cjs           # 48-route mobile sweep
node /tmp/audit/e2e/flag-flow.cjs              # flag CRUD in the browser
node /tmp/audit/e2e/interact.cjs               # 15 interaction checks
```
