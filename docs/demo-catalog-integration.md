# WMPC demo catalog integration

## Result

The marketplace demo catalog is now persisted in the existing PostgreSQL/Prisma architecture and served through the existing storefront, search, food, product-detail, cart, checkout and order APIs. Frontend product arrays are no longer the source of truth for the imported offers.

| Measure | Result |
|---|---:|
| Discovered source occurrences | 101 |
| Canonical products imported | 84 |
| Existing products preserved on re-import | 84 |
| Duplicate occurrences prevented on re-import | 101 |
| Category nodes connected | 119 |
| Products with category, media, specifications, inventory and shipping rows | 84 / 84 |
| Products with demo provenance | 84 / 84 |
| Variable products / sellable variations | 59 / 76 |
| Explicit sample reviews | 84 |
| Sample reviews marked verified purchase | 0 |
| Duplicate SKUs / slugs in demo catalog | 0 / 0 |
| Brand links | 5 (identified brands; other demo items are unbranded) |
| Digital / service / course / animal extensions | 2 / 16 / 1 / 1 |
| Event-ticket and subscription links | 1 / 1 |
| Applied migrations | 132 |

The catalog audit reports no missing required catalog relations or local image files. “Complete” here means the required database/API catalog structure is present; it does not mean third-party artwork rights or real vendor offers have been verified.

## What changed

- Canonical importer: `backend/src/services/demoCatalog.service.ts`, driven by `backend/prisma/demo/catalog.json` and `source-inventory.json`.
- All demo seed entry points now call the same importer. Imports use an advisory lock, transaction, stable source keys, unique SKU/slug/media/attribute/option constraints, and preserve edited product records on re-run.
- Demo provenance is stored in `product_demo_metadata`; products, vendors, reviews and checkout orders carry explicit demo flags.
- Product detail reads include media, specifications, variations, inventory, shipping, typed extensions and demo provenance. Category filters include child and grandchild categories.
- Variation IDs flow from selection through cart and checkout into `order_items.variation_id`. Checkout re-prices from the database, enforces wholesale minimum quantity, and uses variation-specific stock.
- Demo orders can be created for verification and appear labelled in order history, but real wallet/card payment is rejected with `DEMO_PAYMENT_DISABLED`. Verification orders were cancelled; no payment was collected.
- Sample reviews are labelled, dated, non-verified and excluded from genuine purchase verification. Rating distribution is returned by the reviews API and displayed separately from verified aggregates.
- Super Admin can edit any product through the validated product wizard and replace a demo vendor without rebuilding the product, media, variations or source history. Vendors remain restricted to their own products.
- Homepage service/creator/story product references resolve to database product IDs. Hardcoded demo product/service/store offer arrays were removed. Vendor card counts and verification are derived from database products rather than invented.
- Original, clearly labelled sample PDF downloads and a sample course lesson were added. Event/subscription links are demo-only and do not represent real scheduled offers.

## Verification

Commands run successfully:

```sh
npm --prefix backend run db:local:migrate
npm --prefix backend run catalog:demo
npm --prefix backend run catalog:demo  # second run: created 0, preserved 84
node --env-file=.env.local --import tsx scripts/verify-demo-catalog.ts --checkout
WMPC_RUN_DB_TESTS=1 node --env-file=.env.local ./node_modules/vitest/vitest.mjs run \
  tests/demoCatalogIntegration.test.ts tests/variantOptions.test.ts \
  tests/listingPricing.test.ts tests/productVendorWrite.test.ts
npm --prefix frontend run typecheck
npm --prefix frontend test -- --run tests/components/ProductActions.test.tsx \
  tests/components/SampleFoodVendorPage.test.tsx tests/components/ProductDetailReliability.test.tsx \
  tests/components/LiveNowVendors.test.tsx tests/lib/catalogQuery.test.ts
npm --prefix frontend run build
npm --prefix backend run build:transpile
git diff --check
```

Results:

- Backend targeted tests, including real PostgreSQL/RLS vendor-write tests: **47 passed**.
- Frontend targeted tests: **41 passed**.
- Frontend TypeScript check and production build: **passed**.
- Backend memory-bounded production transpile: **978 TypeScript files emitted successfully**.
- Live smoke checks through the storefront proxy returned HTTP 200 for homepage, product detail, product API, feed, search, food vendors and reviews. Demo markers were present on product/feed/search responses.
- Checkout verification confirmed server-authoritative product name/price, persisted variation ID, demo order flag, cross-vendor read rejection, real-payment rejection, and cancellation without payment.

## Outstanding release gates

1. **Backend full typecheck:** the repository’s full `tsc` gate exceeds this sandbox’s memory even with sharding. The production transpile and targeted runtime/DB tests pass, but full backend type checking must be run on a larger CI runner before release.
2. **Artwork rights:** local demo images are illustrative and provenance is recorded in `backend/prisma/demo/artwork-provenance.json`. Third-party commercial rights have not been cleared; some images are representative rather than exact vendor photography. Replace with vendor-owned/licensed assets before commercial promotion.
3. **Real vendor verification:** demo prices, stock, specifications, sample ratings and vendor identities remain sample data. Replace the demo vendor, confirm the offer, and approve the listing before treating it as live inventory.
4. **Upgrade-path rehearsal:** migrations were applied successfully to the local database. Rehearse the additive migrations against a production-sized backup, especially if legacy duplicate media/attribute/option rows exist.

## Preview

The storefront dev server is running on port 3000 and the API on port 5000. The storefront proxies `/api/*` to the backend; browser code does not call localhost directly.
