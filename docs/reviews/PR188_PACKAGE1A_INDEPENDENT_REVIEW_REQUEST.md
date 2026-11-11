# PR #188 — Package 1A Independent Implementation and Privacy Review Request

**Review target:** `fd47f672466ec6c94de27136ba8f7108d89f7664`  
**Finding:** GA-01 / Package 1A, send-time consent enforcement  
**Requested reviewers:** independent implementation reviewer and authorized privacy reviewer  
**Review status:** **REQUESTED — NOT REVIEWED — NOT APPROVED**  
**Package 1B:** **UNAUTHORIZED — DO NOT START**  
**Release:** **NO GO — DO NOT MERGE OR DEPLOY**

## 1. Reviewer independence and authority

The implementation author/agent cannot sign off this review. The implementation reviewer must be independent of the Package 1A change. Privacy approval must come from the authorized privacy reviewer; engineering test success is not privacy approval.

Reviewers must inspect the actual commit and reproduce evidence themselves. They must not rely solely on `PR188_PACKAGE1A_IMPLEMENTATION_EVIDENCE.md` or prior reported test counts.

## 2. Complete review target

```bash
git show --no-ext-diff --stat fd47f67
git show --no-ext-diff fd47f67
```

Expected implementation/test surface:

- `backend/src/services/advertisingMeasurement.shared.ts`
- `backend/src/services/googleAds/googleAds.conversions.ts`
- `backend/src/services/googleAds/googleAds.worker.ts`
- `backend/tests/googleAds.service.test.ts`
- `backend/tests/googleAds.worker.test.ts`

Documentation surface:

- `docs/reviews/PR188_PACKAGE1A_AUTHORIZATION.md`
- `docs/reviews/PR188_PACKAGE1A_IMPLEMENTATION_EVIDENCE.md`

Reject or explicitly disposition any additional implementation, migration, frontend, configuration or generated-contract change.

## 3. Required implementation inspection

| ID | Review requirement | Reviewer evidence/decision |
|---|---|---|
| IR-01 | Trace every worker delivery path and verify current integration, event and account-consent eligibility is checked before `PROCESSING` lease acquisition and `delivery_attempts` increment. | PENDING |
| IR-02 | Verify missing, withdrawn, revoked, expired and otherwise invalid consent fails closed; confirm `consentValid` is evaluated against the current worker time. | PENDING |
| IR-03 | Confirm consent notice version must meet `ADVERTISING_MEASUREMENT_NOTICE_VERSION`; outdated consent cannot upload. | PENDING |
| IR-04 | Verify `occurred_at >= event.activatedAt` and `occurred_at >= consent.granted_at`, including invalid/missing timestamps and exact-boundary behavior. | PENDING |
| IR-05 | Confirm disabled integration/event and missing event configuration fail closed without a Google request or delivery-attempt increment. | PENDING |
| IR-06 | Verify suppression uses an atomic observed-state/attempt update, clears processing lease and stores only bounded sanitized reasons. | PENDING |
| IR-07 | Trace PENDING, RETRY, expired PROCESSING, SUPPRESSED, DELIVERED and DEAD_LETTER selection. Confirm historically suppressed events cannot be claimed after consent renewal. | PENDING |
| IR-08 | Confirm no call to `uploadGoogleAdsClickConversion` occurs on any ineligible path and eligible retry/dedupe behavior is preserved. | PENDING |
| IR-09 | Verify browser claim and worker use the same account-consent/activation evaluator while browser-local device consent remains separately enforced. Identify semantic drift. | PENDING |
| IR-10 | Review concurrency/time-of-check limitations, transaction boundaries, tenant/service context, null `user_id`, unknown event keys and test-mode behavior. Identify any remaining defect explicitly. | PENDING |
| IR-11 | Confirm no order/payment value, currency, transaction ID or attribution is mutated and no new identifier is collected. | PENDING |
| IR-12 | Confirm no Package 1B–1E, OAuth, migration, frontend, Sign Up or unrelated baseline implementation was included. | PENDING |

## 4. Required test reproduction

Restore locked dependencies if necessary, then run:

```bash
cd backend
npm ci
npm run db:generate:offline
npm test -- --run \
  tests/googleAds.worker.test.ts \
  tests/googleAds.service.test.ts \
  tests/googleAds.http.test.ts \
  tests/googleAds.oauth.test.ts \
  tests/metaPixel.service.test.ts \
  tests/metaPixelConsentSeparation.test.ts \
  tests/metaPixel.http.test.ts
npm run lint -- --no-fix
npm run security:check
npm run openapi:check
npm run graphql:check
npm run db:schema:check
```

The implementation-phase result was **324/324 tests passing** across seven files. The reviewer must record an independent result rather than inheriting that count.

Reviewers should also run the expanded TypeScript check with the repository’s heap settings:

```bash
node --max-old-space-size=3584 --max-semi-space-size=4 --optimize-for-size \
  node_modules/typescript/bin/tsc --noEmit --pretty false
```

Known unrelated baseline errors, which must be verified rather than ignored silently:

- `src/services/authProviders/oauthFlow.service.ts(813,45)`
- `src/services/delivery/global/isoReference.ts(26,47)`

Any Google Ads/advertising-measurement TypeScript error is a Package 1A review finding.

## 5. Required privacy review

| ID | Privacy question | Reviewer evidence/decision |
|---|---|---|
| PR-01 | Does the correction prevent post-withdrawal/disablement API delivery at the final WMPC-controlled eligibility gate? | PENDING |
| PR-02 | Are consent validity, expiry, notice-version and timestamp floors consistent with the approved notice and activation policy? | PENDING |
| PR-03 | Is permanent suppression without automatic re-grant revival the approved lifecycle, including any required administrative recovery process? | PENDING |
| PR-04 | Are suppression reasons/messages sufficiently minimized and free of consent payloads, click IDs, credentials and PII? | PENDING |
| PR-05 | Does shared browser/worker logic preserve separate device-consent and account-consent requirements without overstating browser-local evidence? | PENDING |
| PR-06 | Are remaining concurrency, retention, enhanced-data and independent-consent risks correctly deferred to their existing findings rather than implicitly approved? | PENDING |
| PR-07 | Does the change introduce any new processing purpose, identifier, financial-evidence change or third-party transfer requiring approval? | PENDING |

## 6. Outstanding findings and required corrections

The reviewer must replace this section with numbered findings, severity, exact file/line evidence, required correction and retest result. “None” is permitted only after complete inspection and reproduction.

**Implementation findings:** PENDING  
**Privacy findings:** PENDING  
**Regression/environment limitations:** PENDING  
**External verification limitations:** all real Google and live migration checks remain BLOCKED/NOT RUN.

## 7. Formal decisions

### Independent implementation reviewer

- Name / accountable identity: **PENDING**
- Reviewed commit: **PENDING**
- Reproduced commands/results: **PENDING**
- Decision — APPROVED / CHANGES REQUIRED / REJECTED: **PENDING**
- Signature or immutable approval reference: **PENDING**
- Date: **PENDING**

### Authorized privacy reviewer

- Name / accountable identity: **PENDING**
- Reviewed commit and notice semantics: **PENDING**
- Decision — APPROVED / CHANGES REQUIRED / REJECTED: **PENDING**
- Signature or immutable approval reference: **PENDING**
- Date: **PENDING**

Both decisions are required before Package 1A can be considered accepted. Package 1B additionally requires its own explicit implementation authorization. Automated tests, this request, PR comments and prior proposal approval do not constitute independent approval.

**STOP AT THE PACKAGE 1A REVIEW GATE. NO MERGE OR DEPLOY.**
