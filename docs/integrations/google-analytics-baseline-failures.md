# Google Analytics 4 — failures that were already there

This branch is not green, and it cannot be made green by this change alone.
This page lists every failing test and check, shows that each one fails in the
same way on `main` without this change, and says who owns it. Nothing here was
hidden, skipped or re-pinned to make the change look better.

Read with the [verification report](google-analytics-verification.md).

## Summary

| Where | Failing on `main` | Failing here | Added by this change |
| --- | --- | --- | --- |
| GitHub Actions | All jobs (billing) | All jobs (billing): none ran any code | 0 |
| Backend tests | 35 tests in 23 files | 32 tests in 21 files | 0 (3 fewer) |
| Website tests | 18 tests in 12 files | 18 tests in 12 files | 0 |
| Checks run by CI (22 scripts) | 8 fail | 6 fail | 0 (2 fewer) |
| Backend type check | 1 error in the whole backend, in a file this change does not touch | The same 1 error, and no other | 0 |
| Website lint, type check, build | pass | pass | — |
| Building a database from the migrations | The runner stops at one migration | The same | 0 |

`main` here means commit `46a92f0` (11 November 2026: the Meta Pixel, the
TikTok Pixel and Google Ads are on it). This branch has `main` merged in. Both
sides were run in full on the same machine, one after the other, and the
failing tests were compared by file, by name and by the first line of the
failure message.

## 1. Backend tests

| | Files | Tests | Passed | Failed | Not run |
| --- | ---: | ---: | ---: | ---: | ---: |
| `main` | 512 | 6,730 | 5,334 | 35 | 1,361 |
| This branch | 517 | 7,153 | 5,760 | 32 | 1,361 |

The 1,361 tests that are not run need a live PostgreSQL (`WMPC_RUN_DB_TESTS`),
on both sides alike. The five new files are this change's own (423 tests, all
passing). The branch's row is from a run made after the last change to the
backend; an earlier run that day, before 25 tests were added, failed the same
32 with the same messages.

**The same 32 tests fail on both sides.** Not one test fails here that passes
on `main`.

| File | Failing | What it is about |
| --- | ---: | --- |
| `architectureDiagrams` | 2 | counts in architecture documents |
| `assistantWebsiteUnderstanding` | 2 | the assistant's knowledge of the site |
| `b2bHomepage`, `christmasHomepage`, `siteSectionContent`, `productDetailAnimalExtension` | 1, 4, 2, 1 | storefront content |
| `dataSubjectRights` | 1 | two logistics tables not in the personal-data registry |
| `featureFreezeGovernance` | 2 | unregistered additions on `main` (section 4) |
| `forceRlsCutoverScript`, `tenantRlsBackfillAuditCoverage`, `tenantRlsMigrationIntegrity`, `prismaDomainSchema` | 4, 1, 1, 1 | row-level-security and schema censuses |
| `logRedaction`, `rateLimit.publicCatalog`, `superAdminConfiguration.registry`, `sweepSchedulerWiring`, `tenantIsolationWebhooksIntegrationsFinish` | 1 each | censuses of other code |
| `productionDocumentationStatus` | 1 | the inventory check (section 4) |
| `publicApiReference` | 2 | reviewed API sources changed on `main` (section 4) |
| `tenantIsolationBatchAuditLog` | 1 | the audit-writer count (section 2) |
| `tenantIsolationTenantContextAdoption` | 1 | the adoption census (section 2) |

For 29 of the 32 the whole failure message is the same on both sides, word for
word, once the path of the checkout is set aside. For the other three it
differs in numbers only, and in each case by exactly what this change adds:
the two counts of section 2, and `productionDocumentationStatus`, whose
message quotes the inventory check of section 4 (1,937 against 1,955 API
paths on `main`; 1,944 against 1,962 here — 18 apart on both sides).

**Three tests fail on `main` and pass here**: two in `platformSdk` and one in
`documentationPortal`. On `main` the SDKs and the documentation portal are
behind the code (22 API operations and one document). This branch brings both
up to date in a commit of their own, containing nothing of Google Analytics
(`2f40edc`), because neither can be regenerated for one change alone.

## 2. Two counts: red before, red now, and why they were left red

Two tests count things in the backend and compare the count with a number
written in the test.

| Test | | Number in the test | Counted | Result |
| --- | --- | ---: | ---: | --- |
| `tenantIsolationBatchAuditLog` (places that write to the audit log) | `main` | 68 | 70 | "expected 70 to be 68" |
| | here | 69 | 71 | "expected 71 to be 69" |
| `tenantIsolationTenantContextAdoption` (uses of the tenant context) | `main` | 1211 | 1213 | "expected 1213 to be 1211" |
| | here | 1212 | 1214 | "expected 1214 to be 1212" |

The second test also counts the files those uses are in: 251 written and 252
counted on `main`, 252 written and 253 counted here.

- `main` is two over in each because the global-logistics change added two
  audit writers without changing the numbers. They are recorded for their
  owner in `docs/ops/owner-tickets/AUDIT-2026-11-10-logistics-audit-writers.md`.
- This change adds exactly one of each: the row that records the release of a
  purchase or refund. Each number was raised by exactly one, with a comment in
  the test saying what was added.
- Setting the numbers to 71 and 1214 would make both tests pass. It would also
  sign off the two logistics writers, which are not part of this work and
  were not reviewed as part of it. The Meta Pixel and TikTok Pixel changes
  made the same choice, by owner decision of 10 November 2026.

**What the red tests hide.** After the count, the first test checks that every
writer stamps the tenant, and the second that no file falls outside the
census. While the count is wrong, each stops there and the rest does not run —
on `main` as well. To make sure nothing is hidden behind that, both were run
on 11 November on temporary copies with the numbers set to what is counted
(71; 1214 uses in 253 files): both pass in full, 2 of 2 and 233 of 233. The
copies were deleted; the committed tests still say 69 and 1212.

**To fix:** the owner of the logistics change reviews the two writers, then
sets the numbers in their own change — to 71 and 1214 / 253 once this change
is merged, to 70 and 1213 / 252 if it is not.

## 3. Website tests

| | Files | Tests | Passed | Failed |
| --- | ---: | ---: | ---: | ---: |
| `main` | 194 | 2,227 | 2,209 | 18 |
| This branch | 212 | 3,122 | 3,104 | 18 |

The same 18 tests fail on both sides, with the same messages: `CartDrawer` 1,
`HeroAdBanners` 1, `MarketPreferences` 1, `PlanShowcase` 1,
`ProductDetailReliability` 1, `SmsWorkspace` 1, `SubscriptionPlans` 5,
`TopSellingProducts` 1, `VendorCatalog` 2, `WorkspaceHeaderLayout` 2 (all under
`tests/components/`), `tests/hooks/useDetectedCountry` 1 and
`tests/lib/currencyIsolation` 1. None is in a file this change touches. The
895 tests that exist only here (892 for Google Analytics in 18 files, 3 for
its dashboard page in the dashboard sweep) all pass.

## 4. Checks run by CI

The 22 check scripts that `.github/workflows/ci.yml` runs besides lint, type
check, tests and build were run on both sides.

| Check | `main` | Here | Why it fails, and whose it is |
| --- | --- | --- | --- |
| `sdk:check` | fails | **passes** | Brought up to date here (section 1) |
| `docs-portal:check` | fails | **passes** | Same |
| `freeze:check` | fails | fails | Additions on `main` that were never registered: Google Ads, global logistics, localization. This change's own additions are registered (`docs/ops/owner-tickets/FF-2026-11-11-google-analytics.md`); the excess reported is the same on both sides, metric by metric |
| `inventory:check` | fails | fails | The same additions: the inventory states fewer models, API operations and tables than `main` has. The differences reported are the same on both sides |
| `privacy:check` | fails | fails | Two global-logistics tables are not in the personal-data registry. This change adds no table |
| `api-reference:check` | fails | fails | 25 of the 74 source files behind the public API reference changed on `main` since they were last reviewed. The same 25 here: this change touches none of the 74 |
| `capability:check` | fails | fails | `docs/CAPABILITY_MATRIX.md` was already out of date on `main`. It was not regenerated here: there is no correct partial update to a file that is already wrong |
| `docs:check` | fails | fails | Three references in documents of other changes point to files that do not exist. The same three here; this change's documents add none |
| The other 14 | pass | pass | `db:schema:check`, `assistant:sources:check`, `site-catalog:check`, `db:migrate:baseline:check`, `openapi:check`, `events:check`, `graphql:check`, `infra:check`, `sbom:check`, `observability:check`, `security:check`, `tokens:check`, `ui:check`, `routes:check` |

## 5. Backend type check

`npm run typecheck` in `backend/` fails because of one error that is on `main`:

```text
src/services/authProviders/oauthFlow.service.ts(813,45): error TS2345:
Argument of type 'UserWithRole' is not assignable to parameter of type 'SessionUser'.
```

- This change does not touch that file; it is byte for byte `main`'s.
- The repository's check works through the backend in 256 parts and stops at
  the first part with an error, so on its own it cannot say what lies beyond.
  Run in full on this branch it stopped at the 132nd part, with no error in
  the 131 before it.
- To see the rest, the compiler was run directly over the whole backend in
  one go, with the project's own settings, on both checkouts:

  | | TypeScript files checked | Errors |
  | --- | ---: | --- |
  | `main` | 1,061 | 1 — the line above |
  | This branch | 1,063 | 1 — the same line |

  The two extra files are this change's two services. There is no other type
  error anywhere in the backend, on either side.

The website's type check has no such problem and passes in full.

## 6. GitHub Actions

On this repository every job fails within a few seconds, before any code is
checked out, because of an account billing problem; the Meta Pixel and TikTok
Pixel tickets record it, and the runs for the pull request that is open
beside this one (#187) still end that way, 3 to 4 seconds after they start. No
gate has run on GitHub for this change, and none can until that is fixed.
Everything on this page was run locally.

## 7. One thing about the test environment

One backend test file, `queueIsolation.test.ts`, needs a Redis server. Both
runs were made with the repository's local stand-in running
(`node scripts/miniredis.mjs` in `backend/`), as CI does.

## 8. A database cannot be built from the migrations

Not a test and not a CI script, but it stands in the way of both: on a fresh
PostgreSQL the repository's migration runner (`npm run db:local:migrate` in
`backend/`, and the first step of CI's PostgreSQL job) stops at migration 141
of 153:

```
20261105100000_global_logistics_registry FAILED: relation "global_logistics_country_grants" already exists
```

The baseline migration, which is regenerated from the whole schema, already
contains the four global-logistics tables and four of their indexes; that
later migration creates them again without "if not exists". The two files
are the same on `main` and here, and this change adds no migration.

It was found on 11 November while setting up the run against a real database
(verification report, sections 4 and 5). For that run only, the migrations
were applied with a copy of the runner that, when a migration fails as a
whole, applies it statement by statement and skips a statement that fails
solely because its object already exists. It skipped exactly eight statements,
all in that one migration: four `CREATE TABLE` and four `CREATE INDEX`. The
other 152 migrations applied unchanged, and the resulting database has 872
tables. The copy is in the evidence folder
(`docs/integrations/evidence/google-analytics/scripts/e2e/migrate-fresh-db.mjs`).

**To fix** (not done here: the migration belongs to the global-logistics
change): make that migration's eight statements conditional, or stop the
baseline from containing what later migrations create.

## How this was established

1. A second checkout of `main` at `46a92f0`, next to this branch, sharing the
   same installed dependencies and the same generated database client.
2. `npx vitest run --reporter=json` in `backend/` and in `frontend/`, on both
   checkouts, one run at a time.
3. A comparison of the result files: every failing test by file and name, and
   the first line of its failure message.
4. The 22 check scripts on both checkouts, and their output compared.
5. `main`'s own generators run in the checkout of `main` for the SDKs and the
   documentation portal; the result is the commit `2f40edc`.
6. For the type check: `npm run typecheck` in `backend/` on this branch, and
   then `node node_modules/typescript/bin/tsc -p tsconfig.json --noEmit
   --incremental false` in `backend/` of both checkouts (about 70 seconds
   each; it needs roughly 3 GB of memory, set with
   `--max-old-space-size=3200`).
