# Global B2B redesign — pre-development audit (2026-10-17)

## Existing architecture and boundaries

WMPC is an existing Next.js 15 App Router / React 18 / TypeScript frontend, using Tailwind, generated design tokens, Redux Toolkit, Axios, Vitest and Playwright. Express/Prisma/PostgreSQL services own catalog visibility, authentication, order pricing, payments and tenant isolation. No separate app is needed.

`Providers` installs Redux, AuthSession and CartSession, SiteChrome, global announcements and the AI assistant. `HomepageRenderer` resolves the admin-selected homepage. `PublicFeaturePage` currently adds oversized dark promotional heroes on internal pages. DashboardLayout/Sidebar/Navbar supply authenticated navigation. ProductActions is the existing shared purchasing entry point. CartSession persists the Redux basket, and checkout uses vendor grouping and stable checkout/group idempotency keys.

## Affected routes / reuse map

| Surface | Existing implementation | Redesign seam |
|---|---|---|
| `/` B2B only | b2b-home/B2BHome, useB2BHome, HomepageRenderer | compact real-data sourcing modules, retain admin section toggles |
| Shared public commerce chrome | layout/SiteChrome, GlobalMenu, GlobalFooter | B2B-aware shared header/navigation/footer; preserve complete page directory |
| `/products`, `/search` | Redux products + search API, ProductGrid/Card/Actions | shared URL-driven paginated catalog workspace using `/search` sorting/filter contract |
| `/categories` | standalone page with fictional fallback categories | actual `/products/categories` tree; loading/error/retry/empty states |
| `/products/[id]` | existing gallery, cart/Buy Now, wishlist, reviews, recommendations, food/animal details | compact procurement buy box, SKU/subtotal/supplier panel; retain all controls |
| `/stores/[vendorId]` | product listing, public food profile/menu, request form | supplier identity panel plus scoped server-paginated catalog; keep food capabilities |
| `/store` | StorefrontGrid and public store feature page | shared cards/chrome and compact content shell |
| `/cart` | vendor-grouped Redux cart, stock-clamped actions | purchase progress, compact rows, vendor grouping, sticky summary |
| `/checkout` | ProtectedRoute, shipping, wallet/Paystack/Flutterwave/gift card, coupons, `/orders` | same handlers/payloads/keys; visual progress and clearer total caveats |
| `/dashboard`, `/dashboard/vendor` | protected role dashboards, Sidebar/Navbar, placeholder stats | truthful workspace/action navigation and real order summaries; shared responsive layout |
| Vendor subroutes (`/vendor/products`, `/vendor/products/new`, `/vendor/products/[id]/edit`, `/vendor/fulfillment`, `/vendor/analytics`, `/vendor/onboarding`) | existing protected vendor tools | shared compact shell/layout; no changes to ownership/authorization |
| `/orders`, `/wishlist`, `/messages`, `/returns`, `/profile`, `/b2b`, `/procurement`, `/vendor-settlements` and related pages | existing domain modules + PublicFeaturePage | compact shared public surface and shared product cards; preserve capability gates |
| Homepage admin manager | storefront/HomepageManager, existing config endpoint | preserve ordered/enabled keys; no marketing configuration replacement |

## Verified public contracts

- `/products/categories`: real active categories and `children`.
- `/search`: q, categoryId, vendorId, price range, tags, relevance/price/rating/newest sort, page/limit, customer location; response `meta.pagination` and optional signed click tracking token. Autocomplete endpoint returns `suggestions` and `tags`; trending endpoint exists.
- `/products`: server-paginated product listing; it does NOT currently accept sort, verified-supplier, MOQ, manufacturer, customization or quantity-tier filters. Do not present ignored parameters as working filters.
- `/products/:id`: existing product detail. `/unified-products/:id` includes variation/attribute extensions but base cart/order DTO does not carry variation selection.
- Storefront feed/recommendation/recent-view endpoints exist; homepage configuration comes from `/storefront/homepage`.
- Public supplier information is limited. Use published product vendor projections and the existing public food profile where appropriate, never a private user/admin projection.

## Integrity findings / explicit capability gaps

The previous B2B hook imports preview products and invents manufacturer classification, capacity, response rates, wholesale MOQ and inventory multipliers from product records. These must not render on the redesigned B2B page. Categories page also invents fallback category IDs. Buyer dashboard shows placeholder zero counts; supplier dashboard links to missing inventory/livestream routes. Remove misleading presentation, not underlying modules.

`ProductPricingRule` and ProductVariation tables exist. However the audited base order price calculator consumes base/location/flash prices, not the separate ProductPricingRule calculator; existing CartItem does not carry selected variation identity. Advertising tier-adjusted payable totals or purchasable variants without an approved order-contract change would violate this task's financial boundary. This implementation must not manufacture MOQ or silently change charging semantics. Full quantity-tier/variant purchasing acceptance remains blocked pending an approved, independently tested server/cart/order integration. Likewise manufacturer verification/classification is not a generic vendor flag. Unsupported channels/filters must not masquerade as supported ones.

## Delivery / verification rules

Build on existing components and routes. No production deployment. Local browser fixtures are test-only, labeled in evidence; an unavailable backend produces honest unavailable/empty states, never replacement listings. Before screenshots captured against the actual local app are under `release/b2b-redesign/screenshots/` (backend unavailable). Hosted staging, provider certification, live tenant/RLS and real payment regression evidence are not available in this sandbox; production approval remains blocked until those checks are performed by authorized staging operators.


## Implementation boundary updates (2026-10-17)

- Existing `/products` accepts numeric `vendorId` and returns ACTIVE listings.
  `vendorId=me` is invalid. No owner/draft list endpoint is currently available.
  A proposed `/products/mine` addition was withdrawn because explicit approval
  was not received; the vendor list now uses the existing published-only contract.
- `/marketplace/rfq` is implemented. Its authenticated create schema accepts string
  quantities/target prices, matching the form. Guests have a local-only draft,
  with no automatic post-sign-in submission.
- `/chat/conversations/direct` already accepts `{userId}` and returns the direct
  conversation in `data`. Supplier inquiry requires explicit user action.
- Existing `/unified-products/:id/variations` persists variation editing, with
  ownership checked by the existing service. Mounting the manager after product
  load supplies persisted initial variations; this does not enable variant checkout.
- The obsolete intermediate Premium Marketplace activation migration was removed;
  only the proposed B2B activation migration remains, unapplied and staging-gated.

## Product editor, geography and messaging contract follow-up

- Core edits use `PUT /products/:id`; there is no unified root PUT. Type/SKU are
  not core-writable. Unified reads still require real tenant/RLS verification;
  the frontend owner guard does not repair or certify backend authorization.
- Catalog inventory GET initializes a missing ledger. Existing core stock and
  ledger balances are not guaranteed synchronized. Media APIs list/register URLs,
  not browser-simulated capture or AR scans.
- `locationRoutes` is mounted at **`/locations`**, not `/location`. Countries,
  states and cities are flat hierarchical reads. Display GET/PUT exists; stored
  shipping has PUT but no GET. Those writes replace stored rules, so unreadable
  shipping rates must not be guessed. Worldwide sentinel validity needs DB review.
- Published supplier profile fields govern contact presentation. Direct-chat
  creation uses the existing contract; acknowledgement failures are not treated
  as confirmed delivery. Live permissions/socket/attachment safety needs staging.
- Complete backend Vitest now finishes in two bounded shards. Remaining baseline
  failure: audit-create census expects 40 but finds 41 in unchanged backend source.
  No assertion was weakened; backend typecheck remains incomplete in this runner.

### Catalog follow-up (2026-10-17)

The existing category response can contain `children`; the shared category type
and catalog selector now preserve that hierarchy and use breadcrumb labels, not
synthetic IDs. Category loading failures and malformed envelopes have independent
retry and never silently erase the current URL category. Price-range validation
only affects search filters; payable-price authority is unchanged. Browser click
beacons may return false or throw, so the existing attribution POST is used as a
fallback without duplicate requests after a successful beacon. These changes add
no backend endpoints, query semantics, migrations or finance changes.

### Product-detail and review follow-up (2026-10-17)

- Product/review reducers previously accepted all completions regardless of route
  or request ordering. Reads now carry abort signals; current-request guards and
  response-ID validation prevent stale records/reviews crossing product routes.
- Deep-link purchase intent previously could consume cached detail before its
  refresh, or remain pending across navigation. It is now scoped to one product
  arrival and requires fresh matching data; cart DTO, stock reducer, checkout,
  orders and payments are unchanged.
- Reviews previously treated failed reads as empty, lacked labeled fields and
  reported success for any resolved response. Loading/error/retry and confirmed,
  duplicate-locked submissions now use the unchanged API (title max 150, body max
  3000, rating 1–5). Live authentication and persistence still require staging.
- The core Product model has no SKU; fabricated SKU and supplier-as-brand metadata
  were removed. JSON-LD now escapes supplier-controlled tag openings.
- Static shared guidance no longer promises blanket escrow/protection, universal
  supplier verification/quality checks or worldwide tracked delivery. These are
  copy corrections, not removal of existing support/payment/logistics channels.
