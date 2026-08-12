# WMPC Sourcing Marketplace Homepage Variant (HOMEPAGE 4)

## Purpose

`SOURCING` is the 1688-inspired flagship homepage for Windels Marketplace Community. It recreates the *sourcing and marketplace-discovery architecture* of a major B2B/B2C marketplace — category sidebar + promo hero + account panel, wholesale direct, manufacturer discovery, global sourcing, live commerce — entirely with original WMPC branding, components and data.

> **Whatever you need, find it on Windels Marketplace Community.**

No 1688/other-brand logos, colors, graphics, wording or assets are used anywhere (enforced by contract tests).

## Multi-homepage system integration

- `HomepageTemplate` enum extended with `SOURCING` (baseline regenerated + additive `ALTER TYPE ... ADD VALUE IF NOT EXISTS` migration).
- Seeded **WMPC Sourcing Marketplace** homepage (inactive by default) with 15 ordered sections and hero config.
- `HomepageRenderer` renders `SOURCING` → `SourcingHome`; the Homepage Manager activates it and toggles/reorders all 15 sections. `/` follows the active template.

## Component architecture

```text
SourcingHome (15 admin-configurable sections)
├── AnnouncementBar            (existing scheduled/rotating system)
├── SourcingHeader             — WINDELS / MARKETPLACE COMMUNITY logo · 4-mode search
│   │                            [Search][📷 Image][🎙 Voice][✨ Ask Windels AI] · language
│   │                            selector · currency selector · Help · Become a Seller ·
│   │                            🔔 notifications · messages · wishlist · cart · account
├── SourcingNavigation         — horizontal nav strip: Products, Wholesale, Retail, Vendors,
│                                Manufacturers, Deals, Flash Sale, New Arrivals, Livestream,
│                                Creators, Services, Nearby (+ horizontal scroll)
├── SourcingHero (3-column)    — CategorySidebar (13 departments + fly-out mega submenus) ·
│                                SourcingCarousel (pause/swipe/dots) · AccountPanel
│                                (guest: Sign In/Create Account/Become a Seller + benefits;
│                                 user: quick links + order status)
├── QuickServices              — 10 quick-service icons (verified sellers, wholesale, flash,
│                                shipping, payments, protection, new arrivals, local, live, sell)
├── FlashDeals                 — ⚡ countdown + claim progress (shared component)
├── LiveTabsSection            — 🔴 Live Now / Starting Soon / Popular / Following
├── CommerceTrending           — 🔥 Trending + popular searches
├── WholesaleDirect            — MOQ, unit price, bulk discount, supplier rating, lead time,
│                                availability, Buy Wholesale / Contact Supplier / Request Quote
├── Manufacturers              — factory cards: capacity, years active, rating, response rate,
│                                View Factory / Contact / Request Quote
├── VerifiedSellers            — ✓ seller cards: rating, followers, response rate, Visit Store
├── CommerceNewArrivals        — filterable new arrivals rail
├── DealsByCategory            — Fashion/Electronics/Home/Beauty/Automotive/Agriculture deal blocks
├── RecommendedSection         — personalized API for users / "Popular on WMPC" for guests
├── ShopLocal                  — 📍 nearby stores with distance + open status (shared component)
├── GlobalSourcing             — 10 markets (NG, GH, KE, ZA, US, GB, CN, AE, IN, TR) with seller
│                                counts, shipping, delivery estimates and currencies
├── CreatorSection             — creator profiles + featured products
├── SellerCTA                  — "Start Selling on Windels" recruitment with 9 benefits
├── PromoBannerStrip           — admin-managed promotion banner placement
├── SourcingFooter             — 6-column enterprise footer + app downloads
└── MobileSourcingNav          — fixed 6-tab bottom nav: Home · Categories · Live ·
                                 ✨ AI Search (raised center) · Cart · Account, safe-area insets
```

## Multi-currency & multi-language (seams)

`preferences.ts` stores `wmpc:currency` and `wmpc:lang` in localStorage with UI selectors in the header. Prices format via `formatMoney()` against a LIVE rate table: on first use the app fetches WMPC's reference rates from `GET /currency/rates` (1h localStorage cache, `wmpc:prefs-changed` re-render) and falls back to the static demo table when the API is unreachable. Rates are display-only — money movement always runs in NGN through the payment/settlement engines. Copy is currently English; the selector + centralized label architecture is the i18n integration point.

## Existing WMPC data reused

`/storefront/feed`, `/storefront/homepage`, `/products/categories`, `/livestreams` (incl. `SCHEDULED`), `/announcements` + bar, `/search/trending`, `/search/voice`, `/search/image`, `/storefront/recommendations/personalized`, `/wallet`, `/monetization/banners`, plus the existing cart/wishlist/follow/notification surfaces and the `/ai-copilot` assistant. Wholesale offers and manufacturers are derived from real feed vendors/products when available; demo data is used only when APIs are unreachable.

## Admin control

- Homepage Manager: activate, toggle/reorder all 15 sections, edit hero campaigns (eyebrow, heading, description, CTA, image, schedule).
- Announcements, banners, flash sales and vendor placements remain managed by their existing admin systems.
- Structure is data-driven (`config.sections[]`), so future layouts need no source changes.

## Mobile

Purpose-built: hamburger menu sheet, category sheet, swipeable hero, horizontal carousels, full-width search with image/voice controls, and the 6-tab bottom navigation with a raised ✨ AI Search center button.

## Accessibility & performance

- Semantic landmarks, ARIA roles/labels, keyboard-dismissable menus/sheets/carousels, focus states, touch-sized targets.
- Next/Image optimization, lazy below-fold imagery, per-section skeletons, parallel API requests.

## Validation

- Frontend TypeScript: pass · changed-file ESLint: pass · production build: pass.
- Sourcing homepage contracts: 11/11 · commerce 11/11 · enterprise 11/11 · marketplace 8/8 · full backend suite: 1665 passed.
- Prisma baseline check: pass (regenerated with the `SOURCING` enum value).
- Live dev preview: full tree compiles (482 modules) and `/` responds HTTP 200 (verified with the SOURCING fallback active).
