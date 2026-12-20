# FF-2026-11-11: Google Analytics 4 integration (feature-freeze exception)

Status: open. OWNER SIGN-OFF PENDING. Recorded in-repo following the precedent of `docs/ops/owner-tickets/FF-2026-11-09-meta-pixel.md` and `docs/ops/owner-tickets/FF-2026-11-10-tiktok-pixel.md`. Copy this to a GitHub issue if one is preferred.

## Release status (11 November 2026)

Not approved for merge, deployment or production use. This work is not merged, not deployed and not enabled anywhere. Google Analytics is off by default; nothing is loaded from Google and nothing is sent until an admin supplies a valid Measurement ID and switches it on, and then only for people who choose "Allow".

What is still missing, none of which can be done in code:

| # | Condition | Who | State |
| --- | --- | --- | --- |
| 1 | The console set-up and test with a real Google Analytics property in a real browser (`docs/integrations/google-analytics-console-runbook.md`), with signed evidence — including Part 9, with Google Ads switched on beside it | Engineering + whoever owns the Google account | Not run |
| 2 | Approval of the consent wording for `google_analytics_measurement` (the prompt and the Privacy Policy's "Google Analytics" section). The wording was changed twice on 11 November, each time because of something that had arrived on `main` | Privacy / legal | Open |
| 3 | This feature-freeze exception | Freeze owner | Open |
| 4 | An independent review. The Meta Pixel and TikTok Pixel changes each had one, and each found release blockers | A reviewer who did not write the code | Not done |
| 5 | A CI run. On GitHub every job stops within seconds, with no output, because of an account billing problem (recorded in the two earlier tickets) | Account owner | Open |
| 6 | The owner decisions listed in `docs/integrations/google-analytics.md` ("Decisions that need an owner") — in particular how `analytics_storage` is to behave when a person allows advertising and refuses analytics, and what the site says and does about its own visitor statistics (Visitor Intelligence), which reached `main` while this was being built and is also called analytics | Owner | Open |

The verification done in development — the tests, the run against a real database and the run in a real browser — used a stand-in for Google's tag and a stand-in for Google's reporting API. It is not evidence for condition 1.

Condition 4 is not a formality. Twice on 11 November this change met something real for the first time, after every test had passed, and each time that found what the tests could not. Run against a real PostgreSQL, ten simultaneous requests from one account stalled the whole API, and pharmacy purchases could have been reported without any error had the database been set up slightly differently. Run in a real browser at a phone's size, the consent question could be neither answered nor closed. All three are fixed (`docs/integrations/google-analytics-security-privacy-review.md`, defects 13, 14 and 16). Nobody but the author has looked for a fourth, and Google's own tag has not been met at all.

## Feature-freeze exception: two new backend services, one new page, nine API operations (owner sign-off required)

Type: governance exception under FEATURE_FREEZE_ACTIVE (`docs/ops/feature-freeze-baseline.json`)
Branch: `arena/5f0f4642-wmpc`
Requested by: product owner request for an admin-controlled Google Analytics 4 integration with a reporting dashboard.

Metrics affected:
- `backendServices` +2: `backend/src/services/googleAnalytics.service.ts` (settings, public configuration, pharmacy screening, the release of purchases and refunds) and `backend/src/services/googleAnalyticsReporting.service.ts` (the service-account key, Google's reporting API, "Test connection").
- `frontendPages` +1: `frontend/src/app/dashboard/admin/google-analytics/page.tsx`, the reporting dashboard. The settings are a card on the existing Admin → Settings page, like the other integrations'.
- `openApiPaths` +7: `/api/v1/admin/google-analytics`, `/api/v1/admin/google-analytics/credentials`, `/api/v1/admin/google-analytics/test`, `/api/v1/admin/google-analytics/report`, `/api/v1/analytics/google-analytics/config`, `/api/v1/analytics/google-analytics/products/screen`, `/api/v1/analytics/google-analytics/events/claim`.
- `openApiOperations` +9: `GET` and `PUT /api/v1/admin/google-analytics`; `PUT` and `DELETE /api/v1/admin/google-analytics/credentials`; `POST /api/v1/admin/google-analytics/test`; `GET /api/v1/admin/google-analytics/report`; `GET /api/v1/analytics/google-analytics/config`; `GET /api/v1/analytics/google-analytics/products/screen`; `POST /api/v1/analytics/google-analytics/events/claim`.

Metrics deliberately not affected:
- `prismaModels`, `prismaEnums`: no schema change and no migration. The setting uses the existing platform-settings store, the key uses the existing secrets vault, consent uses the existing Consent Center (a text value, not a database enum) and the release record uses the existing audit log.
- `backendRoutes`: no new route module. Six routes were added to `backend/src/routes/admin.routes.ts` and three to `backend/src/routes/analytics.routes.ts`.

Why two services rather than one, or an existing one: the first has no secret and no outbound call — it decides what a browser may be told and what may be released, and nothing in sign-up, checkout, payment or refund code depends on it. The second holds the only secret in the integration and is the only code that calls Google; keeping it apart keeps the key out of the code path that serves anonymous browsers. Neither imports, or is imported by, the Meta Pixel, TikTok Pixel or Google Ads services; a test checks that.

Why a page: the request includes showing Google Analytics' figures inside WMPC. That is a screen of its own, for admins, and does not fit a settings card.

## What the gates say, and why

`npm run freeze:check` and `npm --prefix backend run inventory:check` pass on `main` (`ed6ac3b`) and on this branch.

Until 11 November both failed on both sides: `main` carried additions that had never been registered (global logistics and localization from PR #184, Google Ads from PR #188). `main` registered them that day, together with Visitor Intelligence, and re-pinned. This exception has always accounted only for what this change adds, and that is now exactly what the gate measures between the two sides:

| Metric | Measured on `main` | Measured here | Difference |
| --- | ---: | ---: | ---: |
| `prismaModels` | 876 | 876 | 0 |
| `prismaEnums` | 115 | 115 | 0 |
| `backendServices` | 510 | 512 | +2 |
| `backendRoutes` | 238 | 238 | 0 |
| `openApiPaths` | 1964 | 1971 | +7 |
| `openApiOperations` | 2433 | 2442 | +9 |
| `frontendPages` | 338 | 339 | +1 |

The three places that carry these numbers:

- `docs/ops/feature-freeze-baseline.json` (`approvedExceptions`): four entries for this ticket — services +2, pages +1, paths +7, operations +9 — after `main`'s 25, which are kept as `main` has them.
- `docs/ops/production-status.json` (`verifiedInventory`): OpenAPI 1964 → 1971 paths and 2433 → 2442 operations, GraphQL 1091 → 1095 queries and 1342 → 1347 mutations — the figures `main` states, plus this change's own seven, nine, four and five.
- `backend/tests/featureFreezeGovernance.test.ts`: the pinned OpenAPI figures, 1964 → 1971 and 2433 → 2442. The test passes.

## Derived files

Each is generator output, committed apart from the hand-written code:

- `backend/docs/windels-platform.openapi.yaml` and `backend/docs/windels-platform.graphql`: `main`'s copies are current, so the difference is this change's seven paths and nine operations (four queries, five mutations) and nothing else. `openapi:check` and `graphql:check` pass.
- `sdk/` (five languages) and `docs/portal/`: regenerated from the merged tree each time `main` was merged. Each SDK records the hash of the OpenAPI document it was generated from, so neither can be brought up to date for one change alone; when `main`'s own copies were behind its code (they were, until `main` regenerated them on 11 November), `main`'s backlog was committed first and apart, with no Google Analytics content. `sdk:check` and `docs-portal:check` pass.
- `docs/CAPABILITY_MATRIX.md`: regenerated in the merge of 11 November. `main` had regenerated it for its own tree; with this change the tree has two more services, more test files and one more page.
- `backend/src/data/assistantPublicSources.json`: regenerated. The Privacy page entry includes the "Google Analytics" section. Legal pages are kept whole in the snapshot, and the generator (`backend/scripts/generate-assistant-public-sources.mjs`) now refuses to write a legal page that would be cut: when the section was added, the snapshot would have ended inside it, and the assistant would have answered questions about privacy from an incomplete policy.
- `frontend/src/lib/pageRoutes.json`: regenerated, 339 pages. Eleven of them are `main`'s: the admin pages of Visitor Intelligence were not in the inventory on `main`, where `npm run routes:check` in `frontend/` therefore fails. They are added here in a commit of their own (`c3d0dbf`); all eleven are staff pages and are never measured.

## Census pins

- Audit writers. `backend/tests/tenantIsolationBatchAuditLog.test.ts` is pinned at 71: the 70 on `main`, plus the one writer this change adds (the `google_analytics_event_released` marker). The test passes, including the part that checks that every writer stamps the tenant.
- Tenant-context adoption. `backend/tests/tenantIsolationTenantContextAdoption.test.ts` is pinned at 1214 uses in 253 files: `main`'s 1213 in 252, plus this change's one use in one new file. The test passes.

Until 11 November both tests were red on `main` and here, by the same amount, because of two writers of another change that nobody had reviewed; this change raised each pin by its own one and left the rest. `main` has since absorbed them, and the pins here are again `main`'s plus one. One thing to know about that merge: the file count did not conflict. This branch said 252 (`main`'s old 251 plus one) and `main` now said 252 (its own, absorbed) — the same number for two different reasons. Left as merged it would have been one short; it is 253.

## Changes outside the integration's own files

Listed because a reviewer should not have to find them:

- `backend/scripts/generate-assistant-public-sources.mjs` — see "Derived files".
- `backend/src/services/consentPrivacy.service.ts` — `google_analytics_measurement` added to the list of consent types a customer may record.
- `backend/src/controllers/admin.controller.ts` — `google_analytics` added to the setting keys the generic settings route refuses.
- `frontend/src/store/index.ts` — the cart observer's middleware, after Google Ads' own.
- `frontend/src/app/Providers.tsx`, `frontend/src/app/privacy/page.tsx`, `frontend/src/app/dashboard/admin/settings/page.tsx`, `frontend/src/components/layout/Sidebar.tsx`, `frontend/src/components/consentPrivacy/ConsentCenter.tsx` — the mount point, the policy section, the settings card, the menu entry, and the consent type's name in the Consent Center's list.
- `frontend/src/lib/pageRoutes.json` and `docs/CAPABILITY_MATRIX.md` — see "Derived files": both carry `main`'s additions as well as this change's.
- `frontend/tests/components/DashboardPageMountSweep.test.tsx` — the new dashboard page added to the sweep.
- `.gitignore` — two files that exist only while the deliberate-break tool runs.

No file of the Meta Pixel, TikTok Pixel, Google Ads or Visitor Intelligence features was changed. From Visitor Intelligence this integration reads two things — whether its consent bar has been answered on this device, and why its tracker has stopped — to know whether that bar is on the screen, and nothing else.

## Behaviour for owners to know about

- Off by default. Nothing is loaded or sent until an admin enables it with a valid Measurement ID, and then only after a person chooses "Allow".
- 167 of the site's 339 pages are never measured by Google Analytics: staff and operator consoles, pharmacy and health, identity checks, and pages whose address is a credential. Pharmacy and health products and orders are never reported from anywhere.
- Purchases and refunds are released by the server from stored records, once, and only for activity after consent. They are never inferred from a success page, a callback or a redirect.
- A Tag Manager container can be set only by a Super Admin.
- Google Ads is on `main` and uses the same Google tag in the browser. How this change keeps the two apart, what an admin must not do (enter the Google Analytics `G-` ID as Google Ads' "Google tag ID"), and what was seen in Google Ads' code and left unchanged, is in `docs/integrations/google-analytics.md` ("Beside the other integrations") and `docs/integrations/google-analytics-security-privacy-review.md` ("Seen on `main`, and not changed here").
- Visitor Intelligence is on `main` too, is also called analytics, and is a different thing: the site's own visitor statistics, on by default, by default asking nobody, on every page. Nothing in this change switches it on or off or covers it; a visitor's answer about Google Analytics is not an answer about it. This change's notices therefore say "Google Analytics" every time, and its consent type is `google_analytics_measurement`.
- On a phone, three questions on `main` cannot be answered: the Meta Pixel's, the TikTok Pixel's (placed the same way; not run) and Visitor Intelligence's bar all lie under the site's bottom navigation bar. This change's question had the same defect and no longer has it. But it waits for the others — so while one of them is switched on, nobody on a phone is asked about Google Analytics and nobody there is measured. The fixes belong to those features (`docs/integrations/google-analytics-security-privacy-review.md`, "Seen on `main`", 14 and 16).
- Not tested against a real Google Analytics property or with Google's own tag. That is a release condition, and what the runbook is for.
- Tested in development against a real API and a real PostgreSQL (112 checks, and 40 simultaneous claims), and in a real browser — Chromium, at a desktop's and a phone's size — against the built website (128 checks), with Google Ads' own code switched on beside it in one scenario. Google's tag and Google's reporting API were stand-ins in both.
- Verification: `docs/integrations/google-analytics-verification.md`. Failures that are also on `main`: `docs/integrations/google-analytics-baseline-failures.md`.

## Decision requested

1. Approve the exception, or
2. Reject it and specify where the logic should live instead.

Until this is decided, the exception stays recorded as "Owner sign-off pending" in `feature-freeze-baseline.json`.

---

## Owner decision (2026-12-20)

**Signed off.** The owner approved this feature-freeze exception in the 2026-12-20 decision batch (recorded alongside FF-2026-11-13/14, FF-2026-11-27, FF-2026-12-11 and the 2026-12-16/20 drift re-pins). The corresponding entries in `docs/ops/feature-freeze-baseline.json` now read "owner signed off 2026-12-20". FF-2026-11-05 (audit-log hardening) was held in the same batch and remains pending.
