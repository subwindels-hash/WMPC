# FF-2026-11-09: Meta Pixel integration (feature-freeze exception)

Status: **open. Owner sign-off pending.** Recorded in-repo following the precedent of `docs/ops/owner-tickets/FF-2026-11-05-audit-log-delete.md`. Copy this to a GitHub issue if one is preferred.

## Feature-freeze exception: one new backend service and four API operations (owner sign-off required)

**Type:** governance exception under FEATURE_FREEZE_ACTIVE (`docs/ops/feature-freeze-baseline.json`)
**Branch:** `arena/492783ee-wmpc`
**Requested by:** product owner request for an admin-controlled Meta Pixel integration (Sign Up, Lead, Purchase, Booking).

**Metrics affected:**
- `backendServices` +1 (`backend/src/services/metaPixel.service.ts`).
- `openApiPaths` 1929 → 1932 (+3) and `openApiOperations` 2391 → 2395 (+4): `GET` and `PUT /api/v1/admin/meta-pixel`, `GET /api/v1/analytics/meta-pixel/config`, `POST /api/v1/analytics/meta-pixel/conversions/claim`. The five SDKs were regenerated from the document and gained the same four operations.

**Metrics deliberately not affected:**
- `prismaModels`, `prismaEnums`: no schema change and no migration. The setting uses the existing platform-settings store and the release record uses the existing audit log.
- `backendRoutes`: no new route module. Two routes were added to `backend/src/routes/admin.routes.ts` and two to `backend/src/routes/analytics.routes.ts`.
- `frontendPages`: no new page. The admin control is a card on the existing Admin → Settings page.

**Why a new service rather than extending an existing one:** the integration has one job (typed settings plus a consent-gated, exactly-once release of four conversions) and is deliberately isolated so that no sign-up, enquiry, payment or booking code depends on it. Folding it into an existing service would have coupled tracking to those flows.

**How the OpenAPI document was updated:** only the three Meta Pixel paths were added, byte-for-byte as `backend/scripts/generate-openapi.mjs` emits them. A full regeneration was not committed because the document was already out of date on `main` for unrelated routes (global logistics, localization, role annotations) and regenerating would have pulled all of that into this change. `npm run openapi:check` therefore still reports the earlier, unrelated drift.

**Other derived files brought into line, each limited to what this change causes:**
- `backend/docs/windels-platform.graphql`: the four matching fields (two queries, two mutations), as `backend/scripts/generate-graphql.mjs` emits them.
- `docs/portal/index.html` and `docs/portal/index.json`: the SDK operation counts and the sizes of the OpenAPI document, the GraphQL schema and `sdk/`.
- `backend/src/data/assistantPublicSources.json`: the Privacy page entry, which now includes the "Advertising measurement" section.
- `docs/ops/production-status.json` (`verifiedInventory`): OpenAPI 1932 paths / 2395 operations, GraphQL 1069 queries / 1326 mutations.

For every generator, regenerating on this branch produces exactly the same remaining difference as regenerating on `main`. `docs/CAPABILITY_MATRIX.md` was left alone: its service and test-file counts were already out of date on `main`, so there was no correct partial update to make.

**State of the gate:** `npm run freeze:check` was already failing on `main` before this change (models 868 vs 864, services 501 vs 497, route modules 237 vs 236, pages 326 vs 324, none registered). This exception accounts only for what this change adds; it does not approve, re-pin or hide that earlier drift, so the gate still fails until the earlier drift is resolved by its owners.

**Added in the final review round (no further metric change):**
- A new consent type, `advertising_measurement`, in the existing Consent Center list (`backend/src/services/consentPrivacy.service.ts`). It is a text value, not a database enum: no schema change and no migration. It replaces the first version's use of the shared `marketing` consent, which the campaign engine reads as permission to send marketing messages.
- `backend/tests/tenantIsolationBatchAuditLog.test.ts`: the audit-writer count is pinned at 67 (the 66 that were pinned, plus the one this change adds). The code has 69, because `main` already has 68. The test is therefore red here, as it is red on `main` (68 against 66). Pinning 69 would also approve two writers this change did not add, so that is left to the owner. See `docs/integrations/meta-pixel-baseline-failures.md`.

**Behaviour for owners to know about:**
- Off by default. Nothing is loaded or sent until an admin enables it with a valid Pixel ID.
- Each person is asked for consent on each device before Meta's script loads. The prompt and the "Advertising measurement" section of the Privacy page need privacy/legal review before production use.
- Not yet tested against a real Pixel in Meta Events Manager. That test is a release condition: `docs/integrations/meta-pixel-events-manager-runbook.md`.
- Details: `docs/integrations/meta-pixel.md`. Open decisions: `docs/integrations/meta-pixel-security-privacy-review.md`, section "Decisions that need an owner".

**Decision requested:**
1. Approve the exception, or
2. Reject it and specify where the logic should live instead.

Until this is decided, the exception stays recorded as "Owner sign-off pending" in `feature-freeze-baseline.json`.
