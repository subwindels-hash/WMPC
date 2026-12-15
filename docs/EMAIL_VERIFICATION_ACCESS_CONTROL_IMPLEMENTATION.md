# Mandatory email verification — implementation status

## Implemented in this branch

- Password sign-ups, newly provisioned administrator accounts and POS cashier accounts start with `email_verified=false`; each provisioning path fails closed if `EMAIL_FROM` is not configured.
- New users (including OAuth sign-ups and POS cashier accounts) receive an account deletion deadline five days after creation. The account row is soft-deactivated/anonymized by a daily cleanup pass; linked financial and compliance rows are retained, verification tokens are invalidated, auth token versions are advanced, and an audit event is written. Demo accounts and rows on `email_verification_legal_hold` are excluded.
- Email verification remains a single-use, 24-hour token flow using the existing `password_reset_tokens` table and distinct purpose. New 256-bit random tokens are stored as indexed SHA-256 digests; a bounded bcrypt fallback redeems short-lived pre-upgrade links. Successful redemption marks the email verified, clears the deletion deadline, records `email_verified_at`, advances token version and writes an audit event.
- Authentication middleware checks `email_verified` from the authoritative user row on each authenticated request; unverified requests receive `403 EMAIL_VERIFICATION_REQUIRED`. Only resend, password-confirmed email change and logout are exempted from this gate. Role checks remain downstream and unchanged.
- OAuth profile claims are only consumed after provider ID-token validation. Unverified OAuth-created users receive a verification token and five-day deadline; provider-verified accounts are stored verified. For an existing linked identity, a newly verified claim only upgrades local verification when the provider's current address matches the account address.
- Narrow internal exceptions: the platform gift-card seller is created with a generated, discarded password and has no user-facing login surface; retail demo cashier identities are explicitly marked `is_demo`. Chat-platform provisional identities are not treated as verified and remain outside dashboard access.
- Added `/email-verification-required` UI with resend, password-confirmed change-email, and sign-out actions. Customer post-registration flow routes there. An API `EMAIL_VERIFICATION_REQUIRED` response redirects the browser there.

## Validation evidence

- Email-verification contract, migration-contract and middleware tests: **21 passed**.
- Email verification suite against the disposable embedded PostgreSQL/RLS database: **13 passed**, covering the migrated message content, token issuance/replay/expiry, direct protected API denial for customer/vendor/admin/Super Admin, session invalidation, post-verification role checks, verified/young/legal-hold cleanup exclusions, five-day soft-deletion and idempotent audit behavior.
- All **200 migrations** replayed successfully on the disposable database, including the new email-verification migration. A read-only migration-contract verification matched migration checksums and all 10,453 expected physical columns.
- Frontend typecheck and changed-file ESLint passed. Prisma domain validation, backend ESLint, and generated migration-contract check passed.
- External production email-provider delivery was not independently demonstrated. Full backend typecheck remained unable to finish within the runner budget; the offline Prisma client was regenerated successfully after the standard generator's binary-host request failed.

## Remaining acceptance work

- Verify externally delivered email, resend limits, and OAuth verified/unverified lifecycle with production-like provider configuration; the local test transport is not proof of live mailbox delivery.
- Exercise browser-level direct dashboard URL navigation across each role and audit all non-Express/custom API authentication paths; the DB-backed Express tests establish the central middleware gate but are not exhaustive route-family coverage.
- Review account retention/legal-hold and identity anonymization policy with platform compliance owners before production rollout.
- Complete a clean scoped/full backend typecheck; Prisma client generation now succeeds offline, but the dependency-aware TypeScript runner was terminated by the sandbox resource limit before completion.

This implementation is not marked production-complete until those checks have real integration evidence.
