# FF-2026-11-11: Google Analytics 4 integration (feature-freeze exception)

Status: **open. OWNER SIGN-OFF PENDING.** Recorded in-repo following the precedent of `docs/ops/owner-tickets/FF-2026-11-09-meta-pixel.md` and `docs/ops/owner-tickets/FF-2026-11-10-tiktok-pixel.md`. Copy this to a GitHub issue if one is preferred.

## Release status (11 November 2026)

**Not approved for merge, deployment or production use.** This work is not merged, not deployed and not enabled anywhere. Google Analytics is off by default; nothing is loaded from Google and nothing is sent until an admin supplies a valid Measurement ID and switches it on, and then only for people who choose "Allow".

What is still missing, none of which can be done in code:

| # | Condition | Who | State |
| --- | --- | --- | --- |
| 1 | The console set-up and test with a real Google Analytics property in a real browser (`docs/integrations/google-analytics-console-runbook.md`), with signed evidence — including Part 9, with Google Ads switched on beside it | Engineering + whoever owns the Google account | **Not run** |
| 2 | Approval of the consent wording for `analytics_measurement` (the prompt and the Privacy Policy's "Analytics" section) | Privacy / legal | Open |
| 3 | This feature-freeze exception | Freeze owner | Open |
| 4 | An independent review. The Meta Pixel and TikTok Pixel changes each had one, and each found release blockers | A reviewer who did not write the code | **Not done** |
| 5 | A CI run. On GitHub every job stops within seconds, with no output, because of an account billing problem (recorded in the two earlier tickets) | Account owner | Open |
| 6 | The owner decisions listed in `docs/integrations/google-analytics.md` ("Decisions that need an owner") — in particular how `analytics_storage` is to behave when a person allows advertising and refuses analytics | Owner | Open |

The verification done in development used a stand-in for Google's tag and a stand-in for Google's reporting API. It is not evidence for condition 1.

Condition 4 is not a formality. On 11 November the server was run against a real PostgreSQL for the first time, after every test had passed, and that run found the two most serious defects of this change: ten simultaneous requests from one account stalled the whole API, and pharmacy purchases could have been reported without any error had the database been set up slightly differently. Both are fixed (`docs/integrations/google-analytics-security-privacy-review.md`, defects 13 and 14). Nobody but the author has looked for a third.

## Feature-freeze exception: two new backend services, one new page, nine API operations (owner sign-off required)

**Type:** governance exception under FEATURE_FREEZE_ACTIVE (`docs/ops/feature-freeze-baseline.json`)
**Branch:** `arena/5f0f4642-wmpc`
**Requested by:** product owner request for an admin-controlled Google Analytics 4 integration with a reporting dashboard.

**Metrics affected:**
- `backendServices` +2: `backend/src/services/googleAnalytics.service.ts` (settings, public configuration, pharmacy screening, the release of purchases and refunds) and `backend/src/services/googleAnalyticsReporting.service.ts` (the service-account key, Google's reporting API, "Test connection").
- `frontendPages` +1: `frontend/src/app/dashboard/admin/google-analytics/page.tsx`, the reporting dashboard. The settings are a card on the existing Admin → Settings page, like the other integrations'.
- `openApiPaths` +7: `/api/v1/admin/google-analytics`, `/api/v1/admin/google-analytics/credentials`, `/api/v1/admin/google-analytics/test`, `/api/v1/admin/google-analytics/report`, `/api/v1/analytics/google-analytics/config`, `/api/v1/analytics/google-analytics/products/screen`, `/api/v1/analytics/google-analytics/events/claim`.
- `openApiOperations` +9: `GET` and `PUT /api/v1/admin/google-analytics`; `PUT` and `DELETE /api/v1/admin/google-analytics/credentials`; `POST /api/v1/admin/google-analytics/test`; `GET /api/v1/admin/google-analytics/report`; `GET /api/v1/analytics/google-analytics/config`; `GET /api/v1/analytics/google-analytics/products/screen`; `POST /api/v1/analytics/google-analytics/events/claim`.

**Metrics deliberately not affected:**
- `prismaModels`, `prismaEnums`: no schema change and no migration. The setting uses the existing platform-settings store, the key uses the existing secrets vault, consent uses the existing Consent Center (a text value, not a database enum) and the release record uses the existing audit log.
- `backendRoutes`: no new route module. Six routes were added to `backend/src/routes/admin.routes.ts` and three to `backend/src/routes/analytics.routes.ts`.

**Why two services rather than one, or an existing one:** the first has no secret and no outbound call — it decides what a browser may be told and what may be released, and nothing in sign-up, checkout, payment or refund code depends on it. The second holds the only secret in the integration and is the only code that calls Google; keeping it apart keeps the key out of the code path that serves anonymous browsers. Neither imports, or is imported by, the Meta Pixel, TikTok Pixel or Google Ads services; a test checks that.

**Why a page:** the request includes showing Google Analytics' figures inside WMPC. That is a screen of its own, for admins, and does not fit a settings card.

## What the gates say, and why

`npm run freeze:check` and `npm --prefix backend run inventory:check` already fail on `main` (`46a92f0`): `main` carries additions that were never registered — the Google Ads integration (PR #188: two Prisma models, one enum, its services, a page and ten API operations), global logistics and localization. This exception accounts **only for what this change adds**. It does not approve, re-pin or hide that earlier drift, so both gates still fail, and they report exactly the same excess on this branch as on `main`:

| Metric | Ceiling on `main` | Measured on `main` | Excess | Ceiling here | Measured here | Excess |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `prismaModels` | 864 | 870 | 6 | 864 | 870 | 6 |
| `prismaEnums` | 114 | 115 | 1 | 114 | 115 | 1 |
| `backendServices` | 499 | 508 | 9 | 501 | 510 | 9 |
| `backendRoutes` | 236 | 237 | 1 | 236 | 237 | 1 |
| `openApiPaths` | 1937 | 1955 | 18 | 1944 | 1962 | 18 |
| `openApiOperations` | 2401 | 2423 | 22 | 2410 | 2432 | 22 |
| `frontendPages` | 324 | 327 | 3 | 325 | 328 | 3 |

The same rule was applied to the three places that carry these numbers:

- `docs/ops/feature-freeze-baseline.json` (`approvedExceptions`): four entries for this ticket — services +2, pages +1, paths +7, operations +9.
- `docs/ops/production-status.json` (`verifiedInventory`): OpenAPI 1937 → 1944 paths and 2401 → 2410 operations, GraphQL 1072 → 1076 queries and 1329 → 1334 mutations — the figures `main` states, plus this change's own seven, nine, four and five. The document itself now has 1962 paths, 2432 operations, 1088 queries and 1344 mutations; the difference (18, 22, 12, 10) is what `main` had not recorded before this change, and is left for its owners.
- `backend/tests/featureFreezeGovernance.test.ts`: the pinned OpenAPI figures, 1937 → 1944 and 2401 → 2410. The test fails on `main` and here, for the same two reasons (the unregistered additions above).

## Derived files

Each is generator output, committed apart from the hand-written code:

- `backend/docs/windels-platform.openapi.yaml` and `backend/docs/windels-platform.graphql`: regenerated in full. `main`'s copies were current, so the difference is this change's seven paths and nine operations (four queries, five mutations) and nothing else. `openapi:check` and `graphql:check` pass.
- `sdk/` (five languages): **two commits.** Each SDK records the hash of the OpenAPI document it was generated from, and on `main` the SDKs were 22 operations behind that document (Google Ads, global logistics, localization), so they could not be brought up to date for this change alone. The first commit is what `main`'s own generator writes in a clean checkout of `46a92f0` — no Google Analytics content. The second adds this change's nine operations. `sdk:check` passes.
- `docs/portal/`: the same two steps — `main`'s backlog first (the Google Ads guide and the SDK figures), then this change's documents.
- `backend/src/data/assistantPublicSources.json`: regenerated. The Privacy page entry now includes the "Analytics" section. Legal pages are kept whole in the snapshot, and the generator (`backend/scripts/generate-assistant-public-sources.mjs`) now refuses to write a legal page that would be cut: when the "Analytics" section was added, the snapshot would have ended inside it, and the assistant would have answered questions about privacy from an incomplete policy.
- `frontend/src/lib/pageRoutes.json`: regenerated (328 pages).

## Census pins

- **Audit writers.** `backend/tests/tenantIsolationBatchAuditLog.test.ts` is pinned at 69: the 68 on `main`, plus the one writer this change adds (the `google_analytics_event_released` marker). Measured is 71, so the test is red here as it is red on `main` (70 against 68): two logistics writers, unregistered, owned by their change (`docs/ops/owner-tickets/AUDIT-2026-11-10-logistics-audit-writers.md`).
- **Tenant-context adoption.** `backend/tests/tenantIsolationTenantContextAdoption.test.ts` is pinned at 1212 and 252, one above `main`'s pins for this change's own use. Measured is 1214; `main` measures 1213 against 1211. The same two-count excess, the same owners.

## Changes outside the integration's own files

Listed because a reviewer should not have to find them:

- `backend/scripts/generate-assistant-public-sources.mjs` — see "Derived files".
- `backend/src/services/consentPrivacy.service.ts` — `analytics_measurement` added to the list of consent types a customer may record.
- `backend/src/controllers/admin.controller.ts` — `google_analytics` added to the setting keys the generic settings route refuses.
- `frontend/src/store/index.ts` — the cart observer's middleware, after Google Ads' own.
- `frontend/src/app/Providers.tsx`, `frontend/src/app/privacy/page.tsx`, `frontend/src/app/dashboard/admin/settings/page.tsx`, `frontend/src/components/layout/Sidebar.tsx`, `frontend/src/components/consentPrivacy/ConsentCenter.tsx` — the mount point, the policy section, the settings card, the menu entry, and the consent type's label.
- `frontend/tests/components/DashboardPageMountSweep.test.tsx` — the new dashboard page added to the sweep.
- `.gitignore` — two files that exist only while the deliberate-break tool runs.

No file of the Meta Pixel, TikTok Pixel or Google Ads integrations was changed.

## Behaviour for owners to know about

- Off by default. Nothing is loaded or sent until an admin enables it with a valid Measurement ID, and then only after a person chooses "Allow".
- 156 of the site's 328 pages are never measured: staff and operator consoles, pharmacy and health, identity checks, and pages whose address is a credential. Pharmacy and health products and orders are never reported from anywhere.
- Purchases and refunds are released by the server from stored records, once, and only for activity after consent. They are never inferred from a success page, a callback or a redirect.
- A Tag Manager container can be set only by a Super Admin.
- **Google Ads is on `main` and uses the same Google tag in the browser.** How this change keeps the two apart, what an admin must not do (enter the Google Analytics `G-` ID as Google Ads' "Google tag ID"), and what was seen in Google Ads' code and left unchanged, is in `docs/integrations/google-analytics.md` ("Beside the other integrations") and `docs/integrations/google-analytics-security-privacy-review.md` ("Seen on `main`, and not changed here").
- Not tested against a real Google Analytics property, and not in a real browser. The first is a release condition; the runbook covers both.
- Tested against a real API and a real PostgreSQL in development (112 checks, and 40 simultaneous claims), with a stand-in for Google's reporting API.
- A fresh database cannot be built from `main` with the repository's migration runner: it stops at a global-logistics migration. Not caused by this change, not fixed by it, and the first database step of CI's PostgreSQL job (`docs/integrations/google-analytics-baseline-failures.md`, section 8).
- Verification: `docs/integrations/google-analytics-verification.md`. Failures that are also on `main`: `docs/integrations/google-analytics-baseline-failures.md`.

## Decision requested

1. Approve the exception, or
2. Reject it and specify where the logic should live instead.

Until this is decided, the exception stays recorded as "Owner sign-off pending" in `feature-freeze-baseline.json`.
