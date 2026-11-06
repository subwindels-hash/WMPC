# D-25 pin #2 (`src/middleware/auth.middleware.ts`): independent review evidence package

Date: 2026-11-06 · Branch: `arena/01a0dbc3-wmpc` · Evidence taken at HEAD `d7cb0364`
Production status: **NOT_PRODUCTION_CERTIFIED.**

## Status (read first)

| Item | Status |
|---|---|
| Evidence package prepared (this document) | Done by the implementing agent. This is **not** an independent review. |
| Independent D-25 verification sign-off | **NOT OBTAINED. NOT APPROVED.** |
| Independent reviewer | **Not named.** The owner must assign a reviewer who is not the implementer, not an author of commit `b9a3491f`, and not an author of the F-02 change on `main`. The implementing agent cannot act as the reviewer. |
| Pin #2 approval | Blocked until the reviewer signs section 9. |

Silence is not approval. Nothing in this document records an approval.

## 1. What is pinned and what is on the branch

The review file pins `src/middleware/auth.middleware.ts` to `51feed0e…`. That digest is the SHA-256 of the file at commit `023a1513`, which is the version before the D-25 fix. The generator hashes the raw UTF-8 text of the working file.

| Version | Commit | Raw SHA-256 (first 16 hex) | Contains |
|---|---|---|---|
| Pinned in `backend/docs/api-reference-review.json` | `023a1513` | `51feed0e0ef8e7f4` | Headers copied into `tenantRole` / `serviceIdentity` (pre-D-25) |
| Base `ed2d833` and branch HEAD | `b9a3491f` (D-25 fix, already in base) | `8fe635b2aa7d7d7a` | D-25 containment. No F-02 change. |
| `origin/main` (79994889) | `f519959e` / merge `d77e24a3` | `9fa8afdec031a0ef` | D-25 containment **plus** F-02 access-token revocation hunk (`auth_token_version`) |

Consequences:
- The pin mismatch on the branch is caused by the D-25 fix itself, which changed the file after it was reviewed. The pin file was not updated.
- `origin/main`'s own review file also still pins `51feed0e…` for this file, while main's file is `9fa8afde…`. Main's `api-reference:check` gate is therefore also out of sync. That predates this branch.
- **Merge-order risk:** once this PR merges, the file's bytes become `9fa8afde…` (F-02 included). The D-25 review in this package covers only `8fe635b2…`. Any approval of pin #2 must name the exact final bytes. See section 8, item G1.

## 2. Exact before-and-after change (`023a1513` → `b9a3491f`)

Commit `b9a3491f`, "fix(security): D-25 stop request headers setting DB service/tenant role (AUTHZ-16, AUTHZ-18)". It also changes `databaseContext.middleware.ts`, which is **not** a pinned file but is part of the same containment and is included here because the reviewer needs both.

```diff
diff --git a/backend/src/middleware/auth.middleware.ts b/backend/src/middleware/auth.middleware.ts
index 201886f8..47c7f84e 100644
--- a/backend/src/middleware/auth.middleware.ts
+++ b/backend/src/middleware/auth.middleware.ts
@@ -23,8 +23,10 @@ function continueWithRequestContext(req: Request, next: NextFunction): void {
     tenantId: req.tenantId ?? null,
     userId: req.user?.userId ?? null,
     platformRole: req.user?.roleName ?? null,
-    tenantRole: (req.headers['x-tenant-role'] as string) || null,
-    serviceIdentity: (req.headers['x-service-identity'] as string) || null,
+    // D-25 (AUTHZ-16, AUTHZ-18): tenantRole and serviceIdentity are never taken
+    // from request headers. Server code sets them via getServiceContext().
+    tenantRole: null,
+    serviceIdentity: null,
     requestId: (req.headers['x-request-id'] as string) || undefined,
   };
   tenantContextStorage.run(ctx, () => next());
diff --git a/backend/src/middleware/databaseContext.middleware.ts b/backend/src/middleware/databaseContext.middleware.ts
index 3abaec74..6a1b96d8 100644
--- a/backend/src/middleware/databaseContext.middleware.ts
+++ b/backend/src/middleware/databaseContext.middleware.ts
@@ -21,9 +21,14 @@ function derivePlatformRole(req: Request): string | null {
 }
 
 /**
- * Extract tenant_role / service_identity for future fine-grained RLS.
- * Currently platformRole is primary; tenantRole/serviceIdentity are
- * extension points for service-to-service calls.
+ * D-25 (AUTHZ-16, AUTHZ-18): request headers are NOT database authority.
+ * `x-tenant-role` and `x-service-identity` used to be copied into the
+ * `app.tenant_role` / `app.service_identity` GUCs, so any unauthenticated caller
+ * could set `app.service_identity = 'realtime.outbox'` and widen realtime_events
+ * reads. Those two fields are now set only by server code
+ * (getServiceContext / runWithTenantContext) and are null for every request.
+ * The realtime_events policy itself still trusts app.service_identity; changing it
+ * needs a separately approved database migration (D-25 boundary).
  */
 export function databaseContextMiddleware(req: Request, _res: Response, next: NextFunction): void {
   const tenantId: number | null = (req as unknown as { tenantId?: number | null }).tenantId ?? null;
@@ -31,15 +36,13 @@ export function databaseContextMiddleware(req: Request, _res: Response, next: Ne
     ?? (req as unknown as { user?: { userId?: number; id?: number } }).user?.id
     ?? null;
   const platformRole: string | null = derivePlatformRole(req);
-  const tenantRole: string | null = (req.headers['x-tenant-role'] as string) || null;
-  const serviceIdentity: string | null = (req.headers['x-service-identity'] as string) || null;
-
   const ctx: RequestContext = {
     tenantId,
     userId,
     platformRole,
-    tenantRole,
-    serviceIdentity,
+    // D-25: never derived from request headers.
+    tenantRole: null,
+    serviceIdentity: null,
     requestId: (req.headers['x-request-id'] as string) || undefined,
   };
 
```

Behavioural effect, stated plainly:
- Before: a request header `x-tenant-role` or `x-service-identity` was copied into `tenantRole` / `serviceIdentity`, and from there into the `app.tenant_role` / `app.service_identity` Postgres settings.
- After: both fields are `null` for every request context built by `authenticate` (`continueWithRequestContext`) and `databaseContextMiddleware`. Server code sets them only through `getServiceContext()` / `runWithTenantContext()`.
- Unchanged: `tenantId`, `userId`, `platformRole` (still derived from the verified token and the database user row, see section 3).

## 3. Every internal reader and writer of `tenantRole` / `serviceIdentity`

Counts at HEAD `d7cb0364` (`backend/src`): 283 occurrences of `tenantRole:` and 283 of `serviceIdentity:` in context objects, spread over 207 files. Most are server constants (`serviceIdentity: 'some.service'`, `tenantRole: null`). The table lists every place where the value is **read or propagated** from an existing context, or where the value is **non-constant**. Each row was checked by reading the source line.

| # | Location | Direction | Value source | Header-derived? | Assessment |
|---|---|---|---|---|---|
| 1 | `src/config/database.ts:147-148`, `:184-185` | Read → SQL | `ctx.tenantRole` / `ctx.serviceIdentity` into `set_config` GUCs | No (inputs come from context objects only) | The only place the values reach the database. |
| 2 | `src/config/database.ts:353-362` `getServiceContext` | Read ALS | Returns the **ambient** context if one exists; otherwise builds from `overrides` / literal name | No | See gap G4 (ambient precedence). |
| 3 | `src/middleware/auth.middleware.ts:26-29` `continueWithRequestContext` | Write | `null` | No | D-25 change. |
| 4 | `src/middleware/databaseContext.middleware.ts:44-45` | Write | `null` | No | D-25 change. |
| 5 | `src/middleware/windels.auth.middleware.ts:107-108` `continueWithWindelsRequestContext` | Propagate | `tenantRole` copied from ALS (`current?.tenantRole`); `serviceIdentity: 'windels.gateway'` literal | No | Inherits the ALS value, which is `null` after D-25 for request contexts. |
| 6 | `src/services/revenueGuardian.service.ts:16` `revenueReadContext` | Propagate | `reqCtx?.tenantRole` from ALS | No | Same as 5. |
| 7 | `src/services/vendorPayout.service.ts:122` | Propagate | `ambient?.tenantRole` from ALS | No | Same as 5. |
| 8 | `src/services/visualBuilder.service.ts:82-83` `builderActorContext` | **Write, non-constant** | `tenantRole: actor.role` and `platformRole: … actor.role` | No header, but see G5 | `actor.role` = `req.user.roleName`, which `authenticate` sets from `user.role.name` in the database, falling back to the JWT `roleName` when the role relation is null (see G6). |
| 9 | `src/middleware/windels.auth.middleware.ts:42-47` | **Different property** | `req.serviceIdentity = verifyServiceToken(token)` | No (signed WINDELS service token) | **Name collision.** This is the Express request property, not the DB context field. Reviewer must confirm it never reaches the GUC builder. Checked: it does not. |
| 10 | `src/controllers/windels.controller.ts:75-76` | Read | `req.serviceIdentity?.serviceName` (item 9) | No | Same name collision. |
| 11 | `src/services/*` and `src/middleware/*` (about 200 files) | Write, constant | Literal names such as `'realtime.outbox'`, `'admin.platform'`, `'visualBuilder.service'` | No | Server constants. |
| 12 | Non-null `tenantRole` constants: `checkoutEntitlement.service.ts:79` (`CUSTOMER`), `developerPlatform.service.ts:51` (`SUPER_ADMIN`), `promotion.service.ts:52` (`VENDOR`), `promotion.service.ts:82` (`ADMIN`), `sms/smsAdmin.service.ts:28` (`ADMIN`) | Write, constant | Literal in server code | No | Inert today: no policy reads `app.tenant_role` (section 4). Reviewer should confirm each is intended. |

No `serviceIdentity` or `tenantRole` value is taken from `req.body`, `req.query`, `req.params`, or any header in `backend/src`. Confirmed by the header search (section 4) and by searching for `req.body` / `req.query` used as context fields.

## 4. Evidence that no trusted internal flow depends on the removed headers

Method: repository-wide search at HEAD, excluding `node_modules`, `dist`, `.cache`, `.git`.

| Search | Result |
|---|---|
| `x-tenant-role` / `x-service-identity` (case-insensitive), whole repository | `backend/src`: 2 hits, both in D-25 comments. `backend/tests`: 3 files send the headers as **negative cases** (`authzHeaderContainmentD25`, `apiKeyExposureD25`, `assistantReleaseSecurityDb`). `docs/`: incident records and this package. **No hits in `frontend/`, `sdk/`, `infra/`, `.github/`, `backend/scripts/`.** |
| SQL / policies reading `app.tenant_role` (`backend/prisma`, `backend/src`, `backend/scripts`, `backend/tests`, `infra`) | **None** in migrations or policies. Only `database.ts` (writes), `scripts/bench/where.mjs` (diagnostic listing), and tests. |
| SQL reading `app.service_identity` | One migration: `prisma/migrations/20261022080000_realtime_event_outbox` (`realtime_events` policy trusts `'realtime.outbox'`). This is the **known residual** (G2). |
| Who actually sets `realtime.outbox` | `src/socket/realtimeOutbox.ts` dispatcher (`setInterval`, 1 s, no request store) → `claimPendingEvents` / `markEventPublished` / `releaseEventForRetry` → `getServiceContext('realtime.outbox')`. Outside any request, so the literal applies. `src/services/professionalService.service.ts:82-84` sets `serviceIdentity: 'realtime.outbox'` explicitly after spreading the context. |
| Request-scoped event writes | `appendRealtimeEvent(tx, …)` (about 25 services) writes with the caller's own transaction. It does not depend on `app.service_identity`. |
| Callers of `deliveryServiceContext` and `healthcareServiceContext` | None outside their defining files. No request input reaches them. |

Conclusion from the evidence: no trusted internal flow reads the removed headers. The only identity-dependent internal flow, the realtime dispatcher, sets its identity in server code. Whether the reviewer agrees is the reviewer's call.

## 5. Security tests and results

All rows are from runs on this branch. "No DB" = run without `WMPC_RUN_DB_TESTS`. The branch backend code is unchanged since `f6d6c4d3` except for the test file in `d7cb0364`.

| Test file | Scope | Result | Run |
|---|---|---|---|
| `tests/authzHeaderContainmentD25.test.ts` | Forged headers vs. unauthenticated, authenticated and (new) public route | **4/4 pass** (was 3/3 before `d7cb0364`) | No DB, exit 0 (`/tmp/d25_new_real.log`) |
| `tests/apiKeyExposureD25.test.ts` | API-key routes require auth (AUTHZ-17); no key hash in responses | 10/10 | No DB, exit 0 |
| `tests/securityHardening.test.ts` | Security posture | 20/20 | No DB, exit 0 |
| `tests/gucBatch.test.ts` | GUC builder | 8/8 | No DB, exit 0 |
| `tests/forceRlsCutoverScript.test.ts` | FORCE RLS cutover script | 7/7 | No DB, exit 0 |
| `tests/tenantRlsMigrationIntegrity.test.ts` | Migration integrity | 5/5 | No DB, exit 0 |
| `tests/tenantRlsBackfillAuditCoverage.test.ts` | Backfill audit | 3/3 | No DB, exit 0 |
| `tests/authzBoundarySession8.test.ts` | DB authorization boundary | 3 run, **7 `it.skip` PENDING** (D-21, see G3) | DB run: 10 tests, 7 skipped |
| `tests/tenantGucExecution.test.ts` | GUC execution | 3/3 | DB run (`/tmp/be_branch_db_final.log`) |
| `tests/assistantReleaseSecurityDb.test.ts` | Includes negative cases sending `x-tenant-role` | 12/12 | DB run |
| `tests/windelsTenantContextRlsDb.test.ts` | WINDELS tenant context under RLS | 1/1 | DB run |

Combined no-DB run of the nine security files above (before the new test was added): `/tmp/d25_security_nodb.log`, exit 0, 56 passed, 13 skipped (DB-gated).

**Mutation check (did the tests detect the regression?):** header reads restored in both `auth.middleware.ts` and `databaseContext.middleware.ts`, then reverted and hashes verified (`8fe635b2aa7d7d7a`, `483823958208037d`).
- Before `d7cb0364`: 1 of 3 failed (only the authenticated test). **The 401 test could not fail**, because the request is rejected before any context is observed.
- After `d7cb0364`: 2 of 4 failed (the new public-route test and the authenticated test).

Full DB-enabled run on `f6d6c4d3` (`/tmp/be_branch_db_final.log`): 5992 passed, 21 skipped, 3 failed. The 3 failures are the D-28 gate (2) and `securityAndDisasterRecoverySession5` (1), none in the security files above.

## 6. Change made during this review

`backend/tests/authzHeaderContainmentD25.test.ts` (commit `d7cb0364`): added one route and one test, `unauthenticated public route: forged headers never reach the DB context (AUTHZ-16 vector)`. No existing assertion was changed. Reason: the original unauthenticated test could not detect a regression (section 5). This is a test-only change. It does not change behaviour or the pinned file.

## 7. Gaps the reviewer should weigh

| ID | Gap | Why it matters | Status |
|---|---|---|---|
| G1 | Pin #2 reviews `8fe635b2…`, but `origin/main` is `9fa8afde…` (F-02 added) | Merging changes the reviewed bytes. An approval now would be stale on merge. | Open. Owner decision on merge order (section 8). |
| G2 | `realtime_events` policy still trusts `app.service_identity = 'realtime.outbox'` | AUTHZ-16 is closed on the HTTP path only. A DB-level forged setting still widens reads. Closure needs D-26 and a separately approved migration. | Open. Known residual; not closed by pin #2. |
| G3 | 7 DB-level Session 8 acceptance tests are `it.skip` PENDING (for example "runtime role cannot obtain super-admin visibility by setting `app.platform_role`" and "cannot read another tenant by setting `app.tenant_id`") | There is no DB-level test that the runtime role resists GUC forgery. The HTTP-level tests above do not cover it. | Open until D-21 is approved. |
| G4 | `getServiceContext()` returns the **ambient** request context when one exists (`database.ts:353-360`). A call such as `getServiceContext('x')` made inside a request therefore gets `serviceIdentity: null`, not `'x'`. | No current flow depends on it: the realtime dispatcher runs outside requests, and `professionalService` sets its identity explicitly. A future caller could assume the literal applies. | Open. Reviewer to confirm acceptable. |
| G5 | `visualBuilder` sets `platformRole: 'SUPER_ADMIN'` in the DB context when `resolvedTenant === null` (`visualBuilder.service.ts:80-84`), so a vendor with no tenant gets super-admin RLS for those writes. | Pre-existing and documented in the code as needed for RLS `WITH CHECK`. Store-level checks (`assertCan`) still apply. Outside D-25, but it is a database-trust decision. | Open. Not changed. |
| G6 | `authenticate` uses `user.role?.name ?? payload.roleName` (`auth.middleware.ts:74`). If the user's role relation is null, the signed JWT claim is used. | The token is signed by the server, so the claim is not forgeable by the client. A stale claim after a role change is possible until the token expires. Reviewer to confirm. | Open. Not changed. |
| G7 | Independence: the D-25 fix commit is co-authored by the Arena agent. | Not an independent review. | Owner must assign a reviewer. |
| G8 | Pinned digest `51feed0e…` vs `origin/main` also pinned `51feed0e…` while main's file is `9fa8afde…` | Main's gate is already out of sync. | Owner awareness. Not caused by this branch. |

## 8. Decisions the owner must make before pin #2 can be cleared

1. **Merge order (G1).** Choose one:
   - (a) Merge `origin/main` into the branch first, then have the reviewer review the merged bytes and regenerate the pin only after that review.
   - (b) Keep the branch as is and treat F-02 as a separate reviewed change. The reviewer approves `8fe635b2…` only, and the F-02 hunk is reviewed separately before merge.
   - The implementing agent recommends (a) because it prevents an approval from going stale on merge. It has not been done, because it changes the reviewed scope.
2. **Reviewer.** Name a reviewer who meets the independence rule in section 9.
3. **G2 / G3 scope.** Confirm that pin #2 is approved as application-level containment only (as stated in the review file), and that D-26 / D-21 remain open.

## 9. Independent reviewer record (to be completed by the reviewer only)

| Field | Entry |
|---|---|
| Reviewer name and role | _(not provided)_ |
| Independence statement (not the implementer; not an author of `b9a3491f` or the F-02 change; not an Arena agent) | _(not provided)_ |
| Reviewed bytes (SHA-256 of `backend/src/middleware/auth.middleware.ts`) | _(not provided)_ |
| Date of review | _(not provided)_ |
| Result (APPROVE / APPROVE WITH CONDITIONS / REJECT) | _(not provided)_ |
| Findings (ID, severity, description, required action) | _(not provided)_ |
| Signature | _(not provided)_ |

Until this table is completed by the reviewer, pin #2 stays **BLOCKED**.

## 10. Reproduce

```bash
cd backend
npx vitest run tests/authzHeaderContainmentD25.test.ts tests/apiKeyExposureD25.test.ts tests/securityHardening.test.ts tests/gucBatch.test.ts
git show b9a3491f -- src/middleware/auth.middleware.ts src/middleware/databaseContext.middleware.ts
sha256sum src/middleware/auth.middleware.ts
```
