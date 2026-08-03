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
