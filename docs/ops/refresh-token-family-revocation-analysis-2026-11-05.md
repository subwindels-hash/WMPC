# Refresh-token family revocation on reuse — threat analysis and proposal, 2026-11-05

**Status: analysis and proposal. No code, schema, test or pin has been changed by this document.** Implementation needs owner approval, a separate migration approval (section 5), and the regression plan in section 6. NOT_PRODUCTION_CERTIFIED.

## 1. Current behaviour (read from source, `backend/src/services/auth.service.ts`)

- **Storage.** One `refresh_tokens` row per session, keyed by the SHA-256 digest of the exact token string (`token_hash`, unique). Each row has `user_id`, `expires_at` (7 days), `is_revoked`, `device_info`, `ip_address`, `created_at`. The schema has **no `family_id`, no `parent_id`, and no `rotated_at`**. Rotated rows are not linked to the rows that replaced them.
- **Rotation** (`refreshTokens`, ~line 596). The presented token's digest is looked up with `is_revoked = false` and `expires_at > now`. The row is then flipped with a compare-and-set (`updateMany where is_revoked = false`), and a new row is issued. If the CAS count is not 1, the request fails with 401.
- **Reuse of a rotated token.** The lookup matches nothing (the row is revoked), so the request fails with `401 INVALID_REFRESH_TOKEN`. **Nothing else happens**: no other row is revoked, no audit event is written, and the user is not notified. The token issued from the earlier rotation stays valid.
- **Access tokens** are stateless JWTs with a 15-minute lifetime (`JWT_ACCESS_EXPIRY` default `15m`). Revoking a refresh row does not invalidate an access token already issued.
- **Refresh tokens** are valid for 7 days (`JWT_REFRESH_EXPIRY` default `7d`).
- **Full logout and password reset** revoke all of a user's rows (`logout` without a token; `resetPassword`, ~line 795). These are the existing "revoke everything" paths.
- **Existing tests that encode today's behaviour** (`tests/refreshTokenSessionDb.test.ts`):
  - line 113, "a rotated (already-used) refresh token cannot be used again": asserts that reuse is refused **and that the newer token still works**. A family-revocation change must change this assertion on purpose.
  - line 86, "logout revokes exactly the presented session while sibling sessions keep rotating": must still pass.
  - line 121, "concurrent refreshes of one token: exactly one succeeds": must still pass, and is the hard case for any reuse-detection rule (section 3).

## 2. Threat analysis

Assume an attacker has obtained a refresh token R1 (stolen from a device, log, backup or malicious script). Let the legitimate user's session be the holder of R1 at the time of theft.

| # | Sequence | Today | With family revocation (section 4) |
|---|---|---|---|
| T1 | Legitimate user rotates R1 → R2 first; the attacker later presents R1 | Attacker gets 401. **No signal.** Attacker has no session. | Attacker gets 401 and triggers reuse detection: the family (R2, and its descendants) is revoked, the user must sign in again, and an audit event is written. **Collateral:** the legitimate user is logged out. |
| T2 | Attacker rotates R1 → R2' first; the legitimate user later presents R1 | Legitimate user gets 401 and is forced to sign in again. **The attacker keeps R2' and continues rotating for up to 7 days, with no detection.** This is the main gap. | Legitimate user's reuse triggers family revocation, which kills R2' and the attacker's whole chain. The attacker's current access token survives at most 15 minutes. The audit event records the reuse. |
| T3 | Attacker presents R1 while the legitimate user is idle | Same as T1 or T2. The attacker's rotation chain is unobserved. | Same as T2: the first reuse seen revokes the family in which the reuse happened. |
| T4 | Two legitimate requests race with R1 (two tabs, network retry) | One succeeds, the other gets 401. **No harm today.** | Without a grace window, the loser is mistaken for reuse and revokes the winner's new token: **a false positive that logs the user out.** A grace window is required (section 4). |
| T5 | Attacker holds a current access token (≤15 min) | Usable until expiry, unchanged. | Unchanged: the access token is stateless and survives family revocation for at most 15 minutes. Reducing this needs a session check per request, which is a larger change and is out of scope here. |
| T6 | Attacker holds a legacy `b3b7`/bcrypt-era token | Refused: the migration revoked legacy rows, and legacy bcrypt rows are never accepted (tests at lines 130, 139). | Unchanged. |

**Summary.** Today the system is safe against replay of an old token after the legitimate user has rotated (T1), but it is blind to the dangerous case, T2: a thief who gets in first keeps a session indefinitely with no signal. Family revocation closes T2 and adds detection for T1. Its cost is collateral logouts in T1 and in races without a grace window (T4).

## 3. Why a grace window is required

The concurrency test (line 121) is a legitimate client behaviour: the same token is presented twice in quick succession. Without a window, that is indistinguishable from reuse. The proposal therefore treats a reuse as **suspicious only after a grace period** after the rotation of that token. Within the window, the loser gets a plain 401 and nothing else changes. The value should be short and set by the owner (proposed default: 10 seconds, to be validated against client retry behaviour in the frontend, which is not part of this analysis).

## 4. Implementation proposal (not yet approved)

**Schema (additive, separate migration):**
- `refresh_tokens.family_id UUID NULL`, index on `(user_id, family_id)`.
- `refresh_tokens.rotated_at TIMESTAMPTZ NULL`, set when a row is rotated (CAS in the same statement as `is_revoked`).
- Nullable, no backfill. Rows created before deployment have `family_id` NULL.

**Rotation:**
- New sessions get a new `family_id`. Session creation happens in `issueSessionForUser` (sign-in, ~line 421) and `loginWithTwoFactor` (~line 483); both call `storeRefreshToken`.
- Rotation copies the presented row's `family_id` to the new row. A NULL family starts a new family at the first rotation after deployment.
- The CAS sets `is_revoked = true` and `rotated_at = now()` in one statement.

**Reuse detection:** when the lookup finds no live row, but a row with the presented digest exists for this user **and is revoked**:
1. If `rotated_at` is within the grace window: return the same 401 as today. No other effect.
2. Otherwise, in one transaction: revoke every live row with the same `family_id` (if `family_id` is NULL, revoke nothing, and only audit: NULL families are legacy and must not cause mass logouts); write an audit event `auth.refresh_reuse_detected` with user id, family id, and a hashed IP and user agent (no raw token); return 401 `INVALID_REFRESH_TOKEN`.
3. The frontend must treat this as a sign-out (the existing 401 path). Notification to the user is optional and out of scope.

**Not changed:** access-token lifetime, the stateless access check, logout and password reset.

**Alternative without a schema change (interim option B):** on reuse outside the grace window, revoke **all** of the user's live rows. It needs no migration, but logs the user out of every device on any reuse, including the T1 case. Not recommended beyond an interim measure.

## 5. Migration and rollout (needs its own approval)

- The migration adds two nullable columns and one index. It is additive, does not change existing rows, and is idempotent. It must be tested the same way as the reconciliation: fresh install, existing install, FORCE RLS fail-loud, and a run twice.
- Adding the migration changes its checksum set. The record must be reviewed against `prisma-migrate-deploy-verification-2026-11-05.md`: the checked runner will accept a new migration, but any future edit to an applied migration is again silently accepted by `migrate deploy`.
- Rollback: the new columns are ignored by the previous code (the previous code never reads them). Code rollback to the pre-change version is therefore safe for this change alone. Note that the earlier rollback finding still applies to the wider branch: rolling back to `6de6645` is not safe (reintroduces the bcrypt cross-session flaw).

## 6. Regression plan (write before the change; each test must fail first)

1. **Reuse after rotation, outside the window:** the old token is refused, every live row of the family is revoked, the newest token of that family is refused on its next refresh, and an audit row exists. This replaces the assertion at line 113 that the newer token still works. The change to that assertion must be explicit in the same commit.
2. **Reuse inside the grace window:** refused with 401, and the newest token still works (T4, no collateral).
3. **Concurrent refreshes (20 in parallel) of one token:** exactly one succeeds, none revokes the family, and the winner's new token refreshes afterwards.
4. **Sibling sessions:** a different family of the same user keeps rotating (line 86 behaviour, extended to the new family).
5. **Legacy NULL family:** reuse returns 401 and writes an audit entry, and revokes no other row.
6. **Full logout and password reset:** still revoke all rows (regression).
7. **Migration:** additive, idempotent, refuses under FORCE RLS without bypass, and leaves existing digest rows unchanged (fingerprint, same pattern as the reconciliation matrix).
8. **Access token:** a document-level test that an access token issued before detection remains valid for at most its TTL (this is the accepted T5 limit, recorded so it is not mistaken for a bug).
9. **Frontend:** a 401 `INVALID_REFRESH_TOKEN` on refresh leads to the sign-in screen (manual or component test; not run here).

Test environment: real Postgres (`WMPC_RUN_DB_TESTS=1`), a clean clone per run, and the parallel run with the other DB files.

## 7. Decisions needed from the owner

1. Approve the **direction**: family revocation with a grace window (recommended), or the interim option B, or no change with the T2 risk accepted.
2. Set the **grace window** value (proposed 10 s).
3. Approve the **migration** (section 5) as a separate item, with the same review as the reconciliation.
4. Accept the **collateral logout** in T1 and the 15-minute access-token limit (T5), or require a session check on each request as a follow-up.
5. Approve **changing the assertion** at `refreshTokenSessionDb.test.ts` line 113 (section 6, item 1).

No change is made to the code before these decisions.
