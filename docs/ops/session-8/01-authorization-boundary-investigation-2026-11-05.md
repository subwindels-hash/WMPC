# Session 8 — Authorization boundary investigation (super-admin and tenant forgery)

**Date:** 2026-11-05 · **Branch:** `arena/bc854844-wmpc` · **Base HEAD at start:** `25c9d5da`
**Release status:** NOT_PRODUCTION_CERTIFIED (unchanged). DRAFT. Nothing in this report changes a release-gate status.
**Scope:** Session 8 priority 1 and the requirements in the Session 8 brief. Local disposable clone only (`t_s5_head`, 127.0.0.1:5433). No shared (5432) or production database was touched. No migration was written or applied. No policy was changed.

Evidence directory: `docs/ops/evidence/session8/authz/` (probes, JSON outputs, test logs). Every number below is taken from a file in that directory unless marked otherwise.

---

## 1. Verdict

1. **Confirmed, critical.** A database session running as `wmpc_runtime` can make itself a super-admin by setting one session variable (`app.platform_role`). `app_is_super_admin()` trusts that variable. The runtime role then sees and writes tenant rows it does not own.
2. **Larger than the brief states.** The same mechanism governs **tenant isolation**. Setting `app.tenant_id` to another tenant exposes that tenant's rows to a `wmpc_runtime` session, and a write under a forged tenant succeeds. The super-admin clause is one instance of the problem, not the whole of it.
3. **Broader scope than "seven tables".** 837 of the 839 public policies reference `app_is_super_admin()`. The "seven financial and audit tables" figure in the brief understates the surface. The Session 7 probe only checked `audit_logs` and `wallet_ledger`.
4. **Additional defect found.** On the clone, 696 of the 837 super-admin tables are **not FORCE RLS**. The table owner bypasses RLS on them. The FORCE statements for those tables live in an out-of-band script (`backend/scripts/force-rls-cutover.sql`), not in the migration set.
5. **Privilege-based containment is not available** with the mechanism tested. `REVOKE SET ON PARAMETER` on `app.platform_role` did not block the `SET`. The fix therefore has to change how authority is established, not just which role holds which grant.
6. **Not a fix in this session.** The authorization design needs owner approval (D-21). The regression tests are written as pending specifications, as the repository convention requires.

Production certification remains blocked. Passing local tests do not establish that the boundary holds.

---

## 2. Verification of the brief's claims

| Claim in the brief | Status | Evidence |
|---|---|---|
| `app_is_super_admin()` reads `app.platform_role` | **Confirmed.** SQL function `current_setting('app.platform_role', true) = 'SUPER_ADMIN'`, language SQL, STABLE, not SECURITY DEFINER | `backend/prisma/migrations/20260811000000_tenant_rls_foundation/migration.sql` lines 55–58; `inventory.json` `functionsReferencingGucTrust` |
| The runtime role can set it | **Confirmed.** `forgery_probe.json` S2: `superAdminFlag: true` under `wmpc_runtime`. Policy-level `has_parameter_privilege` returned `false`, but that check does not apply to placeholders; the `SET` itself is authoritative | `forgery_probe.json` S2; `inventory.json` `customGucSettableByRuntime` |
| 21 `audit_logs` rows with no tenant context | **Confirmed.** S1: 21 rows, all with `tenant_id` NULL | `forgery_probe.json` S1 |
| 1,135 rows across tenants after forging | **Not reproduced exactly; re-measured.** S2 gives 1,145 rows in total across 326 tenants. Tenant-scoped rows (`tenant_id IS NOT NULL`) are 1,124. The 21 NULL-tenant rows account for the difference. The clone's contents changed between the two measurements | `forgery_probe.json` S2; `authz_pending_enabled_FAILS_EXPECTED.log` (`expected 1124`) |
| Seven financial and audit tables have the super-admin clause | **Incorrect (understated).** 837 policies on 837 tables reference `app_is_super_admin()`; 839 policies in total | `inventory.json` `policies` |
| Rolled back, nothing committed | **Confirmed** for the Session 7 probe and for every Session 8 probe (each ends in `ROLLBACK`; the owner-escape probe re-reads RLS state after rollback) | `owner_escape_probe.json` `rlsStateAfterRollback` |
| "Do not assume changing middleware fixes this" | **Agreed and confirmed.** The database accepts the forged setting regardless of what the application does | Sections 4 and 5 |

---

## 3. How the boundary is built today

### 3.1 Database layer

- Every tenant policy has the shape `tenant_id = NULLIF(current_setting('app.tenant_id', true), '') OR app_is_super_admin()` (USING and WITH CHECK).
- `app_is_super_admin()` returns true when `app.platform_role` equals `SUPER_ADMIN`.
- Both settings are ordinary custom placeholders. The runtime role can set them, as shown by S2 and S3.
- Enforcement needs the table **not** to be owned by the connecting login, and **FORCE** RLS to apply to the owner. 141 of 837 tables are FORCE on the clone; 696 are not.
- `wmpc_runtime` has `rolsuper = false`, `rolbypassrls = false`, and is a member of no role. It has SELECT, INSERT, UPDATE and DELETE on all 865 public tables (`inventory.json` `runtimeTablePrivileges`).

### 3.2 Application layer

- `withTenantContext` runs each transaction with `SET LOCAL ROLE "wmpc_runtime"` (or `set_config('role', …, true)`), then sets five GUCs with `set_config(…, true)`. The settings are transaction-local (`backend/src/config/database.ts`).
- After authentication, `continueWithRequestContext` sets `platformRole` to the user's role name, resolved from the **database** role row (`backend/src/middleware/auth.middleware.ts`). Every user gets a value such as `CUSTOMER`; only a role named `SUPER_ADMIN` satisfies the policy. Creating such an account is restricted by `requireRoles('SUPER_ADMIN')` (`backend/src/routes/admin.routes.ts`).
- `tenantId` comes from `X-Tenant-ID`, a subdomain, or the user's own tenant. A request with none of these has `tenantId = null` (`backend/src/middleware/tenant.middleware.ts`).
- Platform context is assigned in several ways:
  - **Literal `SUPER_ADMIN`:** 212 occurrences in 187 files (`grep -rn "platformRole: 'SUPER_ADMIN'" src`).
  - **Conditional on null tenant:** `tenantId === null ? 'SUPER_ADMIN' : null` in 64 files. Any path where the tenant is null runs with super-admin visibility.
  - **Helpers:** 151 functions named `*PlatformContext()` or similar.
  - **Jobs and workers:** five files under `backend/src/jobs/` and the notification worker (`backend/src/queue/notification.worker.ts`) hard-code `SUPER_ADMIN` for every run.
- **Unauthenticated route with platform context:** `GET /storefront/homepage` (public, no auth) calls `getActiveHomepage()`, which runs `withTenantContext(homepagePlatformContext())`, i.e. `SUPER_ADMIN` (`backend/src/services/storefront.service.ts` lines 39–47 and 539–541; `backend/src/routes/storefront.routes.ts` line 10). The current read is a platform-global homepage lookup, so the immediate exposure is small. The point is that an anonymous request already holds super-admin context, so any future defect on that path has global reach.

### 3.3 Pooling and worker behaviour

- Transaction-local settings do **not** persist to the next transaction on a pooled connection (`pooling_probe.json` A).
- A session-level setting **does** persist (`pooling_probe.json` B). No non-local `set_config` or `SET app.*` exists in `backend/src` (`grep` returned none). The guardrail is convention only; no test or lint rule enforces it.

---

## 4. Findings

Severity is this report's assessment. Owners are roles from `production-status.json`. Verification status uses the Session 7 labels.

| ID | Finding | Severity | Status | Evidence | Owner | Recommended next action | Verification |
|---|---|---|---|---|---|---|---|
| AUTHZ-01 | Runtime role forges super-admin authority by setting `app.platform_role`; `app_is_super_admin()` trusts the setting | **Critical** | OPEN — design required (D-21) | `forgery_probe.json` S2, S4; pending test 1 fails (`expected 1124 to be 0`) | database-operations + security | Replace GUC trust with a mechanism the runtime role cannot set (Section 5). Do not approve any grant that only hides the symptom | VERIFIED-S8 (reproduced) |
| AUTHZ-02 | The same setting-based trust governs **tenant isolation**. Forged `app.tenant_id` exposes and modifies other tenants' rows | **Critical** | OPEN — design required (D-21) | `forgery_probe.json` S3 (5 rows of tenant 42 visible; control S3b shows 0 without the setting), S6 (5 rows updated); pending tests 2–3 fail | database-operations + security | Same fix as AUTHZ-01. Tenant binding must be unforgeable by the runtime role | VERIFIED-S8 (reproduced) |
| AUTHZ-03 | 696 of 837 super-admin tables are **not FORCE RLS**; the table owner bypasses their policies. FORCE statements live in `scripts/force-rls-cutover.sql` (696 statements, identical set), not in migrations (64 distinct tables) | **High** (Critical if production connects as the owner) | OPEN | `inventory.json` `rlsOnSuperAdminTables`; set comparison (696 = 696); `owner_escape_probe.json` (`ownerSeesNoContextRows` 1145 = all rows) | database-operations | Read-only production RLS census (needs authorisation). Apply the cutover on staging only after approval. Add a CI check that the migration set and the cutover agree | VERIFIED-S8 (clone) · production UNKNOWN |
| AUTHZ-04 | Runtime-role restriction is **voluntary** when the session login owns the tables: `RESET ROLE` returns the session to the owner. The development `DATABASE_URL` examples use the owner login | **High** | OPEN | `owner_escape_probe.json` (`afterResetRole: wmpc`); `backend/scripts/force-rls-cutover.sql` header (lines 7–11) states the intended non-owner login | database-operations | Application login must be a non-owner, non-superuser, non-BYPASSRLS login that is a member of `wmpc_runtime` with `WITH SET`. Add a startup assertion and a test | VERIFIED-S8 (clone) · production login UNKNOWN |
| AUTHZ-05 | No privilege-based containment: `REVOKE SET ON PARAMETER "app.platform_role"` was accepted but did not block `SET` | **High** (design constraint) | Recorded | `param_revoke_probe.json` (`setAfterRevoke: ALLOWED`) | security | Do not spend time on a grant-level mitigation for placeholders. The fix must change the authority model | VERIFIED-S8 |
| AUTHZ-06 | Platform authority is assigned by the **application**: 212 literal `SUPER_ADMIN` assignments, 64 null-tenant conditionals, and 151 platform-context helpers. A null tenant is treated as platform authority; `rbac.middleware.ts` writes under super-admin when `user.tenant_id` is null | **High** | OPEN | Counts in Section 3.2; `backend/src/middleware/rbac.middleware.ts` line 72 | engineering + security | Remove the null-tenant escalation. Enumerate every platform-context call site and classify it (Section 6) | VERIFIED-S8 (static count) |
| AUTHZ-07 | Application-level gate for creating `SUPER_ADMIN` accounts exists (`requireRoles('SUPER_ADMIN')`) but is not re-checked by the database | **Medium** | Recorded (app gate present; not DB-enforced) | `backend/src/routes/admin.routes.ts` line 15 | security | Covered by AUTHZ-01 design. The DB should not depend on the app for this | Static only |
| AUTHZ-08 | Public, unauthenticated route `GET /storefront/homepage` runs under a `SUPER_ADMIN` context | **High** (blast-radius; no exploit shown) | OPEN | `storefront.service.ts` 39–47, 539–541; `storefront.routes.ts` line 10; pending test 7 | engineering | Move the platform read to a narrow, named function or role. Audit every unauthenticated route that reaches a platform context | Static only |
| AUTHZ-09 | Pooling: transaction-local settings do not leak across pooled transactions; a session-level setting would | **Medium** (guardrail missing) | Current code OK; guardrail OPEN | `pooling_probe.json` A and B; no non-local set in `src` | engineering | Add a lint or test rule that forbids non-local `set_config` and `SET app.*` | VERIFIED-S8 |
| AUTHZ-10 | Background jobs and the notification worker hard-code `SUPER_ADMIN` for every run; a compromised job has global authority | **High** | OPEN | 5 files in `backend/src/jobs/`; `backend/src/queue/notification.worker.ts` lines 81, 120, 204 | engineering + security | Per-job narrow roles or per-job scoped contexts; no global default | Static only |
| AUTHZ-11 | Financial ledger is not append-only at the database layer on the clone. The runtime role updated and deleted `wallet_ledger` rows in-tenant | **High** (ties to SEC-04) | OPEN — parked migration not applied | `forgery_probe.json` S5, S5b; pending test 5 fails (UPDATE succeeded) | database-operations + finance | Decision D-02 (Session 7). Do not apply the parked migration without the test-isolation plan | VERIFIED-S8 (clone) |
| AUTHZ-12 | Raw SQL: 41 `$queryRawUnsafe` / `$executeRawUnsafe` call sites (Session 8 first count of 46 included type declarations and comments). Not audited for injection in Session 8. Any injection inside a request runs with that request's full authority, and with AUTHZ-01/02 possibly more | **High** (unassessed) | OPEN — static audit completed in Session 9 (`docs/ops/session-9/03`); dynamic test not executed | `grep -rn "queryRawUnsafe\|executeRawUnsafe" src` (46 lines); `raw_sql_classification.json` (41 calls) | engineering | Audit each call site (parameter binding, identifiers); remove or parameterise | NOT-EXECUTED |
| AUTHZ-13 | `rls_tenant_coverage` view runs as owner (no `security_invoker`) but reads only `pg_policies`. Stale comment ("expect 29 rows"; it returns 3) | **Low** | OPEN | `inventory.json` `views`; runtime role returns 3 rows | database-operations | Correct the comment (generator-owned migration; decide with D-02). No data exposure | VERIFIED-S8 |
| AUTHZ-14 | Negative results: no SECURITY DEFINER functions in `public` (clone or migrations); no database- or role-level default settings (`pg_db_role_setting` empty); no non-owner role can become `wmpc_runtime` except `wmpc`; runtime role has no memberships | Info | Confirmed | `inventory.json` (`securityDefinerFunctions` []; `dbRoleSettings` []; `runtimeRoleMemberOf` []; `rolesWhichCanBecomeRuntime` [wmpc]) | — | Keep these properties under test (Section 7) | VERIFIED-S8 |
| AUTHZ-15 | Clone caveat: role `recon_bypass` (BYPASSRLS) exists on the clone. It was created by the Session 2 reconciliation matrix script (`docs/ops/evidence/reconciliation/matrix.mjs` line 49), not by any migration. Excluded from every conclusion | Info | Recorded | `inventory.json` `runtimeSuperuserOrBypassRoles` | — | Confirm production does not contain such a role (read-only census, needs authorisation) | VERIFIED-S8 |

**Not established in this session:** whether production or staging contain any of these conditions. Production role, login, and FORCE state are UNKNOWN. Nothing here should be read as a production finding until a read-only census is authorised and run.

---

## 5. Design options (decision D-21)

The core requirement: **the runtime role must not be able to manufacture super-admin authority by changing a session variable.** The acceptance criteria in the brief apply without change.

**Threat-model point the owner must confirm.** Session variables cannot be made unforgeable by themselves. Any design in which a `wmpc_runtime` session can set the setting that policies read is open to this attack. Two threat models follow:

- **T1, application bug.** A developer forgets a tenant filter. RLS with GUCs is useful here. This is what the current design is good for.
- **T2, SQL-level compromise.** A SQL injection, a leaked runtime connection string, or a malicious worker. Under T2, RLS with GUCs gives no protection. The attacker can set any tenant or the platform role.

Under T2, the realistic goal is to **bound the attacker to the authority of the request they are in**. A tenant-A request must not be able to read tenant B or obtain platform authority. An injected SQL statement can still read tenant A. That is a reduced blast radius, not elimination. The owner should record which threat model the platform commits to.

| Option | How it works | Stops AUTHZ-01/02 under T2? | Cost and risk | Recommendation |
|---|---|---|---|---|
| **A. Unforgeable session binding** | The app passes a short-lived, signed assertion of the verified identity and tenant. A `SECURITY DEFINER` setter (owned by a non-login owner role, `search_path` pinned) verifies it against a key held only in an owner-only table, then sets the GUCs. The runtime role cannot read the key | Yes for tenant and platform binding, when the attacker has no key and no live token | Adds a DB call per transaction. Key management and rotation. The setter is a high-value function and must be reviewed | **Recommended for tenant binding** |
| **B. Separate platform login** | Platform authority is held by a separate login role with its own credential, used only by the admin path. Policies test `current_user` or `pg_has_role(…, 'member')`, not a setting. The runtime role cannot `SET ROLE` into it because it is not a member | Yes for platform authority | Credential management and routing: admin routes need their own connection pool. Cross-tenant jobs must move to this role or be re-scoped | **Recommended for platform authority** |
| C. Per-tenant database roles | Policies test `current_user = 'tenant_<id>'` | Yes | Operationally heavy at scale; pool per tenant | Not recommended unless tenant count is small |
| D. Keep current design; accept risk | Document T1-only protection | No | Leaves AUTHZ-01/02 open | Not recommended. Requires explicit written risk acceptance by the owner |

**Recommended sequence (each step separately approved):**

1. **Containment that needs no design change:** FORCE RLS on all tenant tables (staging first), non-owner application login, startup assertion that the login is not owner or superuser, and a CI census that the migration set and the cutover agree. These do not stop AUTHZ-01/02 but remove AUTHZ-03/04.
2. **Remove the null-tenant escalation** (AUTHZ-06) and the anonymous platform context (AUTHZ-08). These are application changes, each with its own tests.
3. **Option B** for platform authority, with policies rewritten in a new migration. This changes the migration set, so it needs approval and checksum review (no existing checksum may change).
4. **Option A** for tenant binding, behind a flag, with a measured latency cost.
5. Remove `app_is_super_admin()` from policies only after steps 3 and 4 pass the regression tests on a fresh database and on a database with existing data.

Each step changes the migration set or the authorization behaviour, so each needs owner approval. None is approved.

---

## 6. Classification of platform-context call sites (work still to do)

The 212 literal and 64 conditional assignments must each be classified before any design is implemented:

| Class | Meaning | Action |
|---|---|---|
| P1 — legitimate platform job | Scheduled job or worker that genuinely spans tenants | Move to the Option B platform role, or scope to one tenant per run |
| P2 — legitimate platform read | Admin route, after authentication and role check | Keep, via Option B |
| P3 — null-tenant convenience | `tenantId === null ? 'SUPER_ADMIN'` used for convenience | Remove; require a tenant or an explicit platform role |
| P4 — anonymous platform read | Unauthenticated route (e.g. AUTHZ-08) | Replace with a narrow function or dedicated read role |
| P5 — audit writes under super-admin | Audit row written under a platform context | Write under the caller's own tenant (as `rbac.middleware.ts` already does for its main write) |

Counts for the classification are in `docs/ops/evidence/session8/authz/` (to be produced by a script in Session 8 step 2; not yet run).

---

## 7. Regression tests

**File:** `backend/tests/authzBoundarySession8.test.ts` (new, test-only change).

- **Active (3 pass today):** no tenant context shows no tenant rows; a tenant context shows no other tenant's rows; a transaction-local platform role does not persist into the next transaction on a pooled connection.
- **Pending (7 skipped):** runtime role cannot obtain platform visibility; cannot read or write another tenant; owner login cannot bypass RLS on tenant tables; runtime role cannot change ledger rows; a legitimate super-admin path works (positive control, unimplemented); public homepage read does not use a super-admin context.

When the pending tests are enabled against HEAD, 7 fail, each with the defect's own message (`authz_pending_enabled_FAILS_EXPECTED.log`). That is the intended state. The pending tests must **not** be enabled, and their expectations must **not** be weakened, until D-21 is approved and the mechanism is implemented.

Acceptance criteria (brief, section 6) mapped to tests:

| Criterion | Test | Status |
|---|---|---|
| Runtime role cannot manufacture super-admin by changing a session variable | Pending test 1 | **Not met** (reproduced failing) |
| Cross-tenant access denied unless authenticated and authorised through a trusted DB mechanism | Pending tests 2 and 3 | **Not met** |
| All affected RLS policies pass regression tests | Pending tests 4 and 5 (owner bypass, ledger) | **Not met** |
| Legitimate and unauthorised access tested separately | Active tests 1–2 (unauthorised denial); pending test 6 (legitimate) | Partly (legitimate path not yet designed) |
| Financial ledger protections intact | Pending test 5 | **Not met** (AUTHZ-11) |
| Normal tenant access works | Not yet written as a test. Add with Option A | Open |

---

## 8. What this session did not do

- No migration written or applied. No policy, function, role or grant changed on any database.
- No change to `app_is_super_admin()`. No change to any FORCE state.
- No query against the shared database (5432) or any production system.
- No change to fingerprint pins, release-gate status, or backlog status.
- No rotation of any credential (see report 02 and decision D-22).
- No history rewrite.
- Whole-project TypeScript typecheck of the backend was not run in this session. The new test file is run by vitest only.

---

## 9. Decisions required (new in Session 8)

| ID | Decision | Owner | Recommendation |
|---|---|---|---|
| D-21 | Authorization model: threat-model statement (T1 only, or T1 and T2), and the option or combination (A, B, C, D) | Owner + security | Confirm T2 as the design threat model. Approve Option B for platform authority and Option A for tenant binding, as separate steps |
| D-22 | Credential rotation and history handling for SEC-15 (report 02) | Owner + database-operations | Authorise rotation on each server where the credential is valid. Do not rewrite history |
| D-23 | Run the read-only production RLS and role census (FORCE state, application login role, owner status, BYPASSRLS roles) | Owner + database-operations | Authorise a read-only census on production. Results decide AUTHZ-03/04 severity |
| D-24 | Non-owner application login: create or confirm the login role in each environment | Owner + database-operations | Required before any FORCE cutover on staging |
| D-20 (Session 7) | Credential in committed documents | Owner | Superseded for scope by D-22 |

---

## 10. Honest limits of this report

- Everything measured is on a disposable clone whose data is small and partly synthetic. The clone has 21 NULL-tenant audit rows, 293 rows for tenant 1, and a handful for tenants 42 and 169, and one `wallet_ledger` row. Exposure is a property of the policies. Data volume only changes how much is exposed.
- The clone's FORCE state comes from how it was built. Production may differ, in either direction. Production is UNKNOWN.
- The clone's application login is the owner. Production's is UNKNOWN. AUTHZ-04 has been demonstrated, not shown to be exploitable in production.
- The raw-SQL call sites were audited statically in Session 9 (41 calls; no interpolation; `docs/ops/session-9/03`). Dynamic testing was not done (AUTHZ-12). A SQL-injection path would change the severity of AUTHZ-01/02 under T2, and was not tested.
- Nothing in this report establishes that a fix works. The pending tests are the acceptance test for any fix, and they fail today.


---

## 11. Addendum — Session 9 static and HTTP findings (2026-11-05)

Added after the first version of this report. The numbering of AUTHZ-01 to AUTHZ-15 is unchanged. Full detail: `docs/ops/session-9/03-static-audit-results-2026-11-05.md`.

| ID | Title | Severity | Status | Evidence |
|---|---|---|---|---|
| AUTHZ-16 | A request header (`x-service-identity`) is copied into the database context; the realtime policy trusts it; an unauthenticated request sees 1,525 realtime rows versus 52 without the header | **Critical (provisional, pending payload review)** | OPEN | `docs/ops/evidence/session8/http/service_identity_header_probe.json` |
| AUTHZ-17 | Unauthenticated `GET /api-keys`, `GET /api-keys/:id` and `GET /api-keys/prefix/:p` return credential metadata including `key_hash` | High | OPEN | `docs/ops/evidence/session8/http/apikey_public_probe.json` |
| AUTHZ-18 | `x-tenant-role` header copied into database context; no policy reads it yet | Low (latent) | OPEN | `databaseContext.middleware.ts` |
| AUTHZ-19 | Handler-level review of 320 pre-auth route registrations is not done | High (until reviewed) | OPEN | `docs/ops/evidence/session8/static/pre_auth_candidates.json` |

**Correction to Section 4, AUTHZ-12:** the raw-SQL count is 41 call sites, not 46. The earlier grep counted type declarations and comments. Static review found no interpolated SQL.

**Correction to Section 3, AUTHZ-06 scope:** `getServiceContext(..., { platformRole: 'SUPER_ADMIN' })` inside a request returns the ambient request context and ignores the override (`database.ts`). The override pattern is therefore not what it appears to be, and it must be removed rather than relied upon.

**Owner decision D-25** (containment, code change with tests) and **D-26** (payload review) are requested in report 03, section 8.
