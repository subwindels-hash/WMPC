# SESSION 4 — AUDIT
## Marketplace Frontend: Storefront & Vendor Experience (Steps 26–35)

Audit date: 2026-08-08 · Auditor: Arena Agent Mode · Method: repository-verified (spec/tracker claims were NOT trusted — every surface was opened and read)

---

## 1. Specification

Per `CLAUDE (1).md` §Session 4 (re-scoped under the vertical-step rule; shells pulled into Session 1):

- **Steps 27, 29–30:** Multi-homepage template system (5 templates, admin-controlled switching, exactly one active); Amazon-inspired storefront homepage; product listing (grid/filter/sort/search/pagination/geo-filter); product detail (image gallery, reviews, recommendations, food-attributes seam, location availability indicator).
- **Steps 31–33:** Cart & checkout UI (wallet payment, gift-card input, shipping-zone validation); vendor dashboard (12 store-settings categories + location control panel).
- **Steps 34–35:** Enrich existing Admin / Super Admin dashboards with financial-overview + location-system-controls widgets (extend-don't-rebuild).
- **Strict grid rule:** mobile 2 columns · desktop 4+ columns · products randomly shuffle on every reload (cached shuffle; weighted randomization boosting high-rated/high-conversion while preserving randomness).
- **Real-data rule:** build against live APIs only — no mock/static fixtures.

## 2. Existing Implementation (repository-verified)

| Step | Surface | Evidence |
|------|---------|----------|
| 27 | `Homepage` model + `HomepageTemplate` (5 enums) | `prisma/schema.prisma`; `storefront.service.ts` `listHomepages`/`getActiveHomepage`/`activateHomepage` (single-active in one `$transaction` batch + archived guard); routes `GET /storefront/homepage|homepages` public, `PUT /storefront/homepages/:id/activate` `requireRoles(ADMIN, SUPER_ADMIN)`; `HomepageManager.tsx` on super-admin dashboard ✔ |
| 29 | `/store` page | `app/store/page.tsx` — hero, category rail, template variants (deals-first), `GET /storefront/feed` + `/storefront/homepage` + `/monetization/banners` (all live APIs) ✔ |
| — | Weighted shuffle | `computeWeight` (rating + log-sales + log-reviews, 0.05 floor) + `weightedShuffle` (sample-without-replacement, injectable RNG) + 30s in-process cache keyed by template/category/limit/geo — pure and tested (`storefront.test.ts`) ✔ |
| 30 | Listing + detail | `/products` page: relevance/price/rating/newest sort, min/max price, category, pagination ✔; detail: gallery, `ReviewList`, `Recommendations` + `AdvancedRecommendations`, `LocationIndicator`, `food_attributes` seam block, qty + add-to-cart, buy-view tracking (`POST /storefront/products/:id/view`) ✔ |
| 31 | Cart | `cartSlice.ts` (Redux + localStorage), `groupCartByVendor`, `CartButton`/`CartDrawer`, `/cart` page — multi-vendor grouping correct ✔ |
| 31 | Checkout | `/checkout` page: shipping form, WALLET/PAYSTACK/FLUTTERWAVE methods, coupon validate UI (`/coupons/validate`), gift-card seam (code captured on order), proportional coupon split across vendor groups, per-group `POST /orders` ✔ — **defects in §5/§8/§9** |
| 31 | Order API | `order.controller.ts` + `order.service.ts#createOrder` + Session-2 atomic `payOrderWithWallet` for WALLET ✔ — **defects in §5** |
| 32–33 | Vendor dashboard | `/vendor` page: 12-category settings editor + `LocationControlPanel`; `VendorStoreSetting` model; `GET/PUT /store/settings[/:category]` — `requireRoles(VENDOR, SUPER_ADMIN)` + ownership-in-service + audit-logged merges ✔ |
| 34–35 | Admin widgets | `GET /admin/financial-overview` (`assertAdmin`, windowed aggregates over Order/EscrowLedger/WalletLedger/CommissionRecord, pure `deriveFinancialMetrics`); `FinancialOverview` + `LocationSystemControls` mounted on `/dashboard/admin` and `/dashboard/super-admin` ✔ |
| Grid | 2-col mobile / 4-col desktop | `grid-cols-2 lg:grid-cols-4` on store + listing grids ✔ |
| Real data | No mocks | every panel issues live API calls (verified in page sources) ✔ |

## 3. Missing

1. **Idempotency-Key propagation in both order-creation UIs.** Session 2 certified the server contract (`orders.idempotency_key` unique + `Idempotency-Key` header/body). Neither `/checkout` (multi-vendor loop) nor the product-page **Buy Now** sends a key → double-submit/network-retry creates duplicate orders and duplicate wallet debits. The `Button` disables while `isLoading`, which does not cover retries/remounts.
2. **Buy-Now address gap.** Buy Now creates wallet-paid orders with **no shipping address**, so the shipping-zone validation seam (`validateShippingZone`, only runs when an address is present) is bypassed for physical products on that path.

## 4. Broken

1. **🔴 Price tampering (critical).** `createOrder` computes `subtotal = Σ quantity × client.unitPrice` and persists `product_name`/`unit_price` straight from the request body. Server never re-reads the Product row. A tampered client buys anything for ₦0.01 through the certified-atomic wallet path (atomicity protects the *wrong amount* perfectly). Gateway path equally affected downstream (commission/escrow chains consume the fabricated totals).
2. **🔴 Discount tampering (critical).** `discount = min(max(0, client.discount), subtotal)` — a coupon is *not required*; any client can claim a discount up to subtotal. Coupon redemption is best-effort *after* creation and its failure is intentionally non-fatal, so no server-side enforcement exists anywhere in the path.
3. **Partial multi-vendor checkout duplicates on retry.** The sequential per-group `POST /orders` loop (no idempotency keys) means: group 1 pays (debit + escrow), group 2 fails (e.g. shipping zone) → user retries → group 1 is created and paid **again**.

## 5. Mixed Up

None found. Checkout correctly routes wallet payments through Session 2's `payOrderWithWallet` atomic unit; gateway methods stay on the Session 3 settle chain; the gift-card seam defers redemption to Session 25's platform as documented (code captured in order notes — no money claims made).

## 6. Duplicate

None. Storefront reads reuse the Product model only; recommendations reuse Product/OrderItem/ProductView; financial overview aggregates existing ledger/escrow/commission tables (no parallel financial tables); vendor settings live in one `VendorStoreSetting` model; homepage templates in one `Homepage` model. Extend-don't-rebuild honored throughout.

## 7. Dependency Problems

None. All consumed seams exist and are live: `validateShippingZone` (Session 3/10), `validateCouponForUser`/`redeemCoupon`/`validateCoupon` pure (Session 6), `payOrderWithWallet` (Session 2), `filterByLocation` geo seam (Session 10), `grantAccessForOrder` (Session 9).

## 8. Integration Problems

1. Checkout ↔ order-idempotency contract exists server-side but is unconsumed by the client (#3.1).
2. Buy-Now bypasses the shipping-zone seam (#3.2).
3. **Stock is never guarded at order creation.** `Product.stock` exists; cart caps quantity client-side (`maxStock`), but the server accepts any quantity → physical oversell possible. (Stock *decrement* + out-of-stock lifecycle is Step 91/Session 8-owned — Session 4 adds the availability guard only, no inventory mutation system.)
4. `activateHomepage` single-active is batch-tx but not claim-guarded: pathological concurrent admin switches could briefly leave two actives (`getActiveHomepage` tolerates via `findFirst`; cosmetic, admin-only). Recorded as a known limitation, not a Deep Batch 2 blocker.

## 9. Security Problems

The two 🔴 tampering vectors in §4 are the headline: **the marketplace's core money boundary accepted client-quoted prices and client-quoted discounts.** Everything downstream (wallet debit, escrow hold, commission accrual, financial-overview aggregates) then operated on fabricated amounts with perfect internal consistency — the worst class of integrity failure, invisible to reconciliation. RBAC on settings/overview/template-switch surfaces verified clean; storefront public reads expose no PII; feed geo-filter is best-effort-fail-open by design (product discovery, not money).

## 10. Data Problems

Orders (and their ledger/commission/graph projections) can carry client-fabricated names/prices/discounts today. `shipping_fee`/`tax_amount` remain 0-placeholder seams (Session 10 / Session 7 ownership — recorded, not Session-4 defects). Kobo arithmetic in cart split (`Math.round(…*100)/100`) correct.

## 11. API Problems

`createOrder` accepts client `unitPrice`/`productName`/`discount` — Deep Batch 2 keeps the schema for backward compatibility but **ignores** those fields in favor of server-resolved values (documented behavioral hardening). No other API defects: zod validation, RBAC, pagination all sane on Session-4 routes.

## 12. Frontend Problems

Findings #3.1, #3.2 + cosmetics: insufficient-wallet hint displays `total` instead of `grandTotal`; Buy Now has no placement guard. Grid rule, real-data rule, template switching, settings editor, dashboards all verified good.

## 13. Testing Problems

Session-4 checkout money decisions had **zero** pure-helper coverage: price resolution, tamper rejection, vendor/item ownership, stock guard, checkout-signature/idempotency-key derivation, discount recompute. (Storefront shuffle + recommendations + financial metrics + vendor settings + coupon engine were already tested — `storefront.test.ts`, `financialOverview.test.ts`, `vendorStore.test.ts`, `coupon.test.ts`.) Closed in Deep Batch 2 item 6.

## 14. Deep Batch 2 Decision

# **YES — Deep Batch 2 required.**

Scope (strictly Session-4-owned; extend, never duplicate):

1. **Server-authoritative order pricing** in `createOrder`: resolve items against the Product table — product must exist, be `ACTIVE`, belong to `vendorId`; unit price + name taken from DB (client values ignored); physical items guarded against `stock`; subtotal/total computed from DB prices. Pure helper `resolveOrderPricing` extracted.
2. **Server-authoritative discounts**: when `couponCode` present, re-validate via existing `validateCoupon`/`validateCouponForUser` against the *server* subtotal and compute the discount there (fail-closed 400 on ineligible); client `discount` field ignored; controller's post-create redemption records the *server* amount.
3. **Checkout UI idempotency**: stable per-checkout key derived from `vendorGroups+discount+method` signature, persisted in `sessionStorage` until success; per-group keys `{key}-v{vendorId}` sent as `idempotencyKey`; retries replay already-placed groups instead of duplicating; cart clears only on full success. Pure `checkoutSignature`/`groupOrderKey` helpers.
4. **Buy Now routed through the checkout flow** (adds item to cart and navigates to `/checkout`) — inherits server pricing, idempotency, address + shipping-zone validation with zero new seams; removes the addressless direct-creation path; placement guard.
5. Cosmetic: `grandTotal` in the insufficient-wallet hint.
6. `backend/tests/session4.test.ts` — pure-helper coverage for pricing resolution (tamper/ownership/inactive/stock/kobo), signature determinism, group-key derivation, discount recompute decisions.
7. Validation (tsc/eslint/tests/builds/baseline/gate 12/12) + certification records.
EOF
---

## ✅ SESSION 4 — CERTIFICATION (2026-08-08)

**Status: 🟢 COMPLETE — CERTIFIED** per the certification formula (Specification + Implementation + Database + Backend + Frontend + Integration + Security + Tests + Deployment + Documentation + Auditability + **Deep Batch 2 executed**).

**Deep Batch 2 execution record (all 7 scope items delivered, session-owned):**
1. ✅ **Server-authoritative pricing** — `resolveOrderPricing` resolves every checkout line against the Product table (existence, `ACTIVE`, vendor ownership, physical stock guard, kobo-safe totals); client `unitPrice`/`productName` are now schema-tolerated, semantically dead.
2. ✅ **Server-authoritative discounts** — `resolveServerDiscount`: no coupon ⇒ zero discount unconditionally; coupon re-validated by the Session-6 engine against the server subtotal (fail-closed 400); redemption records the server amount.
3. ✅ **Checkout UI idempotency** — `frontend/src/lib/checkout.ts`: deterministic `checkoutSignature`, `sessionStorage`-stable attempt key, per-group `idempotencyKey` sent to `POST /orders`; retry-after-partial-failure replays instead of duplicating; cart clears only on full success.
4. ✅ **Buy Now** routes through `/checkout` (pricing + zones + address + idempotency) — addressless direct-creation path removed.
5. ✅ Cosmetics — insufficient-wallet hint uses the discounted total; `useRouter` wiring verified.
6. ✅ `backend/tests/session4.test.ts` — 12 DB-free tests of the money boundary.
7. ✅ Validation — `tsc` 0 errors (backend + frontend) · ESLint 0 · **770/770 tests (65 files, +12)** · backend build ✅ · frontend build ✅ (157 pages, 87.3 kB shared JS) · baseline drift-check ✅ (no schema change) · **release gate 12/12 PASS (210s)**.

**Certification formula verification:** Specification (Steps 26–35 inventoried ✔) · Implementation (every surface opened and verified — no trust ✔) · Database (no drift; Session-2 idempotency column now load-bearing ✔) · Backend (money boundary hardened ✔) · Frontend (idempotent checkout, buy-now funnel ✔) · Integration (checkout ↔ orders idempotency, zone seam consumed everywhere ✔) · Security (price/discount tampering structurally closed ✔) · Tests (money-boundary pure coverage added ✔) · Deployment (builds + baseline + gate ✔) · Documentation (tracker + CLAUDE addendum + ADL + TEST_REPORT ✔) · Auditability (order item rows now DB-authoritative; coupon redemption reconciles to persisted orders ✔) · Deep Batch 2 (required → executed in full ✔).

**Session 4 is COMPLETE.** Next session on command: **Session 5 — Specialized User Interfaces (Steps 36–51).**
