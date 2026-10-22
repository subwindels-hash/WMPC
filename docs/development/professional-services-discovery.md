# Professional services discovery (Session 40)

Status: implemented and verified on `arena/f15fdbde-wmpc`. Realtime sync is delivered by
`main`'s transactional outbox; see `backend/docs/realtime-sync-operations.md`. Professional
services publish through that same outbox (`appendRealtimeEvent`).

## What changed, in one paragraph

The existing search bar now returns **products, professional services and service
providers** from the **same `GET /api/v1/search` call**. There is no second search
experience, no second database and no client-side catalogue: the product payload is
byte-identical to before, and the new groups ride along in `meta.groups`. Services
are ordinary catalogue products (`product_type = 'SERVICE'`) so checkout, orders and
bookings keep using the existing money and order paths; the provider side is one new
tenant-scoped table (`professional_service_profiles`).

## Data model

| Object | Purpose | Notes |
| --- | --- | --- |
| `professional_service_profiles` (new) | provider/freelancer profile: headline, bio, skills, service categories, service area, credentials, portfolio, weekly availability | 1:1 with `users.id` (unique `user_id`), tenant-stamped, `FORCE` row-level security, `status` ACTIVE/DRAFT/SUSPENDED |
| `products` (`product_type = 'SERVICE'`) | service packages with real prices | existing table; no new price or order model |
| `service_products` (existing extension) | headline, pricing unit, duration, delivery mode, skills, portfolio, credentials, availability, booking horizon | extended, not duplicated |
| `booking_products` (existing extension) | availability JSON, timezone, max-per-slot | used by the availability calendar |
| `appointments` (existing) | the booking itself | created through `appointment.service.ts` |

Migration: `prisma/migrations/20261022140000_professional_services_discovery/migration.sql`
(applied locally; 719 tenant-bound tables, 47 FORCE, RLS census tests re-pinned).
Every new table appears in exactly one backfill audit file
(`scripts/tenant-rls-professional-services-backfill-audit.sql`).

## Search behaviour

`backend/src/services/discoveryIntent.ts` is pure and deterministic:

- **intent detection** – product vs service vs vendor vs professional vs comparison vs booking;
- **normalisation** – lowercase, accent/diacritic fold, punctuation strip, light stemming
  (`tutoring` → `tutor`, `cleaning` → `clean`, `plumbing` → `plumb`), typo tolerance
  (Levenshtein ≤ 2 for tokens ≥ 4 chars) and a curated services synonym map;
- **filters** – category, service category, location (`country`/`state`/`city` and ids),
  price range (money is parsed from the message with thousands separators preserved),
  rating, availability (`today`/`tomorrow`/`weekend`/`week`), delivery mode
  (`REMOTE`/`ONSITE`/`HYBRID`), provider kind, verified-only, product type;
- **ranking** – relevance floor (`score ≥ 20`, `matchedOn` required) then rating,
  price, distance and next-available ordering; `sort=distance|availability` are
  additive values (catalogue sorts unchanged);
- **grouping/facets** – `Products`, `Professional services`, `Service providers & vendors`.

`backend/src/services/discovery.service.ts` loads only `ACTIVE` rows through
`searchPlatformContext()` (the existing publication/tenant gate), joins providers to
`professional_service_profiles` and, for service vendors without a profile, to
`vendor_profiles` (de-duplicated by `user_id`). No new search dependency was added;
the existing catalogue query + in-process ranking is reused.

`GET /api/v1/search` response additions (all additive):

```
meta.groups = {
  products:  { label, total, items },
  services:  { label, total, items },
  providers: { label, total, items },
}
meta.facets, meta.intent, meta.appliedFilters, meta.correctedQuery,
meta.relatedBookings, meta.discovery { ranking, tookMs, entityTypes, labels }
```

`GET /api/v1/search/autocomplete` now also returns `services`, `providers` and
`corrected` alongside the unchanged product/tag/vendor arrays.

## API surface

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/professional-services/profiles/:userId` | optional | provider profile, credentials, portfolio, listings |
| GET | `/professional-services/listings/:id` | optional | listing + provider + availability summary |
| GET | `/professional-services/listings/:id/availability` | public | real slot calendar (provider timezone, ≤ 90 days) |
| POST | `/professional-services/listings/:id/book` | customer | creates a real appointment (slot re-checked) |
| GET | `/professional-services/bookings` | auth | the caller's own bookings (customer or provider view) |
| GET/PUT | `/professional-services/profile` | provider | profile read/update (`products:create`) |
| GET | `/professional-services/my-listings` | provider | the caller's own listings, including drafts/paused |
| POST/PATCH | `/professional-services/listings[/:id]` | provider | create/update listings (`products:*`) |
| POST | `/professional-services/reindex` | ADMIN+ | re-index service listings |

Bookings emit `booking.created` / `booking.updated` inside the same transaction as
the appointment row; listing changes emit `service.listing_created|updated|paused`
and `service.profile_updated`, so both clients converge without polling.

## Client surface

- **Web** – `ProductCatalog` renders the labelled groups under the (unchanged) product
  grid, plus related bookings and a "did you mean" line when the query was corrected.
  It also re-runs its own query when the platform publishes `product.*`, `inventory.*`,
  `service.*` or `promotion.*` events (the `wmpc:realtime` DOM event emitted by the
  Session-39 client), so a price or listing change lands without a refresh.
  Filters gained service category, availability, delivery method, minimum rating and
  verified-only; existing filter URLs are untouched (empty values are not written).
  New pages: `/services/listings/[id]` (detail + real slot picker + booking) and
  `/services/providers/[userId]` (profile, credentials, portfolio, packages).
- **Vendor dashboard** – `/dashboard/vendor/services` creates/updates the provider
  profile and publishes or pauses listings through the same API, so a new listing is
  searchable (web + mobile) as soon as it is ACTIVE.
- **Mobile** – `SearchScreen` shows the same labelled service/provider sections from the
  same response; `ServiceListingScreen` books through the same endpoint.

## Verification

- `tests/discoveryIntent.test.ts` — 20 DB-free cases (intent, synonyms, typos, filters,
  money parsing, availability, ranking, grouping) — green.
- `tests/professionalServicesDiscoveryDb.test.ts` — 9 real-PostgreSQL cases (grouped
  search, filters, publication, RLS isolation, booking + duplicate + privacy, outbox
  events, assistant grounding/blocking/confirmation) — green.
- `scripts/seed-professional-services.ts` (`npm run db:seed:services`) seeds six real
  providers and seven listings across NG/FCT/LA (Abuja, Lagos).

## Known limitations

- Ranking runs in-process over active rows (same as the existing catalogue search).
  At a much larger catalogue this should move to Postgres `tsvector`/`pg_trgm`
  indexes; the query contract would not change.
- Distance sorting needs the customer's resolved coordinates; without them the
  engine falls back to city/state matching.
- Image understanding is limited to the existing product image search
  (`POST /search/image`); there is no image understanding for services.
- `serviceCategory` is stored as a tag on the listing, so a listing has exactly one
  service category.

## Rollback

1. Stop writing to the new fields (deploy the previous release).
2. `DROP TABLE "professional_service_profiles";` and drop the added
   `service_products` columns — the catalogue, orders, bookings and wallet are
   untouched because they never depended on them.
3. Revert the `/professional-services` and `/ai/assistant` route mounts; the search
   response stays valid with `meta.groups` absent (clients treat it as optional).
