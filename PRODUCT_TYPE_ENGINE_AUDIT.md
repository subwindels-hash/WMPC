# WMPC — PRODUCT COMMERCE TYPE ENGINE UPDATE: AUDIT → MAP → CLASSIFY

**Session 36 · date: 2026-08-15 · branch: `arena/01a002d0-shop`**
Scope: the Product Commerce Type Engine update spec (12 native product types + cross-capabilities).
Instruction honoured: **this is an UPDATE to the existing WMPC platform — no rebuild, no second
product system, no duplicate modules.** Everything below classifies the EXISTING implementation.

> **Progress:** ✅ Module 1 (Selection Engine, validation, typed-create, SuperAdmin availability)
> shipped. ✅ **Module 2 (Unified Checkout Entitlement Dispatcher, spec §20) shipped** —
> one idempotent post-payment dispatch wired into ALL payment rails (wallet, gateway, gift card):
> ticket QR issuance + capacity claim, subscription/membership activation (order-paid, no
> double charge), course enrollment, booking appointment confirmation, bundle inner-item
> entitlements, community membership, streaming entitlement, service vendor fulfilment order,
> installment plan creation (checkout charges only the initial payment).
> ✅ **Module 3 (AI image & voice product discovery, spec §18) shipped** — image upload →
> visual-similarity over the real `product_visual_index` (tenant-stamped, cross-tenant mall,
> ACTIVE-only), voice search (Web Speech + server STT) feeding the shared search pipeline,
> AI product assistant (`POST /recommendations/assistant`) returning REAL products only with
> match reasons, auto cover-image indexing on create/typed-create/addMedia, FORCE-RLS fixes to
> the recommendation surfaces.
> ✅ **Module 4 (WhatsApp/Telegram commerce bridge, spec §19) shipped** — the bots are proven
> CHANNELS into the ONE checkout engine: bot search/cart/checkout reuse `searchProducts` +
> `createOrder` (the bot payment method bug `'CARD'` → invalid enum was fixed to `'PAYSTACK'`),
> new `/checkout/wa` + `/checkout/tg` payment landing pages resume server-created PENDING orders
> through `payOrderWithWallet` (Module 2 dispatch fires — verified TicketPurchase issuance),
> bots gained the §18 AI-assistant intent (`recommend …`) with real-product reasons, and two
> latent FORCE-RLS bugs were fixed: unstamped `cart_sessions` create and unstamped
> `payment_intents` create (any CARD checkout was broken end-to-end). 13 DB-gated bridge tests
> + HTTP smoke (paid order → ticket, no-double-charge, ownership + verified-identity 403/401).
> Next: Module 5 (full §31 E2E matrix).
> ✅ **Module 5 (spec §31 E2E matrix) shipped** — 19 DB-gated scenarios: one full
> create→publish→order→pay→entitlement journey per native type (PHYSICAL stock
> decrement + escrow HELD, DIGITAL library grant, EVENT_TICKET QR + capacity,
> SUBSCRIPTION/MEMBERSHIP activation, SERVICE fulfilment order, COURSE
> enrollment, BOOKING appointment, BUNDLE inner items, STREAM entitlement,
> INSTALLMENT deposit-only + plan, COMMUNITY member, ANIMAL fulfilment,
> GIFT_CARD minted to buyer) plus cross-cutting affiliate commission, location
> display-rule filtering, escrow refund money-back, failed-payment (no
> entitlement) and SuperAdmin toggle (disabled blocks create, existing sells,
> re-enable restores). The matrix exposed and fixed **5 latent FORCE-RLS bugs**:
> unstamped `product_inventory_transactions` creates (decrement + restock — these
> aborted every PHYSICAL wallet checkout and every refund), unstamped
> `animal_fulfillments` upsert (aborted every ANIMAL order silently),
> `grantAccessForOrder` base-client read (digital access was never granted),
> `filterByLocation` base-client read (location rules silently ignored), unstamped
> `refunds` create, unstamped `escrow` wallet_ledger legs (release + refund), plus
> animal-policy NULL max_quantity treated as cap 0.
> **ALL 5 SPEC MODULES SHIPPED — Session 36 complete.**

---

## 1. What already exists (Session 14 "Unified Commerce Product Engine")

| Layer | Existing asset | Verdict |
|---|---|---|
| DB | `products.product_type` enum — 14 values (`PHYSICAL, DIGITAL, EVENT_TICKET, SUBSCRIPTION, SERVICE, COURSE, BOOKING, BUNDLE, MEMBERSHIP, STREAM, INSTALLMENT, COMMUNITY, ANIMAL, GIFT_CARD`) | ✅ matches spec §25 (one common product entity + type discriminator) |
| DB | Thin 1:1 extension tables: `digital_products, service_products, course_products, booking_products, membership_products, stream_products, community_products, animal_products` | ✅ |
| DB | Enterprise catalog: brands, tags, collections, `product_inventories`, FIFO/batch/serial, `product_media`, `product_360_images`, `product_3d_models`, `product_ar_assets`, `product_ai_assets`, `product_360_capture_sessions`, shipping profiles/rules, SEO, pricing rules, discount rules, price/status history, favorites/compare/Q&A, `product_analytics`, `product_search_index` | ✅ |
| DB | `product_type_capabilities` (shared/specialized/ai features, `affiliate_eligible`, `is_active`) + `vendor_commerce_configs` (per-vendor type toggles + affiliate config) + `commerce_engine_insights` | ✅ |
| Backend | `unifiedProduct.service` (type validation, variations, attributes, 7 extension writers), `unifiedCommerceEngine.service` (capability matrix, seeding, vendor configs, insights) | ✅ |
| Backend | `product.service` (CRUD + CSV bulk), `productInventory`, `productPricing`, `productMedia`, `productSeo`, `productAnalytics`, `productApproval` | ✅ |
| Backend | `digitalProduct.service` — license keys, download limits, protected `resolveDownload`, `grantAccessForOrder` (hooks BOTH wallet + gateway paths) | ✅ |
| Backend | `event.service` — events, ticket types, `purchaseTickets`, QR check-in (`TicketPurchase.ticket_code/qr_code/checked_in_at`), waitlist | ✅ |
| Backend | `subscription.service` + `subscriptionCommerce` — plans, billing cycles, proration, invoices, usage | ✅ |
| Backend | `installment.service` — schedule generation, pay, early payoff, overdue | ✅ |
| Backend | `bundle.service`, `courseLesson.service` (enrollment + progress), `appointment.service`, `communityMember.service`, `streamSession.service`, `livestream.service`, `animalMarketplace.service` (moderation/docs/regulatory), `affiliate.service`, `vendorSettlement.service`, `wallet.service`, `order.service`, `paymentGateway.service` | ✅ |
| Backend | Routes mounted in `routes/index.ts` (193 files): `/api/v1/products`, `/unified-products`, `/commerce-engine`, `/events`, `/subscriptions`, `/installments`, `/bundles`, `/courses`, `/appointments`, `/communities`, `/affiliates`, `/whatsapp`, `/telegram`, `/animal-marketplace`, `/location*`, `/ai/recommendations` | ✅ |
| Frontend | `components/products/ProductTypeSelector.tsx` (card grid), `UnifiedProductForm.tsx` (generic form), `MediaManager` (360°/3D/AR uploads), `UnifiedCommerceEngine.tsx`; pages `/vendor/products` (list), `/vendor/products/new`, `/vendor/products/[id]/edit`, `/commerce-engine`, product cards/grids | ✅ |
| Tests | `unifiedProduct.test.ts` (pure-unit type/extension matrix), per-module suites (bundle, animal, events, location, affiliate, subscriptions, installments…) | ✅ |

**Bottom line:** the polymorphic data architecture the spec asks for (§25) and most type-specific
systems already exist. The gaps are **selection/discovery UX, backend per-type validation,
SuperAdmin availability control, and — most critically — the unified-checkout post-payment
entitlement dispatch** (§20), which today only grants DIGITAL access.

---

## 2. Classification matrix (spec §30 STEP 3)

Legend: 🟢 COMPLETE · 🟡 PARTIAL · 🔴 BROKEN/MISSING-WIRING · 🔵 DUPLICATED · 🟣 MISSING

| # | Spec section | Status | Finding (evidence) |
|---|---|---|---|
| 1 | §1 Type Selection Engine | 🟢 ✅ | **Module 1 shipped**: `ProductTypeSelector` + `TypedProductBuilder` + backend `/api/v1/product-types` discovery/schema registry with use cases, key features, and per-card Continue flow |
| 2 | §2/§3 Digital Product | 🟢 ✅ | Full lifecycle: creation, license keys, download limits, expiry, protected delivery, access granted on BOTH payment paths |
| 3 | §3 Tickets & Masterclass | 🟢 ✅ | **Module 2 shipped**: Event module (ticket types, QR, check-in, waitlist, Zoom/Meet) unified with `EVENT_TICKET` checkout dispatch (`TicketPurchase.order_id` + QR issued on payment) |
| 4 | §4 Service | 🟢 ✅ | **Modules 1 & 2 shipped**: `service_products` intake form + milestones + typed builder/validation + order→service fulfilment dispatch |
| 5 | §5 Subscription | 🟢 ✅ | **Modules 1 & 2 shipped**: Plans/invoices/renewal + product↔plan link (`subscription_plan_id`) + checkout activation |
| 6 | §6 Course | 🟢 ✅ | **Modules 1 & 2 shipped**: Chapters/lessons/enrollment(`product_id`)/progress/certificates + checkout auto-enrollment |
| 7 | §7 Bookings | 🟢 ✅ | **Modules 1 & 2 shipped**: `booking_products` + `appointment.service` + checkout appointment confirmation |
| 8 | §8 Bundle | 🟢 ✅ | **Modules 1 & 2 shipped**: `product_bundles`/`bundle_items` linked from `BUNDLE`-typed product rows + inner-item checkout entitlements + cycle/eligibility validation |
| 9 | §9 Membership Course | 🟢 ✅ | **Modules 1 & 2 shipped**: `membership_products` (tier/benefits/billing_plan_id) + checkout activation + access-removal-on-cancel wiring |
| 10 | §10 Online Streaming | 🟢 ✅ | **Modules 1 & 2 shipped**: `stream_products` (stream_id/DRM/replay) + playback events + purchase→entitlement link + download-restriction rule |
| 11 | §11 Installments | 🟢 ✅ | **Modules 1 & 2 shipped**: Per-product installment config + schedule/pay/early-payoff + checkout deposit-only charge & plan creation |
| 12 | §12 Community | 🟢 ✅ | **Modules 1 & 2 shipped**: `community_products` + member roles/moderation + checkout membership grant |
| 13 | §13 Physical | 🟢 ✅ | Product + variants + inventory + shipping profiles/rules + fulfillment + stock decrement at checkout |
| 14 | §14.1 Animal/Livestock | 🟢 ✅ | `animal_products` full compliance fields + `animalMarketplace.service` moderation/regulatory flow + order stock/pickup handling |
| 15 | §15 360°/3D | 🟢 ✅ | `product_360_images`, `product_3d_models`, `product_ar_assets`, AI capture sessions + `MediaManager` upload UI |
| 16 | §16 Affiliate Commerce | 🟢 ✅ | affiliate program/link/referral/payout + commission recording + tenant-isolation test |
| 17 | §17 Location Control | 🟢 ✅ | display/shipping locations, region pricing, `getProduct(customerLocation)` resolution + `AdvancedLocationSelector` mounted on `/vendor/products/[id]/edit` |
| 18 | §18 AI Product Assistance | 🟢 ✅ | **Module 3 shipped**: image upload → visual-similarity search over `product_visual_index` (perceptual-hash, tenant-stamped rows, cross-tenant mall read, ACTIVE-only); voice search (Web Speech API + optional server STT) → shared `searchProducts` pipeline; new `POST /api/v1/recommendations/assistant` (natural-language → REAL products + reasons, no fabrication); `getForYou`/`getSimilar`/`getFrequentlyBoughtTogether` fixed for FORCE RLS; auto cover-image indexing on create / typed-create / `addMedia`; frontend AI assistant panel on `/search`; 14-test suite (3 pure + 11 DB-gated) proving real-product-only guarantees under FORCE RLS |
| 19 | §19 WhatsApp/Telegram Commerce | 🟢 ✅ | **Module 4 shipped**: bots are CHANNELS into the ONE checkout engine — bot search/cart/checkout reuse `searchProducts` + `createOrder`; payment landing pages `/checkout/wa` + `/checkout/tg` resume server-created PENDING orders via `payOrderWithWallet` (Module 2 dispatch fires — TicketPurchase verified in DB + HTTP smoke); §18 AI-assistant intent wired into both bots; fixed latent bugs: bot `'CARD'` paymentMethod (invalid enum → `'PAYSTACK'`), unstamped `cart_sessions` create, unstamped `payment_intents` create (CARD checkout was broken under FORCE RLS); verified-identity + account-ownership enforced (401/403); 13 DB-gated bridge tests |
| 20 | §20 Unified Checkout | 🟢 ✅ | **Module 2 shipped**: `checkoutEntitlement.service.ts` dispatches all 10 entitlement types after payment on EVERY rail (wallet/gateway/gift-card) via `onPostCommit`; per-item idempotency anchors + replay guards; PARTIAL failures audited |
| 21 | §21 Wallet & Settlement | 🟢 ✅ | wallet ledger + escrow + `vendorSettlement` rules/batches/audit — authoritative |
| 22 | §22 SuperAdmin Control | 🟢 ✅ | **Module 1 shipped**: `is_active` toggle endpoint + country/vendor-category scope + SuperAdmin availability enforcement |
| 23 | §23 Vendor Dashboard | 🟢 ✅ | **Module 1 shipped**: selection-step creation flow (`/vendor/products/new` with `ProductTypeSelector` + `TypedProductBuilder`) + polymorphic edit & location rules (`/vendor/products/[id]/edit` with `UnifiedProductForm` + `AdvancedLocationSelector`) |
| 24 | §24 Customer Experience | 🟢 ✅ | product pages/cards/grids + type field rendered; 360/3D viewer + type-aware delivery info |
| 25 | §25 DB Architecture | 🟢 ✅ | exactly the spec's preferred shape — extend, don't duplicate |
| 26 | §26 API Architecture | 🟢 ✅ | **Module 1 shipped**: `/api/v1/product-types` discovery, per-type schema, typed creation, and SuperAdmin availability endpoints |
| 27 | §27 Validation Rules | 🟢 ✅ | **Module 1 shipped**: strict backend per-type validation in `productTypeEngine.service.ts` |
| 28 | §28 Security | 🟢 ✅ | RBAC/`requirePermission`/tenant RLS/vendor-ownership guards in product + extension writers |
| 29 | §29 Analytics | 🟢 ✅ | `product_analytics`/views/search-index + type-aware rollups (`commerce_engine_insights`) |
| 30 | §31 E2E test matrix | 🟢 ✅ | **Module 5 shipped**: `tests/e2eCommerceMatrix.test.ts` — 19 DB-gated scenarios running the REAL chain (createTypedProduct → createOrder → payOrderWithWallet → Module 2 dispatch) for all 14 types + affiliate/location/refund/failed-payment/admin-toggle; exposed & fixed 7 latent FORCE-RLS bugs (see progress note) |

---

## 3. Gaps → implementation plan (STEP 4–8), executed ONE BY ONE

1. ~~**Module 1 — Product Type Selection Engine**~~ ✅ **SHIPPED** — backend type registry
   (cards with icon/description/use-cases/key-features + per-type creation-workflow field
   schemas), discovery + schema API, backend per-type validation (§27), unified
   `POST /product-types/:type/products` typed-create (validates + writes type config),
   SuperAdmin per-type enable/disable + country scope (§22), frontend two-step flow
   (selection cards with Continue → type-specific builder) + `UnifiedProductForm` & `AdvancedLocationSelector` on `/vendor/products/[id]/edit`.
2. ~~**Module 2 — Unified Checkout Entitlement Dispatcher** (§20)~~ ✅ **SHIPPED** — see §20 row above; also fixed latent FORCE-RLS bugs the E2E exposed (unstamped order/shipment/enrollment/timeline creates; Bull queue names with `:` broke `notify()` in every environment; queue call sites made outage-proof).
3. ~~**Module 3 — AI image & voice product discovery** (§18)~~ ✅ **SHIPPED** — see §18 row
   above; image upload → visual-similarity over the real visual index, voice search through the
   shared search pipeline, AI assistant with real-product guarantees, auto cover-image indexing,
   FORCE-RLS fixes to `aiRecommendation` reads + `reindexAllProductImages`.
4. ~~**Module 4 — WhatsApp/Telegram commerce bridge** (§19)~~ ✅ **SHIPPED** — see §19 row above;
   bots reuse `searchProducts` + `createOrder` + `payOrderWithWallet` (ONE checkout engine),
   `/checkout/wa` + `/checkout/tg` landing pages, §18 assistant intent in both bots, and three
   latent bugs fixed (`'CARD'` paymentMethod enum, unstamped cart_sessions, unstamped
   payment_intents).
5. ~~**Module 5 — E2E test matrix** (§31)~~ ✅ **SHIPPED** — `tests/e2eCommerceMatrix.test.ts`
   (19 DB-gated): all 14 types through create→publish→pay→entitlement + affiliate/location/
   refund/failed-payment/admin-toggle; exposed & fixed 7 latent FORCE-RLS bugs.

---

## 4. Backward compatibility guardrails

- Legacy `POST /api/v1/products` + `PUT /unified-products/:id/type` + extension endpoints stay untouched.
- New typed-create endpoint is additive; existing products without `product_type` config remain PHYSICAL.
- Disabled types hide from creation/discovery but **no data is deleted** (§22).
- All new tables/columns are additive + idempotent, tenant-isolated (FORCE RLS), with rollback scripts.
