# FF-2026-11-09: Meta Pixel integration (feature-freeze exception)

Status: open. OWNER SIGN-OFF PENDING. Recorded in-repo following the precedent of `docs/ops/owner-tickets/FF-2026-11-05-audit-log-delete.md`. Copy this to a GitHub issue if one is preferred.

## Release status (10 November 2026)

DO NOT MERGE. Not approved for merge, deployment or production use. PR #186 stays open. Nothing has been merged, deployed or switched on anywhere.

What is still missing, none of which can be done in code:

| # | Condition | Who | State |
| --- | --- | --- | --- |
| 1 | Test with a real Pixel in Meta Events Manager, with signed evidence (`docs/integrations/meta-pixel-events-manager-runbook.md`) | Engineering + marketing | Not run |
| 2 | Approval of the consent wording, which changed on 10 November 2026 | Privacy / legal | Open |
| 3 | Decision on Sign Up, which is never reported under the prospective-only rule | Product owner + privacy / legal | Open |
| 4 | This feature-freeze exception | Freeze owner | Open |
| 5 | A CI run. Every job on GitHub stops within seconds because of an account billing problem | Account owner | Open |

The verification done in development used a stand-in for Meta's library. It is not evidence for condition 1.

## Feature-freeze exception: one new backend service and four API operations (owner sign-off required)

Type: governance exception under FEATURE_FREEZE_ACTIVE (`docs/ops/feature-freeze-baseline.json`)
Branch: `arena/492783ee-wmpc`
Requested by: product owner request for an admin-controlled Meta Pixel integration (Sign Up, Lead, Purchase, Booking).

Metrics affected:
- `backendServices` +1 (`backend/src/services/metaPixel.service.ts`).
- `openApiPaths` 1929 → 1932 (+3) and `openApiOperations` 2391 → 2395 (+4): `GET` and `PUT /api/v1/admin/meta-pixel`, `GET /api/v1/analytics/meta-pixel/config`, `POST /api/v1/analytics/meta-pixel/conversions/claim`. The five SDKs were regenerated from the document and gained the same four operations.

Metrics deliberately not affected:
- `prismaModels`, `prismaEnums`: no schema change and no migration. The setting uses the existing platform-settings store and the release record uses the existing audit log.
- `backendRoutes`: no new route module. Two routes were added to `backend/src/routes/admin.routes.ts` and two to `backend/src/routes/analytics.routes.ts`.
- `frontendPages`: no new page. The admin control is a card on the existing Admin → Settings page.

Why a new service rather than extending an existing one: the integration has one job (typed settings plus a consent-gated, exactly-once release of four conversions) and is deliberately isolated so that no sign-up, enquiry, payment or booking code depends on it. Folding it into an existing service would have coupled tracking to those flows.

How the OpenAPI document was updated: only the three Meta Pixel paths were added, byte-for-byte as `backend/scripts/generate-openapi.mjs` emits them. A full regeneration was not committed because the document was already out of date on `main` for unrelated routes (global logistics, localization, role annotations) and regenerating would have pulled all of that into this change. `npm run openapi:check` therefore still reports the earlier, unrelated drift.

Other derived files brought into line, each limited to what this change causes:
- `backend/docs/windels-platform.graphql`: the four matching fields (two queries, two mutations), as `backend/scripts/generate-graphql.mjs` emits them.
- `docs/portal/index.html` and `docs/portal/index.json`: the SDK operation counts and the sizes of the OpenAPI document, the GraphQL schema and `sdk/`.
- `backend/src/data/assistantPublicSources.json`: the Privacy page entry, which now includes the "Advertising measurement" section.
- `docs/ops/production-status.json` (`verifiedInventory`): OpenAPI 1932 paths / 2395 operations, GraphQL 1069 queries / 1326 mutations.

For every generator, regenerating on this branch produces exactly the same remaining difference as regenerating on `main`. `docs/CAPABILITY_MATRIX.md` was left alone: its service and test-file counts were already out of date on `main`, so there was no correct partial update to make.

State of the gate: `npm run freeze:check` was already failing on `main` before this change (models 868 vs 864, services 501 vs 497, route modules 237 vs 236, pages 326 vs 324, none registered). This exception accounts only for what this change adds; it does not approve, re-pin or hide that earlier drift, so the gate still fails until the earlier drift is resolved by its owners.

Added in the final review round (no further metric change):
- A new consent type, `advertising_measurement`, in the existing Consent Center list (`backend/src/services/consentPrivacy.service.ts`). It is a text value, not a database enum: no schema change and no migration. It replaces the first version's use of the shared `marketing` consent, which the campaign engine reads as permission to send marketing messages.
- `backend/tests/tenantIsolationBatchAuditLog.test.ts`: the audit-writer count is pinned at 67 (the 66 that were pinned, plus the one this change adds). The code has 69, because `main` already has 68. The test is therefore red here, as it is red on `main` (68 against 66). Pinning 69 would also approve two writers this change did not add, so that is left to the owner. See `docs/integrations/meta-pixel-baseline-failures.md`.

Owner decisions of 10 November 2026, as carried out (no metric change):
- Consent is prospective only. Only what a person does after allowing is reported. The 72-hour look-back of the earlier version is gone, and there is no backfill setting. One existing file changed on the server (`backend/src/services/metaPixel.service.ts`); the prompt, the Privacy Policy, the preference card and the admin screen were reworded. No new service, route, page, model or API operation.
- Advertising measurement stays separate from marketing messages. A new test file, `backend/tests/metaPixelConsentSeparation.test.ts`, runs the real campaign code and the assistant's campaign tool against an account that has allowed only advertising measurement, and expects a refusal on every channel.
- The audit-writer count is not set to 69. It stays at 67 and the test stays red. The two logistics writers are recorded separately, for their owner, in `docs/ops/owner-tickets/AUDIT-2026-11-10-logistics-audit-writers.md`.
- Consequence that needs a decision: Sign Up is never reported, because an account exists before it can consent. Nothing was built to get around this. The options are in `docs/integrations/meta-pixel-security-privacy-review.md`, under "Sign Up: the options".

Behaviour for owners to know about:
- Off by default. Nothing is loaded or sent until an admin enables it with a valid Pixel ID.
- Each person is asked for consent on each device before Meta's script loads. Only what they do after allowing is reported. The prompt and the "Advertising measurement" section of the Privacy page need privacy/legal review before production use.
- Not yet tested against a real Pixel in Meta Events Manager. That test is a release condition: `docs/integrations/meta-pixel-events-manager-runbook.md`.
- Details: `docs/integrations/meta-pixel.md`. Open decisions: `docs/integrations/meta-pixel-security-privacy-review.md`, section "Decisions that need an owner".

Decision requested:
1. Approve the exception, or
2. Reject it and specify where the logic should live instead.

Until this is decided, the exception stays recorded as "Owner sign-off pending" in `feature-freeze-baseline.json`.

---

## Owner decision (2026-12-20)

**Signed off.** The owner approved this feature-freeze exception in the 2026-12-20 decision batch (recorded alongside FF-2026-11-13/14, FF-2026-11-27, FF-2026-12-11 and the 2026-12-16/20 drift re-pins). The corresponding entries in `docs/ops/feature-freeze-baseline.json` now read "owner signed off 2026-12-20". FF-2026-11-05 (audit-log hardening) was held in the same batch and remains pending.
