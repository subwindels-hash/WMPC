# Session 9 — D-27: API-key authorization design and regression-test plan (2026-11-05)

**Status: DRAFT. Design and test plan only. No access-model change, no code change, no migration, no database contact, no push.**
**Release status: NOT_PRODUCTION_CERTIFIED (unchanged). Blocker register wording and approval status unchanged.**
**Decision status: D-27 is the reviewer's recommendation (SUPER_ADMIN-only, unless a documented requirement establishes user-scoped access). Awaiting owner decision.**

Companion documents: `04-d25-header-containment-and-api-key-exposure-2026-11-05.md` (what D-25 changed and what it did not), `03-static-audit-results-2026-11-05.md`.
Evidence: `docs/ops/evidence/session9/d27/` (reproduction probe and run log).

---

## 1. Why this comes first

D-25 made `/api-keys` require authentication. Authentication is not authorization. A self-registered CUSTOMER account can, with the current code:

1. create a credential that belongs to **another user** (AUTHZ-20, provisional Critical);
2. read API-key metadata across **tenants** (AUTHZ-17 residual);
3. change the **scopes** of, deactivate and delete **another user's** key in the same tenant (AUTHZ-21, High);
4. produce no audit record and no creator attribution for any of these actions (AUTHZ-22, Medium).

Finding 1 is the most serious because the API-key table is also the credential store for the developer API, the gift-card public API and the SMM reseller API. Each of these looks up `key_hash` and then acts as the row's `user_id`, `tenant_id` and `scopes`.

## 2. Current model (facts, with references)

### 2.1 The route surface (`backend/src/routes/apiKey.routes.ts`, mounted at `/api-keys`)

| Route | Controller / service | Actor check | Client-controlled inputs honoured |
|---|---|---|---|
| `GET /` | `listApiKeys` → `apiKey.service.listApiKeys` under `apiKeyPlatformContext()` (SUPER_ADMIN) | none beyond `authenticate` | `userId`, `isActive` (filter); unfiltered = all tenants, max 50 rows |
| `GET /:id` | `getApiKey` → SUPER_ADMIN context | none | `id` |
| `GET /prefix/:keyPrefix` | `getApiKeyByPrefix` → SUPER_ADMIN context | none | `keyPrefix` |
| `POST /` | `createApiKey` → `withTenantContext(getServiceContext(...))` (ambient tenant stamped) | none | **`userId` (any user), `keyHash` (any value), `keyPrefix` (8 chars), `scopes` (any strings), `isActive`** |
| `PATCH /:id` | `updateApiKey` → ambient tenant, RLS tenant-scoped | none | `name`, **`scopes`**, **`isActive`**, `lastUsedAt` (not reachable over JSON: `z.date()`) |
| `DELETE /:id` | `deleteApiKey` → ambient tenant | none | `id` |

- No route uses `requireRoles`. No route checks ownership. No route writes an audit record. The `api_keys` table has no creator column, so a row cannot be attributed to the account that created it.
- The routes have existed since commit `1e5a5a91` (2026-08-11). That date starts the census window (section 8).
- No frontend code and no repository client calls `/api-keys`. The DB-gated `apiKey.test.ts` (14 cases) calls the service functions directly, with no actor.

### 2.2 The `api_keys` table is a shared credential store

| Consumer | How it authenticates | What the key then does | Source |
|---|---|---|---|
| Developer API (`requireDeveloperApi`) | `wmck_` raw key → SHA-256 → `findUnique({ key_hash })` → acts as `user_id`, `tenant_id`, `scopes` | Scope-gated routes: `gift_cards:*`, `developers:read`, `sms:*` | `developerApiAuth.middleware.ts` ~95–240; `developerPlatform.service.ts` `verifyApiKey` (runs under SUPER_ADMIN context) |
| SMM reseller API (`/api/v2/smm`) | Raw key ≥16 chars → SHA-256 → `findFirst({ key_hash, is_active, scopes has 'smm:reseller' })` → `userId` | `add` places an order: `placeOrder` charges the **order owner's wallet** (`debitWalletInTx(order.user_id)`) and refunds on provider rejection | `smmPanel.service.ts` `resolveResellerKey` (~1925), `placeOrder` (~1137–1300); `smmResellerApi.controller.ts` |
| Gift-card public API | Scoped keys → `actor.userId` | Issue (production debits the **issuer's wallet**), redeem, refund | `giftCardPublicApi.service.ts` `issueCard` (~302–406) |

Key facts:
- `POST /api-keys` lets the caller choose the raw key. The server only stores the hash the caller sends. Nothing checks the raw key's format or origin.
- The developer API requires the `wmck_` prefix (`extractRawKey`). The reseller API requires only length ≥16. Both accept a key whose hash matches a row, whatever the row's origin.
- `key.environment` defaults to `SANDBOX`, and the admin route cannot set it. The developer-API middleware takes the environment from the row. How PRODUCTION access is gated for a minted key was not verified in this session.

### 2.3 The server-generated paths already exist (precedent for D-27)

| Path | Key generation | Scope control | Ownership | Audit |
|---|---|---|---|---|
| `developerPlatform.service.createApiKey` / portal `/developer/api-keys` | server (`generateApiKey`), raw key returned once | none on this legacy function | `user_id` = session user | none |
| `giftCardPublicApi.service.createScopedApiKey` (portal `POST /developer/api-keys` via `publicApi.createScopedApiKey`) | server, raw key returned once | `DEVELOPER_SCOPES` allow-list (7 scopes; excludes `smm:reseller`) | `user_id` = session user | `auditApiAction` ✓ |
| `giftCardPublicApi.service.revokeScopedApiKey` | — | — | owner check; non-owner → **404**; admin variant audited | `auditApiAction` ✓ |
| `smmPanel.service.issueResellerKey` (`POST` reseller key, any authenticated user) | server (`wmpc_smm_` + 48 hex), returned once | fixed scope `smm:reseller` | `user_id` = session user | not checked here |

Note: `createScopedApiKey` also creates a `developerAccount` row for a new key holder. That side effect is part of the developer-portal product and would be wrong for admin-created keys.

### 2.4 Database controls (not sufficient on their own)

- `api_keys` has `ENABLE ROW LEVEL SECURITY` with `tenant_isolation` for `wmpc_runtime` (migration `20260811011356_tenant_rls_batch_16`). The policy is tenant-only: there is **no per-user rule**.
- `FORCE ROW LEVEL SECURITY` is **not** set on `api_keys` (deferred in that migration). The owner role bypasses RLS.
- Session 8 established that the runtime role can forge `app.platform_role` (AUTHZ-01), that the application may run as the owner role (AUTHZ-04), and that the application uses SUPER_ADMIN contexts for every API-key read (section 2.1). **Therefore the database does not currently provide an independent authorization control for API-key operations.** The application-layer control is the first line, and it has to be correct.

## 3. Findings (proposed IDs; provisional severity)

### AUTHZ-20 — Credential minting for other users through `POST /api-keys` (provisional **Critical**)

- **Who:** any authenticated account. Self-registration exists (`POST /auth/register`, bot protection only).
- **What:** creates an active key with `user_id` = any user, `key_hash` = SHA-256 of a raw key the attacker chose, `scopes` of the attacker's choice.
- **Result (reproduced at application level, mock-backed store):**
  - the SMM reseller resolver returns the victim's `user_id` for the attacker's raw key;
  - the developer-API verifier returns the victim's `user_id`, `scopes` and `environment: SANDBOX` for the attacker's `wmck_` key.
- **Impact:**
  - Confirmed: the attacker holds an authenticated credential that acts as the victim, for the granted scopes.
  - By code reading, not executed: a minted `smm:reseller` key can place reseller orders that debit the victim's wallet. A minted `gift_cards:write` key in SANDBOX does not debit funds. Production gift-card issuance needs a PRODUCTION key, which the admin route cannot create.
  - Unknown: whether any such key already exists in production. This needs the census in section 8.
- **Evidence:** `docs/ops/evidence/session9/d27/minting-probe.test.ts.txt` and `minting-probe-run.log`. Each probe test asserts the vulnerable behaviour, so a pass means the vulnerability reproduces. **It is not a security pass.** The probe is not part of the suite.
- **Recommended next action:** Phase 0 (section 9) after approval.

### AUTHZ-21 — Read, modify and delete other users' keys (High)

- Any authenticated account can list all keys (up to 50, all tenants) and fetch any key by id or prefix (SUPER_ADMIN context).
- Any account can `PATCH` `scopes` and `isActive` of any key **in the same tenant**, and `DELETE` it. Probe: a victim's `developers:read` key was changed to include `smm:reseller`, then deleted (both `200`).
- Evidence: probe run log (lines for list, get, PATCH, DELETE).

### AUTHZ-17 (residual, now specific)

- Cross-tenant metadata visibility is the SUPER_ADMIN read context used by the admin list, get and prefix routes. Probe: the list returned a key from tenant 3 to a tenant-2 customer.
- D-25 closed the unauthenticated exposure and the `key_hash` exposure. It did not close this.

### AUTHZ-22 — No attribution or audit for API-key administration (Medium)

- The admin create, update and delete paths write no audit record (`auditApiAction` / `recordAdminAudit` not called). The table has no creator column.
- Consequence: after AUTHZ-20 or AUTHZ-21 is exploited, the database cannot show who did it. Detection has to rely on application logs, which are outside this repository.

### AUTHZ-23 — Scopes are unvalidated free text on the admin path (Medium)

- `POST` and `PATCH` accept any scope strings. The server-generated path validates against `DEVELOPER_SCOPES`. The admin path does not.
- Consequence: the admin path can grant `smm:reseller`, which the self-service path deliberately excludes.

### Product question (not a finding; owner to confirm)

- Any authenticated account can already call `issueResellerKey` and receive an `smm:reseller` key for its own wallet. This is existing behaviour and may be intended. It is **not** the same as AUTHZ-20, which is about acting as another user. The owner should confirm the product intent, because it determines how much an `smm:reseller` scope should be trusted.

## 4. Options

### Option A — SUPER_ADMIN-only admin surface (**reviewer's recommendation**)

- `/api-keys` is an operator tool. Every route is gated by `requireRoles('SUPER_ADMIN')` (house pattern, 21 routes already use it). The role comes from the database lookup inside `authenticate` / `requireRoles`, not from the JWT claim alone.
- Create: server-generates the raw key (reuse the `generateApiKey` pattern); **rejects** client-supplied `keyHash`, `keyPrefix` and `userId` on the admin path. Operators create keys for a named user, but the key material never comes from the request. The raw key is returned once.
- Scopes: validated against `DEVELOPER_SCOPES`. `smm:reseller` is not accepted on this path; reseller keys stay on `issueResellerKey`.
- Update: `name` and `isActive` only. `scopes` changes are a new key (or a separately approved operation). `lastUsedAt` is server-maintained.
- Delete: prefer revocation (`is_active=false`) so attribution survives.
- Audit: every create, update, revoke and list call writes an audit record (actor, action, key id, owner user id, scopes; **never** the hash, the raw key or the prefix in full).
- Projection: keep the D-25 allow-list.
- Consequences: AUTHZ-20, AUTHZ-21 and AUTHZ-23 are closed for non-operators. The D-25 tests that use a CUSTOMER role and expect `200` will correctly change to `403` (section 7.4). This is an intended policy change and must be approved and recorded in the same commit.

### Option B — user-scoped access on `/api-keys` (only if a documented requirement exists)

- Every operation uses `user_id = actor` and `tenant_id = actor tenant`.
- List, get, prefix, update, delete: non-owned keys return **404** (no existence oracle), as `revokeScopedApiKey` already does.
- Create: `user_id` forced to the actor; key generated server-side; `scopes` from `DEVELOPER_SCOPES`; `environment` forced to SANDBOX here (production stays on the approved-developer flow); `keyHash`, `keyPrefix`, `userId` rejected with 400.
- Update: own keys only, `name` and `isActive` only.
- Prefix lookup: removed, or restricted to own keys.
- Audit on every mutation.
- **Reviewer's view:** Option B duplicates the developer portal, which already implements most of this (section 2.3), though its own test coverage was not reviewed here. If user access is needed, the portal endpoints should be the supported surface and `/api-keys` should stay operator-only. Option B should be chosen only if the owner documents a requirement that the portal cannot meet.

### Option C — remove the admin write paths (considered; secondary)

- Remove `POST`, `PATCH` and `DELETE` from `/api-keys`, keep an operator read path, and route all key creation through the portal and reseller services.
- Smallest attack surface. Reasonable if the operator does not need to create keys. Recommend the owner choose this only if no operator workflow depends on the admin write paths (none found in this repository).

## 5. Authorization rules common to every option

1. **Actor from the database, not the request.** `req.user` is set by `authenticate` from a database lookup. Do not trust `x-tenant-role`, `x-service-identity` or any body field (D-25).
2. **Ownership in the query.** Every read or write that is user-scoped puts the owner predicate in the `where` clause (`findFirst({ where: { id, user_id } })`, `updateMany({ where: { id, user_id } })`), not a check after a fetch. This avoids a read-then-write race.
3. **No client-chosen credential material.** The server generates raw keys and computes hashes. Hashes never come from the request.
4. **Allow-list scopes.** Use `DEVELOPER_SCOPES` and refuse `smm:reseller` on any path except `issueResellerKey`.
5. **Response allow-list.** Keep the D-25 projection. Never return `key_hash`, and never log it.
6. **Audit before success.** A mutation that cannot be audited must fail. The existing `auditApiAction` swallows errors (`try/catch`); for this surface, decide whether an audit failure aborts the operation. Recommendation: abort.
7. **Keep service primitives.** Keep the existing `apiKey.service` functions and their DB tests unchanged. Add actor-aware functions for the routes, so the existing service expectations remain valid.
8. **Fail closed.** If the actor is missing or the role is unknown, return 403, not a fallback to the platform context.

## 6. Known limits of the control

- **SUPER_ADMIN context and forgery (AUTHZ-01).** Option A relies on the application role check. The database does not independently verify that the caller is an operator, because the runtime role can set `app.platform_role` (Session 8). Until the D-21 authorization redesign is implemented, any database-level claim about operator-only access is unproven.
- **RLS is tenant-only (section 2.4).** No database policy enforces user ownership. A DB-level control for `api_keys` (for example, restricting writes to a service role, or a per-user policy) is a separate migration requiring approval, the D-24 non-owner login, and the D-21 pattern decision.
- **Runtime identity unknown.** The production login role and FORCE state are not verified (AUTHZ-03, AUTHZ-04).
- **Probe is mock-backed.** The reproduction uses an in-memory store and the real consumer lookup code. It does not run against PostgreSQL, so it shows the application's behaviour, not the database's.
- **Wallet impact is by code reading.** The `placeOrder` debit path was not executed.

## 7. Regression-test plan

### 7.1 New suites (to write only after approval of the option)

| File | Type | Database | Purpose |
|---|---|---|---|
| planned, not yet created: `apiKeyAuthorizationD27.test.ts` | unit / HTTP via express | none (mocked store, like `apiKeyExposureD25.test.ts`) | Actor matrix and request contracts |
| planned, not yet created: `apiKeyAuthorizationD27Db.test.ts` | DB-gated (`WMPC_RUN_DB_TESTS=1`) | **disposable DB only** | Ownership in SQL, tenant scoping, no leaked rows, audit rows written |

### 7.2 Actor matrix (Option A expected results)

| Actor | `GET /`, `GET /:id`, `GET /prefix/…` | `POST /` | `PATCH /:id` | `DELETE /:id` |
|---|---|---|---|---|
| Anonymous | 401 | 401 | 401 | 401 |
| CUSTOMER (owns the key) | 403 | 403 | 403 | 403 |
| CUSTOMER (other user, same tenant) | 403 | 403 | 403 | 403 |
| CUSTOMER (other tenant) | 403 | 403 | 403 | 403 |
| VENDOR / ADMIN / CONTROL_ADMIN | 403 | 403 | 403 | 403 |
| SUPER_ADMIN | 200 (projection) | 201 (server-generated key, returned once) | 200 (`name`, `isActive` only) | 200 (revoke) |

Option B expected results replace the CUSTOMER rows: owner → 200 for own keys; other user or other tenant → **404**; `POST` with `userId` other than self → 400; `PATCH scopes` → 400; `PATCH lastUsedAt` → 400.

### 7.3 Request-contract cases (SUPER_ADMIN, Option A)

| Case | Expected |
|---|---|
| `POST` with `keyHash` | 400 (field not accepted) |
| `POST` with `keyPrefix` | 400 |
| `POST` with `scopes: ['smm:reseller']` | 400 `INVALID_SCOPE` |
| `POST` with a scope outside `DEVELOPER_SCOPES` | 400 `INVALID_SCOPE` |
| `POST` response | contains the raw key exactly once; no `key_hash`; `environment` SANDBOX |
| `PATCH` with `scopes` | 400 |
| `PATCH` with `lastUsedAt` | 400 |
| `DELETE` | sets `is_active=false` (revocation) and writes an audit record |
| Every mutation | one audit record; audit row contains no `key_hash`, raw key or full prefix |
| Audit write fails | mutation aborted (fail closed) |

### 7.4 Existing tests that will change, and must not be changed silently

- `apiKeyExposureD25.test.ts` (10 tests in total). Exact breakdown, checked against the file (correction: an earlier draft and a session summary said "nine"):
  - **5 tests expect a 2xx status for a CUSTOMER token and would change under Option A:** `GET /api-keys` (200), `GET /api-keys/7` (200), `GET /api-keys/prefix/ab12cd34` (200), `POST /api-keys` (expects 201 and sends `keyHash`, so Phase 0 changes it to 403, or 400 if validation runs first), and `PATCH /api-keys/7` plus `DELETE /api-keys/7` in one test (expects 200 for both). That is six status assertions in five test cases.
  - **5 tests stay unchanged under Option A:** the four unauthenticated reads and the unauthenticated writes test, all expecting 401.
  - Under Option A these five cases change to 403 (the POST case may give 400 depending on check order; this must be decided in Phase 0). The change is an intended policy change. It must be approved, and the expectations updated in the same commit as the access-model change, with a note in the record. Do not weaken the assertions.
  - Under Option B the outcome depends on whether the test's key (id 7, user unknown to this test) belongs to the token's user. That must be checked before Option B tests are written; it is not assumed here.
- `authzHeaderContainmentD25.test.ts`: unaffected.
- `apiKey.test.ts` (DB-gated service tests): unaffected if the service primitives are kept (section 5.7).

### 7.5 Credential-path regression (must stay green)

- A key created through `createScopedApiKey` resolves through `verifyApiKey` and passes a `DEVELOPER_SCOPES` route.
- A key created through `issueResellerKey` resolves through `resolveResellerKey`.
- The probe cases become negative tests: a raw key chosen by an attacker, never created through a server path, does **not** resolve (`resolveResellerKey` → 401; `verifyApiKey` → null).

### 7.6 Existing suites to keep green

`session15.test.ts` (key format helpers), `smmResellerApiRedaction.test.ts` (mocked resolver), `giftCardPublicApi.test.ts`, `giftCardPublicApiHardening.test.ts`, `tenantIsolationWebhooksIntegrations.test.ts`, and the full backend suite (current committed state: 4677 passed, 817 skipped, 3 failed; the 3 failures are not caused by this area).

### 7.7 Red list before the change (expected to fail on the current code)

From the probe (run on the current code, all assert vulnerable behaviour):

1. `POST /api-keys` as CUSTOMER for another user → currently 201 (expected 403).
2. `resolveResellerKey(attacker-chosen key)` → currently resolves to the victim (expected 401).
3. `verifyApiKey(attacker-chosen wmck_ key)` → currently returns the victim's row (expected null).
4. `GET /api-keys` as CUSTOMER → currently includes the victim's and the other tenant's keys (expected 403).
5. `GET /api-keys/:id` and prefix as CUSTOMER → currently 200 (expected 403 / 404).
6. `PATCH` and `DELETE` of another user's key as CUSTOMER → currently 200 (expected 403 / 404).

### 7.8 Evidence to record for each implementation commit

Red log on the previous sources, green log after, source checksums, and a note on whether any expected result changed (with the approval reference).

## 8. Census and incident questions (read-only; requires authorisation)

These are **not** executed. They need the D-23 authorisation.

1. **Window.** From `2026-08-11` (introduction of the admin routes, commit `1e5a5a91`) to the date of the containment deployment.
2. **Rows created outside server paths.** The table has no creator column, so use indirect signals: keys whose `key_prefix` does not match the server formats (`wmck_` for developer keys, `wmpc_smm_` for reseller keys), keys with `smm:reseller` or `gift_cards:*` scopes not matching server formats, keys whose `user_id` has no developer account, and `created_at` in the window. Treat these as **candidates**, not confirmed minted keys, because an attacker could choose a matching prefix.
3. **Access logs.** Search application and proxy logs for `POST /api-keys`, `PATCH /api-keys/*` and `DELETE /api-keys/*` by account. These logs are outside the repository and must be provided by the owner.
4. **Usage.** For each candidate key, whether `last_used_at` is set and whether reseller orders or gift-card operations occurred under that user.
5. **Owner decisions.** Deactivating candidate keys, notifying affected accounts, and any data-protection assessment are owner decisions. No action is taken before approval.

## 9. Sequencing and approvals

| Phase | Change | Needs | Tests |
|---|---|---|---|
| **0 — containment** | `requireRoles('SUPER_ADMIN')` on every `/api-keys` route; refuse `keyHash`, `keyPrefix`, `userId` on `POST` (or reject `POST` entirely) | Owner approval of D-27 (Option A or C), and of the intended CUSTOMER `200`→`403` change | Section 7.2 subset; probe cases 1, 4, 5, 6 become passing negatives |
| **1 — correct the admin surface** | Server-generated keys, `DEVELOPER_SCOPES` allow-list, update restrictions, audit with fail-closed, revocation instead of delete | Owner approval | Sections 7.3, 7.5 |
| **2 — census and remediation of existing rows** | Read-only census (section 8); owner decides on deactivation and notification | D-23 authorisation; owner decision | Census queries are reviewed before execution |
| **3 — user-scoped surface (only if required)** | Option B | Documented business requirement; owner approval | Owner-scoped matrix |
| **4 — database hardening (separate)** | Per-user or write-restricted policy on `api_keys`; FORCE RLS | Separate migration approval; D-21 pattern decision; D-24 non-owner login; checksum preservation | DB-gated suite on a disposable database |

Phase 0 is the smallest change that stops minting and cross-user access for non-operators. It does not need a migration. It needs the owner's approval because it changes who can call a route.

## 10. Decisions and open questions for the owner

### 10.0 Owner recommendations and recorded answers (2026-11-05)

The owner sent recommendations for D-27a to D-27f. The owner then answered the approval questions. Recorded status after those answers:

| ID | Owner recommendation | Recorded answer (2026-11-05) | Status now |
|---|---|---|---|
| D-27a | Option A: SUPER_ADMIN-only | **Deferred.** No model selected | **Not selected. No access-model change** |
| D-27b | Require documented operator justification | **Unknown; investigate first** | Open. Investigation needed to find any documented need for non-SUPER_ADMIN key administration |
| D-27c | Approve Phase 0 separately; make the five expectation changes explicit | **Approve later**, after the option is selected | **Not approved** |
| D-27d | Authorise a read-only census separately, before any change to existing credentials | **Not yet** | **Not authorised** |
| D-27e | Review `smm:reseller` self-service separately | **Needs review** (answered with D-27f) | Open. Not changed |
| D-27f | Fail closed on audit failure | **Fail closed** (answered with D-27e) | Decided as a requirement for any future key-administration path. Not implemented |

Owner's reading of severity (recorded, not adopted as a rating): AUTHZ-20 provisional Critical; AUTHZ-21 High; AUTHZ-22 and AUTHZ-23 Medium. The wallet-debit and production gift-card effects remain **unverified by execution** and must not be described as confirmed financial exploitation.

Owner's required sequence: (1) keep this design and reproduction evidence (done); (2) select Option A (not yet); (3) approve Phase 0 test changes explicitly (not yet); (4) authorise a read-only inventory before any change to existing credentials (not yet); (5) implement only after the design and test matrix are established; (6) verify the developer API, SMM reseller and gift-card consumers independently.


| ID | Question | Reviewer's recommendation | Status |
|---|---|---|---|
| D-27a | Who may use `/api-keys`? | SUPER_ADMIN only (Option A), unless a documented requirement establishes user access | **Awaiting owner decision** |
| D-27b | Are the admin write paths needed by an operator? | Unknown; none in repo. If not, Option C | **Awaiting owner answer** |
| D-27c | Approve Phase 0 now? | Yes, after D-27a | **Awaiting owner approval** |
| D-27d | Authorise the read-only census (section 8) and the access-log review? | Yes, before any deactivation | **Awaiting D-23 authorisation** |
| D-27e | Is `smm:reseller` self-service issuance (`issueResellerKey`) intended for every authenticated account? | Owner to confirm; outside D-27 | **Awaiting owner answer** |
| D-27f | Should an audit-write failure abort a key mutation? | Yes (fail closed) | **Awaiting owner decision** |
| D-26 | Realtime payload review by category (reviewer: approve schema/category review only; no payload values) | As stated by reviewer | Recommended; awaiting owner decision |
| D-28 | Review the `auth.middleware.ts` diff before changing the pin; do not auto-accept | As stated by reviewer | Recommended; awaiting owner decision |
| D-29 | `X-Tenant-ID`: keep current behaviour until the tenant-isolation redesign | As stated by reviewer | Recommended; awaiting owner decision |

## 10.1 D-27b investigation: documented need for non-SUPER_ADMIN key administration (2026-11-05)

**Scope:** read-only review of repository documentation and source code. No database access, no credential changes, no test changes, no access-model change.

**Question:** Does any documented business requirement support a role other than SUPER_ADMIN administering API keys?

**Short answer:** Partly. The documents support (a) users managing **their own** credentials through the developer portal, and (b) ADMIN **revoking** compromised gift-card API keys. They do **not** support any non-SUPER_ADMIN role creating, re-scoping or deleting **other users'** generic `/api-keys` records. The word "Administrators" in the step 271 and 272 specifications is undefined and needs owner clarification.

### Evidence table

| # | Requirement or fact | Source | Implementation (code read; not executed) |
|---|---|---|---|
| 1 | Developers manage their own applications and keys; create, rotate, revoke | `docs/part-xxi/step-271-wmpc-public-api-platform.md` §8; `step-272…` §2, §8; `docs/gift-card-public-api.md` lines 99–100 | Implemented: `backend/src/routes/developerPlatform.routes.ts` (`authenticate` only). Create uses the scope allow-list in `giftCardPublicApi.service.ts` `createScopedApiKey` (~1026–1032). Rotate (~999–1002) and revoke (~1068–1073) return 404 when `user_id` differs. |
| 2 | Vendors manage their own API credentials | `step-271…` §10 | Same portal path. No vendor-specific code found. The portal routes have no role check beyond `authenticate`. |
| 3 | Administrators revoke or suspend keys; manage rate limits and quotas | `step-271…` §8, §9 | Implemented for gift-card keys: `backend/src/routes/giftCardApiAdmin.routes.ts`, mounted at `/developer/admin` (`routes/index.ts` line 495). `POST /keys/:keyId/revoke` is ADMIN and SUPER_ADMIN. `PATCH /keys/:keyId` (scopes, limits) is SUPER_ADMIN only. |
| 4 | Grants (production approval, account governance, key scopes and limits, re-enabling keys) are SUPER_ADMIN only. ADMIN keeps read and credential revocation | `docs/gift-card-public-api.md` gap 13 (line 51) and §8 (lines 207–215) | Implemented in the router header comment and `superAdminOnly` (`giftCardApiAdmin.routes.ts`). |
| 5 | Administrators approve or reject developer applications and manage all developers | `step-272…` §8, §9 | Approval route `/apps/:userId/approval` is SUPER_ADMIN only. |
| 6 | Log API-key creation, rotation and revocation; log administrative actions | `step-271…` §14; `step-272…` §14 | Gift-card paths call `auditApiAction`. That helper catches and ignores write failures (`giftCardPublicApi.service.ts` ~153–155, comment: "Audit degradation must not fail financial flows"). The generic `/api-keys` admin path writes no audit record. |
| 7 | API keys hashed at rest | `step-271…` §7 | Met: SHA-256 `key_hash`. |
| 8 | Scopes narrowly granted | `step-271…` §7 | Met on the portal and gift-card admin paths (allow-list). **Not met on generic `/api-keys`** (AUTHZ-23). |
| 9 | Developer accounts verified before accessing the portal | `step-272…` §7 | **Not visibly enforced** on the portal routes (`authenticate` only). PRODUCTION use has a separate gate (`developerApiAuth.middleware.ts` ~164–168, `PRODUCTION_ACCESS_NOT_APPROVED`). Conflict to record; not verified at runtime. |
| 10 | Customers can self-issue reseller keys | UI: `frontend/src/app/smm/page.tsx` ~198–200 and ~423 ("Generate API key"). `SMM_PANEL.md` line 234 describes ownership but says nothing about eligibility. | Product intent is visible in the customer UI. **No documented eligibility rule** (D-27e). |
| 11 | "/api-keys" admin screen exists | `docs/modules/SUPER_ADMIN_CONFIGURATION.md` line 92 | **Not found.** No frontend route or page for `/api-keys`. Stale documentation. |

### What the documents do and do not support

- **Supported:** users (developers and vendors) administering their own credentials, through the developer portal. Implemented, with ownership checks on rotate and revoke.
- **Supported:** ADMIN revoking compromised gift-card API keys, and ADMIN reading apps, usage and audit. Implemented under `/developer/admin`.
- **Ambiguous:** "Administrators: manage all applications, keys, rate limits, and quotas" (step 271 §8) and "manage all developers" (step 272 §8). The role is not named. Read literally it could mean ADMIN. That conflicts with item 4, which keeps limit and scope changes for SUPER_ADMIN only. **Owner clarification needed.**
- **Not supported:** any documented need for a non-SUPER_ADMIN role to create keys for, change scopes of, or delete other users' generic `/api-keys` records. No such requirement was found in the step 271 or 272 specifications, the gift-card guide, the SMM guide, the gift-card trading guide, or the SUPER_ADMIN configuration guide.

### Implication for D-27a (not a decision)

- Option A (SUPER_ADMIN-only for all generic `/api-keys` operations) is consistent with the documents for that path. It is stricter than the documents require only for ADMIN revocation, and ADMIN revocation already exists on the separate gift-card admin router.
- **Option A-prime (candidate for owner consideration):** keep Option A for create, update and scopes (SUPER_ADMIN only). Allow ADMIN and SUPER_ADMIN to read and revoke on the generic path, mirroring the documented gift-card split (item 4). This keeps the documented incident-response capability without granting ADMIN any creation or scope power. It requires an explicit owner decision, and its tests would be written separately.
- Option C (remove the admin write paths; keep operators on the gift-card admin router and the portal) is also consistent with the documents. The gift-card admin router already provides the operator capabilities.

### Stale or conflicting documentation to resolve separately

- `SUPER_ADMIN_CONFIGURATION.md` line 92 refers to an `/api-keys` screen that does not exist.
- The step 271 and 272 "Administrators" wording (item 3 above).
- Step 272 §7 ("verified before accessing the portal") versus the current portal routes (item 9).

### Status

D-27b: **investigated.** The documents support user self-service of own credentials and ADMIN revocation of gift-card keys. They do not establish a need for non-SUPER_ADMIN administration of other users' generic API-key records. Owner clarification is still needed for the word "Administrators". No access-model change has been made.

## 10.2 Option A-prime: owner recommendation for consideration (2026-11-05). NOT APPROVED

The owner recommends that Option A-prime be **considered**. It is **not an approved access model**, and it must **not be implemented** until (a) the meaning of "Administrators" in steps 271 and 272 is resolved, and (b) the owner explicitly approves the model.

### Capability matrix (owner's recommendation)

| Capability | ADMIN | SUPER_ADMIN |
|---|---|---|
| Read generic API-key records | Yes (tenant scope to be decided, see open issue 4) | Yes |
| Revoke compromised keys | Yes | Yes |
| Create keys for other users | **No** | Yes |
| Change scopes and limits | **No** | Yes |
| Re-enable keys | **No** | Yes |
| Manage own credentials through self-service | Subject to ownership rules | Subject to ownership rules |

The owner's rationale: this preserves an incident-response capability (revocation) without giving ADMIN broad credential-management powers.

### Relationship to the existing code

- It matches the documented and implemented gift-card split (section 10.1, items 3 and 4), but applies it to the generic `/api-keys` records as well.
- Self-service remains in the developer portal. The generic `/api-keys` routes remain administrative only.
- Phase 0 (`requireRoles` on `/api-keys`, refusal of client-supplied `keyHash`, `keyPrefix` and `userId`) is needed under both Option A and A-prime. A-prime changes only the read and revoke rows of the matrix.

### Open issues to resolve before implementation (status after PO answers, 2026-11-05)

1. **Administrator definition.** Product owners must state whether "Administrators" in steps 271 and 272 means ADMIN, SUPER_ADMIN, or both. **Answered: SUPER_ADMIN only (PO-1).**
2. **Credential verification.** Confirm whether the developer portal must enforce verified-account status on sandbox routes as well as other routes (AUTHZ-25). **Answered: required for portal, sandbox creation and sandbox use (PO-3). Implementation not approved.**
3. **Audit integrity.** Credential operations must **fail closed** if required audit recording fails (D-27f). The current helpers do not do this (AUTHZ-22 and section 10.3).
4. **Tenant scope of ADMIN reads and revokes.** The generic `/api-keys` read currently spans all tenants (AUTHZ-17 residual). **Answered: revoke platform-wide; read own-tenant only (PO-2).** Implementation must set the scope explicitly, with tests.
5. **Governance bypass for keys without a developer account row** (AUTHZ-24). Must be resolved under any option that lets an administrator create keys.

### Recommended sequence (owner)

1. Obtain product-owner clarification on the administrator role (open issue 1).
2. Decide D-27a, including whether to adopt Option A-prime.
3. Obtain separate explicit approval for Phase 0.
4. Authorise the read-only census before any credential change.
5. Review `issueResellerKey` separately (D-27e).

### Approval boundary (owner)

- No access-model change approved.
- No Phase 0 approval.
- No database census or access-log review.
- No credential change.
- No deployment or push.
- AUTHZ-20 remains provisional Critical.
- WMPC remains `NOT_PRODUCTION_CERTIFIED`; documents remain `DRAFT`.

## 10.3 New findings from the review (2026-11-05, read-only code review)

### AUTHZ-24 — Governance kill switches do not apply to keys without a developer-account row (Medium, provisional)

- **Evidence (code read, not executed):** `backend/src/middleware/developerApiAuth.middleware.ts` applies `API_ACCESS_DISABLED` and `SANDBOX_ACCESS_DISABLED` only inside `if (account && ...)`. If no `developer_accounts` row exists for the key's `user_id`, both checks are skipped. The generic admin create path (`apiKey.service.ts` and `apiKey.controller.ts`) never writes a developer-account row (grep: no `developerAccount` references).
- **Consequence:** a key created through the generic admin path for a user with no account row ignores account-level kill switches. Revocation of the individual key is then the only control. That is weaker than the documented governance model (gift-card guide §8).
- **Production is not affected by this gap:** `PRODUCTION` requires `account?.verified`, and a missing account fails that check.
- **Owner:** security owner with product owner.
- **Recommended next action:** under any option, fail closed when the account row is missing, or create the row as part of any administrative key creation. Decide with D-27a. Test in the D-27 matrix.

### AUTHZ-25 — Sandbox developer keys are usable without verified account status (Medium, provisional; product decision needed)

- **Evidence (code read, not executed):** `developer_accounts.verified` defaults to `false` (`backend/prisma/domains/09_platform_ecosystem_extensibility.prisma`). `giftCardPublicApi.service.ts` `createScopedApiKey` creates an account row with the default (~1049) on the first key. The sandbox path in `developerApiAuth.middleware.ts` does not check `verified`. Only production does. Step 272 §7 requires that "developer accounts must be verified before accessing the portal".
- **Consequence:** any authenticated account can create a working sandbox developer key without verification. Under the current code, sandbox developer-API calls have no financial effect (the code reads `issueCard` as wallet-debiting only in PRODUCTION). That needs a runtime check before it is relied on.
- **Scope note:** reseller keys (`smm:reseller`) are not environment-scoped and are not covered by this finding. They are part of D-27e.
- **Owner:** product owner (decide whether sandbox requires verification).
- **Recommended next action:** product decision first. Then, if required, enforce `verified` on sandbox routes and the portal, with tests.

### AUTHZ-22 — extended evidence

Both audit helpers are documented as best-effort:
- `giftCardPublicApi.service.ts` `auditApiAction` (~141–157) catches and ignores failures ("Audit degradation must not fail financial flows").
- `adminAudit.service.ts` `recordAdminAudit` is "Best-effort: auditing must never fail the mutation it records".

Fail-closed credential auditing (D-27f) needs a new strict audit path. Changing `revokeScopedApiKey` affects the developer-portal revoke too, so it needs separate approval. The gift-card admin revoke also writes `role: 'DEVELOPER_API'` for administrator actions, which is weak attribution. A-prime admin actions should record the real actor and role.

## 10.4 Follow-up review of AUTHZ-24, tenant scope, and product-owner decision requests (2026-11-05)

Scope: read-only source review only. No database access, census, access-log review, test change, credential change or access-model change.

### 10.4.1 Key-creation paths (all sites in `backend/src`)

| Path | Creates `api_keys` row | Creates `developer_accounts` row | Audit on creation | Live? | Notes |
|---|---|---|---|---|---|
| Generic admin `POST /api-keys` (`apiKey.service.ts` ~28, via `apiKey.controller.ts`) | Yes | **No** | **No** | Yes | Source of AUTHZ-20 to 24 |
| Developer portal and gift-card scoped creation (`giftCardPublicApi.service.ts` `createScopedApiKey` ~1037–1049) | Yes | Yes, if absent (`verified` defaults `false`) | Yes (`auditApiAction`, best-effort) | Yes | Allow-listed scopes; server-generated key |
| SMM reseller key (`smmPanel.service.ts` ~1944) | Yes | No | Not checked | Yes | Authenticates through `resolveResellerKey`, not `developerApiAuth`, so the account kill switches do not apply to it at all (D-27e) |
| Legacy `developerPlatform.service.ts` `createApiKey` (~17–28) | Yes | No | No | **No callers found** (`svc.createApiKey` is only in `apiKey.controller.ts`, which imports `apiKey.service`) | Dead code. Remove in a separate change after D-27 |

### 10.4.2 AUTHZ-24 refined (provisional, Medium)

- The kill-switch gate in `developerApiAuth.middleware.ts` is skipped when no developer-account row exists (`if (account && ...)`).
- **Recovery is harder than the earlier record stated.** `configureApp` (`giftCardApiAdmin.service.ts`, the function that sets `api_access_enabled` and `sandbox_access_enabled`) returns `404 NOT_FOUND "Developer account not found"` when no row exists. Its only row-creating path is `setDeveloperApproval` (`upsert`, sets `verified` only). That leaves `api_access_enabled` at its default `true`.
- **Net effect:** an administrator cannot apply an account-level block to a user who has keys but no account row. Recovery needs two steps (create the row through approval, then disable access) or **per-key revocation**, which is the only direct control. Per-key revocation is available to ADMIN under the gift-card admin router.
- Production is not affected, because `PRODUCTION` requires `account?.verified`.
- Owner for the investigation: security owner, independent of the verification decision (AUTHZ-25).

### 10.4.3 Tenant scope of the existing ADMIN capabilities (observation, inferred from code)

- The gift-card admin router (`/developer/admin`) runs its service calls under `getServiceContext('giftCardApiAdmin')`. That function returns the **ambient request context** when one exists (`config/database.ts` ~353–356). So an ADMIN's reads and revokes on that router run under the ADMIN's own tenant context, not an explicit platform context. **This was not executed.**
- The generic `/api-keys` read runs under an **explicit** SUPER_ADMIN platform context (`apiKeyPlatformContext`, AUTHZ-17). A-prime's ADMIN read on the generic path would be platform-wide or tenant-scoped **depending on which context is chosen**. The choice has to be explicit.
- **Consequence for the owner's point:** ADMIN revocation should not imply platform-wide visibility. The gift-card router's current behaviour suggests tenant scope, but that is inferred and not verified. Any A-prime implementation must state the scope in code and in tests, and must test that an ADMIN from one tenant cannot read or revoke keys in another.

### 10.4.4 Product-owner decision requests (to be resolved before D-27a is selected)

| ID | Question | Why it matters | Options | Status |
|---|---|---|---|---|
| PO-1 | Does "Administrators" in steps 271 and 272 mean ADMIN, SUPER_ADMIN, or both? | Determines whether A-prime's ADMIN column reflects documented intent or extends it | (a) ADMIN; (b) SUPER_ADMIN; (c) both; (d) undecided | **Answered: SUPER_ADMIN only** (owner channel, 2026-11-05) |
| PO-2 | What is the tenant scope of ADMIN reads and revokes on generic API keys? | Platform-wide visibility is a different authority from tenant administration | (a) platform-wide; (b) own tenant only; (c) platform-wide for revoke, own tenant for read | **Answered: platform-wide revoke; own-tenant read** (owner channel, 2026-11-05) |
| PO-3 | Is verified account status required for each of: (1) accessing the developer portal; (2) creating sandbox credentials; (3) using sandbox credentials? | Step 272 §7 requires verification before portal access; the current code enforces it only for PRODUCTION. These are three separate control points (AUTHZ-25) | For each of (1), (2), (3): required / not required / only for some account types | **Answered: required for all three** (owner channel, 2026-11-05) |

### 10.4.4a Consequences of the answers (recorded; not approvals)

These answers were received through the owner channel. Confirm that they are the product owner's decisions before any implementation relies on them.

- **PO-1 (SUPER_ADMIN only).** Steps 271 and 272 do not support ADMIN administration of generic API keys. The ADMIN revoke capability is documented only in the gift-card guide (gap 13, §8), for gift-card keys. Option A-prime's ADMIN column therefore goes beyond the step specifications. It can be justified only by the gift-card precedent and needs an explicit approval that cites it.
- **PO-2 (platform-wide revoke; own-tenant read).** Revocation is a cross-tenant authority, so it must be tested as such. Reads are tenant-scoped, which avoids the AUTHZ-17 cross-tenant read. The implementation must set the scope explicitly in code, not rely on ambient context (section 10.4.3).
- **PO-3 (verification required for portal, sandbox creation and sandbox use).** Current code enforces verification only for PRODUCTION. Implementing PO-3 changes behaviour for every existing account that is not verified. Verification in the code is set only by administrator approval (`setDeveloperApproval`), so PO-3 implies that every developer needs an administrator approval before any sandbox use. This operational consequence must be confirmed. It also needs a census of existing unverified accounts and keys (not authorised) before any change.
- **Remaining open:** PO-3 does not say what happens to keys that exist for accounts that are not verified. That is a transition decision for the owner.

### 10.4.5 Fail-closed audit (D-27f)

- Both existing helpers are best-effort: `auditApiAction` (`giftCardPublicApi.service.ts` ~141–157, catch-and-ignore, "Audit degradation must not fail financial flows") and `recordAdminAudit` (`adminAudit.service.ts`, "auditing must never fail the mutation it records").
- D-27f is a mandatory requirement for future implementation. **These helpers do not satisfy it**, and they must not be used for future credential operations. A new strict path is required, with its own tests. Changing the shared `revokeScopedApiKey` affects the developer-portal revoke as well, so it needs separate approval.

## 11. Status by category

- **Completed:** analysis of the admin routes, the shared credential store, the consumer paths and the server-generated precedents; the reproduction probe (application level); this design and test plan.
- **Failed:** nothing. The probe's passing result means the vulnerability reproduces, which is a finding, not a pass.
- **Blocked:** a database-level reproduction (no authorised disposable DB for this); the census (D-23); production log review (outside repository).
- **Awaiting approval:** D-27a–f, D-26, D-28, D-29, and the Phase 0 change.
- **Not tested:** execution of the wallet-debit path; a real PostgreSQL run of any of these paths; production key inventory; production access logs; the developer-API `sandbox_access_enabled` path with a minted key.
- **Not changed:** no code, no tests in the suite, no migration, no database, no key rotation or deactivation, no pin, no portal content beyond the index update.
