# WMPC Premium Marketplace Homepage Variant

## Purpose

`MARKETPLACE` is a responsive homepage variant for Windels Marketplace Community. It recreates the supplied dense desktop marketplace and purpose-designed mobile experience as real Next.js components—not as a screenshot or page background—and it lives inside the multi-homepage system: admins activate it from the Homepage Manager and `/` renders whatever template is active.

## Multi-homepage system integration

`frontend/src/app/page.tsx` renders `HomepageRenderer`, which resolves the active homepage from the public `GET /storefront/homepage` endpoint and renders the matching template:

- **MARKETPLACE** → the premium WMPC marketplace homepage (components below). **MARKETPLACE is the platform default.**
- **ENTERPRISE** → the enterprise WMPC marketplace homepage (mega menus, flash deals, live commerce, stores/services/creators/digital/AI — see `docs/modules/ENTERPRISE_HOMEPAGE.md`).
- **COMMERCE** → the Amazon-inspired commerce marketplace homepage (search-first header, mega menu, deals, live tabs, stories, AI comparison, local/food/agriculture — see `docs/modules/COMMERCE_HOMEPAGE.md`).
- **SOURCING** → the 1688-inspired sourcing marketplace homepage (category sidebar + hero + account panel, wholesale, manufacturers, global sourcing, multi-currency/language — see `SOURCING_HOMEPAGE.md`).
- **B2B** → the Alibaba-inspired B2B/B2C global marketplace homepage (utility bar, multimodal search tabs, RFQ, wholesale, manufacturers, inspiration — see `docs/modules/B2B_HOMEPAGE.md`).
- **CHRISTMAS** → the seasonal Merry Christmas marketplace homepage (festive announcement bar, hero carousel + mega sale, gift guide, live shopping, scheduled campaign that auto-deactivates — see `docs/modules/CHRISTMAS_HOMEPAGE.md`).
- **CLASSIC / MINIMAL / BOLD / EDITORIAL / DEALS** → `ClassicHomepage`, a template-aware storefront renderer (hero band, category chips, shuffled `/storefront/feed` grid via `StorefrontGrid`, skeletons and empty states).
- API unreachable → falls back to the WMPC Premium Marketplace template (`MARKETPLACE`).

Switching templates in the existing Homepage Manager now visibly changes the storefront.

## Component map

```text
HomepageRenderer
├── MarketplaceHome (MARKETPLACE)
│   ├── AnnouncementBar
│   ├── MarketplaceHeader
│   │   ├── Delivery location
│   │   ├── WMPC brand/account
│   │   ├── Category marketplace search
│   │   ├── Image search
│   │   ├── Voice search
│   │   ├── Wishlist / cart / notifications
│   │   └── MarketplaceNavigation
│   ├── MarketplaceHero
│   │   ├── CategorySidebar (always beside the slider, from 320px up)
│   │   ├── HeroCarousel (compact shared-height slider)
│   │   ├── HeroAdBanners (two sponsored cards below the row)
│   │   ├── LiveNow
│   │   └── VendorSubscriptions
│   ├── TrustServiceBar
│   ├── PopularCategories
│   ├── FeaturedProducts
│   ├── MoreProducts
│   ├── PromoShoppingCarousel        (web only — promotional campaign rail)
│   ├── AnnouncementsPanel
│   ├── PromotionalCards
│   ├── TopRatedVendors
│   ├── MobileBottomNavigation (fixed, safe-area, Menu sheet)
│   └── CartDrawer
└── ClassicHomepage (CLASSIC / MINIMAL / BOLD / EDITORIAL / DEALS)
```

## Promotional shopping carousel

Directly below **More products to explore**, `PromoShoppingCarousel` renders the
promotional campaign rail. It is web-only, backed by the existing banner
(`banner_ads` → `HOMEPAGE_CAROUSEL`) authority, and administrable from the
Super Admin homepage manager. Cards, validation rules, scheduling, accessibility
and tests are documented in [PROMOTIONAL_CAROUSEL.md](docs/modules/PROMOTIONAL_CAROUSEL.md).

## Existing WMPC data reused

- `/storefront/homepage` — active variant/configuration (drives template resolution)
- `/storefront/feed` — weighted real marketplace products
- `/products/categories` — category catalog
- `/livestreams` — live sessions and viewer counts
- `/announcements` and `/announcements/bar` — scheduled announcements, rotation and tracking
- `/wallet` — authenticated wallet balance
- Existing Redux authentication, cart, notifications and wishlist/vendor-follow mutations
- Existing `/search`, `/search/image`, browser voice search and location storage

Demo content is used only for non-category sections when an API is unreachable. Category navigation never uses demo rows: a valid empty catalog produces an empty state, and a failed request retains server-seeded data or offers retry.

## Default theme

WMPC Premium Marketplace (`MARKETPLACE`) is the fresh-install/offline default and the theme fresh seeds and `20261018130000_activate_premium_marketplace` activate. Alternative templates remain available in Homepage Manager.

## Admin configuration

The Prisma `HomepageTemplate` enum includes `MARKETPLACE`. The seeded **WMPC Premium Marketplace** config contains ordered/enabled sections and hero campaign content.

Admins can:

- Activate any template from the existing Homepage Manager (single-active enforced server-side).
- Enable or disable sections and move them up/down.
- Manage **multiple hero campaigns**: per-slide eyebrow, heading, description, CTA text/URL, image, active toggle and start/end schedule (`datetime-local` in the manager, `startAt`/`endAt` respected by the carousel).
- Continue managing scheduled top/lower announcements through the existing Announcement system.

Config writes use `PUT /api/v1/storefront/homepages/:id/config` and create an audit-log entry.

## Responsive behavior

### Desktop

- White, rounded **Shop by Category** sidebar beside the existing hero slider in one compact row at every width, including phones. The slider owns the shared row height (200px base, 220px at sm, 270px at md/lg, 300px at xl); the category list scrolls independently so expanding subcategories never stretches or covers the hero. Both existing sponsored banners remain below this row in a 96px phone / 108px sm+ band, side by side at every width.
- Category names, saved icons and active subcategories come from the server-seeded and client-refreshed `/products/categories` tree. Department names navigate to filtered products; chevrons expand real subcategories; **View All Categories** opens `/categories`. Empty, loading and failed catalog requests have explicit states, with retry and no demo-category padding.
- Dense marketplace header/navigation and wallet/account actions; unread notification badge. Live Now and subscriptions remain below the hero composition.
- Six-column trust bar and full-width product discovery rails remain below the hero.
- Popular Categories remains a separate discovery section; it is not a second hero sidebar.
- Promotional cards and the horizontally scrollable vendor list retain their existing section ordering.

### Mobile

- Compact location/action row and separate brand/account row.
- Stacked marketplace search plus equal image/voice controls.
- Below 768px the catalog stays in the same left-hand column beside the slider — it never stacks above it and is never hidden behind a tap. The column floors at 112px with tighter rows, smaller type and icons; every department, subcategory chevron and **View All Categories** remain reachable in the column's own scroll area, and the slider takes all remaining width. No category content is dropped on small screens.
- Column width is one fluid track, `clamp(112px, 23%, 320px)`: ~23% of the row, floored at 112px on phones and capped at 320px on ultra-wide screens (112px at 320–430px, 167px at 768px, 226px at 1024px, 316px at 1440px). The slider always takes the remaining width in the same row.
- The track is an **inline style**, not a Tailwind `grid-cols-[...]` utility. A stale service-worker-cached stylesheet previously left the markup referencing a track class the sheet did not define, so the grid fell back to one column and the catalog stacked above the slider. An inline track ships with the HTML and cannot drift from the stylesheet; the shell cache was bumped to `wmpc-shell-v3` to evict assets cached under v2.
- Departments render stroked **line icons** (`CategoryLineIcon` + `categoryLineIcon`, resolved by slug → slugified name → keyword) instead of emoji glyphs, which rendered inconsistently and not at all in some font stacks. Every one of the 31 published departments resolves to a distinct icon; only unrecognisable names get the neutral tag.
- Labels are responsive: phones show the curated short label so it fits the 112px column, md+ shows the full catalog name, and `title` always carries the full name. Names, slugs and destinations are never rewritten.
- Hero retains its scheduled campaigns, autoplay, previous/next arrows and indicators; touch-sized controls and fixed five-item bottom navigation with safe-area padding and a real Menu sheet (categories, live, subscriptions, wallet, orders, messages, notifications, wishlist, account).
- Phone slider height starts at 200px (220px at sm), with proportionally smaller copy, CTA, arrows and indicators sized for the narrower phone slider. Long admin campaign copy still wraps and grows the card instead of clipping. The dense desktop navigation is hidden on phones.
- The whole section is monotonic in width: 306px tall on phones (320–430), 338px at sm, 388px at md/lg and 418px at xl. The sponsored pair sits **two-across at every width** — stacking it on phones made the band alone 204px, taller than the 200px hero, which left the phone section taller than tablet.
- Height reductions are matched by tighter internals rather than clipping: copy padding/gaps, one-step-smaller md/xl heading, tighter description leading, a thinner indicator strip, 26px phone / 28px md category rows, and smaller sponsored-card eyebrow/heading/CTA. Touch targets on arrows and indicators are unchanged.

## Accessibility and performance

- Semantic landmarks and labelled navigation/carousel/icon controls; account menu closes on outside click/Escape; Menu sheet is an `aria-modal` dialog with scroll lock.
- Keyboard-focusable controls, real links/forms and responsive touch targets.
- Next/Image hero and product optimization, fixed aspect ratios and lazy below-fold imagery.
- API requests are parallelized; loading skeletons and empty states exist for dynamic sections.
- Initial homepage route remains a compact client bundle and the production build statically generates successfully.

## Validation

- Frontend TypeScript, changed-file ESLint and production Next.js build (340 pages): pass.
- Category/sidebar, category read-model, homepage hook and existing hero regression suites: 83 tests pass.
- `e2e/homepage-category-sidebar.spec.ts`: 4 browser tests pass, covering 320/375/430/640/768/1024/1280/1440px layouts, one category column beside the slider at every width (side-by-side, top-aligned, equal height, fluid 23% column within its 112–320px bounds), compact shared heights, no horizontal overflow or clipped hero copy, real link navigation, chevron expansion at 320px without moving or resizing the slider, View All Categories, arrows, indicators, autoplay and both banners.
- `tests/lib/categoryLineIcon.test.ts`: 6 tests cover distinct icons for all 31 departments, slugified-name and keyword fallbacks, the neutral last resort, and prototype-key safety.
- Live preview checked against the local reference category database (31 departments, 594 public category rows): `/` returns HTTP 200 and server-renders the catalog sidebar.
