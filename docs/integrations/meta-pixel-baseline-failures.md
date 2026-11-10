# Meta Pixel — failures that were already there

PR #186 is not green, and it cannot be made green by this change alone. This
page lists every failing check, shows that each one fails in the same way on
`main` without this change, and says what would fix it. Nothing here was
hidden, skipped or re-pinned to make the PR look better.

Read with the [verification report](meta-pixel-verification.md).

## Summary

| Where | Failing on `main` | Failing on this PR | Added by this PR |
| --- | --- | --- | --- |
| GitHub Actions | All jobs (billing) | All jobs (billing) | 0 |
| Backend tests | 36 tests in 25 files | 36 tests in 25 files | 0 |
| Website tests | 18 tests in 12 files | 18 tests in 12 files | 0 |
| Drift checks | 12 of 23 | 12 of 23 | 0 |
| Backend type check | 1 error, in a file this PR does not touch | The same 1 error | 0 |

`main` here means commit `60964a5`, the commit this branch starts from. Both
sides were run in full on the same machine, with the same local database and
queue server. The failing tests were compared by name and by failure message.

One test needs a closer look: the audit-writer count. It is in the next
section.

## 1. The audit-writer count: red before, red now, and why it was left red

`backend/tests/tenantIsolationBatchAuditLog.test.ts` counts the places in the
backend that write to the audit log, and compares the count with a number
written in the test.

| | Number in the test | Places counted | Result |
| --- | --- | --- | --- |
| `main` | 66 | 68 | Fails: "expected 68 to be 66" |
| This PR | 67 | 69 | Fails: "expected 69 to be 67" |

- `main` is two over because commit `f519959` (global logistics) added two
  writers, at lines 83 and 112 of
  `backend/src/services/logisticsNetwork.service.ts`, without changing the
  number.
- This PR adds exactly one writer: the release record in
  `backend/src/services/metaPixel.service.ts`. The number was raised by exactly
  one, from 66 to 67, with a comment in the test saying what was added and what
  it writes.
- Setting the number to 69 would make the test pass. It would also sign off the
  two logistics writers, which are not part of this work and were not reviewed
  as part of it. So the number was not set to 69.
- **Owner decision, 10 November 2026:** this PR does not set the number to 69.
  The two logistics writers are recorded on their own, in
  `docs/ops/owner-tickets/AUDIT-2026-11-10-logistics-audit-writers.md`, for the
  owner of that change. Nothing about them is changed here.

**What the red test hides.** After the count, the same test checks that every
writer stamps the tenant. While the count is wrong the test stops and those
checks do not run — on `main` as well. To make sure nothing is hidden behind
that, the test was run on a temporary copy with the number set to 69, most
recently on 10 November: it passes in full. So every writer, including the new
one and the two logistics ones, passes the test's tenant check. The copy was
deleted; the committed test still says 67.

One caveat, found when the two logistics endpoints were called for real: the
test checks that the code asks for a tenant stamp, not what ends up stored. The
audit row for a new courier is stored with no tenant, because the courier
catalogue is platform-wide. Details are in the document named above.

**To fix:** the owner of the logistics change reviews the two writers, then
changes the number in the test in their own change — to 69 if this PR has been
merged by then, to 68 if not.

## 2. GitHub Actions

Every job on the PR fails within one or two seconds, before any code is checked
out. GitHub's message on each job is: "The job was not started because recent
account payments have failed or your spending limit needs to be increased."
The latest CI run on `main` itself (commit `60964a5`, 7 November 2026) failed
in the same way, with the same message.

CI therefore says nothing about this change, good or bad. Everything in this
page and in the verification report was run locally instead.

**To fix:** the repository owner resolves the billing problem under GitHub
Settings → Billing, then re-runs the jobs. Expect the failures below to appear
in CI once it runs.

## 3. Backend tests

36 tests fail, in 25 files. The same 36 fail on `main`, with the same
messages, apart from the audit-writer count above and one message that
contains the folder the code was checked out in.

| Test file (in `backend/tests`) | Failing | What the failure says |
| --- | --- | --- |
| `architectureDiagrams.test.ts` | 2 | Diagrams are out of date: model `GlobalLogisticsCountryGrant` is missing |
| `assistantKnowledge.test.ts` | 1 | The assistant's snapshot of public pages is out of date |
| `assistantWebsiteUnderstanding.test.ts` | 2 | "Food vendors" resolves to `/food-vendors`, the test expects `/food` |
| `b2bHomepage.test.ts` | 1 | Home page no longer contains "Shop Nigeria" |
| `christmasHomepage.test.ts` | 4 | Home page no longer contains four Christmas texts |
| `dataSubjectRights.test.ts` | 1 | Two tables, including `global_logistics_agents`, are not classified |
| `documentationPortal.test.ts` | 1 | Documentation portal is out of date |
| `featureFreezeGovernance.test.ts` | 2 | Four frozen counts are exceeded; 868 models against 864 |
| `forceRlsCutoverScript.test.ts` | 1 | 841 tenant tables against a pinned 837 |
| `frontendApiContract.test.ts` | 1 | One website API call has no OpenAPI path |
| `graphqlSchema.test.ts` | 2 | GraphQL schema is out of date: `GlobalLogisticsCountryGrant` missing |
| `logRedaction.test.ts` | 1 | Reports personal data in log statements |
| `openapiSpec.test.ts` | 2 | OpenAPI document is out of date: `/admin/global-logistics` missing |
| `prismaDomainSchema.test.ts` | 1 | 868 models against a pinned 864 |
| `productDetailAnimalExtension.test.ts` | 1 | Returns 400 where 200 is expected |
| `productionDocumentationStatus.test.ts` | 1 | Inventory: 868 models against 864; 841 tenant tables against 837 |
| `publicApiReference.test.ts` | 3 | Public API reference is out of date; reviewed-source fingerprint differs |
| `rateLimit.publicCatalog.test.ts` | 1 | Returns 200 where 429 is expected |
| `session32.test.ts` | 1 | Baseline migration differs from the schema |
| `siteSectionContent.test.ts` | 2 | Two page descriptions quote text the pages do not contain |
| `sweepSchedulerWiring.test.ts` | 1 | One scheduler is not marked `unref()` |
| `tenantIsolationBatchAuditLog.test.ts` | 1 | The audit-writer count: section 1 |
| `tenantIsolationTenantContextAdoption.test.ts` | 1 | 1213 wrappers against a pinned 1211 |
| `tenantIsolationWebhooksIntegrationsFinish.test.ts` | 1 | 31 tables without a tenant column against a list of 27 |
| `tenantRlsBackfillAuditCoverage.test.ts` | 1 | 736 tables covered against 740 |

Many of these point to the same cause: models and routes for global logistics
were added on `main` without regenerating the files and re-pinning the counts
that depend on them.

Some of these tests read generated or pinned files that this PR also had to
touch: the OpenAPI document, the GraphQL schema, the documentation portal, the
assistant's public sources, the inventory and the feature-freeze baseline. In
each of them this PR's own part was brought up to date. What remains out of
date is what was already out of date on `main`; section 5 says how that was
confirmed.

No count moved because of this PR, other than the audit-writer count: the
numbers in the messages above are the same on `main` and here.

**To fix:** regenerate the derived files and review the pinned counts on
`main`, in a change of its own.

## 4. Website tests

18 tests fail, in 12 files. The same 18 fail on `main`, with the same
messages.

| Test file | Failing | What the failure says |
| --- | --- | --- |
| `frontend/tests/components/CartDrawer.test.tsx` | 1 | Price "₦2,000" not found |
| `frontend/tests/components/HeroAdBanners.test.tsx` | 1 | Banner height class differs |
| `frontend/tests/components/MarketPreferences.test.tsx` | 1 | Market stays "US" where "DE" is expected |
| `frontend/tests/components/PlanShowcase.test.tsx` | 1 | Price "₦2,900" not found |
| `frontend/tests/components/ProductDetailReliability.test.tsx` | 1 | Displayed price text differs |
| `frontend/tests/components/SmsWorkspace.test.tsx` | 1 | Balance "US$50.00" not found |
| `frontend/tests/components/SubscriptionPlans.test.tsx` | 5 | Prices such as "₦2,900 / month" and "₦29,000" not found |
| `frontend/tests/components/TopSellingProducts.test.tsx` | 1 | Displayed price text differs |
| `frontend/tests/components/VendorCatalog.test.tsx` | 2 | A notice and a "Set draft" button not found |
| `frontend/tests/components/WorkspaceHeaderLayout.test.tsx` | 2 | Header controls not found in the expected order |
| `frontend/tests/hooks/useDetectedCountry.test.tsx` | 1 | Detected-country text differs |
| `frontend/tests/lib/currencyIsolation.test.ts` | 1 | "NGN 150,000" where "₦150,000" is expected |

Most are about how prices and currencies are displayed. None of these test
files is changed by this PR, and each fails in the same way on `main`.

**To fix:** in a change of its own, on `main`.

## 5. Drift checks

These are the repository's own scripts that compare generated or pinned files
with the code. 11 pass and 12 fail, on `main` and on this PR alike.

| Check | `main` | This PR |
| --- | --- | --- |
| Database schema | Pass | Pass |
| Site catalogue | Pass | Pass |
| Event catalogue | Pass | Pass |
| Infrastructure | Pass | Pass |
| SDK | Pass | Pass |
| Software bill of materials | Pass | Pass |
| Observability | Pass | Pass |
| Security | Pass | Pass |
| Website design tokens, UI rules, routes | Pass (3) | Pass (3) |
| Assistant public sources | Fail | Fail |
| Baseline migration | Fail | Fail |
| OpenAPI document | Fail | Fail |
| Public API reference | Fail | Fail |
| GraphQL schema | Fail | Fail |
| Documentation portal | Fail | Fail |
| Capability matrix | Fail | Fail |
| Feature freeze | Fail | Fail |
| Documentation references | Fail | Fail |
| Inventory | Fail | Fail |
| Privacy | Fail | Fail |
| Architecture diagrams | Fail | Fail |

The output of each failing check is the same on `main` and here, line for
line, apart from a process number, the count of documentation files scanned,
and one line of the feature-freeze check (below).

For the generated files this PR had to touch — the OpenAPI document, the
GraphQL schema, the SDKs, the documentation portal and the assistant's public
sources — only this PR's own additions were written in. A full regeneration
would have pulled the unrelated drift from `main` into this PR. To confirm that
nothing of this PR's is missing, each of the ten generators was run on `main`
and on this branch. For nine of them, what remains out of date is identical on
both.

The tenth is the capability matrix, `docs/CAPABILITY_MATRIX.md`, which this PR
does not touch. Its counts were already stale on `main` (for example, it says
497 services where `main` has 501). Regenerated here it would say 502 services,
505 backend test files and 189 website test files, against 501, 502 and 185 on
`main`: this PR's one service and seven test files. There is no correct partial
update to a file that is already wrong, so it was left for the change that
brings it up to date.

The feature-freeze check fails on `main` because of four counts that are
already over (models, services, route modules, pages). This PR's own additions
— one service, three API paths, four operations — are recorded as an exception
awaiting owner sign-off, in
`docs/ops/owner-tickets/FF-2026-11-09-meta-pixel.md`. So the check reports the
same excess as before: services "501 against a ceiling of 497" on `main`, "502
against 498" here.

## 6. Backend type check

`npm run typecheck` in `backend/` fails because of one error that is already on
`main`:

```text
src/services/delivery/global/isoReference.ts(26,47): error TS2345:
Argument of type 'string | undefined' is not assignable to parameter of type 'string'.
```

- This PR does not touch that file. Running the compiler over that one file
  gives the same error on a checkout of `main` and on this branch.
- The check works through the backend in 255 parts and stops at the first part
  with an error. Run in full on this branch (on the first version of this PR),
  it stopped at that file, with no error in the parts before it. The parts
  after it were not run.
- Because the repository's own check cannot get past that point, the compiler
  was also run directly over the backend files this PR changes, together with
  everything they import — 273 source files: no errors. That run was made on
  the code as it stood before the owner decisions of 10 November 2026.
- The change made after those decisions touches one backend source file, the
  Meta Pixel service. The compiler was run again over that file and the
  controller that takes the claim, with everything they import — 50 source
  files: no errors. The other caller, the admin controller, uses three
  functions of the service, and their signatures did not change.

The website's type check has no such problem and passes in full.

**To fix:** one line in that file, in a change of its own. It was left alone
here because it belongs to another feature.

## 7. One thing about the test environment

One backend test file, `queueIsolation.test.ts`, needs a Redis server. With
none running, three of its tests are skipped and the file is reported as
failed, on `main` and here alike. With the repository's local stand-in running
(`node scripts/miniredis.mjs` in `backend/`) it passes on both. The numbers on
this page are with it running.

## How this was established

1. A second checkout of `main` at `60964a5`, next to this branch, sharing the
   same installed dependencies, local database and queue server.
2. `npx vitest run --reporter=json` in `backend/` and in `frontend/`, on both
   checkouts.
3. A comparison of the two result files: every failing test by file and name,
   and the first line of its failure message.
4. The 23 drift checks on both checkouts.
5. Each generator run on both checkouts, and the resulting differences
   compared.
6. The compiler run over the one file with the type error, on both checkouts.
7. After the change of 10 November 2026, steps 2 and 4 were run again on this
   branch and compared with the results already recorded for `main`, which has
   not moved from `60964a5`. Step 5 was run again on this branch.
