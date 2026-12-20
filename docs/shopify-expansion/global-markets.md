# Global Markets — capability record

Status: **discovery in progress; not implemented or certified as part of this expansion**. Code presence is not proof of functionality.

## Existing functionality discovered

Localization, currency and global delivery modules exist; checkout distinguishes display currency from charging.

Initial code inventory: backend/src/services/localization.service.ts; backend/src/services/currencyRates.service.ts; backend/src/services/delivery/global/; frontend/src/lib/marketLocalization.ts

## Missing functionality and dependencies

Verify cross-border pricing, supported currencies, customs/duties, disclosure, tax and real carrier workflows for each target jurisdiction.

These are investigation and acceptance items, not a completed gap analysis; deeper code, schema, API and operational review is required. See [the matrix](README.md) for shared governance blockers and execution order.

## Changes, migration and rollback

No implementation files or database migrations changed for this capability. No migration rollback is required. Future migrations need a tested, data-preserving rollback or explicit forward-recovery plan before release.

## Backend and frontend integration

Existing paths listed above are starting points for review, not evidence of an end-to-end working integration. Preserve existing UI, order flows and integrations.

## Security and permission verification

Not performed for this expansion. Validate authenticated access, tenant isolation, RBAC, auditability, privacy and relevant abuse/replay controls with both positive and negative tests before completion.

## Tests and regression evidence

Candidate existing tests (not run in this audit): backend/tests/currencyRates.test.ts; backend/tests/currencyIsolation.test.ts; backend/tests/displayLocalization.test.ts. Unit, integration, database migration, security and regression verification for the required outcome remain outstanding.

## Blockers and next steps

Resolve the pre-existing feature-freeze gate failure without bypassing governance; complete detailed capability-specific discovery and acceptance criteria. Provider credentials, external certification or approvals may also be required; do not infer provider readiness from adapters. For finance, no activation or real transaction is authorized.

## Commit and production status

Expansion implementation commit: none. Audit baseline: `145699e86034d37b013fc0e1bc42c508f9d35b2c`. Production readiness: **not certified**; no certification or deployment performed.
