# PR #188 — Package 1A Implementation Evidence and Review Gate

**Finding:** GA-01, send-time consent enforcement  
**Authorization:** Package 1A only, recorded in `PR188_PACKAGE1A_AUTHORIZATION.md`  
**Status:** **IMPLEMENTED — AWAITING INDEPENDENT IMPLEMENTATION/PRIVACY REVIEW**  
**Next packages:** **1B–1E REMAIN UNAUTHORIZED**  
**Release:** **NO GO — DO NOT MERGE OR DEPLOY**

## 1. Implemented scope

| File | Change | GA-01 purpose |
|---|---|---|
| `backend/src/services/advertisingMeasurement.shared.ts` | Added pure `advertisingMeasurementEligibility` evaluator and bounded ineligibility reasons | One fail-closed integration/event/activation/account-consent floor for browser claim and server delivery |
| `backend/src/services/googleAds/googleAds.conversions.ts` | `claimGoogleAdsConversions` filters releasable events through the shared evaluator | Claim path uses the same activation and account-consent rules while retaining separate device-consent checks |
| `backend/src/services/googleAds/googleAds.worker.ts` | `deliverGoogleAdsEvent` loads current account consent and evaluates eligibility before lease/attempt increment | Ineligible events become `SUPPRESSED` with bounded reason; no upload or delivery attempt occurs |
| `backend/tests/googleAds.service.test.ts` | Pure eligibility tests | Eligible path and every bounded failure class |
| `backend/tests/googleAds.worker.test.ts` | Worker state/consent/settings tests | PENDING/RETRY/expired PROCESSING withdrawal, expiry/version, disablement, floors, no re-grant revival and zero upload/attempt |

No settings schema, Prisma model, migration, route, controller, frontend file or generated API contract changed.

## 2. Enforcement semantics

- Integration disabled, event disabled/missing, missing/invalid activation, event before activation, missing consent, invalid/expired/withdrawn consent, outdated notice version and event before consent all fail closed.
- The worker evaluates current settings and current account consent before acquiring `PROCESSING` or incrementing `delivery_attempts`.
- Ineligible rows transition atomically from their observed state/attempt count to `SUPPRESSED`; processing lease is cleared and a sanitized bounded reason is recorded.
- `SUPPRESSED`, `DELIVERED` and `DEAD_LETTER` rows are not selected by the existing due-row query. Renewed consent therefore cannot revive a historically suppressed event.
- Test mode remains deferred rather than suppressed, preserving its existing non-delivery behavior.
- Browser-local device consent remains a separate authenticated browser-claim requirement; the worker does not claim access to browser-local state.
- No order/payment value, currency, transaction ID or attribution is changed.

## 3. Regression evidence

### Focused Google Ads checks

```text
npm test -- --run tests/googleAds.worker.test.ts tests/googleAds.service.test.ts tests/googleAds.http.test.ts
Test Files: 3 passed
Tests:      53 passed
```

### Affected Google Ads and shared-consent checks

```text
npm test -- --run tests/googleAds.worker.test.ts tests/googleAds.service.test.ts tests/googleAds.http.test.ts tests/googleAds.oauth.test.ts tests/metaPixel.service.test.ts tests/metaPixelConsentSeparation.test.ts tests/metaPixel.http.test.ts
Test Files: 7 passed
Tests:      324 passed
```

### Static and contract checks

| Command | Result |
|---|---|
| `npm run lint -- --no-fix` | **PASS** |
| `npm run security:check` | **PASS** — 1,059 source files, 11 rules |
| `npm run openapi:check` | **PASS** — current, 1,950 paths / 2,417 operations |
| `npm run graphql:check` | **PASS** — current, 870 models / 115 enums |
| `npm run db:schema:check` | **PASS** — 17 schema files, 870 models / 115 enums |
| `git diff --check` | **PASS** |
| Expanded direct TypeScript check | **NO PACKAGE 1A ERRORS**; two known unrelated baseline errors remain |

TypeScript baseline errors left untouched:

- `src/services/authProviders/oauthFlow.service.ts(813,45)`: `UserWithRole` lacks `auth_token_version`.
- `src/services/delivery/global/isoReference.ts(26,47)`: `string | undefined` passed as `string`.

The standard sharded/single typecheck commands exceeded tool timeouts; the final expanded direct check completed with the two baseline errors above. An initial default-heap direct check also exhausted memory; it was rerun with the repository script’s 3,584 MiB heap settings. These limitations are not reported as a clean full-typecheck pass.

Dependency restoration used `npm ci` and `npm run db:generate:offline`; it generated only local `node_modules` artifacts. `npm ci` reported nine moderate dependency findings, not triaged or changed under this package.

## 4. Acceptance matrix

| Requirement | Evidence | Assessment |
|---|---|---|
| Withdrawal before PENDING/RETRY/expired PROCESSING cannot upload | Parameterized worker tests assert `suppressed`, zero upload and no attempt increment | **LOCAL PASS** |
| Event/global disablement fails closed | Worker tests assert bounded `EVENT_DISABLED` / `INTEGRATION_DISABLED` suppression | **LOCAL PASS** |
| Expired/outdated/missing consent fails closed | Pure evaluator and worker tests | **LOCAL PASS** |
| Activation and consent floors enforced at send time | Worker tests for event-before-activation and event-before-consent | **LOCAL PASS** |
| Re-grant cannot revive historical suppression | Terminal-state selection test returns deferred with no update/upload | **LOCAL PASS** |
| Eligible delivery remains functional | Existing accepted-delivery, retry and dead-letter tests pass | **LOCAL PASS** |
| Shared claim/worker semantics | Both call the same pure evaluator; browser device check remains separate | **CODE REVIEW REQUIRED** |
| Privacy/security acceptance | Local evidence prepared; no authorized independent decision yet | **PENDING** |

## 5. Boundaries and rollback

- No real database migration or external Google operation was run. Tests use mocks and are not external verification.
- No real OAuth, GAQL, Tag Assistant, conversion diagnostics or delivery was performed.
- No Sign Up code or verification was touched.
- GA-02/03/04/05 and all later findings remain unchanged and unauthorized.
- Rollback: stop the worker/disable API upload and restore only the three Package 1A implementation modules. Preserve `SUPPRESSED` rows as non-deliverable audit evidence; never bulk-revive them. No migration rollback exists.

## 6. Independent review gate

The independent implementation/privacy reviewer must inspect the exact diff, eligibility semantics, suppression transition, current-consent query, terminal-state behavior and tests. Any required correction remains within GA-01 and requires rerun evidence. Do not progress to Package 1B until Package 1A is explicitly accepted and Package 1B is separately authorized.

**STOP HERE — PACKAGE 1A REVIEW REQUIRED. NO MERGE OR DEPLOY.**
