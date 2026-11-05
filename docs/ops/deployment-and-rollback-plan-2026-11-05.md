# Deployment and rollback plan — security remediation, 2026-11-05

**Status: DRAFT. Not approved. Nothing in this document has been executed against production.**
No push, deploy, production migration, or production session revocation has been performed or authorized. NOT_PRODUCTION_CERTIFIED stands.

## 1. What would be deployed

Local branch `arena/bc854844-wmpc`, unpushed. Base: `6de6645d`. Commits, oldest first (`git log --reverse 6de6645..HEAD`):

| Commit | Kind | Deployment effect |
|---|---|---|
| `2ebfca0f` | security fix | Audit-log API requires admin auth; DELETE removed. Clients calling DELETE get 404. |
| `f884a9c8` | test harness | None at runtime. |
| `55905644` | docs (SBOM, separate change) | None at runtime. |
| `8af16127`, `260bc4f7`, `1bc41308` | docs | None at runtime. |
| `2eb5f44b` | security fix + data migration | Refresh-token SHA-256 lookup. **One-time re-login.** See §3. |
| `30f117a8` | security fix | Assistant turns bound to the caller's own tenant session. |
| `5b6063aa`, `002d724a`, `36cb9be1` | docs / migration guard | Migration fails loudly under FORCE RLS. |
| `a34151c6` | security fix | Tenant-less accounts keep assistant sessions under a request tenant. |
| `27ab6238` | docs | None at runtime. |
| `ca0c191e`, `6233bffa` | test only | None at runtime. |
| `7853cad7`, `6a824648` | behaviour fix | Gift-card and site-category/About Us routing in the assistant. |
| `4c48f2ce`, `e3ded404`, `70390a53`, `0369bcd6` | test only | None at runtime. |
| `8e9c041d`, `4fbb5463` | docs | None at runtime (`8e9c041d` regenerates the internal portal). |

Not part of this deployment: any change to `backend/src/services/auth.service.ts` beyond `2eb5f44b`; any API fingerprint pin; the parked ledger-immutability slice in `backend/prisma/pending/` (not applied).

Live payment integrations stay inactive. Live payouts stay disabled (`docs/ops/vendor-payout-automation.md` §15 unmet).

## 2. Pre-deployment gates (all must pass on the exact commit to deploy)

1. Backend typecheck: `WMPC_TSC_KEEP_CACHE=true node scripts/typecheck.mjs` from `backend/` (per-project runner; a foreground full `tsc` runs out of memory). Record the result against the final commit.
2. Backend suite with `WMPC_RUN_DB_TESTS=1` and a migrated DB: expected result is 480 files, 477 passing, 3 failing (`featureFreezeGovernance` 1 test, `nameResolutionDb` 6 tests, `publicApiReference` 2 tests). Any other failure blocks deployment.
3. Frontend: `npm run typecheck`, `npm run lint`, `npm run build` from `frontend/`. Last run: all exit 0 (lint has one pre-existing warning at `src/app/vendor/products/page.tsx:59`).
4. Migration rehearsal on a clone of production (§3.3). Done on a synthetic 1,000,000-row copy (`deployment-rehearsal-2026-11-05.md`), including rollback from backup. **Not yet performed on a copy of real production data and size.**
4a. Pre-deployment consistency check per `refresh-token-migration-consistency-2026-11-05.md` §3, recorded for each target environment. Environments that already record the superseded checksum (`b3b7…`) need the reconciliation in that document §4, with approval.
5. Owner decisions in `docs/ops/test-failure-classification-2026-11-05.md` §7 recorded (status enum; fixture seeding; fingerprint pins).
6. Written acceptance of the one-time re-login (§3.2).

## 3. Refresh-token migration `20261105100000_refresh_token_sha256_lookup`

### 3.1 What it does
- Data-only. No DDL. Sets `row_security = off` for the transaction.
- Revokes live rows whose `token_hash` is not 64 lowercase hex characters (legacy bcrypt rows).
- Post-check: raises an exception if any live legacy row remains. Under FORCE RLS without the bypass, the old form (`2eb5f44b`) either raises (if visible NULL-tenant legacy rows fail the policy's WITH CHECK) or **silently updates 0 rows** (if legacy rows carry a tenant ID hidden by the policy's USING). The silent case is reproduced in `refresh-token-migration-consistency-2026-11-05.md` §2. The committed form (`002d724a`) raises in both cases.
- Idempotent: a second run revokes 0 rows and passes the post-check. Covered by `tests/refreshTokenSessionDb.test.ts`.

### 3.2 Impact: one-time re-login
- Every user with a live legacy refresh token must sign in once more. Their refresh token stops working at the migration.
- Pre-migration impact query (read-only; run under a role that bypasses RLS, e.g. the table owner with `row_security = off`):
  ```sql
  SELECT count(*) AS live_legacy_rows, count(DISTINCT user_id) AS affected_users
    FROM refresh_tokens
   WHERE is_revoked = false AND token_hash !~ '^[0-9a-f]{64}$';
  ```
- Expected to be large on the day of the change. Tell users in advance.
- No silent upgrade is attempted: a bcrypt match cannot prove which token was presented, so legacy rows are revoked, not converted.

### 3.3 Verification performed (local, embedded PostgreSQL 17, database `wmpc`)
- The migration is recorded as applied on the local `wmpc` database with 0 live legacy rows. The local `_prisma_migrations` checksum for this name is from an earlier draft; `apply-migrations.mjs` does not verify checksums, so re-runs skip it. A production runner that verifies checksums would see this migration as new.
- Read-only rehearsal (rolled back): old migration unforced — 1 row updated, 0 remaining; old migration forced — silent 0-row update with legacy rows live when they carry a tenant ID, or raise when they are NULL-tenant (see §3.1); committed migration forced — raised in both cases.
- Tests: `refreshTokenSessionDb` 13/13 on local `wmpc` and on the migrated synthetic copy (includes legacy-row rejection even when bcrypt matches, the digest-untouched property, and the one-time re-login check added in `cc1d27d3`); `auth` suites 326/326 (earlier run).
- **Rehearsal done on synthetic data:** 1,000,000 refresh-token rows (629,418 live legacy) — migration SQL 16.5 s; lock behaviour measured; full rollback by restore from backup verified (fingerprint identical). Details: `deployment-rehearsal-2026-11-05.md`.
- **Still not performed:** a rehearsal on a copy of the **real** production data and sizes (the synthetic table size is an assumption). Required before approval (§2.4).
- **Migration record:** the local `wmpc` record is the superseded checksum. The reconciliation procedure was tested on a synthetic copy and is ready for approval (`refresh-token-migration-consistency-2026-11-05.md`).

### 3.4 Existing sessions after deployment (fail-safe behaviour)
- **Access tokens** (JWT, `JWT_ACCESS_EXPIRY`, default 15 minutes) stay valid until they expire. They are not revoked by the migration. Force revocation of access tokens is not part of this change.
- **Legacy refresh tokens:** rejected with `401 INVALID_REFRESH_TOKEN`. Frontend `frontend/src/lib/api.ts` (~152) clears tokens and redirects to `/login`.
- **Refresh tokens issued after deployment:** stored as SHA-256 digests; rotation is compare-and-set; logout revokes by digest and user.
- **Assistant sessions** (`ai_copilot_sessions`, Prisma `AiCopilotSession`): a session is reachable only when `user_id` and `tenant_id` both match the caller. Legacy sessions with NULL or mismatched tenant return `404 AGENT_SESSION_NOT_FOUND` (fail closed). `PlatformAssistantPanel.tsx` retries once on SESSION 404/409 by starting a new session.
- **Known residual (from the security note):** rotation reuse does not revoke the whole session family.

## 4. Deployment procedure (to run only after approval)

1. Freeze: confirm no other migrations are pending in the target environment.
2. Backup: take a logical backup of `refresh_tokens` and `ai_copilot_sessions` (or a full snapshot), and record the snapshot ID.
3. Run the §3.2 impact query and record the numbers.
4. Apply the migration under an approved migration role (the runner `scripts/apply-migrations.mjs` or `prisma migrate deploy`). **Stop and request authorization first; the migration revokes production sessions.**
5. Verify: `SELECT count(*) FROM refresh_tokens WHERE is_revoked = false AND token_hash !~ '^[0-9a-f]{64}$';` must return 0.
6. Deploy the backend, then the frontend, using the commit recorded in §2.
7. Smoke test: sign-in, refresh, logout on two sessions of one user with different ids; assistant conversation for a tenant-less account; a legacy session returns 404 and the UI recovers.
8. Watch for 15–30 minutes: 401 rate on `/auth/refresh`, `TENANT_MISMATCH` (403), `AGENT_SESSION_NOT_FOUND` (404), and sign-in volume.

## 5. Rollback

### 5.1 Code
- Revert the deployment to the pre-change release (`6de6645`, or the last deployed build). Use a new revert commit or redeploy the previous image. Do not rewrite history.
- Under the old code, refresh tokens stored as digests cannot be verified (`bcrypt.compare` against a 64-character hex string fails). Users with post-deploy sessions must sign in again. This is safe: it fails closed.
- Old code restores the cross-session logout defect (`2eb5f44b` root cause). Rolling back the code re-exposes that defect. Rollback should be a short-lived decision, and the owner must accept it.

### 5.2 Database
- There is **no reverse migration**. Revoked legacy rows stay revoked. Re-enabling them is not possible and not desired (a bcrypt row cannot prove identity).
- Restore from the §4.2 backup only if the migration itself damaged data. Restoring a backup would also restore revoked sessions and any sessions revoked since then; the owner must approve that trade-off.

### 5.3 Assistant ownership
- Reverting `30f117a8`/`a34151c6` restores the cross-customer write (1.2 in the classification record). Same owner-approval requirement.

## 6. Open items before any production step
- Owner decisions (classification record §7): status enum; `nameResolutionDb` seeding; API fingerprint pins (all-or-nothing).
- Owner decision on the feature-freeze exception (`FF-2026-11-05`, in-repo ticket; GitHub issue creation was refused by the sandbox integration).
- Git governance: no push has been made. Local commits must be reviewed and pushed by an authorized person.
- Production blockers unchanged: live AWS staging (BL-05), live provider sandbox credentials (BL-07), hosted RDS PITR (BL-10), spec gaps in the finance model, and the vendor payout go-live criteria.

## 7. Approvals required (not requested as granted)
- A. Push of the local commits to `arena/bc854844-wmpc`.
- B. Production migration `20261105100000` and the associated session revocation.
- C. Production deployment of the commit set in §1.
- D. Any rollback to the pre-change release.
