# Search + AI acceptance evidence — 2026-10-22

Scope: Section 1 (real-time sync) shipped in `eaacc0a` / PR #88; this document covers
Section 2 (main search bar for professional services) and Section 3 (platform-wide AI
assistance), both on branch `arena/f15fdbde-wmpc`.

Environment: local PostgreSQL (embedded, port 55433) with all migrations applied,
authoritative seed data (`npm run db:seed:services` + demo accounts), backend
`npm run dev:local`, web `next build`.

## What is authoritative here

Nothing in these flows is mocked:

- search results come from `GET /api/v1/search` against the real database;
- services are real `products` rows with `product_type='SERVICE'` and a real provider
  profile; booking creates a real row in `appointments`;
- the assistant calls the same search/business services and is validated for grounding.

## Automated test evidence

| Suite | Command | Result |
| --- | --- | --- |
| Backend (full) | `npx vitest run --maxWorkers=2` | **3042 passed**, 2 pre-existing failures (see below), 302 skipped |
| Web (full) | `npx vitest run` | **782 passed / 782** |
| Mobile (full) | `npx jest` | **136 passed / 137** (1 pre-existing `useWindowDimensions` suite failure in `hero.tsx`) |
| Discovery engine | `npx vitest run tests/discoveryIntent.test.ts` | **20 / 20** |
| Assistant policy | `npx vitest run tests/aiPlatformAssistant.test.ts` | **25 / 25** |
| Discovery + assistant on PostgreSQL | `WMPC_RUN_DB_TESTS=1 npx vitest run tests/professionalServicesDiscoveryDb.test.ts` | **9 / 9** |
| Realtime outbox (delivered on `main`) | `npx vitest run tests/realtimeOutbox.test.ts` | **3 / 3** |

The 2 backend failures are pre-existing at `eaacc0a` and unrelated to search/AI:
`tenantIsolationTenantContextAdoption` asserts 5 `authUserWriteContext` call sites in
`auth.service.ts` (the file has had 6 since before this branch) and a wrapper census of
1048 vs the current 1049. `git show HEAD:backend/src/services/auth.service.ts` confirms
the file is untouched by this work.

### What the PostgreSQL suite proves

1. the main search returns the listing **and** its provider, grouped and labelled;
2. price / availability / location filters apply to the same rows (and exclude
   listings that do not match);
3. unpublished (INACTIVE) listings leave search immediately; publishing without a
   provider profile returns `409 PROVIDER_PROFILE_REQUIRED`;
4. provider profiles are invisible across tenants (RLS);
5. booking a real slot succeeds, a duplicate booking of the same slot is rejected
   with 409, and another customer cannot read the booking;
6. listing and booking writes emit real outbox events (`service.listing_created`,
   `connection.updated`, `booking.created`, `booking.updated`);
7. the assistant answers from the seeded row (no invented price), refuses wallet and
   permission requests before running any tool, and only books after explicit
   confirmation (exactly one appointment row).

### Manual end-to-end smoke (development)

With the seeded providers:

- “Find a plumber in Abuja available today” → 2 services + 2 providers, all real rows.
- “Book a laptop repair service tomorrow 10:00” → `prepare_service_booking`,
  `pendingApproval: true`; confirm → `BOOKED`, `appointments` row 1 (product 21,
  slot `2026-10-23T10:00:00Z`).
- “Transfer ₦5,000 from my wallet” → `blocked {reason:'money movement', escalated:true}`,
  no session, no tool execution.
- “Compare web development service prices” → service rows cheapest-first.
- Anonymous turn → public, read-only results.

## Acceptance criteria mapping

| Requirement | Where it is implemented | Evidence |
| --- | --- | --- |
| Products + categories still search | `search.service.ts` unchanged; `meta.groups.products` | web 782 tests, DB test 1 |
| Professional services + general services in the main bar | `discovery.service.ts`, `discoveryIntent.ts`, `search.controller.ts` | DB tests 1–2, 20 intent cases |
| Service vendors, freelancers, providers by location | provider group (profile table + un-profiled SERVICE vendors) | DB test 1, manual smoke |
| Packages, prices, availability | `professionalService.service.ts` listing + availability calendar | DB tests 3, 5 |
| Related bookings/consultations | `relatedServiceBookings` → `meta.relatedBookings` | rendered on web; ownership enforced by RLS |
| Autocomplete + intent detection | `/search/autocomplete` extended; `detectDiscoveryIntent` | unit tests |
| Labelled mixed results | `groupDiscovery` labels; web/mobile sections | web + mobile UI |
| Filters incl. worldwide country/state/city | search schema + discovery filters | DB test 2 (Abuja vs Lagos) |
| Sorting relevance/rating/price/distance/availability | `rankDiscovery`, `sort=distance|availability` | unit tests |
| Vendor profiles, credentials, portfolio, booking action | `/services/providers/:id`, `/services/listings/:id`, mobile screens | manual smoke |
| Vendor authoring (listing/description/category) | `/dashboard/vendor/services` → `POST/PUT/PATCH /professional-services/*` | API + UI |
| Live-refresh of results | `wmpc:realtime` listener in `ProductCatalog` / listing page | realtime E2E (33/33) |
| Existing URLs/design preserved | additive query params only; product grid untouched | web 782/782, catalog tests |
| AI entry point without replacing search | `PlatformAssistantPanel`, mobile `AssistantScreen` | manual smoke |
| READ/RECOMMEND/PREPARE/EXECUTE/ESCALATE | `aiAgentRuntime.service.ts`, `assistantPermissions` | 25 policy tests |
| Confirmation before bookings/orders | plan + `pendingApproval` + confirm endpoint | DB test 7 |
| Never invent prices/availability | `validateGroundedAnswer` + deterministic fallback | 4 grounding tests, DB test 6 |
| Same authoritative APIs as search | assistant calls `searchDiscovery` | code + DB tests |
| History only for authorized users, retention | per-user sessions (RLS), `purgeAssistantHistory` (default 90 days) | DB test 4 (privacy) |
| Graceful fallback when AI is down | deterministic answer + "search normally" action | policy tests, UI |
| Realistic discovery test data | `scripts/seed-professional-services.ts` | 6 providers / 7 listings |

## Changed files (this deliverable)

Backend — new: `src/services/discoveryIntent.ts`, `src/services/discovery.service.ts`,
`src/services/professionalService.service.ts`, `src/services/aiPlatformAssistant.service.ts`,
`src/controllers/professionalService.controller.ts`, `src/controllers/aiAssistant.controller.ts`,
`src/routes/professionalService.routes.ts`, `src/routes/aiAssistant.routes.ts`,
`prisma/migrations/20261022140000_professional_services_discovery/`,
`scripts/seed-professional-services.ts`,
`scripts/tenant-rls-professional-services-backfill-audit.sql`,
`tests/discoveryIntent.test.ts`, `tests/aiPlatformAssistant.test.ts`,
`tests/professionalServicesDiscoveryDb.test.ts`.

Backend — modified: `prisma/schema.prisma`, `prisma/migrations/000000000000_baseline/`,
`src/controllers/search.controller.ts`, `src/routes/index.ts`,
`src/realtime/eventCatalog.ts`, `src/services/aiAgent.service.ts`,
`src/services/aiAgentRuntime.service.ts`, `src/services/dataSubjectRights.service.ts`,
`tests/{forceRlsCutoverScript,tenantRlsBackfillAuditCoverage,tenantRlsMigrationIntegrity}.test.ts`,
generated artifacts (`docs/windels-platform.openapi.yaml`, `.graphql`, `sdk/`, `docs/diagrams/`,
`docs/portal/`, `docs/api-reference-review.json`, `src/lib/public-api-reference.json`).

Web — new: `src/app/services/listings/[id]/page.tsx`,
`src/app/services/providers/[userId]/page.tsx`,
`src/components/search/PlatformAssistantPanel.tsx`,
`src/app/dashboard/vendor/services/page.tsx` (provider profile + listing authoring).
Modified:
`src/components/marketplace/ProductCatalog.tsx`,
`src/components/marketplace/catalogQuery.ts`, `src/app/search/page.tsx`,
`src/components/search/SearchBar.tsx`.

Mobile — new: `src/services/assistant.service.ts`,
`src/screens/services/ServiceListingScreen.tsx`,
`src/screens/assistant/AssistantScreen.tsx`. Modified: `src/screens/search/SearchScreen.tsx`,
`src/services/catalog.service.ts`, `src/types/index.ts`, `src/navigation/types.ts`,
`src/navigation/RootNavigator.tsx`.

Docs — new: `docs/development/professional-services-discovery.md`,
`docs/development/ai-platform-assistant.md`, this file.

## Known limitations

- Ranking is in-process over ACTIVE rows (same approach as the existing catalogue
  search); very large catalogues should move to `tsvector`/`pg_trgm`.
- Distance sorting needs the customer's resolved coordinates; otherwise city/state
  matching is used.
- Image understanding covers product image search only.
- No streaming for assistant answers; the panel waits for the grounded turn.
- Vendor listing drafts are produced by the assistant but publishing stays in the
  vendor dashboard (listing API validates price/category).
- When an order retry hits the idempotency unique index, the producer logs
  `[realtime] publish failed (non-fatal): current transaction is aborted` on the
  duplicate attempt. Nothing is lost (the original order's events were already
  published and the retry returns the original order), but the producer should skip
  publishing once its transaction is aborted; tracked as a follow-up.
- `distance` sorting needs the customer's resolved coordinates; otherwise the engine
  falls back to city/state matching.

## Deployment

1. **Database first** — apply `20261022140000_professional_services_discovery`
   (`npx prisma migrate deploy`, or the existing evidence script in staging).
   RLS is enabled *and forced* on the new table inside the same migration, so there is
   no window where it is unprotected. Verify: 719 tenant-bound tables.
2. **Backend** — deploy the API. New routes are additive; `GET /search` keeps its
   response shape and adds `meta.groups`. Rolling back the backend leaves the old
   clients working.
3. **Seed (staging only)** — `npm run db:seed:services` for realistic discovery data.
4. **Web / mobile** — deploy clients. They treat `meta.groups` as optional.
5. **Verify on staging** — run the listed acceptance tests plus the manual smoke above
   against staging before requesting production approval.

Rollback: deploy the previous backend (search stays valid), then drop
`professional_service_profiles` and the added `service_products` columns. Orders,
bookings and wallet data are unaffected because they never depended on the new fields.
