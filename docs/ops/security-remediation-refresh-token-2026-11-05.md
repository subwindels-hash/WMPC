# Refresh-token identity remediation — 2026-11-05

**Vulnerability:** refresh JWTs were stored as bcrypt hashes and matched by scanning every live row of the user (`bcrypt.compare`). bcrypt reads only the first 72 bytes. A refresh JWT's first 72 bytes are the header plus `{"userId":<id>,"tokenId":"…` — for user ids of five or more digits the window ends before the random `tokenId`, so all sessions of that user compared equal.

**Observed consequences (reproduced, `tests/authPortalDb.test.ts` "logout revokes the refresh token"):**
- `logout(token)` revoked the first matching row, which could be a different session; the logged-out token then still rotated.
- A revoked/never-issued token of the same user could redeem a live sibling row.
- Concurrent refreshes of one token could both succeed (read-then-write race).

## Design

- Each refresh token is stored as `refresh_tokens.token_hash = SHA-256(hex)` of the exact token string. The column is already `UNIQUE`, so one token maps to one session row. No plaintext token is stored.
- `refreshTokens`: verify the JWT signature and expiry, then look up `token_hash = digest AND user_id = payload.userId AND is_revoked = false AND expires_at > now`. Anything else is `401 INVALID_REFRESH_TOKEN`.
- Rotation is a compare-and-set (`updateMany where is_revoked=false`, require `count === 1`) before a new token is issued, so one token is redeemed exactly once even under concurrency.
- `logout(userId, token)`: `updateMany` on `digest AND user_id AND is_revoked=false`. It revokes exactly the presented session and nothing else. A non-token string matches nothing.
- Login, two-factor completion, and refresh all write through one helper (`storeRefreshToken`).
- Password-reset tokens are 64 random hex characters (inside bcrypt's 72-byte window) and are not affected; they are out of scope.

## Migration and compatibility

Migration `20261105100000_refresh_token_sha256_lookup` is data-only and idempotent. It revokes every live row whose `token_hash` is not 64 lowercase hex characters (legacy bcrypt rows). It runs no DDL.

**Fail-loud guard (commit `002d724a`).** The update runs with `row_security = off`. If `refresh_tokens` is FORCE row-level security, the owner cannot see the legacy rows and the plain `UPDATE` would silently affect zero rows while reporting success. The migration now raises an error instead, and it also raises if any live legacy row remains after the update. A DBA must then run it under an approved role. The security property never depended on this migration: a legacy row can never match a SHA-256 digest lookup.

**Why legacy sessions are revoked rather than upgraded:** a bcrypt match on a legacy row does not prove which token was presented, because of the truncation defect. Accepting or upgrading such a row could accept a revoked token. The only safe option is revocation.

**Impact:** each user signs in once more after deployment. The frontend already clears tokens and redirects to `/login` when a refresh fails (`frontend/src/lib/api.ts`). Access tokens issued before deployment remain valid until their own expiry. New sessions, multi-device sessions, and rotation work as before.

## Verification

- `tests/refreshTokenSessionDb.test.ts` (12 tests; 8 fail on the pre-fix code, reproducing the defect). After the fix all pass. The two migration tests cover idempotency (second run changes nothing) and the FORCE-RLS failure.
- Auth suites: `authPortalDb`, `authPortalDeliveryDb`, `authProvidersDb`, `dataSubjectRights`, `identityReadPosture`, `logRedaction`, `tenantIsolationTenantContextAdoption`: all pass with the new tests (326 tests in the 8-file run).

## Open items

- `backend/docs/api-reference-review.json` pins `src/services/auth.service.ts`. This change alters that file, so the pin mismatches. **The pin has not been updated**; it requires formal review acceptance.
