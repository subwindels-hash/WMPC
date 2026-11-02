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
│   ├── MobileCategoryScroller
│   ├── MarketplaceHero
│   │   ├── CategorySidebar
│   │   ├── HeroCarousel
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

Demo content is used only when an API is unreachable. A valid empty API response produces a designed empty state.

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

- Four-area hero composition: category sidebar, hero, Live Now, subscriptions.
- Dense marketplace header/navigation and wallet/account actions; unread notification badge.
- Six-column trust bar and product rail; Popular Categories render as a compact sidebar grid.
- Popular Categories and Announcements flank Featured Products.
- Four promotional cards and horizontally scrollable vendor list with desktop scroll arrows.

### Mobile

- Compact location/action row and separate brand/account row.
- Stacked marketplace search plus equal image/voice controls.
- Horizontal category and live-stream scrollers.
- Hero stacks its text block and product artwork without overlap; touch-sized carousel arrows.
- Touch-sized controls and fixed five-item bottom navigation with safe-area padding and a real Menu sheet (categories, live, subscriptions, wallet, orders, messages, notifications, wishlist, account).
- Desktop category sidebar and navigation are removed rather than shrunk.

## Accessibility and performance

- Semantic landmarks and labelled navigation/carousel/icon controls; account menu closes on outside click/Escape; Menu sheet is an `aria-modal` dialog with scroll lock.
- Keyboard-focusable controls, real links/forms and responsive touch targets.
- Next/Image hero and product optimization, fixed aspect ratios and lazy below-fold imagery.
- API requests are parallelized; loading skeletons and empty states exist for dynamic sections.
- Initial homepage route remains a compact client bundle and the production build statically generates successfully.

## Validation

- Frontend TypeScript: pass.
- Changed-file ESLint: pass.
- Production Next.js build: pass (165 routes).
- Marketplace homepage contracts: 8/8 tests pass (template resolution, sections, real APIs, mobile nav + Menu sheet, scheduled hero campaigns, admin registration, hero artwork).
- Storefront + announcement contract suites: 15/15 pass.
- Live dev preview: Next.js compiles `/` and responds HTTP 200.
