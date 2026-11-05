# Session 9 — D-25 record: header containment and API-key exposure (AUTHZ-16, AUTHZ-17, AUTHZ-18)

**Status: DRAFT. Application-level containment implemented on branch `arena/bc854844-wmpc`. Not pushed, not merged, not deployed.**
**Release status: NOT_PRODUCTION_CERTIFIED (unchanged). Blocker register wording and approval status: unchanged.**
**Database trust boundary for AUTHZ-16: NOT FIXED. The realtime_events policy is unchanged and still needs a separately approved migration.**

Companion documents: `03-static-audit-results-2026-11-05.md` (findings), `02-authorization-design-options-2026-11-05.md` (D-21 design, which remains pending).
Evidence: `docs/ops/evidence/session9/d25/`.

---

## 1. Decision and boundaries

The owner recommended approving D-25 as a narrow containment change, separate from the D-21 redesign. The scope and boundaries below were accepted in the same turn.

**Authorised:**
1. Stop trusting `x-service-identity` and `x-tenant-role` request headers as database authority.
2. Require authentication on every API-key list and retrieval route.
3. Use explicit field selection so `key_hash` and other sensitive fields are not returned.
4. Add regression tests showing that unauthenticated requests cannot reach these endpoints or forge service privileges.
5. Audit other consumers of the two database settings before declaring header containment complete.

**Not authorised (and not done):** database migrations or policy changes; login-role creation; credential rotation; any change to 5432, 5433 or production; deployment, merge or push; changes to blocker wording or approval status; any change to a reviewed-source pin (see section 6).

## 2. Changes (committed, not pushed)

| Commit | Scope | Files |
|---|---|---|
| `b9a3491f` | AUTHZ-16, AUTHZ-18: request headers no longer set `app.service_identity` or `app.tenant_role` | `backend/src/middleware/databaseContext.middleware.ts`, `backend/src/middleware/auth.middleware.ts`, `backend/tests/authzHeaderContainmentD25.test.ts` |
| `4340388e` | AUTHZ-17: `authenticate` moved before every API-key route; allow-list projection on API-key responses | `backend/src/routes/apiKey.routes.ts`, `backend/src/controllers/apiKey.controller.ts`, `backend/tests/apiKeyExposureD25.test.ts` |
| (this commit) | Record, index, evidence, regenerated portal | `docs/ops/session-9/04-…`, `docs/ops/session-9-index-2026-11-05.md`, `docs/ops/evidence/session9/d25/`, `docs/portal/` |

Behaviour after the change:
- Request contexts always have `serviceIdentity = null` and `tenantRole = null`. Server code can still set them through `getServiceContext` / `runWithTenantContext`.
- `GET /api-keys`, `GET /api-keys/:id` and `GET /api-keys/prefix/:keyPrefix` return 401 without a valid Bearer token. The service is not called.
- Successful API-key responses (create, list, get, prefix, update, delete) contain only these columns: `id`, `tenant_id`, `user_id`, `name`, `key_prefix`, `scopes`, `is_active`, `environment`, `rate_limit_per_min`, `quota_per_day`, `rotated_at`, `last_used_at`, `created_at`, `updated_at`. Any other column is dropped.
- The service layer is unchanged, so the existing DB-gated service tests that read `key_hash` keep their expectations.

## 3. Consumer audit (D-25 item 5)

| Consumer of the two settings | Result |
|---|---|
| `realtime_events` policy `tenant_isolation` (migration `20261022080000_realtime_event_outbox`) | **Still trusts `app.service_identity = 'realtime.outbox'`.** Only policy in the repo that reads this setting. Open: needs a separately approved migration, and the payload review (D-26) first. |
| Any policy, migration, script or probe reading `app.tenant_role` | None found (`prisma/migrations`: 0 files; repo-wide search excluding caches and evidence). Removing the header copy is therefore inert for policies. |
| `buildGucBindings` / `buildGucBatch` (`config/database.ts`) | Writers only. Unchanged. Request contexts now bind `''` for both settings. |
| Header readers in `databaseContext.middleware.ts` and `auth.middleware.ts` | Removed. These were the only header readers of the two settings. |
| Realtime outbox dispatcher (`socket/realtimeOutbox.ts`, `claimPendingEvents`, `markEventPublished`) | Runs in the background, outside request contexts, through `getServiceContext('realtime.outbox')`. Unaffected. |
| `appendRealtimeEvent` (called inside business transactions) | Writes under the request transaction's tenant setting, not the service identity. Unaffected. |
| `vendorPayout.runInTenantScope`, `revenueGuardian.revenueReadContext`, `windels` request context | Copy the ambient `tenantRole` / `serviceIdentity` into new contexts. Inside requests these are now `null`. `vendorPayout` falls back to its own label. No authorization decision reads these fields. |
| Frontend and repo configuration (`frontend/`, deployment files, nginx) | No code sends either header. Repo search found no sender. |
| Reverse proxy or ingress outside the repository | **Not verifiable from here.** If infrastructure adds these headers, they are now ignored by the application. The database policy is still open (see above). |
| DB-gated `assistantReleaseSecurityDb.test.ts` | Sends `x-tenant-role` as negative cases. Expectations unchanged. Not run (DB gate off). |
| `tenant.middleware.ts`: `X-Tenant-ID` → `app.tenant_id` | Same trust class (client header sets a database setting), but a different setting and a documented design choice for storefront clients. **Not in D-25 scope. Not changed. Flagged for decision (section 7).** |

## 4. Tests and evidence

Regression suites run without a database (Prisma, identity lookup and the API-key service are replaced; the real Express routes, middleware, AsyncLocalStorage and GUC builders run).

| Suite | On previous sources (red) | After change (green) | Evidence |
|---|---|---|---|
| `authzHeaderContainmentD25.test.ts` (3 tests) | 1 failed, 2 passed | 3 passed | `header-containment-red-on-head-middleware.log`, `header-containment-green-committed.log` |
| `apiKeyExposureD25.test.ts` (10 tests) | 9 failed, 1 passed | 10 passed | `apikey-exposure-red-on-head-routes.log`, `apikey-exposure-green-committed.log` |
| `routeReachability.test.ts` | — | 6 passed (after the projection helper was made module-private) | `focused-three-files-committed.log` (3 files, 19 passed) |

Historical: a combined version of the two suites (12 tests before the split) gave 9 failed / 3 passed on the old sources and 12 passed after the change (`combined-pre-split-*.log`).

**Correction to the commit message of `b9a3491f`:** that message says "9 of 12 failing". That number belongs to the combined file before it was split. The header-only file is 1 of 3 failing on the old middleware. The commit was not amended, per the repository rule against rewriting history.

Other checks:
- ESLint on all changed and new files: no problems.
- Full backend suite (committed state, `npx vitest run`): **4677 passed, 817 skipped, 3 failed** (`full-backend-suite-committed-state.log`). The 3 failures are listed in section 6. None is in the new suites.
- The skip count (817) is not comparable with the Session 5 record (14 skipped). Most skips are DB-gated suites (`WMPC_RUN_DB_TESTS` unset). The difference was not investigated.
- Type check: a whole-project `tsc` ran out of memory in this sandbox (exit 134). A partial check of the changed files shows only 13 "Request augmentation not found" errors. These come from declaration files outside the partial program and appear on the same lines at HEAD. This is **not** a clean whole-project type check.
- Source checksums of the four changed production files: `source-sha256-committed.txt`.
- No database was contacted. No DB-gated test was run.

## 5. Still open after D-25 (not closed by this change)

| ID | Item | Status and owner decision needed |
|---|---|---|
| AUTHZ-16 (DB) | A runtime SQL session can still set `app.service_identity = 'realtime.outbox'` and read `realtime_events` rows. The HTTP path is closed; the policy is not. | Open. Needs D-26 (payload review by category) and a separately approved migration. |
| AUTHZ-17 (cross-tenant metadata) | Any **authenticated** user (any tenant, any role) can still list API-key metadata across tenants (up to 50 rows) and fetch any key by id or prefix. `listApiKeys`, `getApiKey` and `getApiKeyByPrefix` use the SUPER_ADMIN platform context. Metadata only; no `key_hash`. | Open. **Decision needed (proposed D-27):** restrict these routes to SUPER_ADMIN, or scope to the caller's own keys. No internal caller uses `/api-keys`, so narrowing it would not break a known client. |
| AUTHZ-17 (write routes) | `POST /api-keys` accepts any `userId` in the body. `PATCH` and `DELETE` by id have no ownership check (tenant-scoped only). Authenticated callers only. | Open. Outside D-25 wording. Should be covered by D-27. |
| `X-Tenant-ID` header | Sets `app.tenant_id` on unauthenticated routes. Design choice for storefront clients; not a super-admin path. | Not changed. Decision needed on whether it stays. |
| AUTHZ-19 | 320 pre-auth route registrations still need handler-level review. | Not started. |
| Developer portal `/developer/api-keys` | Authenticated and scoped to the calling user (`developerPlatform.routes.ts`). Not reviewed in depth. | Not in scope. |

## 6. Reviewed-source pins (gate, not changed)

`backend/docs/api-reference-review.json` pins the bytes of 74 reviewed source files. Before this branch's changes, 6 pins were already mismatched at HEAD (`database.ts`, `developerApiAuth.middleware.ts`, `auth.service.ts`, `event.service.ts`, `order.service.ts`, `product.service.ts`). This matches the Session 5 fingerprint record. Changing `auth.middleware.ts` adds a seventh mismatch.

Consequences:
- `tests/publicApiReference.test.ts` fails in 2 tests (pins test and generated-drift test). It failed on HEAD for the 6 existing mismatches; the seventh is from this change.
- The pin was **not** updated and the generator was **not** run with `--accept-source-changes`. Per the repository rule, the pin change needs owner review of the `auth.middleware.ts` diff first.

## 7. Full-suite failures on the committed state (3, none caused by D-25 suites)

| Test | Cause | Status |
|---|---|---|
| `featureFreezeGovernance.test.ts` — backlog status enum | `docs/ops/production-stabilization-backlog.md` and the test are unchanged since base `25c9d5da`. The backlog item "Multi-Tenant RLS, Runtime Least-Privilege Role & Financial Security Verification" uses a non-canonical status. | Pre-existing. Not changed (no status normalisation without approval). |
| `publicApiReference.test.ts` — pins (2 tests) | Section 6. | Pre-existing (6 pins) plus one new mismatch from this change. Awaiting owner review. |

## 8. Status by category

- **Completed:** containment of both headers (AUTHZ-16 HTTP path, AUTHZ-18 copying); authentication on all API-key routes; allow-list on API-key responses (AUTHZ-17 exposure of `key_hash`); consumer audit; regression suites (3 + 10); focused test run; full-suite run; evidence; this record.
- **Failed:** nothing new. 3 full-suite failures are pre-existing or gated (section 7).
- **Blocked:** AUTHZ-16 database closure (needs D-26 and an approved migration); whole-project type check (sandbox memory); DB-gated tests (no authorised disposable DB for this change).
- **Awaiting approval:** D-26 (payload review); D-27 (API-key cross-tenant visibility and write routes); `auth.middleware.ts` pin review; decision on `X-Tenant-ID`; D-21a–d; D-22 inventory; D-23 census; the realtime policy migration.
- **Not tested:** the realtime policy under forged header over HTTP against a database (needs a harness and an authorised disposable DB); full-application HTTP reproduction (suites mount the real router pieces, not the whole app); reverse-proxy header handling; the 320 pre-auth handlers (AUTHZ-19); whole-project `tsc`; DB-gated suites; `prisma migrate deploy` (not run; no migration written).

## 9. Notes on the evidence

- No `key_hash` value or realtime payload was printed. The test fixtures use a synthetic marker string (`SECRET-HASH-VALUE-d25`) to check that it is absent from responses. The marker is not a credential.
- The HTTP probes in Session 8 (`docs/ops/evidence/session8/http/`) were run against the disposable clone before this change. They were not re-run, because that would touch 5433.

## 10. Addendum (2026-11-05): read-only audit of `backend/scripts/bench/where.mjs` (D-25 item 5, step 4)

Added after the D-25 commits, as the last open audit item from section 5. Earlier sections are unchanged.

- **Location:** `backend/scripts/bench/where.mjs`, line 35. The line sets the GUCs `app.tenant_id`, `app.user_id`, `app.platform_role`, `app.tenant_role` and `app.service_identity` to the empty string (`set_config(k, '', true)`) inside a transaction that first runs `SET LOCAL ROLE "wmpc_runtime"`. It then runs one `product.findFirst` by id. So the script **writes blank values**; it does not read them and does not grant any authority.
- **Trust decision:** none. A blank value cannot match a policy that tests for a tenant, a service identity or a platform role. The script does not set any privileged value.
- **Reachability:** no reference to `bench/where` in `backend/package.json`, `.github/`, or any other tracked file (searched). It is a manual benchmark.
- **Injection:** the statements use constant strings and parameter binding (`$1`, `$2`, `$3`). No interpolation.
- **Writes:** none intended. Queries are `findMany`, `count` and `findFirst`, all inside a transaction that runs `SET LOCAL ROLE`.
- **Residual (hygiene, not a finding):** the script connects to whatever database `prismaClientOptions()` points to. Do not run it against a shared or production database. It needs no change for D-25.
- **Result:** audited; no security impact found; no change made; not executed in this session.
