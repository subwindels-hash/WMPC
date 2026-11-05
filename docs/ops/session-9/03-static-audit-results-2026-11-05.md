# Session 9 — Static audit results (raw SQL, platform context, public routes, header trust)

**Status: DRAFT. Read-only static analysis plus three HTTP probes against the disposable clone. No code or database was changed by this document.**
**Release status: NOT_PRODUCTION_CERTIFIED (unchanged).**

Companion documents: `01-threat-model-and-trust-boundaries-2026-11-05.md`, `02-authorization-design-options-2026-11-05.md`.
Evidence: `docs/ops/evidence/session8/static/`, `docs/ops/evidence/session8/http/`.

---

## 1. Summary

| Area | Result | Confidence |
|---|---|---|
| Raw SQL call sites | **41** call sites (the Session 8 figure of 46 counted type declarations and comments too). 37 constant SQL, 4 builder-generated, **0 interpolated**. No injection path identified statically | Static, complete over `backend/src` (non-test). Not dynamically tested |
| Platform-context assignments | 212 literal `SUPER_ADMIN` sites, 64 null-tenant escalation files, 151 helpers. Public route `GET /storefront/homepage` and `GET /api-keys` (and two siblings) use explicit platform contexts | Static counts verified; per-route exposure partly verified |
| Pre-auth route registrations | **320** registrations precede the first router-level guard in their file | Static, order-based. Needs per-handler review; the import-graph method is **not usable** (section 4.3) |
| Header trust | **Confirmed**: request header `x-service-identity` reaches `app.service_identity`, which a policy trusts (realtime). Reproduced over HTTP via the real middleware chain | Reproduced (disposable clone) |
| API keys | **Confirmed**: unauthenticated `GET /api-keys` returns `key_hash` and metadata | Reproduced at router level (full application not started) |

## 2. Raw SQL (`$queryRawUnsafe` / `$executeRawUnsafe`)

Method: TypeScript compiler API walk over every non-test file under `backend/src` (`raw_sql_classifier.cjs`; output `raw_sql_classification.json`). Each call's first argument is classified.

| Class | Count | Meaning | Injection risk (static) |
|---|---|---|---|
| CONST | 37 | String literal or template without `${}` | None: SQL text is fixed; values travel as bind parameters |
| BUILDER | 4 | SQL produced by a function | See below |
| INTERP | 0 | Template literal with `${}` | Banned by `validate-security.mjs` rule 2; none present |
| CONCAT | 0 | `+` concatenation | None present |

The four BUILDER sites:

| Site | Builder | Assessment |
|---|---|---|
| `config/database.ts` (GUC batch) | `buildGucBatch(ctx)` returns `SELECT set_config($1,$2,true), …` with only placeholders; all values in `params` | Safe. Values clamped to 128 characters |
| `services/dataSubjectRights.service.ts` (export) | `buildSelectOwnedRowsSql(table, column)` | Table and column pass through `ident()`, which requires `^[a-z_][a-z0-9_]*$` and throws otherwise. Value bound as `$1` |
| `services/dataSubjectRights.service.ts` (erase) | `buildDeleteOwnedRowsSql(table, column)` | Same as above |
| `services/dataSubjectRights.service.ts` (anonymise) | `buildScrubColumnsSql(table, column, columns)` | Same; column list is a constant (`DENORMALISED_PERSONAL_COLUMNS`) |

**Conclusion:** no injection path identified in the 41 call sites. This is a static conclusion. Dynamic testing (a deliberately injected payload against each builder with a disposable database) is still listed as not tested.

**Gap in the existing validator:** `validate-security.mjs` rule 2 detects `${}` only inside inline template literals. It does not inspect builder-generated SQL. The four current builders are safe, but a future builder could bypass the rule. Recommendation: extend the validator to require that every non-constant argument is a named builder defined in a file on an allowlist (owner decision, not implemented).

## 3. Platform-context assignments (AUTHZ-06)

| Pattern | Count | Notes |
|---|---|---|
| Literal `platformRole: 'SUPER_ADMIN'` | 212 in 187 files | Includes jobs and workers |
| `tenantId === null ? 'SUPER_ADMIN' : null` | 66 occurrences in 64 files | The null-tenant escalation (B7) |
| `*PlatformContext()` helper definitions | 151 | Each returns an explicit context |
| Explicit platform helpers used by unauthenticated routes | 2 verified (see section 4.4) | `homepagePlatformContext()` and `apiKeyPlatformContext()` return explicit `SUPER_ADMIN` and are not affected by request scope |

**Important correction (checked):** `getServiceContext(...)` returns the **request-scope context** if one exists, so `getServiceContext(..., { platformRole: 'SUPER_ADMIN' })` inside a request is **ignored** for `platformRole` and uses the ambient request context instead (`database.ts`, comment "the ambient request context ALWAYS wins"). The two helpers above do not call `getServiceContext`; they build contexts directly and pass them to `withTenantContext`, which requires an explicit context. So their `SUPER_ADMIN` applies. Any future helper that calls `getServiceContext` with a platform override would not behave as written. This is a second reason to remove the override pattern.

## 4. Public and pre-auth routes

### 4.1 Mount and global middleware

`src/index.ts` applies, before `/api/v1`: `tenantMiddleware`, `databaseContextMiddleware`, rate limiters, metrics. None authenticates. `routes/index.ts` mounts routers with `router.use('/path', child)`. Router-level `router.use(authenticate)` protects only routes registered **after** it in the same file. Routes registered before it are public.

### 4.2 Inventory result

`scripts/audit/route-inventory.mjs` (run to `/tmp`; not written to the tracked tree) reports 2,374 endpoints: 2,026 `required`, 40 `optional`, 308 `None`. Cross-checking the 308 against the file contents:

- 3 files contain no authentication reference at all (`deliveryWebhook`, `giftCardMerchantPayments`, `tripgic`). Expected for webhooks and merchant callbacks; each needs signature verification review.
- 54 files have router-level `use(authenticate)` but the inventory marks endpoints `None`. Those endpoints are registered **before** the guard. This is the order issue, and it is the reason the inventory understates pre-auth routes for some files.

### 4.3 Pre-auth registration scan

`pre_auth_routes.py` lists every route registration whose line precedes the first router-level guard in its file (or where no guard exists). Output: `pre_auth_candidates.json`.

- 320 candidate registrations in 92 files; 134 in files with no guard at all; 186 before a later guard.
- Many are intentionally public (catalogue, storefront, search, login, register). Each needs a handler-level decision.

**Import-graph reachability is not usable for exposure.** `pre_auth_reachability.py` shows all 92 files reach all three platform markers, because every route file imports the shared auth middleware, and that module references `SUPER_ADMIN`. The result is recorded for transparency and must not be cited as an exposure finding.

**Required method (Session 9 step, not yet done):** for each candidate, read the handler and its service call; record whether it (a) returns non-public rows, (b) uses a platform context, (c) writes. This needs a list of ~320 decisions, reviewed by the owner.

### 4.4 Verified pre-auth exposures

**(a) API keys — AUTHZ-17 (High).** `apiKey.routes.ts` registers `GET /`, `GET /:id` and `GET /prefix/:keyPrefix` before `router.use(authenticate)`. The controller has no authentication check. The service uses `apiKeyPlatformContext()` (explicit `SUPER_ADMIN`) and `prisma.apiKey.findMany` / `findUnique` / `findFirst` with **no `select`**, so the full row is returned. Mounted at `/api/v1/api-keys`.

Reproduction (`apikey_public_probe.json`, router mounted without the full application): `GET /api-keys` → 200, fields include `key_hash`, `key_prefix`, `scopes`, `user_id`, `tenant_id`, `environment`, `rate_limit_per_min`, `quota_per_day`, `last_used_at`. `GET /api-keys/:id` → 200. `GET /api-keys/prefix/…` → 200.

Impact: unauthenticated disclosure of credential metadata for all users and tenants (list returns up to 50 rows, not tenant-scoped). `key_hash` is a hash, not the key; with high-entropy keys offline recovery is not expected, but disclosure of hashes and prefixes is still not acceptable. Owner review of key format needed (not done).

Recommended containment (S0, needs approval D-25): require `authenticate`, scope list to the caller's own keys, and select only non-sensitive columns (never `key_hash`).

**(b) Storefront homepage — AUTHZ-08 (High, blast radius).** Unchanged from Session 8. `GET /storefront/homepage` is public and runs with an explicit `SUPER_ADMIN` context (`homepagePlatformContext()`). The current query is a platform-global read. The exposure is the context, not a known data leak.

**(c) Realtime events through a forged header — AUTHZ-16 (Critical, provisional).** See section 5.

## 5. Header trust (AUTHZ-16, AUTHZ-18)

### 5.1 Mechanism (static)

`src/middleware/databaseContext.middleware.ts`:

```
const tenantRole = req.headers['x-tenant-role'] || null;
const serviceIdentity = req.headers['x-service-identity'] || null;
… ctx = { …, tenantRole, serviceIdentity, … }
tenantContextStorage.run(ctx, () => next());
```

`src/config/database.ts` `buildGucBatch(ctx)` writes these into `app.tenant_role` and `app.service_identity` for every transaction started under that request context (`getServiceContext` returns the ambient context when present).

Policy consumer (migration `20261022080000_realtime_event_outbox`), table `realtime_events` (FORCE RLS):

```
FOR ALL TO wmpc_runtime USING ( … OR NULLIF(current_setting('app.service_identity', true), '') = 'realtime.outbox' ) WITH CHECK ( … same … )
```

A second policy, `realtime_public_read`, allows SELECT of rows with `is_public = TRUE`.

Application consumers: `grep` found no application check that tests `serviceIdentity` or `tenantRole` values for authority. The only authority-bearing consumer is the realtime policy above.

### 5.2 Reproduction (`service_identity_header_probe.json`)

Real `tenantMiddleware` and `databaseContextMiddleware`; one probe route calling `withTenantContext(getServiceContext(...))` and reading `current_setting('app.service_identity')` and `count(*) FROM realtime_events` (counts only; no payload read or stored):

| Request | `app.service_identity` | Visible `realtime_events` rows |
|---|---|---|
| No header | (null) | 52 |
| `x-service-identity: realtime.outbox` | `realtime.outbox` | **1,525** |

Interpretation: a plain HTTP client can read rows that the table's RLS is meant to restrict to the outbox service. The rows include `payload` (jsonb) and `target_user_ids` and `tenant_id`. **Payload content was not inspected** (by design). Write access under the same clause (`FOR ALL`) was not tested over HTTP; the policy permits it.

Caveats: the probe ran the real middleware chain in-process, not the full application; reverse-proxy stripping of unknown headers in any environment is **unknown**.

### 5.3 AUTHZ-18 (Low, latent)

`x-tenant-role` is copied into `app.tenant_role` in the same way. No policy reads `app.tenant_role` (`grep` of migrations returned zero references). No application authority decision was found on it. It is a latent hazard: the next policy written against it would be forgeable. Containment is the same change as AUTHZ-16.

### 5.4 Severity

AUTHZ-16 is rated **Critical (provisional)** because it is an unauthenticated cross-tenant read path, in the same class as AUTHZ-02, reached without any credential, and the payload content is not yet assessed. It moves to High if payload review shows no personal or financial data. The owner should not downgrade it before that review.

## 6. Findings added by this document

| ID | Title | Severity | Status | Evidence | Next action |
|---|---|---|---|---|---|
| AUTHZ-16 | Request header `x-service-identity` is copied into database trust; realtime policy trusts it; anonymous reads of cross-tenant events | Critical (provisional) | OPEN | `service_identity_header_probe.json`; `databaseContext.middleware.ts`; migration `20261022080000` | S0 containment (D-25); payload review (D-26) |
| AUTHZ-17 | Unauthenticated `GET /api-keys` (list, get, prefix) returns `key_hash` and credential metadata | High | OPEN | `apikey_public_probe.json`; `apiKey.routes.ts`; `apiKey.service.ts` | S0 containment (D-25) |
| AUTHZ-18 | Request header `x-tenant-role` copied into database context; no policy reads it yet | Low (latent) | OPEN | `databaseContext.middleware.ts`; migration grep | Same change as AUTHZ-16 |
| AUTHZ-12 (revised) | Raw SQL: 41 call sites (not 46); 0 interpolated; 4 builders reviewed and safe; no dynamic test | Medium (was High pending audit) | Static audit complete; dynamic test NOT EXECUTED | `raw_sql_classification.json` | Extend validator to builders (owner decision); dynamic test on disposable DB |
| AUTHZ-19 | Public-route review incomplete: 320 pre-auth registrations need handler-level decisions | High (until reviewed) | OPEN | `pre_auth_candidates.json` | Handler-level review (Session 9 step) |

## 7. Not tested in this document

- Payload contents of `realtime_events` (intentionally not read).
- Write access through the forged header.
- Full-application HTTP reproduction (server not started; queues and Redis not used).
- Reverse-proxy or load-balancer behaviour for unknown headers in any environment.
- Dynamic injection tests of the four builders.
- Handler-level review of the 320 pre-auth candidates.
- Production or staging state.

## 8. Decisions requested

| ID | Decision | Recommendation |
|---|---|---|
| D-25 | Approve S0 containment as a code change with tests: (a) stop copying `x-service-identity` and `x-tenant-role` from requests into database context; (b) require authentication on `/api-keys` routes and select non-sensitive columns only; (c) remove the realtime clause that trusts the header, or replace it with a non-header identity | Approve. It is isolated, reversible, and tested. It does not touch migrations, because the realtime clause change is a migration and should be a separate approval. Option (c) is recommended after payload review |
| D-26 | Payload review of `realtime_events` (read-only, by the owner or an authorised reviewer on the disposable clone, schema-level categories only) | Required before AUTHZ-16 severity is confirmed |
