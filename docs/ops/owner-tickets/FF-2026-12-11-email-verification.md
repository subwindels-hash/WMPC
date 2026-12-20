# FF-2026-12-11: Email verification for password sign-ups (feature-freeze exception)

Status: open. **OWNER SIGN-OFF PENDING.** Recorded in-repo following the precedent of
`docs/ops/owner-tickets/FF-2026-11-05-audit-log-delete.md` and `FF-2026-11-09-meta-pixel.md`.

## What was asked for

Close the open work item recorded in `SESSION_TRACKER.md` §5:

> *"Email verification for password sign-ups — Open, product + infrastructure decision.
> No token model, verify route or page exists, so registration sets `email_verified: true`."*

Requested by the product owner, under an explicit decision to honour the feature freeze strictly
(`FEATURE_FREEZE_ACTIVE`). The exception below is the minimum surface needed to make the flow
reachable by a user.

## Feature-freeze exception: two API operations on one new path class, and one page

Type: governance exception under FEATURE_FREEZE_ACTIVE (`docs/ops/feature-freeze-baseline.json`)
Branch: `arena/e70215d0-wmpc`

Metrics affected:

| Metric | Delta | What |
| --- | --- | --- |
| `openApiPaths` | +2 (2018 → 2020) | `POST /api/v1/auth/verify-email`, `POST /api/v1/auth/verify-email/resend` |
| `openApiOperations` | +2 (2500 → 2502) | one operation each |
| `frontendPages` | +1 (349 → 350) | `frontend/src/app/verify-email/page.tsx` |

Metrics deliberately **not** affected:

- `prismaModels`, `prismaEnums` — **no new model.** Single-use tokens reuse the existing
  `password_reset_tokens` table through a new `purpose` discriminator column
  (`PASSWORD_RESET` | `EMAIL_VERIFICATION`). This was a deliberate design constraint: the obvious
  implementation (`EmailVerificationToken`) would have cost a model under the freeze.
- `backendServices` — the two entry points (`issueEmailVerification`, `verifyEmail`) are added to
  the existing `auth.service.ts`, not a new service module.
- `backendRoutes` — the routes are added to the existing `auth.routes.ts`, not a new route module.

Why the page could not be avoided: the confirmation link is emailed as
`${FRONTEND_URL}/verify-email?token=…`. The page is the only thing that turns that URL into a
redeemable request. Without it the service and routes exist but are unreachable, which would make
the whole change worthless.

## Side effect worth flagging: a security fix rides along

While implementing this, `resetPassword` was found to have an unauthenticated resource-exhaustion
bug. It loaded **every** live token in the table (`findMany` with no `take`) and ran a `bcrypt.compare`
(~100ms) against each. Because the endpoint is anonymous, any caller could make the server perform one
bcrypt comparison per live token platform-wide.

Fixed as part of the same change: the query is now scoped by `purpose` and capped at
`MAX_TOKEN_CANDIDATES = 32`, well above the "one live token per account" invariant the writers
maintain. This is a fix to existing functionality and needs no exception of its own.

The `purpose` filter is also load-bearing for correctness, not just performance: without it a
password-reset token could be replayed at the verify endpoint to mark an address proven.

## Verified behaviour

Offline unit/contract tests (`tests/emailVerificationContract.test.ts`, `tests/emailTemplate.test.ts`):
23 passing.

Database-backed tests (`tests/emailVerification.db.test.ts`) — **6/6 passing against real
PostgreSQL 17** on a disposable database with all 158 migrations applied (dropped after the run):

| Case | Expected | Result |
| --- | --- | --- |
| `issueEmailVerification` writes exactly one live token | 1 | pass |
| second issue retires the first | 1 live | pass |
| no-op when address already verified | `false` | pass |
| `verifyEmail` flips `email_verified` | `true` | pass |
| replay of the same link | rejected | pass |
| expired token | rejected | pass |
| `PASSWORD_RESET` token at the verify endpoint | rejected | pass |
| reset request does not retire a live verification token | 1 live | pass |

Manual end-to-end against the running API (real HTTP, real PostgreSQL):

```
bad token                → INVALID_VERIFICATION_TOKEN
real verification token  → { email: "customer@windels.com" }
same token replayed      → INVALID_VERIFICATION_TOKEN
PASSWORD_RESET token     → rejected at verify-email
same reset token         → reset-password still succeeds (no regression)
```

Gates: `freeze:check` green · `openapi:check` (2020/2502) · `db:migrate:baseline:check` green
(one-line diff) · `db:schema:check` green · `docs:check` green · `security:check` green · eslint clean.

## Not done, and why

| Item | State | Owner |
| --- | --- | --- |
| A real transactional email provider | `SMTP_*` / `EMAIL_FROM` unset in every environment. Until then `WMPC_EMAIL_VERIFICATION_REQUIRED` stays `false` and registration keeps writing `email_verified: true`; flipping it with no transport would strand every new account unverified and silently break auction eligibility where `bidder_verification_required` is set | Operations |
| This feature-freeze exception | Open | Freeze owner |
| A full sharded backend `typecheck` | Did not complete in-session (~30 min ceiling). The changed files were verified with a scoped `tsc -p` project instead | Engineering |
| A CI run | Every GitHub Actions job still dies with zero steps and no runner because of an account billing restriction | Account owner |

## Decision requested

1. Approve the exception, or
2. Reject it and specify where the verification flow should live instead.

Until decided, the exception stays recorded as "Owner sign-off pending" in
`docs/ops/feature-freeze-baseline.json`.

---

## Owner decision (2026-12-20)

**Signed off.** The owner approved this feature-freeze exception in the 2026-12-20 decision batch (recorded alongside FF-2026-11-13/14, FF-2026-11-27, FF-2026-12-11 and the 2026-12-16/20 drift re-pins). The corresponding entries in `docs/ops/feature-freeze-baseline.json` now read "owner signed off 2026-12-20". FF-2026-11-05 (audit-log hardening) was held in the same batch and remains pending.
