# PR #188 — Package 1A Implementation Authorization

**Decision date:** 2026-11-10  
**Decision:** **PACKAGE 1A ONLY — IMPLEMENTATION AUTHORIZED**  
**Finding:** GA-01, send-time consent enforcement  
**Release:** **NO GO — DO NOT MERGE OR DEPLOY**

The authorized reviewer selected **“Authorize Package 1A only.”**

## Authorized scope

- Shared advertising eligibility logic in `backend/src/services/advertisingMeasurement.shared.ts`.
- Reuse in `claimGoogleAdsConversions` and worker send-time enforcement in `deliverGoogleAdsEvent`.
- Existing settings/type access only; no new settings behavior.
- Focused changes in `backend/tests/googleAds.worker.test.ts` and `backend/tests/googleAds.service.test.ts`.
- Required focused and affected local regression checks and independent Package 1A review.

Ineligible rows must not reach the Google upload function or consume a delivery attempt. Current consent and activation floors apply; historically suppressed rows must not revive after consent renewal.

## Stop gate

After Package 1A implementation and regression evidence, work must stop for independent implementation/privacy review. This decision does not authorize Package 1B, 1C, 1D or 1E.

## Remaining prohibitions

- No M1, M2, M2b, M3 or M4 authoring or execution.
- No Sign Up instrumentation changes or Sign Up conversion verification.
- No browser acknowledgement/lease, missing-prerequisite recovery or reconciliation corrections.
- No other findings or unrelated baseline changes.
- No external Google OAuth, GAQL, Tag Assistant, diagnostics or delivery.
- No production migration, deployment, tracking activation, merge or release.
