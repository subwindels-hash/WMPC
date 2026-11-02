# WMPC Marketplace Commerce Homepage Variant (HOMEPAGE 3)

## Purpose

`COMMERCE` is the Amazon-inspired flagship homepage for Windels Marketplace Community. It recreates the *shopping experience and information architecture* of a major global marketplace — search-first header, category mega menu, promotional hero, dense deals/product rails, recommendations, vendor/local discovery — entirely with original WMPC branding, components and data.

> **Shop Everything. Discover More. Connect With Everyone.**

No Amazon branding, colors, assets, wording or source code are used anywhere.

## Multi-homepage system integration

- `HomepageTemplate` enum extended with `COMMERCE` (baseline regenerated + additive `ALTER TYPE ... ADD VALUE IF NOT EXISTS` migration).
- Seeded **WMPC Marketplace Commerce** homepage (inactive by default) with 23 ordered sections and hero config.
- `HomepageRenderer` renders `COMMERCE` → `CommerceHome`; the Homepage Manager activates it and toggles/reorders all 23 sections, exactly like the other variants. `/` follows the active template.

## Component architecture

```text
CommerceHome (23 admin-configurable sections, orderable)
├── AnnouncementBar          (existing scheduled/rotating system)
├── CommerceHeader           — logo · Deliver-to location · search (All Categories ▼ +
│   │                          image 📷 + voice 🎤 inside the bar) · 🔔 notifications ·
│   │                          cart badge · full Account menu (§9)
│   └── MobileSearchOverlay  — full-screen mobile search: Speak / Search by image / Type / Ask AI
├── CommerceNavigation       — dark strip: ☰ All Categories mega menu (13 departments incl.
│                              Animals & Livestock with moderation rules) + Today's Deals,
│                              Best Sellers, New Arrivals, Live, Vendors, Services, Gift Cards,
│                              AI Shopping, Sell on WMPC, Become a Creator, Community, Help
├── CommerceHero             — rotating campaigns, prev/next/dots, pause/resume, touch swipe
├── QuickCategoryCards       — Deals of the Day / Electronics / Fashion / Local Vendors
├── LiveTabsSection          — 🔴 Live Now · Starting Soon · Popular · Following (real stream statuses)
├── FlashDeals               — ⚡ countdown + claim progress bar + stock remaining
├── TodaysDeals              — SAVE %, old price, stock, Add to Cart / Buy Now (enterprise deal grid)
├── CommerceCategoryGrid     — Shop by Category
├── CommerceBestSellers      — ranked by sales
├── CommerceTrending         — 🔥 Trending + popular searches
├── RecommendedSection       — personalized API for users / "Popular on WMPC" for guests
├── ContinueShopping         — /storefront/recently-viewed (hidden when empty)
├── BuyAgain                 — derived from /orders items (hidden when empty)
├── VendorSpotlight          — Popular Stores + Featured Vendors (/monetization/banners)
├── ShopLocal                — 📍 distance, Open now/Closed, delivery estimate, Visit Store
├── VendorStories            — story bubbles + full-screen story viewer (progress bars, pause, tap)
├── CreatorSection           — creator profiles + featured product
├── AIShoppingSection        — "Shop Smarter With Windels AI" prompt + Find/Compare/Best Deal/
│   │                          Nearby/Ask AI actions + live 3-product comparison table
├── CommerceServices         — bookable service providers
├── CommerceDigital          — software/AI/templates/courses/e-books/music/graphics
├── CommerceFood             — 🍲 food vendors with delivery time + Order Now (FOOD products)
├── CommerceAgriculture      — 🐄 livestock/poultry/fish/seeds/equipment with moderation note
├── GiftCardSection          — buy/send/redeem gift cards
├── CommerceTrust            — verified vendors, secure payments, buyer protection, returns, ratings,
│                              moderation, tracking, support
├── CommercePayments         — admin-configured payment providers (no hard-coding)
├── CommerceDelivery         — same-day/scheduled/local/nationwide/vendor/pickup/tracking
├── CommerceFooter           — 5-column enterprise footer + app downloads + payments
└── MobileCommerceNav        — fixed 6-tab bottom nav: Home · Categories · Search · Live · Cart · Account
```

## Existing WMPC data reused

`/storefront/feed`, `/storefront/homepage`, `/products/categories`, `/livestreams` (incl. `SCHEDULED` for Starting Soon), `/announcements` + bar, `/search/trending`, `/search/voice`, `/search/image`, `/storefront/recommendations/personalized`, `/storefront/recently-viewed`, `/orders` (Buy Again), `/wallet`, `/monetization/banners`, and the existing cart/wishlist/follow/notification surfaces plus the `/ai-copilot` assistant.

Demo content is used **only** when an API is unreachable; valid empty responses produce designed empty states (personal sections hide entirely when there is no data).

## Admin control

- Homepage Manager: activate the variant, toggle/reorder all 23 sections, edit hero campaigns (eyebrow, heading, description, CTA, image, schedule).
- Announcements, banners, flash sales, deals and vendor placements remain managed by their existing admin systems.
- Section structure is data-driven (`config.sections[]`), so future homepage layouts need no source changes.

## Mobile

Purpose-built: hamburger menu sheet, full-screen search overlay (speak / image / type / AI), swipeable hero, horizontal carousels, category sheet, and a fixed six-tab bottom navigation with safe-area insets.

## Accessibility & performance

- Semantic landmarks, ARIA labels/roles (tabs, dialogs, carousels), Escape/outside-click dismissal, focus states, touch-sized targets.
- Next/Image optimization, lazy below-fold imagery, per-section skeletons, parallel API requests, debounced search, hidden-when-empty personal sections.

## Validation

- Frontend TypeScript: pass · changed-file ESLint: pass · production build: pass.
- Commerce homepage contracts: 11/11 · marketplace 8/8 · enterprise 11/11 · full backend suite: 1654 passed.
- Prisma baseline check: pass (regenerated with the `COMMERCE` enum value).
- Live dev preview: full tree compiles and `/` responds HTTP 200 (verified with the COMMERCE fallback active).
