# WMPC — Architecture Decision Log

This file is the running record of architecture decisions per session, in the format required by `CLAUDE.md` §7 (Naming conventions · Architectural decisions · Libraries selected · Design patterns · Security decisions · Database decisions · API standards · Folder organization · Future considerations). Earlier-session decisions are summarised from `SESSION_TRACKER.md`; new sessions append below.

---

## Session 4 — Marketplace Frontend: Storefront & Vendor Experience (Steps 26–35)

- **Naming conventions**
  - Backend service/controller/route files are domain nouns: `storefront.service.ts`, `vendorStore.service.ts`, `financialOverview.service.ts`.
  - New enums are SCREAMING_SNAKE: `HomepageTemplate` (CLASSIC/MINIMAL/BOLD/EDITORIAL/DEALS), `StoreSettingCategory` (the 12 spec §14 categories).
  - API routes are kebab-case: `GET /storefront/homepage`, `GET /storefront/homepages`, `GET /storefront/feed`, `GET /storefront/products/:id/recommendations`, `PUT /storefront/homepages/:id/activate`, `GET /store/settings[/:category]`, `GET /admin/financial-overview`.
  - Frontend domain folders: `components/storefront/`, `components/cart/`, `components/store/`; one Redux slice per domain (`cartSlice.ts`).

- **Architectural decisions**
  1. **Multi-homepage as data, not code.** The 5 templates are rows in `homepages` with an `is_active` flag. Single-active is enforced inside a Prisma transaction (clear-all → set-one) so an admin can switch the storefront template without a deploy. Resolution order: active → default → first non-archived.
  2. **Weighted random shuffle is a pure, cached algorithm.** `computeWeight(product)` = rating + log-scaled sales/reviews (floored so every product is discoverable); `weightedShuffle(products, rng)` does weighted sample-without-replacement and is exported + unit-tested (permutation, distribution bias, randomness preserved). `getStorefrontFeed` caches the ordered id list ~30s so a single page render is stable while each visit re-rolls — satisfying the spec's "cached shuffle, fresh on every reload" and "boosting high-rated/high-conversion products while preserving randomness."
  3. **Extend-don't-rebuild everywhere.** `/products` and `/products/[id]` were enriched in place (sort/price/pagination/geo seam; gallery/recommendations/food attributes/location indicator/add-to-cart). The Admin and Super Admin dashboards gained `FinancialOverview` + `LocationSystemControls` widgets instead of new dashboards (same extend pattern Session 2 used). Checkout reuses the existing `POST /orders` endpoint once per vendor group (multi-vendor cart splitting) — no new order API.
  4. **Cart is client-side.** Redux slice + localStorage persistence, multi-vendor aware (`groupCartByVendor`). The server `cart_sessions` table + abandoned-cart recovery jobs are Session 8 (Steps 90–95) and will reuse this same shape — no parallel cart service is built now.
  5. **Versioned seams for future modules — never partial builds.**
     - Gift-card input is a UI seam; the code is captured on the order via `composeOrderNotes` (redemption owned by the Gift Card Platform, Session 25). The payment enum is deliberately unchanged.
     - `food_attributes` JSON on `products` (Mega Prompt §11 checklist); the full Food Vendor operational system is Session 5.
     - `validateShippingZone` already existed (Session 3 seam); Session 4 wires it into `createOrder` so checkout rejects out-of-zone addresses. The full hierarchical engine is Session 10.
     - The `LocationControlPanel` stores the vendor's display/shipping intent inside the `DELIVERY` store-setting category; the Session 10 Location Control Module consumes it. The `LocationIndicator` stores the customer's chosen location client-side only (no IP).
  6. **Financial overview is pure aggregation.** `getFinancialOverview` aggregates existing Order/EscrowLedger/WalletLedger/CommissionRecord models; `deriveFinancialMetrics` is a pure, unit-tested helper computing net revenue (commission), AOV, and refund rate with rounding.

- **Libraries selected:** no new runtime dependencies — reused Express, Prisma, Zod, Redux Toolkit, axios, react-hot-toast, recharts. Added `typescript-eslint` (devDependency) to repair the pre-existing broken `npm run lint` (no eslint config existed in either app).

- **Design patterns:** pure-helper functions for testable domain logic (weights, shuffle, store-settings backfill, financial derivation, order-note composition) with thin Prisma-touching wrappers — the same pattern Session 3 established (`cycleMonths`, `optimizeRoute`). Lazy create-on-first-read for vendor store settings. Transaction-guarded single-active homepage. RTK selectors as pure exported helpers (`selectCartCount`, `selectCartTotal`, `groupCartByVendor`).

- **Security decisions:** storefront reads are public (no auth); homepage activation + financial overview are `ADMIN/SUPER_ADMIN` only via `requireRoles`; store settings are vendor-ownership-scoped (`assertVendor` rejects non-vendors); every settings/homepage/financial-relevant change writes the unified `audit_logs`; the detected customer location is stored client-side only (no IP address), GDPR-by-design per the Location Control Module spec.

- **Database decisions:** 3 new models (`Homepage`, `VendorStoreSetting`, plus `food_attributes Json?` on `Product`) and 2 new enums → **51 models / 36 enums** total. All additive — no foreign keys from existing tables to the new tables, so the new tables are safely droppable. The single-active homepage invariant is enforced in the application/transaction layer (not a partial unique index) for database portability. Store settings are one JSON blob per vendor (12 top-level category keys) so categories can evolve without per-field migrations.

- **API standards:** public storefront reads return the existing `{ success, data, meta }` envelope; `/storefront/feed` adds `meta.shuffled`; admin endpoints reuse the existing `/admin` prefix plus the new `/storefront` prefix; the store-settings routes are mounted under `/store`.

- **Folder organization:**
  - Backend: `src/services/{storefront,vendorStore,financialOverview}.service.ts` + `src/controllers/{storefront,vendorStore}.controller.ts` + `src/routes/{storefront,store}.routes.ts`; mounted in `src/routes/index.ts`; order-service seam in `order.service.ts`.
  - Frontend: `app/{store,cart,vendor}/page.tsx`; `components/{storefront,cart,store}/*`; `store/cartSlice.ts`; `lib/cartStorage.ts`; `types/store.types.ts`.
  - Root: `package.json` orchestrates `lint`/`typecheck`/`test`/`build` across both apps via `npm --prefix`.

- **Future considerations:** Session 8 replaces the client cart with server `cart_sessions` (abandoned-cart recovery) reusing this shape; Session 10 consumes the stored location intent, plugs the real `validateShippingZone` engine, and adds search geo-filters + region pricing; Session 5 builds the full food system on `food_attributes`; Session 25 owns gift-card redemption against the captured code; Elasticsearch replaces Postgres for the storefront feed query when search infra is available.

---

## Session 4 — Tooling / Validation Note

- The repository arrived with **no ESLint config in either app**, so `npm run lint` was broken (backend: ESLint 9 found no flat config; frontend: `next lint` prompted interactively). Session 4 added `backend/eslint.config.mjs` (flat config, `typescript-eslint` recommended) and `frontend/.eslintrc.json` (`next/core-web-vitals`), plus `typecheck` scripts (`tsc --noEmit`) to both apps and a root `package.json` orchestrator. This is build tooling, not a duplicate service/API/table/UI.
- The Prisma client is generated via the existing sandbox offline generator (`scripts/generate-client.mjs` + `scripts/stub-engine-server.mjs`) because `binaries.prisma.sh` is unreachable in the sandbox.

---

## Session 5 — Specialized User Interfaces (Steps 36–51)

- **Naming conventions:** consistent — `food.service.ts`, `forum.service.ts`; new enum `KitchenOrderStatus`; API routes kebab/RESTful (`/food/vendors/:vendorId/menu`, `/food/kitchen/:orderId/advance`, `/storefront/products/:id/frequently-bought`, `/forum/topics/:topicId/posts`); frontend domain folders `components/recommendations/`, `components/i18n/`, `components/seo/`, `app/{stores,vendor/kitchen,forum,offline}`.
- **Architectural decisions:**
  1. **A dish is a 1:1 food product.** `Dish.product_id` is unique and references the existing `products` row, so food items inherit pricing, media, reviews, search, escrow, wallet — no parallel food catalog. Session 5 adds food-specific fields (prep time, allergens, spicy level, temperature placeholder) and the menu/kitchen layer on top.
  2. **Kitchen workflow is a pure state machine.** `KITCHEN_TRANSITIONS` + `canTransition(from,to)` are exported + unit-tested; `advanceKitchenOrder` enforces the documented Preparing→Ready→Out for delivery→Delivered path with a CANCELLED side-branch. `KitchenOrder` is 1:1 with `Order` (idempotent create).
  3. **Recommendations reuse existing data.** "Frequently bought together" is derived from `OrderItem` co-occurrence (pure `scoreCoOccurrences` helper, no table); "customers also viewed" + personalization use a new lightweight `ProductView` table; the `RecommendationFeedback` table closes the loop. All extend the Session 4 `getRecommendations`.
  4. **Forum is deliberately lightweight.** `ForumCategory`/`ForumTopic`/`ForumPost` cover the marketplace community; the Session 18 Enterprise Community & Collaboration Platform (Step 168) extends (badges, reputation, AI assistant) rather than replaces.
  5. **SEO via a server root layout.** Refactored `layout.tsx` to a Server Component (exports `metadata`/`viewport`) with a client `Providers` wrapper for Redux/Toaster/SW. Added `app/robots.ts`, `app/sitemap.ts` (dynamic products+events), `app/manifest.ts`, and a `JsonLd` component injecting Product structured data on the detail page.
  6. **PWA is best-effort + additive.** `public/sw.js` (network-first navigation with offline fallback, stale-while-revalidate statics) registered only in production; the full Edge/Offline platform (Step 189) extends it.
- **Libraries selected:** none new at runtime — reused Express, Prisma, Zod, Redux Toolkit, axios, react-hot-toast, Next.js Metadata API + Image. PWA icons generated as static assets.
- **Design patterns:** pure-helper functions for testable logic (prep-time/spicy validation, kitchen state machine, co-occurrence scoring, currency conversion); thin Prisma wrappers; ownership-scoped writes (`assertFoodVendor`, `assertTopicAuthor`/`assertPostAuthor` with admin bypass); best-effort side effects (product views, topic view increments, SW registration) that never break a render.
- **Security decisions:** food/forum writes require auth; food menus/dishes/kitchen are vendor-ownership-scoped; forum category creation is admin-only; view tracking stores no PII (optional user_id + session_id only); recommendation feedback is per-user idempotent.
- **Database decisions:** 8 new models (`FoodMenu`, `MenuCategory`, `Dish`, `KitchenOrder`, `ProductView`, `RecommendationFeedback`, `ForumCategory`, `ForumTopic`, `ForumPost`) + 1 new enum (`KitchenOrderStatus`) → **59 models / 37 enums**; all additive; a dish is 1:1 with a product; a kitchen order is 1:1 with an order. No FKs from existing tables to new ones.
- **API standards:** new prefixes `/food` and `/forum` mount alongside the Session 4 `/storefront` and `/store`; recommendation endpoints live under `/storefront` to extend the existing surface; all return the standard `{ success, data, meta }` envelope.
- **Folder organization:** backend `src/services/{food,forum}.service.ts` + controllers/routes; storefront recommendations appended to `storefront.service.ts`; frontend `app/{stores/[vendorId],vendor/kitchen,forum,offline}/page.tsx`, `components/{recommendations,i18n,seo}/*`, `lib/i18n.ts`, `public/{sw.js,icon-*.png}`.
- **Future considerations:** Session 6 adds vendor product tools (variations, bulk CSV, coupons, flash sales) + admin financial reporting on top of these models; Session 7 cold-chain logistics enforces the dish storage-temperature placeholder; Session 15 Localization (Step 143) replaces the indicative FX rates + adds full i18n/RTL; Session 18 (Step 168) extends the forum; Session 20+ (Step 189) extends the PWA/offline layer.

---

## Session 6 — Administration & Vendor Tools (Steps 52–70) — core batch

- **Naming conventions:** `featureFlag.service.ts`, `platformSetting.service.ts`, `coupon.service.ts`, `flashSale.service.ts`, `adminReporting.service.ts`, `emailTemplate.service.ts`; new enums `CouponType`, `CouponScope`; API routes `/feature-flags`, `/coupons`, `/flash-sales` plus admin extensions under `/admin` and search history under `/search/history`.
- **Architectural decisions:**
  1. **Feature flags = deterministic bucketing.** `bucketForUser(key, userId)` hashes key+user to 0–99; `flagActiveFor` applies enabled + % threshold; `variantFor` buckets across A/B variants. Stable per user, no sticky-server state needed. Public resolve (no auth) lets clients read their flags.
  2. **Coupons split pure-math + applicator.** `validateCoupon(coupon, subtotal, now, userUsage)` is a pure helper (all limits + PERCENT/FIXED + cap) — unit-tested. The applicator enforces scope + records `CouponUsage` (idempotent per user+coupon). The discount genuinely reduces `order.total_amount` (the existing wallet charge + escrow hold then use the discounted amount) — no parallel discount engine. Multi-vendor checkout distributes the discount proportionally across vendor groups.
  3. **Flash sales are a window check.** `isLive` (active + within window + stock remaining) and `effectivePrice` are pure; 1:1 with a product (scheduled price override). 
  4. **Admin reporting = pure aggregation.** Revenue time-series (`dayBucket` + `fillDayRange`), payouts = WITHDRAWAL wallet ledger, tax = indicative flat-rate *report* (the real multi-jurisdiction engine is Session 18 Step 161). Audit log viewer + CSV export reuse the unified `audit_logs`.
  5. **Platform settings + email templates are key-value/DB-backed with lazy-seeded defaults.** `defaultPlatformSettings()` and `builtinTemplates()` are pure shape helpers; `ensureDefaults()`/`ensureBuiltinTemplates()` backfill on first read so admin panels always show the expected categories.
  6. **System health degrades gracefully.** DB ping via `$queryRaw`; Redis ping via the lazy queue connection (optional — reports "not configured" rather than failing).
- **Libraries selected:** none new — reused Express, Prisma, Zod, recharts (already a frontend dep for vendor analytics), nodemailer (`renderTemplate`). 
- **Design patterns:** pure-helper functions for testable logic (bucketing, coupon math, flash-sale window, revenue fill, defaults/templates); thin Prisma wrappers; percentage-rollout bucketing; proportional multi-vendor discount distribution; lazy seed-on-first-read.
- **Security decisions:** public endpoints only resolve flags (no secrets); coupon/flash-sale writes are vendor-scoped (`created_by`, ownership checked); platform settings/email templates/admin reports/audit/health are `ADMIN`/`SUPER_ADMIN` only (`requireRoles`); coupon `validate` requires auth (per-user limit needs identity); audit CSV export admin-only.
- **Database decisions:** 8 new models (`FeatureFlag`, `PlatformSetting`, `Coupon`, `CouponUsage`, `FlashSale`, `SearchHistory`, `EmailTemplate`, + `discount_amount` already on Order) and 2 new enums (`CouponType`, `CouponScope`) → **66 models / 39 enums**; all additive; a flash sale is 1:1 with a product; coupon usage is unique per (coupon, user). No FKs from existing tables to new ones.
- **API standards:** new prefixes `/feature-flags`, `/coupons`, `/flash-sales`; admin extensions under `/admin/{settings,email-templates,reports/*,audit-log,system-health}`; CSV export returns `text/csv` with a download header; all JSON endpoints return the standard envelope.
- **Folder organization:** backend `src/services/{featureFlag,platformSetting,coupon,flashSale,adminReporting,emailTemplate}.service.ts` + controllers/routes (admin extensions folded into `admin.controller/routes.ts`; search history into `search.*`); frontend `app/dashboard/admin/{feature-flags,settings,reports}/page.tsx`, `app/vendor/{coupons,flash-sales}/page.tsx`, `components/storefront/RecentlyViewed.tsx`.
- **Follow-up Session 6 batch (documented):** vendor growth tools (banner creator, promo scheduling, boost visibility), platform monetization (featured products, banner ads), bulk CSV product upload, advanced logistics tracking viz, caching/job-UI hooks polish, customer loyalty rewards, DR prep UI, final launch-readiness audit. (CLAUDE.md §21.9 explicitly endorses batching big sessions.)

---

## Session 6 follow-up batch — monetization, loyalty, bulk CSV, DR/launch audit

- **Architectural decisions:**
  1. **Bulk CSV is a pure parser + best-effort bulk create.** `splitCsvLines` (RFC-4180-ish, honours quoted fields/escaped quotes/CRLF) and `parseProductCsv` (header-driven, per-row validation, partial-success reporting) are pure + unit-tested. `bulkCreateProducts` resolves categories by slug (creating missing ones) and continues past per-row failures.
  2. **Loyalty is pure math + idempotent accrual.** `pointsForSpend` (1 pt/₦100, floored) and `tierForLifetime` (BRONZE/SILVER/GOLD/PLATINUM) are pure + unit-tested; `accrueForOrder` is idempotent (skips if a PURCHASE tx exists for the order) and hooked into the paid-order path; `redeem` debits with an insufficient-balance guard.
  3. **Monetization reuses a single window check.** `isWindowLive` powers both `FeaturedPlacement` (1:1 with product) and `BannerAd`; storefront banners render from `/monetization/banners?placement=STOREFRONT_TOP`.
  4. **Launch-readiness reuses existing systems as gates** (DB reachable, ≥5 roles seeded, ≥5 platform settings, feature flags, email templates, queue optional) — no new health subsystem.
  5. **Queue status reads BullMQ `getJobCounts()`** per queue (notification/subscription/event), degrading gracefully when the queue module isn't connected.
- **Database decisions:** 4 new models (`FeaturedPlacement`, `BannerAd`, `LoyaltyAccount`, `LoyaltyTransaction`) → **70 models / 39 enums**; all additive; a featured placement is 1:1 with a product; a loyalty account is 1:1 with a user; loyalty transactions FK to the account via `user_id`.
- **API standards:** new prefixes `/monetization`, `/loyalty`; vendor featured-creation + admin banner CRUD; queue-status + launch-readiness under `/admin`.
- **Folder organization:** backend `src/services/{monetization,loyalty}.service.ts` + bulk-CSV appended to `product.service.ts`; controllers/routes; frontend `app/dashboard/admin/{monetization,launch-readiness}/page.tsx`, `app/vendor/bulk-upload/page.tsx`, `components/loyalty/LoyaltyWidget.tsx`.


---

## Session 7 — Governance, Content & Scaling (Steps 71–89) — code batch + architecture

- **Architectural decisions:**
  1. **Legal docs are versioned, one active per type.** Publishing deactivates prior active versions in a transaction; `pendingAcceptance(active, accepted)` is a pure helper (unit-tested) driving the acceptance gate.
  2. **GDPR export is cross-table assembly** (user + orders + reviews + wallet + wishlist + notifications + search history) into one JSON object — no new export store.
  3. **Disputes are a pure state machine** (`DISPUTE_TRANSITIONS`/`canTransitionDispute`, unit-tested); customers open, admins resolve/escalate, OPEN→…→CLOSED, terminal at CLOSED.
  4. **Vendor SLA is a pure scorer** (`scoreSla` → GREEN/AMBER/RED over on-time/fulfillment/response vs `VendorSla` targets, unit-tested); metrics are derived from existing orders — no parallel metrics store.
  5. **Content moderation aggregates existing moderation fields** (review status + chat `moderation_status`) into one admin queue — no new moderation table.
  6. **Blog is a content precursor** to the Step 142 CMS (rich body, tags, SEO, featured); public pages render Article JSON-LD.
  7. **Steps 81–89 are documented as target architecture** (ARCHITECTURE.md): the modular monolith already separates Auth/User/Product/Order-Escrow/Wallet/Subscription/Notification domains as modules, so the microservices split is an extraction path, not a rewrite — premature splitting would break the working app.
- **Database decisions:** 8 new models (`LegalDocument`, `LegalAcceptance`, `DataRequest`, `BlogCategory`, `BlogPost`, `Dispute`, `VendorSla`, + order↔dispute 1:1) → **77 models / 44 enums**; all additive; a dispute is 1:1 with an order; legal acceptance is unique per (user, document).
- **API standards:** new prefixes `/legal`, `/blog`, `/disputes`, `/vendor-sla`; moderation + financial CSV under `/admin`; GDPR export returns `application/json` with a download header.
- **Folder organization:** backend `src/services/{legal,blog,dispute,vendorSla,moderation}.service.ts` + controllers/routes; frontend `app/blog/*`, `app/dashboard/admin/{compliance,content-moderation,blog}/page.tsx`, `app/dashboard/legal/page.tsx`; `ARCHITECTURE.md` for Steps 81–89.


---

## Session 7 follow-up batch — permissions, campaigns, retention, API usage

- **Architectural decisions:**
  1. **Permissions viewer reuses Role/Permission** (no new table); SUPER_ADMIN surfaced as a wildcard `*:manage` since middleware bypasses all checks for it.
  2. **Growth campaigns reuse the notification queue.** `resolveSegment(segment)` → user ids; `sendCampaign` enqueues `notify()` per recipient (capped at 2000/send), reusing BullMQ + multi-channel delivery. Precursor to the Session 15 Promotion Engine.
  3. **Retention is a pure cohort builder** (`monthBucket`/`monthsBetween`/`buildRetentionCohorts`, unit-tested) over existing orders — first-order month defines the cohort, repeat orders define retention %.
  4. **API usage is an in-memory rolling window** (`recordApiUsage`/`snapshotApiUsage`/`rollupApiUsage`, unit-tested) wired as a near-zero-overhead middleware; the production metrics store (Prometheus) is the Step 149 target — this is the lightweight precursor.
- **Database decisions:** 1 new model (`Campaign`) + 1 enum (`CampaignStatus`) → **78 models / 45 enums**; additive.
- **API standards:** new prefix `/campaigns` (admin); `/admin/{permissions,reports/retention,api-usage}`; all return the standard envelope.
- **Folder organization:** backend `src/services/campaign.service.ts`, `src/utils/apiUsage.ts`, `src/middleware/apiUsage.middleware.ts`, retention appended to `adminReporting.service.ts`, permissions appended to `admin.service.ts`; frontend `app/dashboard/admin/{campaigns,access}/page.tsx`.


---

## Session 8 batch 1 — Show Love, bundles, abandoned cart, refunds, page builder

- **Architectural decisions:**
  1. **Show Love reuses the SHOW_LOVE wallet category.** A single transaction debits the sender + credits the recipient (double-entry) and records a `ShowLovePayment` + best-effort notify — no parallel gifting ledger. Like/follow are idempotent upserts.
  2. **Bundles are the documented home** (Step 129 v4.9 references `product_groups`/`group_items` as Session 8). `bundleSavings`/`itemsTotal` are pure helpers; ownership of every member product is verified.
  3. **Abandoned cart reuses the notification queue** with idempotent 1h/24h/72h reminders gated by sent-at timestamps (`shouldSendReminder` pure helper); `CartSession` is the server-side seam the Session 4 client cart now persists to.
  4. **Refunds reuse the escrow refund path** (`refundEscrow`) with a pure `resolveRefundSource` selector (escrow while held → vendor wallet after delivery → gateway otherwise); precursor to Step 133.
  5. **Page builder is a block-array editor** (`Page` + `PageBlock`) with real-time preview; precursor to Step 142 CMS. Auto-delete reads its sweep duration from platform settings.
- **Database decisions:** 9 new models (`ProductLike`, `VendorFollow`, `ShowLovePayment`, `ProductBundle`, `BundleItem`, `CartSession`, `Refund`, `Page`, `PageBlock`) + 3 enums (`PageBlockType`, `CartSessionStatus`, `RefundStatus`) → **87 models / 48 enums**; additive; Refund↔Order relation added; unique constraints on (user,product) like, (user,vendor) follow, (bundle,product) item.
- **API standards:** new prefixes `/show-love`, `/bundles`, `/refunds`, `/pages`; admin sweeps + auto-delete setting under `/admin`.
- **Folder organization:** backend `src/services/{showLove,bundle,cartRecovery,refund,pageBuilder,autoDelete}.service.ts` + controllers/routes; frontend `components/showLove/ShowLoveButton.tsx`, `app/dashboard/admin/{refunds,page-builder}/page.tsx`.


---

## Session 8 batch 2 — Nigerian Service Module (Steps 96–100)

- **Architectural decisions:**
  1. **Provider abstraction is the spine.** `nigeria-providers/types.ts` defines one `Provider` interface (`purchase`/`checkStatus`); a sandbox adapter ships wired (no external calls), and VTPASS/Twilio/Vonage/Airalo/Truphone register behind it via a `PROVIDER_REGISTRY` (not-configured adapters throw a clear error so the abstraction is real without making external calls). The catalog picks the provider per service type — swapping providers is config, not code.
  2. **Processing flow reuses the wallet.** select → `payFromWallet` (existing) → provider request → async `pollOrderStatus` → confirmation; failures refund via the existing REFUND wallet category and mark the order REFUNDED/FAILED with an audit log.
  3. **Status is a documented state machine** (PENDING→INITIATED→PROCESSING→SUCCESS/FAILED/REFUNDED) with per-order logs (`NigerianServiceLog`).
  4. **Catalog is super-admin controlled** (enable/disable, per-service markup/pricing) and lazily seeded with the core Nigerian service types.
- **Database decisions:** 3 new models (`NigerianServiceCatalog`, `NigerianServiceOrder`, `NigerianServiceLog`) + 3 enums (`NigerianServiceType`, `ServiceOrderStatus`, `ServiceProvider`) → **90 models / 51 enums**; additive; catalog unique on (service_type, provider); order indexed on (user,status) + (service_type,status) + external_ref.
- **API standards:** new prefix `/ng` (`/ng/services`, `/ng/services/purchase`, `/ng/orders/:id/{poll,logs}`, `/ng/admin/{services,usage}`); all return the standard envelope.
- **Folder organization:** backend `src/services/nigeria-providers/{types,sandbox.provider,index}.ts` + `nigerianService.service.ts` + controller/route; frontend `app/services/page.tsx`, `app/dashboard/admin/ng-services/page.tsx`.


---

## Session 9 — Creator Economy (Steps 101–110)

- **Architectural decisions:**
  1. **Digital products extend Product 1:1** (`DigitalProduct.product_id` unique) — inherits pricing/media/search/orders/wallet; no parallel digital catalog (per v4.9 Unified Commerce Product Engine). Same pattern as the Session 5 dish.
  2. **Secure downloads enforce grant + expiry + cap.** `resolveDownload` checks access/revoked/expired/download-limit, increments counters transactionally, returns the file URL (signed/expiring in prod; stored URL in dev).
  3. **License keys are crypto-random** (`generateLicenseKey`, unit-tested for shape + uniqueness), minted in batches or on demand at access grant; `verifyLicense` checks assignment/revocation.
  4. **Digital delivery hooks into the paid-order path** (`grantAccessForOrder`) — grants access + notifies the buyer via the existing notification queue. Best-effort, per-item.
  5. **Course progress is a lightweight precursor** (0–100 + completed flag); the full Hosted Courses engine (lessons/chapters/quizzes) is Step 129 (Session 14).
  6. **Digital subscriptions reuse the Session 3 engine** (not a parallel billing system); the v4.8 affiliate program already spans creators (no rebuild).
- **Database decisions:** 5 new models (`DigitalProduct`, `DigitalAccess`, `LicenseKey`, `CreatorOnboarding`, `DigitalCourseProgress`) + 2 enums (`LicenseKeyStatus`, `OnboardingStatus`) → **95 models / 53 enums**; additive; DigitalProduct 1:1 Product, DigitalAccess unique per (user, product), progress unique per (user, product).
- **API standards:** new prefix `/creator` (digital CRUD, library, download, license verify, progress, onboarding, stats, leaderboard).
- **Folder organization:** backend `src/services/{digitalProduct,creatorOnboarding,courseProgress,creatorAnalytics}.service.ts`; frontend `app/{creator,library}/page.tsx`.
