# Google Analytics 4 — failures that were already there

This branch is not green, and it cannot be made green by this change alone.
This page lists every failing test and check, shows that each one fails in the
same way on `main` without this change, and says what it is about. Nothing
here was hidden, skipped or re-pinned to make the change look better.

Read with the [verification report](google-analytics-verification.md).

**Updated 13 November 2026:** the 11 backend tests and the 18 website tests
listed below have since been fixed **on this branch** — `28e6316` (backend)
and `d082dad` (website). Both suites now run **0 failed** here: backend
5,907 passed / 0 failed / 877 skipped (7,298 tests, 522 files), website
3,158 passed / 0 failed (213 files). `main` at `ed6ac3b` still had all of
them. The rest of this page records the original comparison that identified
each failure, unchanged.

## Summary

| Where | Failing on `main` | Failing here | Added by this change |
| --- | --- | --- | --- |
| GitHub Actions | All jobs (billing) | All jobs (billing): none ran any code | 0 |
| Backend tests | 11 tests in 6 files | **0** — the same 11 fixed here in `28e6316` | 0 |
| Website tests | 18 tests in 12 files | **0** — the same 18 fixed here in `d082dad` | 0 |
| Checks run by CI (22 scripts) | 1 fails | None fails | 0 (1 fewer) |
| Backend type check | No error | No error | — |
| Website lint, type check, build | Pass | Pass | — |

`main` here means commit `ed6ac3b` (11 November 2026: the Meta Pixel, the
TikTok Pixel, Google Ads and Visitor Intelligence are on it). This branch has
`main` merged in. Both sides were run in full on the same machine, one after
the other, and the failing tests were compared by file, by name and by the
whole failure message.

**This page used to be much longer.** Until `main` moved on 11 November it
listed 32 failing backend tests, 6 failing checks, a type error and a
migration that would not run — all of them on `main` as well. `main` has since
fixed or re-counted those. Section 6 keeps a short record of what went,
because earlier versions of this page, and commit messages on this branch,
refer to it.

## 1. Backend tests

| | Files | Tests | Passed | Failed | Not run |
| --- | ---: | ---: | ---: | ---: | ---: |
| `main` | 514 | 6,814 | 5,424 | 11 | 1,379 |
| This branch | 519 | 7,238 | 5,848 | 11 | 1,379 |

The 1,379 tests that are not run need a live PostgreSQL
(`WMPC_RUN_DB_TESTS`), on both sides alike. The five files that exist only
here are this change's own (424 tests, all passing).

**The same 11 tests fail on both sides**, each with the same message word
for word once the path of the checkout is set aside. Not one test fails here
that passes on `main`.

| File | Failing | What it is about |
| --- | ---: | --- |
| `assistantWebsiteUnderstanding` | 2 | The assistant's index of the site: the food-vendors page is expected under another address |
| `b2bHomepage` | 1 | Wording expected in a home-page variant ("Shop Nigeria") |
| `christmasHomepage` | 4 | Wording expected in the seasonal home page (a city, a price threshold) |
| `siteSectionContent` | 2 | Curated descriptions of `/health` and `/services` that their pages no longer support word for word |
| `productDetailAnimalExtension` | 1 | A product-detail request answered with 400 instead of 200 |
| `rateLimit.publicCatalog` | 1 | A rate limit that does not trip where the test expects it to |

None of these files, and none of the code they test, is touched by this
change. Why each fails was not looked into further here.

**Fixed on this branch in `28e6316`** ("Fix the 11 pre-existing backend test
failures"): each cause was diagnosed and fixed at the source (site catalog
wording/addresses, the product-detail request, the rate-limit rule), verified
133/133 across the six files, and a full run now reports **5,907 passed, 0
failed**, 877 skipped. `queueIsolation.test.ts` still needs Redis (section 7).

## 2. Website tests

| | Files | Tests | Passed | Failed |
| --- | ---: | ---: | ---: | ---: |
| `main` | 195 | 2,240 | 2,222 | 18 |
| This branch | 213 | 3,158 | 3,140 | 18 |

The same 18 tests fail on both sides, with the same messages: `CartDrawer` 1,
`HeroAdBanners` 1, `MarketPreferences` 1, `PlanShowcase` 1,
`ProductDetailReliability` 1, `SmsWorkspace` 1, `SubscriptionPlans` 5,
`TopSellingProducts` 1, `VendorCatalog` 2, `WorkspaceHeaderLayout` 2 (all under
`tests/components/`), `tests/hooks/useDetectedCountry` 1 and
`tests/lib/currencyIsolation` 1. Most are about how prices and currencies are
shown; none is in a file this change touches. The
918 tests that exist only here (915 for Google Analytics in 18 files, 3 for
its dashboard page in the dashboard sweep) all pass.

**Fixed on this branch in `d082dad`** ("Fix the 18 pre-existing frontend test
failures"): the money fallback locale (`en-NG`, the platform default display
locale), the neutral `useDetectedCountry` default, market-country persistence
that keeps a manually chosen language, the phone hero's 312px pairing, the
header's currency trigger, the `display_price` display path, the SMS wallet
balance format, and two tests that still described the old pager and the old
status endpoint. A full run now reports **3,158 passed, 0 failed** (213
files).

## 3. Checks run by CI

The 22 check scripts that `.github/workflows/ci.yml` runs besides lint, type
check, tests and build were run on both sides.

| Check | `main` | Here | Why |
| --- | --- | --- | --- |
| `routes:check` | fails | **passes** | The site's page list (`frontend/src/lib/pageRoutes.json`) is generated from the pages that exist. On `main` it lacks the eleven admin pages of Visitor Intelligence. This integration classifies every page from that list, so the list is regenerated here, in a commit of its own (`c3d0dbf`): those eleven lines, and the two tests of this change that count the pages |
| The other 21 | pass | pass | `db:schema:check`, `assistant:sources:check`, `site-catalog:check`, `db:migrate:baseline:check`, `openapi:check`, `api-reference:check`, `events:check`, `graphql:check`, `infra:check`, `sdk:check`, `docs-portal:check`, `inventory:check`, `sbom:check`, `observability:check`, `security:check`, `privacy:check`, `capability:check`, `freeze:check`, `docs:check`, `tokens:check`, `ui:check` |

`freeze:check` and `inventory:check` pass here because this change's own
additions — two services, one page, seven API paths, nine operations — are
registered in `docs/ops/owner-tickets/FF-2026-11-11-google-analytics.md`.
That registration is **awaiting the owner's signature**: the checks pass on
the entry, not on an approval.

## 4. Backend type check

No error on either side. The repository's check (`npm run typecheck` in
`backend/`) works through the backend in parts and stops at the first part
with an error, so to be sure of the whole the compiler was also run directly
over the entire backend in one go, with the project's own settings, on both
checkouts:

| | TypeScript files checked | Errors |
| --- | ---: | --- |
| `main` | 1,065 | 0 |
| This branch | 1,067 | 0 |

The two extra files are this change's two services. The website's type check
passes in full on both sides.

## 5. GitHub Actions

On this repository every job fails within a few seconds, before any code is
checked out, because of an account billing problem; the Meta Pixel and TikTok
Pixel tickets record it. The runs for this change's pull request (#190) end
that way too: the one for commit `7b1edec`, for example, was over four
seconds after it started, with every job failed after one or two seconds. No
gate has run on GitHub for this change, and none can until that is fixed.
Everything on this page was run locally.

## 6. What is no longer on this page

For the record. Each of these failed on `main` and here, in the same way,
until `main` moved to `ed6ac3b` on 11 November. None was caused by this
change, and none is open now.

- **Two counts in the backend's tests** (places that write to the audit log;
  uses of the tenant context). `main` was two over in each, through another
  change. This change adds exactly one of each and raised each number by
  exactly one, leaving both tests red rather than signing off two additions
  nobody had reviewed. `main` has since absorbed them. The numbers here are
  now `main`'s plus one — 71, and 1,214 uses in 253 files — and both tests
  pass in full.
- **19 further backend tests and 6 checks** that compared counts, generated
  files and registries with a `main` that had outgrown them: the feature
  freeze, the inventory, the personal-data registry, the public API
  reference, the capability matrix, three broken references in documents,
  and — among the tests — the row-level-security and schema censuses. All
  pass on `main` now, and here.
- **The SDKs and the documentation portal**, which were behind the code on
  `main`. This branch brought them up to date in a commit of their own
  (`2f40edc`); `main` has since regenerated its own, and the difference
  between the two sides is now this change's operations and documents only.
- **One type error** in `src/services/authProviders/oauthFlow.service.ts`, a
  file this change does not touch. Fixed on `main`.
- **The migration runner stopping on a fresh database** at a global-logistics
  migration that created tables the baseline migration already contained.
  Found here while setting up the run against a real database; fixed on
  `main` (the migration now creates them only if they are missing). For that
  run a copy of the runner that stepped over the fault was kept in the
  evidence folder; it has been removed, and the database runs recorded there
  now use the repository's own runner (154 migrations).

## 7. One thing about the test environment

One backend test file, `queueIsolation.test.ts`, needs a Redis server. Both
runs were made with the repository's local stand-in running
(`node scripts/miniredis.mjs` in `backend/`), as CI does.

## How this was established

1. A second checkout of `main` at `ed6ac3b`, next to this branch, sharing the
   same installed dependencies and the same generated database client.
2. `npx vitest run --reporter=json` in `backend/` and in `frontend/`, on both
   checkouts, one run at a time, with nothing else running.
3. A comparison of the result files: every failing test by file and name, and
   its whole failure message with the path of the checkout set aside.
4. The 22 check scripts on both checkouts.
5. For the type check: `node node_modules/typescript/bin/tsc -p tsconfig.json
   --noEmit --incremental false` in `backend/` of both checkouts (about 70
   seconds each; it needs roughly 3 GB of memory, set with
   `--max-old-space-size=3200`).
