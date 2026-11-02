# WMPC Global B2B redesign — implementation and verification

**Date:** 2026-10-17
**Branch:** `arena/a053a977-wmpc`
**Release status:** Integrated implementation, **not acceptance-ready; staging approval outstanding**.
**Deployment:** None. No database migrations applied.

## Work integrated

| Area | Implementation | Remaining evidence/gaps |
|---|---|---|
| Architecture audit | [Repository audit](b2b-redesign-audit.md), route/component/API map, financial boundaries | Review with maintainers |
| Shared design | Original WMPC branding; white/orange tokens, compact surfaces, shared cards/buttons/footer, responsive public and workspace chrome | Data-populated staging review |
| Header/home | Single marketplace search field, autocomplete, user-scoped recent searches, existing image/paste/voice search; real categories, sourcing hub, admin-configurable campaign/section ordering | Live API/image/voice/provider regression |
| Discovery | URL-driven `/search` server filters, sort, page/limit and metadata; explicit loading/empty/error/retry; nested database-only categories, independent category retry and price-range validation | Real catalog and location-rule review |
| Product detail | Compact purchasing panel, fresh matching response before deep-link intent, retry, scoped reviews, recorded currency and supplier card; existing cart/Buy Now/type sections retained | Loaded real-product/stock/type and authenticated review regression |
| Supplier stores | Published profile/logo/verification, supplier-scoped catalog, category navigation, retained food/menu/request sections | Real food/non-food vendor verification |
| Inquiry | Recipient-reactive sign-in handoff; explicit direct-conversation creation; acknowledged sends, per-conversation drafts/history and retryable attachments | Two authenticated users and live socket/attachment review |
| Cart/checkout | Shared surfaces, purchase progress, stock-limit indication, vendor grouping, sticky summary and truthful charge caveats | Authenticated payment/order/idempotency regression |
| Buyer/vendor workspaces | Existing protected layouts, compact role navigation, real order summaries/error-retry, retained business links | Real-role sessions and downstream tools |
| Vendor catalog | Existing `/products` filtered by signed-in numeric vendor ID, server search/type/page, honest published-only scope; no suspended/rejected publish override | Owner inventory including drafts requires explicit API approval |
| Product management | Owner-guarded core editor; real inventory/media APIs; read-before-replace display locations and confirmed writes | Existing RLS/authorization review; stored shipping read contract missing |
| Variations | Persist through existing `/unified-products/:id/variations`; errors never appear as saved | Live ownership/persistence tests; payable variants remain blocked |
| RFQ | Existing authenticated RFQ API; guest save explicitly device-only, no automatic later submission or promised replies | Buyer/vendor matching and quote lifecycle in staging |
| Announcements | Existing admin bar/rotation/impression/click/dismiss; removed fictional sale fallback | Real admin campaigns and targeting |

### Preserved authority

No changes to backend order/payment/wallet/ledger/commission/settlement/refund
services, product-write authorization, cart payload, checkout signature,
vendor-group order idempotency keys or server price validation. The proposed
`GET /products/mine` endpoint was withdrawn because explicit approval was not
received. No replacement finance or commerce subsystem was introduced.

Listing and purchase-button labels use recorded currency; this is presentation,
not a new payment-currency or FX contract. Cart/checkout still use their existing
NGN presentation and payload. Non-NGN purchasing needs authoritative staging
review; no silent currency conversion or financial change was made to bridge it.

### Honest data and compatibility choices

- No mock listings, fallback category IDs or invented verification, manufacturer
  status, MOQ, tiers, reviews, sales, local distances or stock in the active B2B
  implementation. Unavailable services stay unavailable.
- Homepage selection filters operate on the loaded feed and say so. Full catalog
  filters/pagination are server-driven.
- Slim AI results do not claim stock or expose `/stores/0`; purchase starts from
  the authoritative product detail.
- Existing admin section keys are retained but misleading preview modules are
  replaced with real supplier/catalog/channel entry points. `manufacturers` does
  not confer factory status; `recommended` currently shows recently viewed
  products; `liveNow` is a nonduplicating compatibility fallback. Details:
  [B2B configuration notes](../modules/B2B_HOMEPAGE.md).
- Configured campaigns are not supplemented by invented promotions. No live
  configured slide means no configured campaign. The unconfigured homepage has
  only neutral WMPC catalog navigation.
- The obsolete, unapplied intermediate Premium Marketplace activation migration
  was removed. Only proposed B2B activation remains, pending staging review.

## Automated verification

| Check | Result |
|---|---|
| Frontend `tsc --noEmit` | Passed |
| Frontend ESLint across source/tests/e2e/config | Passed |
| Full frontend Vitest | **42 files, 419 tests passed**, no failures |
| Next.js production build | Passed; **332 static pages generated**, dynamic routes retained |
| Earlier focused backend Vitest | **6 files, 45 passed, 23 skipped**, no failures |
| Latest API/search/commerce backend guards | **3 files, 25 tests passed** after product-detail follow-up |
| Actual Chromium route/viewport review | **60 combinations**, 12 routes × 5 widths; no horizontal overflow or client exceptions |
| Keyboard/URL smoke | Search/sort URL handoff; price-range rejection/correction and unavailable-product retry/buy-intent cleanup at all five widths; desktop category Escape/focus restoration; mobile modal focus trap/Escape/restoration passed |
| axe WCAG 2 A/AA + 2.1 AA scan | **8 offline public-page scans, 0 violations** after contrast fixes |
| Git whitespace check | Passed |
| Full backend TypeScript | **Incomplete**: isolated 3328 MiB run timed out after 150 seconds without diagnostics; earlier 3072 MiB run exhausted V8 heap |
| Full backend Vitest, two complete shards | **213 files passed, 1 failed, 48 skipped**; **2612 tests passed, 1 failed, 219 skipped**. Existing audit-census assertion fails (41 versus 40); database cases remain gated |
| Authenticated/live payment/staging regression | **Not performed** |

Commands (from repository root):

```sh
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend test -- --reporter=dot
npm --prefix frontend run build
npm --prefix backend test -- --maxWorkers=1 --reporter=dot \
  tests/b2bHomepage.test.ts tests/marketplaceRfq.test.ts \
  tests/checkoutEntitlement.test.ts tests/giftCardCheckout.test.ts \
  tests/unifiedProduct.test.ts tests/aiProductDiscovery.test.ts
```

The backend subset includes source-contract/unit assertions and existing
DB-gated cases; its 45 passing tests do **not** establish live payment safety.
The complete backend suite was subsequently run in two single-worker shards (see below).
Backend-wide compilation should be repeated on an adequately provisioned runner
without a simultaneous dev server. No compiler checks were disabled to report a
pass. Prisma client generation succeeded but is not a compilation substitute.

Frontend tests added/updated cover supported query validation, forced supplier
scope including visual-match URLs, pagination/filter URL changes, cancellation,
error versus empty states/retry, mobile filters, variation save/failure/validation,
guest/authenticated RFQ, explicit/invalid-recipient inquiry, order errors, no fake
announcement on failure, published-only vendor API requests, prohibited publication
controls, AI-query handoff, campaign scheduling/no fabricated replacement,
recorded-currency labels and existing cart/Buy Now behavior. Additional coverage
checks core editing/owner boundaries, inventory initialization and validation,
media registration failures, saved mixed location-rule preservation, hierarchy
cancellation, unreadable shipping protection, supplier availability/menu failure,
query-driven chat recipients, acknowledged/rejected/uncertain sends, retained
attachment retries and conversation-history races.

## Product-detail, reviews and factual guidance follow-up

- Product and review thunks now forward cancellation signals and reducers accept
  only their current request ID. Starting a new request clears the old record/list;
  late successes or failures cannot overwrite the active product's data.
- Existing `?add=1` / `?buy=1` intentions remain supported through the same cart
  payload and checkout route, but consumption waits for a **fresh matching product
  response**. Cached data, failed refreshes, another product's navigation and
  out-of-stock responses do not trigger an add. The intent is captured once per
  product arrival, even if router replacement is delayed or Strict Mode repeats
  effects. This does not change server price, order or payment authority.
- Unavailable product pages expose real retry. Unsafe integer or malformed IDs
  issue no API call. Quantity buttons honor the displayed stock boundary instead
  of increasing out-of-stock quantities. The displayed unit price, subtotal,
  existing Buy Now label and offer metadata use the same returned effective price.
- Reviews distinguish loading, successful empty and failed states with a working
  retry. Response validation rejects another product's reviews or invalid rating
  rows. The submission form uses labeled API-bounded fields, selected-rating
  semantics and a synchronous duplicate lock. Text is retained on rejection or
  uncertain/unconfirmed saves; success requires a matching response. A late
  submission from an unmounted product cannot clear the next product's draft or
  trigger its refresh. Existing server authentication, verification and unique
  review enforcement are unchanged and require live staging review.
- Core products have no SKU field and supplier identity is not a product brand:
  synthesized SKU and brand metadata were removed. Shared JSON-LD serialization
  escapes tag openings in supplier-controlled strings while preserving parsed
  values. This is a targeted fix, not a full security certification.
- Unsupported blanket protection, universal supplier checks and delivery promises
  were replaced by factual policy/availability guidance in product/cart surfaces,
  shared footer/menu/shells and access-gate copy. Existing support, shipping,
  returns, wallet and other channels are retained; no policy/finance authority was
  changed.

Verification: **27 tests** in two new detail/review regression files plus a new
footer integrity case. The product-detail checkpoint complete frontend run was **39 files / 395 tests
passed**, with lint/typecheck and a **332-page production build** passing. The
focused backend API/search/commerce guards pass **3 files / 25 tests**. The earlier
full-backend baseline failure is still unresolved; it was not rerun or concealed
by this focused pass.

Actual-browser evidence remains **60 route/viewport checks**, now with **20
interaction checks** including unavailable-product retry and failed buy-intent
cleanup at all five widths. Those checks confirm the URL intent is removed and
the persisted cart is unchanged while the real backend is unavailable. Eight axe
scans still report zero automated violations. Loaded purchasing, authenticated
reviews, RLS and financial/provider behavior remain **unverified in staging**.

## Catalog reliability follow-up

The shared catalog used by search, products and supplier stores now:

- Loads nested categories from the real category tree, displaying parent/child
  breadcrumb labels while sending the unchanged database category ID.
- Distinguishes category loading, successful empty trees and failed responses.
  Failures have an independent retry without reloading successful search results.
  The current URL category is retained while the category control is unavailable;
  any unavailable current category is labeled as a filter reference, not invented
  database metadata. Category requests are aborted on unmount.
- Rejects reversed price ranges with a labeled inline error before navigating;
  zero and equal bounds remain valid. This validates filters only, not payable
  product prices. Valid filters still use the existing server search contract.
- Falls back to the existing click-attribution POST if a browser beacon is
  unavailable, refuses to queue or throws. Successful beacons are not duplicated,
  and unsigned results are not falsely attributed.

The catalog regression file now has **19 passing tests** (12 additional cases).
The catalog checkpoint passed **367 frontend tests**, typecheck/lint and a
production build generating 332 pages; the newer product-detail checkpoint below
supersedes the frontend test total. Latest backend API/search guards pass
**12 tests in two files**; no backend service/API or financial logic was changed.
The earlier complete backend-suite failure and compiler limitation below remain
unresolved, not superseded by this focused pass.

The refreshed actual-browser run retains **60 route/viewport checks and eight
axe scans**, and now checks unavailable-category controls plus reversed and
corrected price-range submissions plus unavailable-product retry/deep-link cleanup
across all five widths. **20 interaction
checks pass**, with no route failures, client exceptions, overflow or automated
axe violations. This is still honest unavailable-backend/guest evidence, not
loaded-category or authenticated staging certification.

## Product-management and supplier-messaging hardening

- The editor uses the actual core `PUT /products/:id` contract after loading the
  unified record and checking ownership in the UI. Name, description, recorded
  currency price and core stock are editable; type/SKU are not falsely writable.
  Backend role policies are unchanged and are **not certified reviewer-only**.
- Inventory uses the existing get-or-create catalog ledger API. Initializing an
  absent ledger is disclosed. Core stock and an already-existing inventory ledger
  are distinct; no hidden synchronization or stock adjustment was introduced.
- Media management lists/registers actual catalog URLs and supported media types.
  Unsupported simulated capture/AR behavior was removed; failed submissions keep
  their inputs and do not claim success.
- Location hierarchy uses the router's mounted **`/locations`** prefix. Existing
  display rules are loaded before an explicitly confirmed replacement, and mixed
  include/exclude rules are retained. Aborted hierarchy loads cannot leave the
  selector stuck. Stored shipping editing remains unavailable because no shipping
  read endpoint exists; no saved rates are guessed or replaced.
- Supplier contact honors published chat availability, verification and phone.
  Food-menu failure is distinguished from an empty menu and offers retry.
- Chat uses a ten-second acknowledgement window, duplicate-submit protection,
  conversation-scoped drafts and matching-draft cleanup. Rejections and uncertain
  acknowledgements retain content; attachments offer an explicit retry scoped to
  the original conversation. Uncertain sends are **not automatically resent**.
  History merges retain realtime arrivals, and conversation changes clear prior
  history/errors. These are unit-tested; live socket/provider review is pending.

## Complete backend-suite findings

The initial single-worker 150-second run timed out without a final summary. A
subsequent diagnostic run split all **262 files** into two bounded, complete
shards. Final rerun commands:

```sh
cd backend
npm test -- --maxWorkers=1 --shard=1/2 --reporter=verbose
npm test -- --maxWorkers=1 --shard=2/2 --reporter=verbose
```

| Shard | Files | Tests | Duration |
|---|---|---|---|
| 1/2 | 102 passed, 1 failed, 28 skipped | 1347 passed, 1 failed, 70 skipped | 101.49 s |
| 2/2 | 111 passed, 20 skipped | 1265 passed, 149 skipped | 71.06 s |

Three redesign-related diagnostic findings were addressed before this rerun:
incorrect singular location URL prefixes; the search-measurement source guard
still looking in the old page instead of the shared catalog; and documentation
portal drift. The existing generator refreshed the three committed portal/catalog
artifacts; the related contract and documentation tests now pass.

The remaining failure is
`backend/tests/tenantIsolationBatchAuditLog.test.ts`, which pins 40 audit-create
call sites but finds **41**. A census using `git show HEAD:<path>` over the baseline
backend sources also finds 41. Neither those services nor this guard was changed
for the redesign. The guard was **not relaxed** to obtain a green run. Its early
count failure does not establish that the later tenant-attribution assertions pass;
maintainer investigation remains required. Full backend compilation also needs
an adequately provisioned runner. Neither the skipped DB tests nor unit/source
assertions certify RLS, authorization, live orders or payment safety.

## Actual browser evidence

[Machine-readable browser results](../../release/b2b-redesign/browser-review.json)
[Reproducible browser script](../../release/b2b-redesign/browser-review.mjs)

The browser ran against the actual **local production frontend**. The backend at
port 5000 was unavailable. No requests were intercepted and no catalog fixtures,
user tokens or invented listings were inserted into screenshots. Service workers
were blocked for deterministic network-failure evidence. Viewport widths:
**360, 390, 768, 1024, 1440px**, height 1000px, reduced motion enabled.

Routes: `/`, `/products`, `/cart`, `/categories`, filtered `/search`, `/stores/1`,
`/products/1`, `/checkout`, `/dashboard`, `/vendor/products`,
`/vendor/products/1/edit`, `/messages?recipientId=7`. The supplier inquiry preserves
its recipient query through the login redirect. Guest checkout reaches
`/login`; protected workspaces reach the existing `/portal` entry. Those are
**guest-boundary checks, not authenticated dashboard or checkout screenshots**.

### Before / after

Baseline images were captured in this session before the expanded shared-app
redesign, at 1440 × 1000. They are local unavailable-backend baseline evidence,
not authenticated production screenshots or a guarantee of pristine base-commit
appearance. After images use the same desktop dimensions.

| Surface | Before | After |
|---|---|---|
| Home | [Before](../../release/b2b-redesign/screenshots/before-home.png) | [After](../../release/b2b-redesign/screenshots/after-home.png) |
| Catalog | [Before](../../release/b2b-redesign/screenshots/before-catalog.png) | [After](../../release/b2b-redesign/screenshots/after-catalog.png) |
| Cart | [Before](../../release/b2b-redesign/screenshots/before-cart.png) | [After](../../release/b2b-redesign/screenshots/after-cart.png) |

Additional after evidence: [mobile home](../../release/b2b-redesign/screenshots/after-home-mobile.png),
[mobile catalog](../../release/b2b-redesign/screenshots/after-catalog-mobile.png),
[mobile cart](../../release/b2b-redesign/screenshots/after-cart-mobile.png),
[categories](../../release/b2b-redesign/screenshots/after-categories.png),
[filtered search](../../release/b2b-redesign/screenshots/after-search.png),
[supplier unavailable](../../release/b2b-redesign/screenshots/after-supplier-unavailable.png),
[product unavailable](../../release/b2b-redesign/screenshots/after-product-unavailable.png).

The first axe pass found muted-text contrast failures; those were corrected and
the full local browser review repeated. Zero automated violations on empty/error
pages does not prove the accessibility of unreviewed data-populated, authenticated
or specialized flows. Browser review does not establish touch/screen-reader
compatibility on real devices. Public catalog/menu source-contract tests do not
replace loaded mega-menu interaction with real categories.

## Remaining acceptance gates — do not deploy

1. **Approve an owner inventory contract** if full drafts/review-state inventory is
   required. Existing public listing cannot provide it; no unapproved API was left.
2. **Approve and independently test the authoritative variant/tier integration.**
   Cart/order DTOs lack variation identity, and the audited order calculator does
   not use the separate tier-pricing calculator. No invented purchasable variants,
   MOQ or tier-adjusted payable totals were added to disguise this gap.
3. Provision staging with PostgreSQL, tenant/RLS policies, a real catalog,
   buyer/vendor/admin accounts, live messaging and configured provider sandboxes.
4. Resolve the baseline audit-census failure, complete backend typecheck and rerun
   all backend/e2e/staging journeys;
   verify order ownership/splitting, stock changes, location pricing, NGN/non-NGN
   behavior, coupons, wallet/gift-card/Paystack/Flutterwave flows, duplicate
   submissions/callbacks, ledger, commissions, settlements, returns and refunds.
5. Review product-type extensions, loaded supplier/food stores, owner mutations,
   persisted variants, RFQ/quotes, wishlist/reviews/recent searches and all
   relevant business-management pages under real permissions.
6. Exercise admin campaigns, schedules, section toggles/order, announcement
   targeting and alternative homepage themes. Review the unapplied activation
   migration before executing it in staging.
7. Capture **data-populated and authenticated before/after staging evidence**,
   perform screen-reader/touch/keyboard review and collect performance budgets
   under realistic catalog/network conditions. Public production-build first-load
   figures are not Core Web Vitals certification.
8. Obtain explicit staging sign-off. **No production deploy before approval.**

## Requested homepage notice placement

Per the latest request, the catalog-unavailable message and working Retry catalog
button now sit directly below **Browse published deals →**, outside the product
discovery panel. They follow that admin-controlled module when reordered; a
retryable fallback remains if that module is disabled. Thirteen focused homepage
tests, lint/typecheck and the production build pass. A fresh focused browser
review confirms placement at all five viewport widths. Desktop/mobile homepage
screenshots and a cropped deals/notice screenshot are refreshed. The preceding
full-suite/browser totals are earlier complete runs, not reruns for this move.

## Requested RFQ placement

The complete “RFQ · Request for Quotation / Need Something Custom?” section now
sits directly below **Explore WMPC apps and integrations →**. It follows that
module's configured position, retains the independent RFQ visibility toggle and
falls back to its own position if apps promotion is disabled. No RFQ form or
submission contract changed. Seventeen focused homepage tests, lint/typecheck and
the production build pass. Fresh browser checks verify adjacency and one RFQ
instance at all five widths; see `homepage-rfq-review.json` and
`after-rfq-below-apps.png`. Earlier full-suite/browser totals remain historical.

## Requested search-bar simplification

Removed the Products / AI Search tabs from the shared B2B header search bar.
Standard catalog search, autocomplete, recents, image/paste and voice controls
remain; existing AI search entry points elsewhere are unchanged. Seventeen focused
homepage tests, lint/typecheck and production build pass. A focused browser review
verifies absent tabs, retained image/voice buttons and successful search URL
navigation at all five widths. Desktop/mobile homepage screenshots are refreshed.
See `header-search-review.json`; previous full-suite/browser totals are historical.

## Requested live section below the slider

A full-width **Live shopping** section now sits immediately below the slider /
sourcing hub, before quick links. It uses the existing `GET /livestreams` contract
with `status=LIVE` and a limit of eight. It stays visible with honest loading,
empty and unavailable/retry states rather than disappearing or substituting demo
sessions. The homepage's existing live visibility controls remain; the section is
not duplicated if the hero is disabled or the legacy live slot is used.

Session cards show only real positive-ID LIVE records, supplied thumbnails and
recorded viewer counts. Opening a session verifies its current ID/status through
the existing detail endpoint, selects it in the existing Redux live player and
navigates to `/live`—not the unrelated `/stream/:id` product route. Failed or ended
sessions do not claim to open successfully. Pending opens are duplicate-locked and
aborted on unmount. No live-chat, checkout, finance or backend contracts changed.

Verification: **42 frontend files / 419 tests pass**, including **24 focused
live/hook/layout cases**; typecheck, lint and the **332-page production build**
pass. Backend API/search/commerce guards pass **25 tests**. The full browser rerun
passes **60 route/viewport checks, 20 interactions and eight axe scans with zero
automated violations**, including live placement/single-instance checks at all
five widths. This is actual unavailable-backend evidence; real stream playback,
captions, chat and live purchasing still require staging verification. Screenshots
are refreshed; the full-backend/compiler and staging acceptance gates remain.

## Requested single-line Nigeria services strip

All **24 existing Nigeria service links** now appear directly below the Product
sourcing / Custom sourcing cards in the central sourcing column. The strip stays
on one nonwrapping horizontal line at every screen width. Users can swipe/scroll
or use labeled native left/right buttons, which disable at the reached end.
Keyboard users can activate the controls or Tab through links. Resize changes
refresh the controls, and reduced-motion preferences disable smooth scrolling.

The strip reuses the existing `/services?type=…` destinations and `/services`
catalog, without inventing service routes or changing transaction contracts.
Twenty-four original inline SVG service icons and SVG chevrons avoid dependency
on platform emoji fonts. Live shopping remains below the entire sourcing hub.

Final verification after the SVG update: **423 tests in 42 frontend files pass**;
typecheck, lint and the **332-page production build** pass. The refreshed full
browser review passes **60 route/viewport checks, 20 interactions and eight axe
scans with zero automated violations**. All five widths (360, 390, 768, 1024,
1440) verify placement, all 24 links on one row, and actual scrolling in both
directions. The refreshed desktop screenshot was visually inspected to confirm
that icons and arrow controls render. These are local production-build guest
checks with an unavailable backend, not service availability, authenticated
checkout or payment certification. No backend/finance changes, migrations or
production deployment were performed for this request; staging gates remain.

## Requested compact food quick order below live shopping

The existing FoodQuickOrder component now appears directly below the Live shopping
section, including the unavailable message and Retry live sessions control. It uses
the smaller Live Now-style white panel, small heading, See All link, 112×73 vendor
thumbnails and short vendor rows, with a swipeable rail on phones and a compact
2/4-column layout on larger screens. No full dish menus expand the homepage.

Existing `/food/vendors`, `/food`, `/stores/:vendorId` and shared cart flows are
reused. Only real positive-ID vendors are shown on this quick-order surface;
loading, empty and retryable-error states replace sample-kitchen fallbacks.
Published prep time is shown without the previous invented ten-minute delivery
addition, and the heading does not claim nearby location matching. Available
positive-ID dishes with valid stock/price from open kitchens can be quick-added;
closed, sample, sold-out or invalid entries have no add action. Server checkout
price validation, cart reducer, payment authority and backend contracts are unchanged.
The legacy food directory's sample behavior was not changed by this request.

The existing `foodVendors` visibility setting is honored; food follows the active
live placement without duplication, including when the hero is disabled. With live
sections disabled it remains a standalone food module.

Verification: **429 frontend tests / 42 files pass**, including **20 focused food
and homepage layout tests**. Typecheck, lint and the 332-page production build pass.
Refreshed browser evidence passes 60 route/viewport checks, 20 interactions and
eight axe scans with zero automated violations. Five viewport widths verify food
immediately below live, a single instance, a real directory link and no demo
kitchens. Focused desktop/mobile screenshots show the compact unavailable panel
at 106px/122px high. Backend data is unavailable locally: populated vendor visual
review and authenticated real ordering/checkout remain staging gates. No migration
or production deployment was performed.

## Requested upcoming events/tickets and announcement bar

A compact **Upcoming events & tickets** section now sits immediately below the
complete **Planning a larger purchase? / Open sourcing workspace →** panel. It
follows that panel when reordered, is independently hideable through the Homepage
Manager's events setting and remains available as a standalone section if the
planning panel is disabled. It is never duplicated.

The new section reuses public `GET /events?upcoming=true&limit=4` and existing
`/events` and `/events/:id` routes. Only real positive-ID, PUBLISHED future events
are displayed, with supplied cover images, UTC-labelled dates and published
venue/virtual information. Loading, empty and retryable error states are distinct;
there are no sample events, invented ticket prices or availability claims.
Requests abort on unmount. Ticket selection, authentication, purchase and payment
authority remain on the existing event pages and were not modified.

The existing neutral site announcement marquee is now enabled above the shared
B2B header/menu, including the standalone homepage fallback. Existing admin
announcement targeting, scheduling, dismissals and analytics remain separate and
unchanged. No fake campaign appears when the admin API is unavailable. A native
Pause/Resume button provides keyboard access to the scrollable strip and an
explicit automatic-motion control; existing reduced-motion, hover/focus pause
and assistive-tech-hidden duplicate behavior remain. The initial browser scan
identified the scrollable-region keyboard gap; it was fixed, not suppressed.

Final verification: **442 frontend tests in 44 files pass**; lint, typecheck and
the **332-page production build** pass. The refreshed browser run passes 60
route/viewport checks and 20 existing catalog interactions, plus pause/resume
checks at all five widths. Eight axe scans report zero automated violations.
All five widths verify events/planning adjacency, one events instance, the real
events directory link and one site announcement above the header/menu. Before
screenshots were preserved from the preceding food-section production build;
new homepage and focused events desktop/mobile screenshots are in
`release/b2b-redesign/screenshots`. Screenshots were visually reviewed.

The local backend remains unavailable: browser evidence shows the honest event
error state, not a populated event catalog or certified ticket purchase. Real
event/ticket and admin-announcement staging journeys remain acceptance gates.
No backend, finance, migration or production deployment changes were made for
this request.

## Requested footer icon clearance

Lowered the floating Ask WMPC AI launcher by 8px on desktop (12px → 4px
from the viewport bottom) and 4px on mobile, retaining safe-area handling and
clearance above the mobile menu. Added explicit responsive footer bottom space
so the closing credits and links remain above the closed launcher, rather than
merely shifting the overlap to another line. Chat and API logic are unchanged.

Verification: 444 frontend tests in 45 files pass; typecheck, lint and production
build pass. The new focused real-browser review at 360/390/768/1024/1440 confirms
zero launcher/footer-text intersections, no horizontal overflow, no mobile-menu
collision and working chat open/close. Desktop/mobile screenshots are under
`after-footer-clearance*.png`; results and repeatable runner are
`footer-clearance-review.json` / `.mjs`. The preceding full route/axe run predates
this spacing-only adjustment and was not rerun for it. No deployment occurred.

## Real product/food display — local backend setup requested

The user selected local backend setup rather than an existing staging API. A
real loopback-only UTF-8 PostgreSQL database and the existing WMPC API now run
behind the frontend's existing same-origin proxy. Both public product and food
catalog endpoints return HTTP 200, replacing the earlier ECONNREFUSED/500s.
**The new database has zero products and zero food menus. Actual listing display
remains blocked on authorized real catalog/vendor data; none was fabricated.**

Added development-only `db:local`, `db:local:migrate`, `db:local:reference` and
`dev:local` commands. Random local credentials/config and persistent database
files are Git-ignored; no secret is logged. Both bootstrap/seed reject production.
Only the existing seed's tenant/roles/permission portion is used in guarded
reference-only mode, before any sample identities/inventory or financial data.
Applied 87 existing migrations to the isolated local database; rerunning skips
all 87. Database/API restart preserves the schema and reference data. No migration
SQL, production database, RLS guard or commerce/payment contract was changed.

Real-backend testing exposed a guest redirect: the shared B2B header mounted the
private notification poller before authentication, and its 401 redirected the
public homepage to sign-in. The header now mounts that component only for
signed-in users; guests get a real sign-in/notifications link. The interceptor
and authenticated notification behavior are unchanged. The Homepage Manager now
also exposes the existing B2B food-vendor section toggle.

Verification: 446 frontend tests / 46 files pass, plus typecheck, lint and the
production build. Food/storefront/B2B guards pass 56 backend tests in three files.
Two historical source assertions in the B2B guard were updated to match the
user-requested removed search tabs and real live component, not disabled.
The five-width real-browser local-catalog review verifies both sections, honest
empty states, no API-failure notices, no sample kitchens and no horizontal
overflow; two homepage axe scans report zero violations. No API fixtures were
inserted into browser evidence. Local database counts, restart and guard evidence
are in `local-database-verification.json`; setup and limitations are documented
in `docs/development/local-catalog.md`. Previous full-route/unavailable-backend
and financial staging gates remain historical/unresolved. No production deploy.
