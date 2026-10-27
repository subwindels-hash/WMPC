# Product card Like / Unlike counts

## Behaviour and source of truth

Product cards and the product detail page share compact, horizontal 👍 / 👎
controls. Each signed-in user has one of three states per product:

| Current | Click | Result |
| --- | --- | --- |
| Neither | Like | Like |
| Like | Like | Neither |
| Neither | Unlike | Unlike |
| Unlike | Unlike | Neither |
| Like | Unlike | Unlike |
| Unlike | Like | Like |

The existing `product_likes` / Prisma `ProductLike` association is the **only**
authority. Its existing unique `(user_id, product_id)` constraint is retained;
`reaction` is now `ProductReaction` (`LIKE` or `UNLIKE`), defaulting to `LIKE` for
historical rows and old inserts. Neither is represented by deleting the row.
There is no separate database, reaction table, or denormalized counter.

Authenticated writes derive the user from the existing verified JWT middleware
and the tenant from that account's stored record, not from client input. A fresh
user-scoped transaction takes a PostgreSQL advisory lock on the user/product
pair before an absolute upsert or delete. Absolute setters and the unique index
make retries/concurrent requests safe even when the association does not yet
exist. Other users' rows and other products are unaffected.

Totals are calculated together in one aggregate SQL snapshot spanning the public
ACTIVE-product catalog. Only totals and the verified viewer's own selection are
returned; no other reacting users or their tenant associations are disclosed.

## REST API

All paths below are relative to the existing `/api/v1` base URL and use the
normal `{ success, data }` response envelope.

- `GET /products/reactions?ids=1,2` — one bounded batch, 1–100 positive PostgreSQL
  integer IDs. Returns summaries for the requested ACTIVE products that exist.
- `GET /products/:id/reactions` — one product's summary; 404 for a missing or
  non-public product.
- `PUT /products/:id/reaction` — authenticated absolute setter. The **entire**
  body must be `{ "reaction": "LIKE" }`, `{ "reaction": "UNLIKE" }`, or
  `{ "reaction": null }`. Identity/tenant fields and unknown keys are rejected.

Example summary:

```json
{
  "product_id": 1,
  "like_count": 24,
  "unlike_count": 3,
  "user_reaction": "LIKE",
  "viewer_id": 41
}
```

Guests can read totals, with `user_reaction` and `viewer_id` both null. Clicking a
control asks them to sign in, preserving the current path and query. Invalid
input returns 400; unauthenticated writes return 401. Public reads never make a
draft/private product reactable.

Legacy `POST /show-love/products/:id/like` now sets LIKE through the same writer.
Legacy DELETE removes only an existing LIKE, never silently erasing an UNLIKE.
Legacy like counts count LIKE rows only. Seller follows and monetary gifts keep
their existing behaviour and remain distinct from reactions.

## Listing efficiency, caching and UI state

Product listing/detail, storefront/recommendation, browsing-history, and text /
unified-search response boundaries enrich returned products **after** their
shared catalog caches. One aggregate query handles up to 100 products; larger
responses are chunked. These personalized responses use `private, no-store`.
Consequently a cache hit cannot resurrect stale totals or another viewer's
selection after a mutation. An optional enrichment failure preserves the product
listing/prices rather than failing the marketplace.

The existing Redux store shares optimistic counts and selection across repeated
cards. A click subtracts the previous state and adds the new state immediately;
failed writes restore the prior totals and show a retry action. Repeated clicks
while pending cannot dispatch duplicate writes. Retrying reloads authoritative
state rather than replaying an ambiguous toggle. Account changes and overlapping
reads/writes discard stale in-flight responses.

Slim/legacy product projections, retries, and window-focus/visibility refreshes
coalesce into batches of at most 100 IDs rather than one request per card.
Unavailable totals show an em dash/loading/error state, **not** invented zeros.
Actual zero is displayed as zero. Visual counts abbreviate at 1,000 to fit narrow
cards; exact totals remain in the tooltip and live accessible description.
Formatting uses a fixed locale to avoid server/client hydration mismatches.

Controls use descriptive accessible names, `aria-pressed`, a polite live status,
keyboard-native buttons, focus rings and selected styling. They sit outside
product navigation links, cart actions and wishlist controls. Existing prices,
discounts, stock handling and cart/checkout paths are unchanged.

The shared component covers catalog/search/store cards, recommendations, product
detail, builder product widgets, wishlists, livestock listings, deals, and live
product cards/tiles in the marketplace, enterprise, commerce and Christmas
homepages (including top-selling, seasonal flash deals and agriculture tiles).
Non-live/sample cards do not issue reaction requests. Commerce story promotional
snippets have no product ID in their existing data contract and are not given
fabricated reaction identities.

## Database deployment and rollback

1. Generate the Prisma client using the project's existing generation workflow.
2. Apply `backend/prisma/migrations/20261027120000_product_reactions/migration.sql`
   through the normal migration/deploy workflow before releasing the new app.
3. Deploy the backend, then frontend. Old likes remain likes throughout.

For the repository's offline local PostgreSQL environment:

```sh
npm run db:generate:offline --prefix backend
npm run db:local:migrate --prefix backend
npm run db:migrate:baseline:check --prefix backend
```

To roll back, first deploy an application version that does not require the
reaction field, then run `backend/scripts/rollback-product-reactions.sql` using
the normal database operator connection. It intentionally deletes UNLIKE rows
before dropping the column/type: otherwise they would turn into false likes.
Existing LIKE rows and the user/product unique constraint remain.

Baseline regeneration also captures **pre-existing** Invoice schema drift in
HEAD. Four invoice foreign-key additions in the earlier invoice migration are
now guarded so the regenerated baseline and the full migration chain can both
be applied safely. This is compatibility for fresh installations, not a new
invoicing feature or a change to invoice authorization.

## Verification

Feature-specific suites:

```sh
cd frontend
npm test -- --maxWorkers=1 tests/components/ProductReactionButtons.test.tsx
npx playwright test e2e/product-reactions.spec.ts --project=mocked-chromium --workers=1

cd ../backend
npm test -- --maxWorkers=1 tests/productReactionsApi.test.ts
WMPC_RUN_DB_TESTS=1 CACHE_DRIVER=memory node --env-file=.env.local \
  node_modules/vitest/vitest.mjs run --maxWorkers=1 tests/productReactionsRlsDb.test.ts
```

Use the normal CI PostgreSQL environment in place of `.env.local` outside the
local database helper. Database suites skipped without `WMPC_RUN_DB_TESTS=1`
are **not** counted as passed. In restricted development images, Playwright's
existing `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` and `PLAYWRIGHT_SKIP_VIDEO=1`
overrides permit an externally installed Chromium without adding app dependencies.

Verified on 2026-10-27:

- 29 API/controller validation and authenticated-identity tests.
- 16 **real PostgreSQL + HTTP + JWT + RLS** tests: all six transitions, public and
  fresh-session reads, multiple users/tenants, duplicate and opposing concurrent
  writes, database uniqueness, cross-product isolation, legacy endpoints,
  cached listing/detail/recommendation enrichment, one-query listing batching,
  rejected spoofed identities/tenant headers and non-public products, migration
  reapplication, historical-like preservation and rollback.
- 17 shared UI/store tests: optimistic transitions, duplicate cards/clicks,
  rollback/retry, request batching, unavailable versus zero, sign-in handling,
  remount persistence, account changes, stale responses, focus refresh and axe
  accessibility.
- 13 Chromium browser tests with deterministic API stubs: 320, 375, 390, 430,
  768, 1024, 1280, 1440 and 1920px; narrow 104px control containers with large
  totals; keyboard/click/switch/remove/reload flows; independent products;
  failed writes/retry; public guest counts and login redirect. The stubbed
  browser tests do not substitute for the separate real-database tests.

These feature results are not a production certification. Repository-wide
validation and any unrelated baseline failures must be reported separately;
existing RLS completeness checks, API contract checks and source-freshness checks
are not disabled or weakened for this feature.

### Broader validation / remaining sign-off blockers

- Frontend: **1,354/1,354 tests passed** across 139 files; full typecheck and
  production build passed. Frontend ESLint has zero errors and two pre-existing
  hook-dependency warnings in SEO/invoice pages. Backend ESLint has zero errors.
- The last complete offline backend run recorded **3,641 passed, 6 failed,
  553 skipped**. SDK/engineering-portal regeneration subsequently resolved its
  three feature-related artifact assertions. The final affected-suite rerun
  recorded **33 passed, 3 failed**; OpenAPI, GraphQL, diagrams, SDK, internal
  documentation portal, public-reference review and tenant-wrapper census
  checks were also revalidated after their updates.
- The three remaining unrelated backend assertions are unchanged checks for
  missing invoice collection paths in the OpenAPI inventory (`/invoices` and
  `/customer/invoices`), pre-existing SBOM/lockfile drift, and missing
  `tenant_isolation` policies on existing `invoices` / `invoice_items`. SBOM
  drift was independently reproduced from pristine HEAD in a temporary tree.
  Reaction storage adds no table or RLS-policy gap. These checks remain enabled.
- The existing broader browser journey file recorded **43 passed, 4 failed**.
  Cart actions, multi-vendor checkout and the homepage template checks passed.
  Failures concern an unshaped auth-provider fixture in registration, two
  search/image-search fixtures that still stub the old search envelope, and a
  Help Center `<main>` expectation. The focused reaction browser suite is
  independently **13/13 passing**, including a working guest sign-in page with
  properly shaped provider configuration.
- Full backend `tsc --noEmit` could **not** complete within this 3.9 GiB/no-swap
  sandbox: the generated 793-model Prisma program exhausted V8 old-space at
  3,456 MiB (and the default larger budget exhausted container memory). No
  compiler checks were disabled or substituted with weaker options. Rerun
  `npm run typecheck --prefix backend` on a larger CI runner before release;
  backend typecheck sign-off is still outstanding, not reported as passed.

This change is therefore feature-implemented and reaction-scenario-verified,
**not** a claim that the entire repository or deployment is release-clean.
