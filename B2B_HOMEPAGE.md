# WMPC Global B2B Marketplace

## Status

Integrated redesign in progress — **not staging-approved or production-ready**.
See [implementation and verification report](docs/design/b2b-redesign-report.md)
and [pre-development audit](docs/design/b2b-redesign-audit.md).

This is an original WMPC implementation inspired by dense wholesale marketplace
architecture. It does not copy third-party source, logos or protected assets.
The reference website could not be inspected directly in this restricted environment.

## Existing application integration

The Next.js/React application, Redux cart, authentication, protected routes and
Express/Prisma services remain the application architecture. No separate app,
commerce engine, order calculator or payment flow has been introduced.

- `HomepageRenderer` keeps admin-selected templates. Classic Storefront is the
  fresh-install and unavailable-config default; B2B and the other templates
  remain available.
- `SiteChrome` shares the B2B header, real category navigation, footer and mobile
  navigation across public commerce routes. Other themes retain their chrome.
- `marketplace/marketplace.module.css` defines reusable surface, typography,
  spacing, focus, responsive, button, card, catalog and workspace styles.
- `ProductCatalog` drives `/products`, `/search` and supplier catalog sections
  using existing `/search` filters, sort and server pagination. State lives in
  the URL; errors do not become fictional listings or empty successes.
- Shared product cards, supplier cards, compact product detail, purchasing
  progress, cart/checkout surfaces and buyer/vendor workspaces reuse existing
  business components. Financial handlers and cart/order payloads are unchanged.
- The vendor list uses `/products` with the signed-in user's numeric `vendorId`.
  This endpoint exposes published ACTIVE products only. Full owner inventory,
  including drafts, remains blocked pending explicit API approval. There is no
  `/products/mine` addition in this patch.
- Variations save through the existing unified-product service. They are **not**
  represented as purchasable variants in a cart contract that lacks their identity.
- Supplier contact opens `/messages?recipientId=…`; conversation creation requires
  an explicit button click and preserves the recipient through sign-in.

## Data integrity

The active B2B implementation never substitutes demo inventory, invented
categories, verification, reviews, manufacturer status, MOQ, capacity, response
rates, sales figures or discounts when data is unavailable. Homepage selection
filters are explicitly scoped to the loaded feed, not the entire marketplace.
Catalog filtering and pagination run on the server.

Slim AI assistant matches do not assert stock levels or link to fabricated
supplier IDs; buyers open the real product detail before purchasing.
Listing prices use their recorded currency. No exchange conversion or change to
payment currency authority is introduced. The existing language/currency
preferences do not imply that every page supports translation/conversion.

## Search

The global header exposes supported Products and AI Search modes, real server
autocomplete, user-scoped recent searches, and existing image/paste/voice search.
AI queries are handed to the existing `/recommendations/assistant` service.
Services, stores and live commerce remain separate linked channels; unsupported
search-type filters are not presented as working catalog filters.

## Admin campaigns and sections

Homepage Manager still controls section `enabled` and `order` values and hero
content. `hero` renders the sourcing hub, `trending` renders feed discovery.
Existing section keys are retained for compatibility:

- Real discounts, newest listings, actual sales counts and verified suppliers
  render only when corresponding data exists.
- `manufacturers` now means published supplier catalogs: factory/manufacturer
  classification is not inferred from generic vendor verification.
- `wholesale` links to the existing sourcing workspace; it does not invent MOQ
  or tier-adjusted checkout prices.
- `shopNearYou`/`shopNigeria` provide honest store/regional sourcing entry points;
  they do not assert proximity, origin, delivery coverage or open status.
- `inspiration` uses database departments instead of fictional product cards.
- `recommended` currently displays authenticated recently-viewed products.
- `liveNow` is a compatibility fallback when `liveShopping` is disabled, avoiding
  duplicate sessions. Services and app sections link to their actual channels.
- Disabled/expired/future campaign slides do not become a replacement sale.
  Without campaign configuration, one neutral WMPC catalog-navigation panel is
  available. Configured hero content does not receive appended default offers.
- Existing announcement admin rotation, impression, click and dismiss APIs are
  retained. Failed announcement requests render nothing, never a fake sale.

## RFQ

`POST /marketplace/rfq` **already exists** and accepts the form's string fields
`productName, description, quantity, targetPrice, location, specs, deadline`.
Signed-in submission is confirmed only when the endpoint returns an RFQ ID.
Guests save a device-only draft under `wmpc:rfq-drafts`; it is not posted and is
not automatically submitted after sign-in. The existing RFQ service retains
vendor matching, quote collection, permissions and notifications. Quote
acceptance does not replace authoritative checkout.

## Activation and deployment

Fresh seeds select Classic Storefront and retain existing active/default flags
on re-seed. `20261019090000_activate_classic_storefront_default` is an additive
one-time activation migration that preserves saved homepage configurations and
runs after the earlier B2B/Classic/Premium activations, so Classic Storefront is
the final default on a fully migrated database. It must be reviewed and tested
in staging before any deployment database is changed. No production deployment
or migration has been performed.

## Verification

Current results, screenshots, limitations, exact commands and remaining release
gates are recorded in `docs/design/b2b-redesign-report.md`. Historical homepage-only
or whole-repository pass counts are not evidence for the expanded redesign.
