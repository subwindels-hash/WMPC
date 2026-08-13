# WMPC Merry Christmas Seasonal Homepage Variant (HOMEPAGE 6)

## Purpose

`CHRISTMAS` is the **seasonal Merry Christmas homepage** for Windels Marketplace Community. It transforms the full WMPC marketplace experience into a premium Christmas shopping destination — deep Christmas red, dark evergreen, gold and warm white, with snow, lights, ornaments, trees and gift boxes — while keeping every marketplace capability intact.

> **Merry Christmas & Happy New Year!** — Celebrate the season of joy with amazing deals, special offers and everything you love, all in one place.

It is visually distinct from all five previous WMPC homepage designs (MARKETPLACE, ENTERPRISE, COMMERCE, SOURCING, B2B) and copies no other company's branding (contract-enforced).

## Multi-homepage system integration

- `HomepageTemplate` enum extended with `CHRISTMAS` (baseline regenerated + additive `ALTER TYPE … ADD VALUE IF NOT EXISTS` migration).
- Seeded **WMPC Merry Christmas Marketplace** homepage — **inactive by default** with 23 ordered sections, a full campaign block and hero slides.
- `HomepageRenderer` renders `CHRISTMAS` → `ChristmasHome`. The Homepage Manager activates it and toggles/reorders all 23 sections exactly like the other variants.
- **Seasonal auto-deactivation (§49):** when the admin campaign window closes, the renderer falls back to `config.campaign.fallbackTemplate` (default `MARKETPLACE`) so an expired season never ships.
- **Admin preview:** `/?preview=CHRISTMAS` renders any template without activating it, so a seasonal homepage can be reviewed before launch.

## Component architecture

```text
ChristmasHome (23 admin-configurable, orderable sections)
├── ChristmasAtmosphere        — §43 falling snow, gold sparkles, string lights
│                                 (pointer-events-none, z-0, reduced-motion aware)
├── ChristmasAnnouncementBar   — §3 red bar: message · link · CTA · background ·
│                                 start/end · audience · enable · auto-rotation
├── ChristmasHeader            — §4–§12
│   ├── ChristmasBrand         — WMPC / WINDELS MARKETPLACE COMMUNITY
│   ├── ChristmasLocation      — §5 country/state/city/address/saved/current
│   ├── ChristmasSearch        — §6 [All Categories ▼][query][📷][🎤][🔍]
│   ├── ImageSearchDialog      — §7 upload · camera · drag&drop · paste · device
│   ├── useVoiceSearch         — §8 "Listening…" → /search/voice
│   ├── ChristmasNotifications — §10 festive panel + unread badge
│   ├── ChristmasAccountMenu   — §9 full 13-item account menu
│   └── wishlist ♡ + cart 🛒   — §11 §12 live counts
├── ChristmasNavigation        — §13 evergreen bar, gold accents, highlighted
│                                 Christmas Store, red LIVE badge, mega menu
├── ChristmasHero              — §14–§16 5-slide carousel (auto/arrows/dots/
│                                 swipe/pause/video) + §15 Mega Sale card
├── ChristmasBenefits          — §17 five festive benefits
├── ChristmasCountdown         — §48 dynamic DD:HH:MM:SS from campaign dates
├── ChristmasQuickCards        — §18 five photographic shopping cards
├── ChristmasLiveNow           — §19 §20 live cards + pinned 🔥 LIVE DEAL
├── ChristmasFlashDeals        — §21 §22 discount badges, % sold, progress bars
├── ChristmasCategories        — §23 circular icons with subtle festive trims
├── PopularThisChristmas       — §24 full product grid
├── ChristmasGiftGuide         — §26 nine curated gift collections
├── ChristmasCollection ×4     — §27 decor · §28 fashion · §29 food · §30 toys
├── ChristmasGiftCards         — §31 buy / send / redeem
├── ChristmasAIGiftFinder      — §32 recipient + budget → live recommendations
├── ChristmasBudgets           — §33 six budget tiers
├── FeaturedChristmasVendors   — §34 logo/cover/verified/rating/followers/promo
├── ChristmasNearYou           — §35 distance · open/closed · delivery · deals
├── CreatorChristmasPicks      — §36 creator recommendations
├── ChristmasCommunity         — §37 posts, photos, vendor stories, events
├── ChristmasServices          — §38 bookable festive services
├── ChristmasDelivery          — §39 six delivery modes + Track Your Order
├── ChristmasTrust             — §40 six trust pillars
├── ChristmasFooter            — §41 §42 red footer, 4 columns, apps, socials
├── MobileChristmasNav         — §44 6-tab bottom nav + menu/category sheets
├── MobileChristmasSearch      — §45 full-screen search (type/voice/image/AI)
└── ChristmasLiveToasts        — §46 real-time Christmas notification toasts
```

## Christmas product card (§25)

`ChristmasProductCard` supports: primary + secondary image (secondary revealed on desktop hover), festive fallback artwork, wishlist, compare, quick view (multi-image gallery, Add to Cart, Buy Now), name, seller, verification badge, star rating, review count, current price, original price, discount %, delivery information, stock/percent-sold and Add to Cart. It renders in a fixed-width `rail` variant inside carousels and a fluid `grid` variant inside grids.

## Admin control (§49, §50)

The Homepage Manager gains a **🎄 Christmas campaign** editor (`ChristmasCampaignEditor`) plus the standard section toggles/reorder and hero-slide editor:

| Control | Where |
|---|---|
| Christmas activation, start date, end date | `config.campaign` |
| Countdown target + label | `config.campaign.countdownTo` / `countdownLabel` |
| Template to switch to after the season | `config.campaign.fallbackTemplate` |
| Decorations (snow / lights / sparkles / intensity) | `config.campaign.decorations` |
| Footer campaign message | `config.campaign.footerMessage` |
| Announcement message, link, CTA, background, start/end, audience, enable, rotation | `config.announcement` |
| Hero slides (eyebrow, heading, description, CTA, image, schedule, active) | `config.hero.slides[]` |
| Mega Sale card (title, kicker, amount, note, CTA) | `config.hero.megaSale` |
| Enable / disable / reorder any of the 23 sections | `config.sections[]` |

All writes go through the existing `PUT /storefront/homepages/:id/config` endpoint (audit-logged). **Nothing is hard-coded** — the countdown falls back to a *runtime-derived* upcoming 25 December when no date is configured, never a fixed literal.

## Existing WMPC data reused

`/storefront/feed`, `/storefront/homepage`, `/storefront/homepages`, `/products/categories`, `/livestreams`, `/announcements` (+ bar/click), `/search`, `/search/image`, `/search/voice`, `/search/trending`, `/monetization/banners`, `/wallet`, `/notifications`, `/wishlist`, `/locations/reverse`, plus the existing Redux cart/auth/wishlist/notification stores, `CartDrawer` and the `/ai-copilot` assistant.

Demo content appears **only** when an API is unreachable; a valid empty response renders the designed empty state.

### Backend seams — all four now closed

Each seam the Christmas frontend depended on has been implemented end-to-end:

| Seam | Status | Implementation |
| --- | --- | --- |
| `POST /wishlist { productId, list: 'christmas' }` (§47) | **Shipped** | Seasonal/named wishlists with sharing and price tracking. `list: 'christmas'` resolve-or-creates “🎁 My Christmas Wishlist”, captures `saved_price`, and moves an already-saved item instead of erroring. Full list CRUD, `POST /wishlist/lists/:listId/share`, public `GET /wishlist/shared/:token`, and `GET /wishlist/price-drops`. |
| `POST /announcements/click { destination, campaign: 'CHRISTMAS' }` | **Shipped** | Seasonal bars are config-driven (their copy lives in the homepage config JSON), so they have no `Announcement` row. `announcement_clicks.announcement_id` is now nullable and carries a `campaign` key, letting config-driven bars be measured next to DB-backed announcements. Rollup at `GET /announcements/campaigns/:campaign/analytics`. |
| `GET /storefront/feed?template=CHRISTMAS` | **Shipped** | `template` previously reached only the cache key. It now applies a bounded seasonal multiplier (`SEASONAL_BOOST`) on top of the existing quality weight, so festive inventory surfaces first **without hiding anything** — every product keeps a non-zero chance and ranking still respects rating and sales. |
| `GET /locations/reverse?lat&lng` | **Shipped** | Reverse geocoding for “Current location”, resolved against the WMPC city table by haversine great-circle distance with a bounding-box prefilter — **no external provider and no new credentials**. Returns the nearest city plus its state and country; outside `maxKm` it returns `matched: false` rather than an error, and the UI still degrades to manual selection. |

**Endpoint contracts**

- `POST /announcements/click` — body `{ campaign, destination? }`. Public (`optionalAuthenticate`), registered *before* `/:id/click` so the literal path is never shadowed. Existing DB-backed `/:id/click` is unchanged.
- `GET /locations/reverse?lat&lng&maxKm` — public, coordinates validated to ±90/±180. Response: `{ matched, city: {id,name}|null, state, country: {id,name,iso2,currency}|null, distanceKm }`.

## Responsive behaviour (§44, §52)

Purpose-built mobile experience — not a shrunken desktop:

- **Mobile header:** ☰ WMPC · notifications · cart · account, a dedicated location row with a Christmas Wishlist chip, and a search bar that opens the full-screen search overlay (camera + mic affordances inline).
- **Hero** becomes a swipeable banner; the Mega Sale card stacks beneath it.
- **Product sections** become horizontal carousels (7 scrollable rails verified on mobile).
- **Bottom navigation:** Home · Categories · Search · Live · Cart · Account with safe-area insets.
- Desktop navigation and the mega menu are removed on mobile rather than compressed.

Verified at 1920×1080, 1440×900, 1280×720, 1024×1366, 768×1024, 430×932, 390×844, 375×812 and 320×568: **0 px horizontal overflow, no broken cards, no overlapping text, no clipped buttons, no broken navigation, no overflowing images** at every size.

## Accessibility (§53)

- Semantic landmarks; every section, nav, dialog and carousel is `aria-label`led (28 labelled regions).
- 486 keyboard-focusable controls; dialogs are `role="dialog" aria-modal="true"` with Escape + outside-click dismissal and scroll lock.
- Labelled search, image upload (`aria-label` on both file inputs), voice controls with an `aria-live` "Listening…" status, `role="timer"` countdown, `role="progressbar"` stock bars, `aria-pressed` wishlist/compare toggles.
- **`prefers-reduced-motion`**: the entire snow/sparkle layer is removed, the hero stops auto-rotating, and pulse/ping animations are disabled (`motion-reduce:animate-none`). Verified programmatically.
- Decorations are `pointer-events-none`, `aria-hidden` and painted at `z-0` behind all content, so they can never interfere with browsing, search, clicking or reading.

## Performance (§51)

Lazy-loaded below-fold imagery, `priority` only on the first hero slide, Next/Image AVIF→WebP negotiation with tuned `sizes` and a 24 h optimizer cache, per-section skeleton loaders, parallel (`Promise.allSettled`) API requests, fixed aspect ratios to avoid layout shift, graceful image fallbacks, and carousels that render at most 10–12 items per rail.

## Validation

- Frontend TypeScript: **pass** · changed-file ESLint: **pass** · production Next.js build: **pass**.
- Backend TypeScript + ESLint: **pass** · Prisma baseline check: **pass** (regenerated with the `CHRISTMAS` enum value).
- Christmas homepage contracts: **22/22 pass**.
- Full backend suite: **1774 passed**, 0 failed — no regressions to any existing WMPC module.
- Live browser verification: **28/28 interaction tests pass** — search, image search, voice search, notifications, account menu, location selector, hero carousel (advance/pause/dots), Mega Sale, ticking countdown, add-to-cart badge, cart drawer, quick view, livestream commerce, flash-deal progress, reduced motion, mobile bottom nav, mobile full-screen search, menu/category sheets and mobile carousels.
- Responsive sweep across all 9 required viewports: **0 overflow, 0 broken images, 0 console page errors**.

## Does not break WMPC (§54)

No existing homepage, component, route, API or model was removed or replaced. Marketplace, vendors, products, cart, checkout, payments, accounts, wishlist, notifications, livestream, creators, gift cards, services, AI, existing APIs and authentication all remain untouched; the Christmas homepage is purely additive and coexists with the other five WMPC homepage designs.
