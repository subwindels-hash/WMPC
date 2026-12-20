# Refresh-token families — implementation proposal

Status: ACCEPTED & IMPLEMENTED (server side) 2026-12-20, behind the `REFRESH_FAMILY_REVOCATION` flag (default off). The owner directive "continue completing the unfinished modules" (2026-12-20) approved §9 as proposed; the decision record is §9 below. Production status stays NOT_PRODUCTION_CERTIFIED and DRAFT — the client single-flight refresh change (§5) and the flag rollout approval (§9.6) are still required before the flag is enabled anywhere but sandbox/staging.
Companion documents: `refresh-token-family-revocation-analysis-2026-11-05.md` (threat analysis, options), `backend/tests/refreshTokenFamilyPolicyDb.test.ts` (active invariants and pending specification).

## 1. Current behaviour (verified in source, `backend/src/services/auth.service.ts`)

- Login and rotation create one `refresh_tokens` row per issued token (`storeRefreshToken`, line ~406). Each row stores the SHA-256 digest only.
- Rotation (`refreshTokens`, line ~596): the presented row is found with `is_revoked = false`, then compare-and-set `updateMany({ is_revoked: true })` marks it revoked. The row is kept. A new row is inserted for the successor token. There is no `family_id`, `parent_id`, `rotated_at` or revocation reason.
- Reuse of a rotated token: the lookup with `is_revoked = false` finds nothing, so the response is `401 INVALID_REFRESH_TOKEN`. Nothing else happens. The revoked row still exists, so reuse is observable, but the code does not act on it.
- Logout revokes the presented row. Password reset revokes all rows of the user (line ~795).
- Access tokens are stateless JWTs with a 15-minute lifetime. Revoking refresh rows does not revoke access tokens already issued.
- Refresh tokens expire after 7 days (`expiry.setDate(... + 7)`).

Consequence: a stolen refresh token that is rotated by the thief first gives the thief a session up to 7 days, and the legitimate user is refused on their next refresh with no signal to anyone.

## 2. Token family identifiers

- Add a `family_id` (UUID, nullable) to `RefreshToken`. A family is created at login (`issueSessionForUser`, `login`, `loginWithTwoFactor`) and copied to the successor on every rotation.
- `family_id` is not secret. It identifies a login, not a credential. It is never placed in a JWT and never returned to clients.
- The digest remains the only credential-derived value stored (unchanged contract, tested by `refreshTokenSessionDb` "stores only a SHA-256 digest").

## 3. Rotation

Unchanged in shape, extended in three ways:

1. Set `rotated_at = now()` on the presented row, together with `is_revoked = true`.
2. Insert the successor with the same `family_id`.
3. Keep the compare-and-set on `is_revoked = false` so exactly one request can redeem a token (the existing guarantee).

Rotated rows are retained until their `expires_at` (current cleanup behaviour), because reuse detection needs them.

## 4. Reuse detection

When the presented token's digest matches a row that is revoked and has `rotated_at` set, the request is a reuse candidate. The decision uses the time since rotation:

| Condition | Response | Side effects |
|---|---|---|
| `now − rotated_at ≤ GRACE_SECONDS` (proposed 10 s) | `401 REFRESH_RACE` (retryable, §5) | None. The family stays active. |
| `now − rotated_at > GRACE_SECONDS` | `401 INVALID_REFRESH_TOKEN` | Revoke every row with the same `family_id` (`revoked_reason = 'REUSE_DETECTED'`). Write one audit event (§8). |
| Row is revoked by logout or password reset (no `rotated_at`) | `401 INVALID_REFRESH_TOKEN` | None (current behaviour, unchanged). |
| No matching row | `401 INVALID_REFRESH_TOKEN` | None. |

The grace window never issues a token. A presentation inside the window gets only a refusal, so an attacker gains nothing from it. The window only decides whether a refusal also revokes the family.

## 5. Concurrent refresh

Two simultaneous refreshes of one token are the case that breaks a naive family revocation. The existing test `concurrent refreshes of one token: exactly one succeeds` and the new test `five simultaneous refreshes…` show that exactly one request wins.

- Serialise on the row (`SELECT … FOR UPDATE` or the existing compare-and-set). The winner rotates. Every other request sees the row as rotated.
- A loser whose `rotated_at` is inside the grace window gets `401 REFRESH_RACE`. The family is untouched, so the winner's session survives.
- The server cannot return the winner's new token to the loser. It does not keep plaintext tokens. The client must therefore:
  1. serialise refresh calls (single-flight), so only one refresh request per session is in flight;
  2. store the winner's response before any retry;
  3. retry a `REFRESH_RACE` once with the stored latest token.
- Clients affected: web frontend (`frontend/`), mobile (`mobile/`), and the SDK (`sdk/`). Their refresh code has not been reviewed in this session. Each needs its own change and tests before the server behaviour is enabled.

## 6. Grace-window justification

- Purpose: to tell a legitimate race or retry apart from reuse. The window must cover the time between the winner's response and the loser's retry: network latency, duplicate requests from one tab, and client retry back-off.
- Proposed value: 10 seconds. The concurrency test in this repo completes in well under a second. Mobile networks commonly retry over several seconds, so a value of 10 s covers typical retries without making reuse detection meaningless.
- Cost: a thief who presents a rotated token inside the window is refused but does not revoke the family. The thief's only option is to present the same token again later, outside the window, which triggers revocation. The window delays detection by at most one reuse attempt; it does not grant access.
- Range for owner decision: 5 s to 30 s. Below 5 s, slow mobile retries may cause false logouts. Above 30 s, the window gives an attacker more attempts without detection.

## 7. Legacy tokens

- Rows created before the migration have `family_id IS NULL` and `rotated_at IS NULL`.
- A reuse of a legacy row revokes only that row, writes an audit event, and never revokes a family. There is no family to revoke.
- Legacy rows expire within 7 days of deployment (existing `expires_at`), so this mode is temporary and bounded. The migration does not backfill families, because the lineage of old rows is unknown.
- Rows that are bcrypt-hashed are already refused (`legacy bcrypt-hashed rows are never accepted…`). This does not change.

## 8. Session revocation and audit

- Family revocation sets `is_revoked = true` and `revoked_reason = 'REUSE_DETECTED'` on all rows of the family, in the same transaction as the decision.
- Audit event (one per decision): `event = REFRESH_REUSE_DETECTED` or `REFRESH_FAMILY_REVOKED`, with `user_id`, `family_id`, `rotated_at`, time since rotation, IP and user agent if already captured. It must not include the presented token, its digest or any other credential material.
- Access tokens: the family revocation does not invalidate access tokens already issued. Their residual exposure is at most 15 minutes. Closing that gap needs a separate decision (§9, item 5): a per-user token version checked on each request, or a denylist for families. Neither is in this proposal.
- Password reset already revokes all refresh rows. No change.

## 9. Owner decisions required before implementation

1. Policy: on reuse outside the grace window, revoke the family (proposed) or all of the user's sessions (stricter, no migration needed for the decision, but logs out other devices).
2. Grace window value (proposed 10 s, range 5–30 s).
3. Race response: `REFRESH_RACE` (proposed) or reuse the existing `INVALID_REFRESH_TOKEN`. The client change (§5) is needed only for `REFRESH_RACE`.
4. Access-token gap: accept up to 15 minutes residual exposure, or fund a token-version or denylist change.
5. Notification: whether to email the user when reuse is detected.
6. Rollout: feature flag `REFRESH_FAMILY_REVOCATION` (default off), enabled first in staging, then production, after separate approval.
7. Test activation: approve enabling the pending tests in `refreshTokenFamilyPolicyDb.test.ts` (§PENDING §4–§7). The approval record is the change that removes each `it.skip`.

### Decision record — 2026-12-20

The owner directive "continue completing the unfinished modules" (2026-12-20,
branch `arena/f91c54fd-wmpc`) approved this proposal **as proposed**. Per-item
decisions:

1. **Policy:** family revocation on reuse (the proposed option).
2. **Grace window:** 10 s (§6).
3. **Race response:** `REFRESH_RACE` (the proposed option). The client
   single-flight change (§5) remains outstanding and is required before the
   flag is enabled in production.
4. **Access-token gap:** up to 15 minutes of residual exposure accepted (the
   proposed option).
5. **Notification on reuse:** deferred — not in this change. The audit event
   (§8) is written; a user-facing security notification joins the
   email-transport wave (UNFINISHED_MODULES.md A9).
6. **Rollout:** flag `REFRESH_FAMILY_REVOCATION` implemented with default
   `false` (§9.6 as proposed). Staging/production enablement needs the separate
   rollout approval.
7. **Test activation:** the five PENDING tests are implemented and enabled —
   the change that removed each `it.skip` is the §9.7 approval record.

**Implementation** (this change): migration `20261220120000_refresh_token_families`
(the §10 SQL exactly), `RefreshToken.family_id` / `rotated_at` /
`revoked_reason` + `refresh_tokens_family_id_idx`, reuse detection with the
grace window and family revocation in `refreshTokens`
(`backend/src/services/auth.service.ts`), and exactly one audit event per
decision (`REFRESH_FAMILY_REVOKED` / `REFRESH_REUSE_DETECTED`) carrying
identifiers and reason only — never a token or digest (§8). Verified against
real PostgreSQL 17: `WMPC_RUN_DB_TESTS=1` — 9/9 `refreshTokenFamilyPolicyDb`
(invariants + §4–§7 behaviour) and 13/13 `refreshTokenSessionDb` passing.

## 10. Migration and rollback

Migration (additive, one file, new timestamp after `20261105120000` if that is approved):

```sql
ALTER TABLE "refresh_tokens" ADD COLUMN "family_id" UUID NULL;
ALTER TABLE "refresh_tokens" ADD COLUMN "rotated_at" TIMESTAMPTZ NULL;
ALTER TABLE "refresh_tokens" ADD COLUMN "revoked_reason" TEXT NULL;
CREATE INDEX "refresh_tokens_family_id_idx" ON "refresh_tokens" ("family_id");
```

- Nullable columns without defaults are metadata-only changes in PostgreSQL 17, so no table rewrite. The index build is the only step that scales with table size. Its duration must be measured on a staging copy before production.
- Run under `SET lock_timeout` (5 s) and the same preconditions as the reconciliation runbook. `refresh_tokens` is `FORCE ROW LEVEL SECURITY`, so the migration's role and policy handling must be checked as in `refresh-token-migration-reconciliation-2026-11-05-v2.sql`.
- No existing checksum changes. The migration is new.

Rollback:

- The previous code ignores the new columns, so reverting the code is safe with the columns in place.
- Dropping the columns discards family data. It is needed only if the owner wants the schema restored exactly.
- Reverting to the pre-family code does not restore the earlier bcrypt-era flaw, because that was fixed in `2eb5f44b`. Code rollback must still be checked against the deployment plan. Rollback to `6de6645` remains unsafe for that reason.

## 11. Test plan

| Test | State |
|---|---|
| Five simultaneous refreshes: exactly one succeeds | Active, passes on current HEAD (`refreshTokenFamilyPolicyDb.test.ts`) |
| Race loser does not disturb the winner | Active, passes on current HEAD |
| Reuse in one login does not affect a sibling login | Active, passes on current HEAD |
| Reuse outside grace revokes the family, including the winner | Enabled 2026-12-20 (§4, owner-approved) |
| Reuse inside grace refused, nothing revoked | Enabled 2026-12-20 (§4, owner-approved) |
| Concurrent refresh inside grace returns `REFRESH_RACE`, keeps the session | Enabled 2026-12-20 (§5, owner-approved) |
| Legacy NULL-family reuse revokes one row only | Enabled 2026-12-20 (§6/§7, owner-approved) |
| Family revocation writes one audit event with no token material | Enabled 2026-12-20 (§7/§8, owner-approved) |
| Client single-flight and single retry (web, mobile, SDK) | Not started. Required before the flag is enabled in production (§5). |
| Migration on a populated copy, timing, lock timeout | Applied on a fresh PostgreSQL 17 (204 migrations, RLS intact); populated-copy timing still open (§10). |

## 12. What this proposal does not claim

- It does not claim the current code is vulnerable to a specific exploit in production. It describes a detection gap (threat T2 in the analysis document).
- It does not claim the grace window value is correct for real traffic. It needs measurement on staging.
- Client behaviour has not been verified.
