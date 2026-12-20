# FF-2026-11-10: TikTok Pixel integration (feature-freeze exception)

Status: open. OWNER SIGN-OFF PENDING. Recorded in-repo following the precedent of `docs/ops/owner-tickets/FF-2026-11-09-meta-pixel.md`. Copy this to a GitHub issue if one is preferred.

## Owner merge decision (11 November 2026)

The owner directed, on 2026-11-11, that PR #189 (`feat(marketing): TikTok Pixel integration (Phase 1)`, commits `b7bd3e0` + `1a1322d`) be merged to `main`, with the pending conditions below accepted by the owner as part of that instruction. Hosted CI jobs still complete in ~2 seconds with empty output (account billing block — no gate actually ran and still does not run). The independent review happened; its two findings were remediated and re-verified, and a further formal independent re-review of the remediation has not taken place. The owner's merge instruction is not a sign-off on the consent wording, the feature-freeze exception, or the production release — those remain exactly as open as before, and are not recorded here as approved.

Merging does not enable the Pixel. It remains off by default; no TikTok script loads and nothing is sent until an ADMIN/SUPER_ADMIN enables it with a valid Pixel ID in Admin → Settings, after the owner-side release conditions are met. Production deployment remains unauthorized and requires its own owner decision (and a real-Pixel Events Manager run). Do not read "merged" as "released".

| # | Condition | State after the merge instruction |
| --- | --- | --- |
| 1 | TikTok Events Manager test with a real Pixel | Not run — release condition for production, not waived |
| 2 | Owner approval of the (corrected) consent wording | Not given — sign-off pending |
| 3 | This feature-freeze exception | Not approved — pending |
| 4 | Hosted CI evidence | Impossible in current state — account billing block |
| 5 | Production deployment / Pixel enablement | Not authorized |

## Release status (10 November 2026)

DO NOT MERGE. Not approved for merge, deployment or production use. This work is not merged, not deployed and not enabled anywhere. The Pixel is off by default and nothing is sent to TikTok until a Super Admin supplies a valid Pixel ID and explicitly enables it.

What is still missing, none of which can be done in code:

| # | Condition | Who | State |
| --- | --- | --- | --- |
| 1 | Test with a real Pixel in TikTok Events Manager (Test Events), with signed evidence (`docs/integrations/tiktok-pixel.md`, section "Verification status") | Engineering + marketing | Not run |
| 2 | Approval of the consent wording for `tiktok_measurement` | Privacy / legal | Open |
| 3 | This feature-freeze exception | Freeze owner | Open |
| 4 | A CI run. Every job on GitHub stops within seconds because of an account billing problem | Account owner | Open |

The verification done in development used a stand-in for TikTok's library. It is not evidence for condition 1.

## Feature-freeze exception: one new backend service, six API operations (owner sign-off required)

Type: governance exception under FEATURE_FREEZE_ACTIVE (`docs/ops/feature-freeze-baseline.json`)
Branch: `arena/a376aa55-wmpc`
Requested by: product owner request for an admin-controlled TikTok Pixel integration (PageView, ViewContent, Search, AddToCart, RemoveFromCart, InitiateCheckout, AddPaymentInfo, PlaceAnOrder, CompletePayment, Contact, SubmitForm).

Metrics affected:
- `backendServices` +1 (`backend/src/services/tiktokPixel.service.ts`).
- `openApiPaths` 1929 → 1937 overall (+5 over baseline, of which +3 is FF-2026-11-09 Meta Pixel): `/api/v1/admin/tiktok-pixel`, `/api/v1/admin/tiktok-pixel/diagnostics`, `/api/v1/analytics/tiktok-pixel/config`, `/api/v1/analytics/tiktok-pixel/conversions/claim`, `/api/v1/analytics/tiktok-pixel/diagnostics`.
- `openApiOperations` 2392 → 2401 overall (+6 over the Meta-adjusted state): `GET` and `PUT /api/v1/admin/tiktok-pixel`, `GET /api/v1/admin/tiktok-pixel/diagnostics`, `GET /api/v1/analytics/tiktok-pixel/config`, `POST /api/v1/analytics/tiktok-pixel/conversions/claim`, `POST /api/v1/analytics/tiktok-pixel/diagnostics`.
- `frontendPages` 324 (no change): the admin control is a panel embedded in the existing Admin → Settings page (`frontend/src/app/dashboard/admin/settings/page.tsx`, like the Meta Pixel integration). No new page, route or screen was added.

Metrics deliberately not affected:
- `prismaModels`, `prismaEnums`: no schema change and no migration. The setting uses the existing platform-settings store and the release record uses the existing audit log.
- `backendRoutes`: no new route module. Three routes were added to `backend/src/routes/admin.routes.ts` and three to `backend/src/routes/analytics.routes.ts`.

Why a new service rather than extending an existing one: the integration has one job (typed settings plus a consent-gated, exactly-once release of the two server-verifiable conversions, plus counter-only diagnostics) and is deliberately isolated so that no sign-up, enquiry, payment or booking code depends on it. Folding it into an existing service would have coupled tracking to those flows. It mirrors the Meta Pixel service and reuses the same consent infrastructure; it does not create a competing configuration system.

How the OpenAPI document was updated: only the five TikTok paths were added, and they are byte-for-byte as `backend/scripts/generate-openapi.mjs` emits them — the generator was taught to spell `TikTok` as one word (proper-noun normalisation in `humanise()`, the only behavioural change and it affects only `TikTok`-handler summaries), and the two POST response entries follow the generator's uniform POST → 201 convention like the rest of the document. The committed artifact (`x-schema-derived: false`) therefore contributes zero divergence to a future full regeneration; the actual handlers answer `200` (`conversions/claim` via `successResponse`) and `204` (`.../diagnostics`, no body), as noted in `docs/integrations/tiktok-pixel.md`. A full regeneration was not committed because the document was already out of date on `main` for unrelated routes and regenerating would have pulled all of that into this change. `npm run openapi:check` therefore still reports the earlier, unrelated drift. The same holds for GraphQL: the six TikTok fields are byte-for-byte `generate-graphql.mjs` output; `graphql:check` still reports the unrelated `main` drift. `sdk:check` passes — all five SDK `GENERATED.md` files pin the sha256 of the committed OpenAPI artifact.

Other derived files brought into line, each limited to what this change causes:
- `backend/docs/windels-platform.graphql`: the six matching fields (three queries, three mutations), byte-for-byte as `backend/scripts/generate-graphql.mjs` emits them. A full regeneration was not committed (main is out of date for unrelated models); the diff contains only the TikTok fields.
- `backend/src/data/assistantPublicSources.json`: regenerated. The Privacy page entry now includes both the "Advertising measurement" (Meta) section and the "TikTok measurement" section. Legal pages get a larger excerpt cap (5000 chars) in the generator (`backend/scripts/generate-assistant-public-sources.mjs`) so the mandated wording is not cut mid-sentence; only `/privacy` grows in this diff. The regeneration also carries two pre-existing stale lines unrelated to this change (locale wording on the register pages) that CI's `assistant:sources:check` would flag anyway.
- `docs/portal/index.html` and `docs/portal/index.json`: the SDK operation counts and the sizes of the OpenAPI document, the GraphQL schema and `sdk/`. The portal generator's scan list now includes `docs/integrations/` (it omitted every integration runbook, the same failure mode its `docs/delivery/` and `docs/legal/` entries were added for), so the Meta Pixel and TikTok Pixel guides are now discoverable in the portal.
- `docs/ops/production-status.json` (`verifiedInventory`): OpenAPI 1937 paths / 2401 operations, GraphQL 1072 queries / 1329 mutations.

For every generator, regenerating on this branch produces exactly the same remaining difference as regenerating on `main`.

State of the gate: `npm run freeze:check` was already failing on `main` before this change. This exception accounts only for what this change adds; it does not approve, re-pin or hide that earlier drift, so the gate still fails until the earlier drift is resolved by its owners.

Audit-writer census: `backend/tests/tenantIsolationBatchAuditLog.test.ts` is pinned at 68 (the 67 inherited from the Meta Pixel branch, plus the one writer this change adds: the `tiktok_pixel_conversion_released` marker). Measured is 70, so the test is red here, as it was red on `main` (two logistics writers, unregistered, owned by their change owner). See `docs/integrations/meta-pixel-baseline-failures.md`.

Owner decision carried in code, no metric change:
- Consent is prospective only. Only what a person does after allowing `tiktok_measurement` is reported. There is no backfill, look-back or reporting window anywhere: the claim path derives a per-user, per-event floor from `max(72 hours, activation time, consent grant time)`.
- Advertising measurement stays separate from marketing messages. The new consent type is `tiktok_measurement` in the existing Consent Center (`backend/src/services/consentPrivacy.service.ts`) and does not reuse the `marketing` consent the campaign engine reads. It is a text value, not a database enum: no schema change and no migration.

Verification (this branch, 10 November 2026): feature tests pass (backend 157 service + 92 HTTP; frontend 280 including the new `TikTokPixelAdminPanel` suite and the prompt/preference suite); whole backend suite 5,269 pass / 34 fail — every failure also fails on `main` (36 there); whole frontend suite 2,198 pass / 18 fail — the same 18 fail on `main`; `tsc --noEmit` clean; frontend lint 0 errors; `sdk:check`, `docs-portal:check`, `assistant:sources:check` pass. `openapi:check`/`graphql:check`/`freeze:check` fail only with the unrelated `main` drift. Two suites that were red on `main` are green on this branch (`documentationPortal`, `assistantKnowledge`).

Behaviour for owners to know about:
- Off by default. Nothing is loaded or sent until a Super Admin enables it with a valid Pixel ID.
- The browser dispatches only intent events (PageView, ViewContent, Search, AddToCart, RemoveFromCart, InitiateCheckout, AddPaymentInfo, Contact, SubmitForm), only after explicit consent, and only on routes not in the exclusion list. PlaceAnOrder and CompletePayment are never dispatched by the browser; they are released by the backend only after the payment layer marks an order paid (server-verified), exactly once, with an opaque event id.
- Purchase events are never inferred from a success page, a callback or a redirect.
- Test Events mode exists to assist with Events Manager verification; it is a marker only and never changes delivery. Web-pixel delivery cannot be confirmed by the server; only TikTok Events Manager shows delivery.
- Not yet tested against a real Pixel in TikTok Events Manager. That test is a release condition.
- Details: `docs/integrations/tiktok-pixel.md`.

Decision requested:
1. Approve the exception, or
2. Reject it and specify where the logic should live instead.

Until this is decided, the exception stays recorded as "Owner sign-off pending" in `feature-freeze-baseline.json`.

---

## Remediation of the independent review (2026-11-10, same branch)

An independent security and consent-boundary review (PR-189 multi-pass, report kept outside the repo) found two release blockers; both are remediated in a narrowly scoped follow-up commit on this branch, still not approved for merge, pending independent re-review:

- F1 (notice accuracy). The Privacy Policy, the prompt, the preference card and the assistant corpus stated "Page views and other browsing activity are not shared", while the admin panel can switch on route-wired `page_view` reporting. The notice now discloses page-view reporting as a separate, off-by-default setting limited to public routes (checkout, sign-in, account, settings, admin, dashboard never; no other browsing activity). The TikTok paragraph on the assistant corpus was regenerated to match. Wording still awaits owner approval (condition #2); the notice version stays 1 because nothing has shipped and no consent was ever recorded — raise it to 2 in both places if any earlier build of this branch ever ran with the Pixel enabled.
- F2 (silent conversion loss). `place_order` with an unusable value/currency was recorded as released and could never be delivered or re-claimed. Both server-released events are now withheld symmetrically when `purchasePayload()` cannot build the pair; regression tests pin "nothing released, nothing ledgered, order stays eligible", and `verifiedPlaceOrders`/`verifiedReleases` count only genuinely releasable conversions.

Post-remediation: backend feature tests 165 service + 92 HTTP + 18 consent-separation guard; frontend 280; `assistant:sources:check` passes. Independent re-review is required before merge. Hosted CI, the Events Manager test, the freeze exception and sign-offs 2–3 remain open.

---

## Owner decision (2026-12-20)

**Signed off.** The owner approved this feature-freeze exception in the 2026-12-20 decision batch (recorded alongside FF-2026-11-13/14, FF-2026-11-27, FF-2026-12-11 and the 2026-12-16/20 drift re-pins). The corresponding entries in `docs/ops/feature-freeze-baseline.json` now read "owner signed off 2026-12-20". FF-2026-11-05 (audit-log hardening) was held in the same batch and remains pending.
