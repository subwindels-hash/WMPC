# WMPC Global B2B/B2C Marketplace Homepage Variant (HOMEPAGE 5)

## Purpose

`B2B` is the Alibaba-inspired flagship homepage for Windels Marketplace Community. It reproduces the *marketplace architecture* of a major global B2B/B2C platform — top utility bar, search-first header, dense category navigation, promotional carousel, flash deals, vendor/manufacturer discovery, wholesale, RFQ sourcing, inspiration, local marketplace — entirely with original WMPC branding, components and data.

> **Buy. Sell. Source. Connect.** — Everything you need, one marketplace.

No Alibaba branding, colors, wording, assets or source are used anywhere (contract-enforced).

## Multi-homepage system integration

- `HomepageTemplate` enum extended with `B2B` (baseline regenerated + additive `ALTER TYPE ... ADD VALUE IF NOT EXISTS` migration).
- Seeded **WMPC Global B2B Marketplace** homepage (inactive by default) with 25 ordered sections and hero config.
- `HomepageRenderer` renders `B2B` → `B2BHome`; the Homepage Manager activates it and toggles/reorders all 25 sections. `/` follows the active template.

## Component architecture

```text
B2BHome (25 admin-configurable sections)
├── AnnouncementBar           (existing scheduled/rotating system)
├── B2BHeader
│   ├── UtilityBar            — Welcome · Sell on WMPC · Become a Vendor/Manufacturer ·
│   │                           Affiliate Program · Business Solutions | Help Center · Track
│   │                           Order · Language · Currency · Ship To · Download App
│   ├── B2BBrand              — WINDELS / MARKETPLACE COMMUNITY
│   ├── B2BSearch             — mode tabs (AI Search / Products / Vendors / Services /
│   │                           Livestreams) + text 📷 image 🎙 voice in the bar, image PASTE
│   │                           support, natural-language price/location hints
│   └── account / orders / messages / notifications / favorites / cart (Sign In + Join Free)
├── B2BNavigation            — primary nav + All Categories mega menu (9 columns incl.
│                              Industrial, Agriculture, Solar/Renewable, Business) + Featured
├── B2BHero                  — campaign carousel (touch swipe, dots, arrows)
├── QuickLinks               — 12 compact marketplace links (Flash, Top Deals, New, Best,
│                              Trending, Local, Verified, Live, Wholesale, Dropshipping, Custom, Services)
├── FlashDeals               — ⚡ countdown + claim progress (shared)
├── LiveTabsSection          — 🔴 Live Now / Starting Soon / Popular / Following
├── CategoriesForYou         — dense 8-column category grid
├── CommerceTrending         — 🔥 Trending + popular searches
├── CommerceBestSellers      — Top Deals ranked by sales
├── CommerceNewArrivals      — filterable new arrivals
├── VerifiedSellers          — vendor cards: Visit Store / Follow / Message surface
├── Manufacturers            — capacity, years, response rate, Request Quote
├── WholesaleDirect          — MOQ, bulk discount, lead time, Buy Wholesale / Contact / Quote
├── RfqSection               — "Need Something Custom?" RFQ form (name, description, quantity,
│                              target price, location, specs, deadline) — POST /marketplace/rfq seam
├── ShopWithPhoto            — "Shop With a Photo" visual-search marketing section
├── VoiceShopping            — "Just Ask WMPC" voice-search section
├── ShopLocal                — 📍 nearby vendors (distance, open status)
├── ShopNigeria              — 🇳🇬 local marketplace: Made in Nigeria, agriculture, fashion, food
├── Inspiration              — Product Inspiration cards (home/fashion/business/gift/tech/agro)
├── LiveTabsSection (Live Now)
├── ServicesSection          — services marketplace
├── RecommendedSection       — personalized API for users / popular for guests
├── FrequentlySearched       — dynamic terms from /search/trending
├── CommerceTrust + Delivery — Shop with Confidence + logistics
├── AppPromo                 — mobile app download promo
├── B2BFooter                — 6-column enterprise footer + security/payment/country badges
└── MobileB2BNav             — 6-tab bottom nav: Home · Categories · Live · ✨ AI Search · Cart ·
                               Account, menu + category sheets, safe-area insets
```

## RFQ seam (documented interface)

The RFQ form validates and posts to `POST /marketplace/rfq` (target shape: `productName, description, quantity, targetPrice, location, specs, deadline`) — the endpoint for vendor matching, quote collection and notification. Until the endpoint ships, requests persist locally (`wmpc:rfq-drafts`) so the flow is fully functional; the existing `/b2b-quotes` system covers account-scoped B2B quotes.

## Search architecture

- Modes route to `/search` with `type=products|vendors|services|livestreams` and `ai=1` params (documented interface for the results page).
- Text + image paste + voice combine (multimodal): pasted images attach to the current query and submit through `/search/image`.
- Voice routes through `/search/voice` with Web Speech transcription; natural-language hints (under/over ₦X) become price filters.

## Existing WMPC data reused

`/storefront/feed`, `/storefront/homepage`, `/products/categories`, `/livestreams`, `/announcements` + bar, `/search/trending`, `/search/voice`, `/search/image`, `/storefront/recommendations/personalized`, `/wallet`, `/monetization/banners`, plus cart/wishlist/follow/notification surfaces and the `/ai-copilot` assistant. Demo data only when APIs are unreachable.

## Admin control

Homepage Manager: activate, toggle/reorder all 25 sections, edit hero campaigns. Announcements, banners, flash sales and vendor placements stay with their existing admin systems. Structure is data-driven (`config.sections[]`).

## Validation

- Frontend TypeScript: pass · changed-file ESLint: pass · production build: pass.
- B2B homepage contracts: 11/11 · sourcing 11/11 · commerce 11/11 · enterprise 11/11 · marketplace 8/8 · full backend suite: 1676 passed.
- Prisma baseline check: pass (regenerated with the `B2B` enum value).
- Live dev preview: full tree compiles (491 modules) and `/` responds HTTP 200 (verified with the B2B fallback active).
- Fixed a latent admin bug found during this pass: COMMERCE/SOURCING/B2B section editors are now shown in the Homepage Manager conditional.
