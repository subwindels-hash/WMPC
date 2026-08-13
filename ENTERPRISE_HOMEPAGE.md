# WMPC Enterprise Marketplace Homepage Variant (HOMEPAGE 2)

## Purpose

`ENTERPRISE` is a flagship, enterprise-grade homepage variant for Windels Marketplace Community. It delivers the depth and organization of a major global marketplace (Best Buy-class UX structure) with original WMPC branding — one unified ecosystem for e-commerce, social commerce, livestream commerce, local marketplace, services, creators, digital products and AI shopping.

> **Everything you need. From people and businesses you can trust.**

## Multi-homepage system integration

- `HomepageTemplate` enum extended with `ENTERPRISE` (baseline regenerated + additive `ALTER TYPE ... ADD VALUE IF NOT EXISTS` migration for existing databases).
- Seeded **WMPC Enterprise Marketplace** homepage (inactive by default) with 20 ordered sections and hero config.
- `HomepageRenderer` renders `ENTERPRISE` → `EnterpriseHome`; the Homepage Manager activates/configures it like any other template. `/` follows the active template.

## Component architecture

```text
EnterpriseHome (admin-configurable section order)
├── AnnouncementBar (existing scheduled/rotating system)
├── EnterpriseHeader
│   ├── EnterpriseBrand / EnterpriseLocation
│   ├── GlobalSearch        — autocomplete (products/categories/stores/services/live),
│   │                          image search + voice search inside the bar,
│   │                          natural-language hints (e.g. "under ₦150,000" → maxPrice)
│   ├── NotificationBell / cart (CartDrawer) / AccountMenu (full item list)
│   └── EnterpriseNavigation — Shop/Categories mega menus, Deals, Livestream,
│                              Stores, Services, Discover, Sell on WMPC, Gift Cards, More
├── EnterpriseHero          — multi-slide campaigns, badges, secondary CTA, countdown
├── QuickCategories         — horizontal category carousel
├── FlashSale               — ⚡ live countdown from flash-sale end times
├── TodaysDeals             — SAVE %, old price, stock remaining, Add to Cart / Buy Now
├── TrendingNow             — ranked products + trending-search chips
├── PopularCategoryGrid     — visual category cards
├── RecommendedSection      — /storefront/recommendations/personalized for users, popular for guests
├── LiveShopping            — 🔴 live stream cards: seller, viewers, title, Join Live
├── BestSellers / NewArrivals / HighlyRated — ranked product rails
├── PopularStores           — logo, verification, rating, followers, Follow + Visit Store
├── NearbyMarketplace       — location-aware store list with distance badges
├── ServicesSection         — service providers (service/booking products)
├── CreatorSection          — creator profiles (leaderboard API when authenticated)
├── VideoShopping           — watch-and-shop video cards
├── DigitalMarketplace      — software/AI/courses/e-books/freelance services
├── FeaturedVendors         — /monetization/banners placements
├── GiftCardSection         — promotional gift card banner
├── TrustSections           — Shop with Confidence · Shop Safely · Payment options
├── ReviewsSection          — real reviews via /reviews/product/:id (demo fallback)
├── DiscoverSection         — blog posts + guides + news
├── AIShoppingAssistant     — floating "Ask Windels AI" (guest prompts / authed chat via /ai-copilot)
├── EnterpriseFooter        — 6-column enterprise footer
└── MobileEnterpriseNav     — sticky Home/Categories/Live/Search/Cart nav + menu & category sheets
```

## Existing WMPC data reused

`/storefront/feed`, `/storefront/homepage`, `/products/categories`, `/livestreams`, `/announcements` + `/announcements/bar`, `/search`, `/search/autocomplete`, `/search/trending`, `/search/voice`, `/search/image`, `/storefront/recommendations/personalized`, `/wallet`, `/reviews/product/:id`, `/blog/posts`, `/monetization/banners`, `/creator/leaderboard`, `/ai-copilot/sessions` + messages, and the existing Redux cart/wishlist/follow/notification surfaces. Demo content is used only when an API is unreachable; valid empty responses render designed empty states.

## Admin control

- The Homepage Manager lists the enterprise variant, activates it, toggles/reorders all 20 sections and edits hero campaigns (eyebrow, heading, description, primary + secondary CTA, image, promo badge, countdown, schedule, active) — no code changes required for merchandising.
- Announcements continue to be managed (and scheduled/rotated/targeted) through the existing Announcement system.

## Mobile

A purpose-built mobile experience: hamburger menu sheet, compact brand row, stacked search with in-bar image/voice controls, horizontal carousels for every product/stream/store rail, and a fixed bottom navigation (Home, Categories, Live, Search, Cart) with safe-area insets. Desktop mega menus and dense rails are removed, not shrunk.

## Accessibility & performance

- Semantic landmarks, ARIA labels on icon controls, keyboard-closeable menus/sheets/modals (Escape + outside click), aria-modal dialogs, focus-visible states, reduced-motion-friendly subtle animations.
- Next/Image optimization, lazy below-fold imagery, per-section skeletons, parallelized API requests, debounced autocomplete, client-side personalization fallbacks.

## Validation

- Frontend TypeScript: pass · changed-file ESLint: pass · production build: pass.
- Enterprise homepage contracts: 11/11 · marketplace homepage contracts: 8/8 · full backend suite: 1643 passed.
- Prisma baseline check: pass (regenerated with the `ENTERPRISE` enum value).
- Live dev preview: full component tree compiles (838 modules) and `/` responds HTTP 200.
