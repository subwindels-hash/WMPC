# Automotive Marketplace (Cars & Vehicles)

Status: implemented and verified on a local development database. **Not production certified.**
The addition is recorded in `docs/ops/feature-freeze-baseline.json` with owner sign-off pending.

## Pages

| Path | Who | Purpose |
|---|---|---|
| `/cars` | Everyone | Showroom: categories, featured, newest, dealerships, near you, recently viewed, recommended, auctions |
| `/cars/search` | Everyone | Filters and sorting |
| `/cars/[slug]` | Everyone | Gallery, 360° frames, specifications, purchase panel, questions, reviews |
| `/cars/my` | Buyer | Orders, payments, confirmation, disputes, reviews, enquiries |
| `/cars/sell` | Seller | Verification, documents, inventory, handovers, enquiries, sales |
| `/dashboard/admin/automotive` | Admin, Super Admin | Verification, moderation, orders, settings, analytics, audit trail |

## Order lifecycle

Vehicle orders are separate from product orders. Money moves only through the existing wallet and wallet ledger.

`RESERVED → PAID → HANDOVER → BUYER_CONFIRMED → COMPLETED`, with `CANCELLED`, `EXPIRED`, `REFUNDED` and `DISPUTED`.

- Payment is debited from the buyer's wallet and held. It is not sent to the seller.
- Only a Super Admin can release funds (after `BUYER_CONFIRMED` or a dispute) or force a refund.
- Release credits the seller's wallet less commission. Withdrawals use the existing payout process.
- Unpaid reservations expire and are refunded by a sweep that runs every 60 seconds.
- A partial unique index allows one live order per vehicle. Purchases need an `Idempotency-Key`.
- Ledger references are `AUTO-<order>-HOLD`, `-BALANCE`, `-RELEASE` and `-REFUND` style and are unique.

## Access and privacy

- Sellers must be verified before listing. Every edit is reviewed again before it is public.
- The VIN is masked for the public. The owner, staff and a buyer with money committed see it in full.
- Seller documents are stored privately, never under `/uploads`. Upload needs `MALWARE_SCAN_HOST`; without a scanner it returns 503.
- `auto_events` is append-only. Administrator actions are also written to the platform audit log.
- All `auto_*` tables force row-level security by tenant.

## API

Public and signed-in routes are under `/api/v1/automotive`; staff routes are under `/api/v1/admin/automotive`.
See the generated specification in `backend/docs/windels-platform.openapi.yaml`.

## Local development

```bash
cd backend
npm run db:seed              # base demo accounts
npm run db:seed:automotive   # demo dealership and vehicles (refuses to run in production)
```

Database-backed tests need a disposable migrated database:

```bash
cd backend
WMPC_RUN_DB_TESTS=1 npx vitest run tests/automotive
```

## Parts, accessories, motorcycles and bicycles

Complete cars use the vehicle flow above. Everything else in the six automotive and
mobility departments is an ordinary marketplace product, so cart, checkout, wallet,
ledger, orders, delivery, settlement, wishlist and reviews are the existing ones.
The extra data is a listing type, shipping availability, delivery location and
compatibility rows (`prisma/domains/21_mobility.prisma`).

| Page | Who | What |
| --- | --- | --- |
| `/cars/parts` | Buyers | Search by department, brand or make, model, year, engine size, part number, bicycle and wheel size, price and condition; compare and add to cart |
| `/cars/sell/parts` | Vendors | Create or edit a listing with compatibility; every save goes back to review |
| `/dashboard/admin/automotive/mobility` | Admin, Super Admin | Approve, reject and feature listings, resolve disputes; Super Admin also manages categories, brands and commission rates |

API: `/api/v1/mobility/{categories,catalog,search,products/:id,listings}` and
`/api/v1/admin/mobility/{listings,catalog,commissions}`. Category and subcategory
editing uses the existing `/api/v1/products/categories` routes.

- Vendors cannot activate these listings themselves; publishing always goes to review.
- Disabling a category hides its listings and blocks new saves and checkout.
- Home delivery needs a delivery rate for the destination, set on `/admin/delivery`.
  Without one, checkout refuses rather than guessing a fee.
- A collection-only listing can be checked out only where a vendor pickup rate exists;
  otherwise the buyer messages the vendor.

Categories: `cd backend && npm run categories:seed`. Tests:
`WMPC_RUN_DB_TESTS=1 npx vitest run tests/mobilityDb` on a disposable database.

## Known limits

- Online payment is available for NGN listings only. Other currencies are enquiry only.
- Vehicle auctions use the platform auction engine (products in the Vehicle Auctions subcategory), so they settle as product orders, not through the vehicle escrow above.
- Delivery is a recorded handover plus the seller's delivery notes. There is no shipping quote, tracking or registry ownership transfer.
- Financing is seller-supplied text. There is no lender, VIN history or inspection provider integration.
- Country guidance on detail pages is general and is not legal advice.
- The mobile app has no automotive screens.
- Compatibility is typed by the vendor. There is no VIN decoding or licensed parts-fitment data,
  and the brand catalogue starts with a few demo entries only.
- Commission on a multi-item order uses the first item's category (existing order behaviour).
- Parts listings have no product variations or bulk import from this form.

## Vehicle categories

Complete cars and motorcycles (`auto_vehicles.category_id`) are filed under the
platform subcategories of **Cars & Vehicles** and **Motorcycles & Bikes**. The
seller form asks for one; when an API caller leaves it out it is derived from
body type, fuel, condition and price. Motorcycles must use a motorcycle
subcategory. Switching a subcategory (or its department) off hides its vehicles
from search and the showroom and refuses new listings and new orders. Existing
direct links and orders already placed are unaffected.
