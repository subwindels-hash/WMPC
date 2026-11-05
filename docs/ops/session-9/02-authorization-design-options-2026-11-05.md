# Session 9 — Authorization design options, target role hierarchy and remediation plan (design, D-21)

**Status: DRAFT for owner review. Design only. Nothing here is approved for implementation.**
**Release status: NOT_PRODUCTION_CERTIFIED (unchanged).**
Companion: `01-threat-model-and-trust-boundaries-2026-11-05.md` (guarantees G1–G9, actors A1–A9).

Every statement about PostgreSQL behaviour below is either tested in Session 8 (reference given) or marked **TO VERIFY** and must be tested on a disposable database before it is relied on.

---

## 1. The three candidate patterns (owner's list)

### Pattern 1 — Dedicated database identities

Platform authority is held by a **login identity** that the runtime cannot assume. Policies test *which role the session is acting as*, not a setting.

Key PostgreSQL facts (to be re-verified in the Session 9 prototype):

- A session can only `SET ROLE` to roles it is a member of (with `SET` option). A runtime login that is not a member of `wmpc_platform` cannot become it. **TO VERIFY** with a negative test.
- `pg_has_role(current_user, 'wmpc_platform', 'MEMBER')` returns true only when the current role is a member, directly or by inheritance.
- Access control follows the role, so the platform path needs its own credential. The credential is the trust anchor and must be stored only with the admin service and the few jobs that need it.

Strength: removes the dependence on any setting for platform authority (fixes AUTHZ-01 and AUTHZ-07 in design).
Weakness: does not by itself say which tenant a tenant request belongs to (see Pattern 2).

### Pattern 2 — Cryptographically authenticated transaction context

The application passes a **proof** of the verified tenant (and optionally user) into the transaction. The database verifies the proof before a policy trusts it.

Constraints discovered during this analysis:

- A raw setting (`app.tenant_id`) cannot be the proof, because the runtime can set it (Session 8, S3). The proof must be a value whose validity the database can check.
- Asymmetric verification (e.g. Ed25519 signatures) is **not available in core PostgreSQL or the standard `pgcrypto` extension for signature verification**. **TO VERIFY** whether the target platform offers a suitable extension. Without it, use an HMAC.
- HMAC requires a secret that the database can use to verify and the runtime cannot read. Stored in a table that only the owner role can select, read through a `SECURITY DEFINER` function with a pinned `search_path`. **TO VERIFY** that the runtime role cannot read the key table or call any function that returns it.
- Replay: a proof valid for a long time can be replayed by a T2 attacker inside the same request. Bind the proof to a short validity window (for example 60 seconds) and to the transaction (a nonce recorded in a transaction-local setting or a `pg_current_xact_id()` check). **TO VERIFY** the cost.
- The application process holds the signing key (secret store). A compromised application process can therefore forge proofs. This is accepted under threat T5 (section 6 of report 01): the process is already the application's authority. It is **not** the database runtime, and a SQL injection (T2) cannot forge a proof without the key.

Strength: protects tenant identity from SQL-level forgery, which Pattern 1 does not address.
Weakness: adds a verification step to every policy check; needs key management and rotation; the verifier is a high-value `SECURITY DEFINER` function that must be reviewed.

### Pattern 3 — Database-enforced role boundaries

Application connections are restricted so that they cannot recover owner privileges or bypass RLS by changing role.

Required properties (each testable):

- The application login is not the owner of any table, function or schema.
- The application login is not superuser and not `BYPASSRLS`.
- The application login can become only `wmpc_runtime` (WITH SET). It cannot become the owner or the platform role.
- Session 8 showed that `RESET ROLE` returns to the **login** role. This is only safe when the login role is not the owner (AUTHZ-04). Session 8 `owner_escape_probe.json` shows the owner login escaping; the design must prevent the owner login being used at all by the application.
- `FORCE ROW LEVEL SECURITY` on every tenant table, so that even a table owner (who is not a superuser) is subject to policies.

Strength: removes owner bypass and role-recovery; required under every other pattern.
Weakness: alone it does not stop a SET of a setting (AUTHZ-05) or a forged tenant.

## 2. Comparison

| Criterion | Pattern 1 (login identity) | Pattern 2 (verified proof) | Pattern 3 (role boundaries) |
|---|---|---|---|
| Stops forged platform role (AUTHZ-01) | **Yes** | Partly (only if platform is also proof-based) | No (needs Pattern 1) |
| Stops forged tenant id (AUTHZ-02) | No | **Yes** (T2 bounded) | No |
| Stops owner bypass (AUTHZ-03/04) | No | No | **Yes** (with FORCE) |
| Stops header trust (AUTHZ-16) | Partly (the header still cannot create a login) | Yes if the header is not a proof source | Partly |
| Needs new secret | Platform login password | HMAC key (DB + app) | No |
| Operational cost | Second pool and credential; admin routes and jobs re-routed | Per-transaction proof issue and verification; key rotation | Low, but needs non-owner login everywhere |
| Test effort | Medium | High (crypto, replay, performance) | Low |
| Risk if wrong | Platform credential leak | Key leak; replay within window | Owner use by app remains possible |
| Dependency | None | Verified extension or HMAC design | Needs the non-owner login (D-24) |

**Recommended combination (for owner decision D-21):** Pattern 3 first (no design risk, and it is a precondition for both others), then Pattern 1 for platform authority, then Pattern 2 for tenant binding, as separately approved steps. This is the same order as the Session 8 report.

**Alternative the owner should consider:** per-tenant database roles (Session 8 option C). Not recommended at scale (one role per tenant, pool fragmentation), but it removes the need for the HMAC key entirely. Keep as a fallback if Pattern 2 is rejected.

## 3. Target role hierarchy (draft)

```
wmpc_owner         NOLOGIN   owns every WMPC table, function and schema. No login is a member of it.
wmpc_migrator      LOGIN     runs migrations only (DDL). Never used by the application.
wmpc_runtime       NOLOGIN   DML on tenant tables (grants). NOBYPASSRLS. Not a member of anything.
wmpc_app           LOGIN     the application's tenant-path login. Member of wmpc_runtime WITH INHERIT, WITH SET.
                             Not owner, not superuser, not BYPASSRLS. Not a member of wmpc_platform.
wmpc_platform      NOLOGIN   narrow cross-tenant DML (named tables only). Policies test membership.
wmpc_platform_svc  LOGIN     member of wmpc_platform. Used only by the admin service and named jobs.
                             Separate secret. Not used by request handlers for tenant traffic.
wmpc_census        LOGIN     read-only catalogue access for audits and rotation checks.
```

Rules for the hierarchy (each testable):

- R1. No LOGIN role other than `wmpc_migrator` may own an object or be a member of `wmpc_owner`.
- R2. `wmpc_runtime` and `wmpc_platform` are NOLOGIN and have no memberships except as listed.
- R3. `wmpc_app` must not be able to `SET ROLE wmpc_platform` or `SET ROLE wmpc_owner`. Negative tests required.
- R4. `RESET ROLE` from an `wmpc_app` session must return to `wmpc_app`, never to a more privileged role.
- R5. Every LOGIN role's attributes are checked on startup of the application and by the CI census (section 6).
- R6. Policies must not test a session setting for platform authority. They test `pg_has_role(current_user, 'wmpc_platform', 'MEMBER')`.
- R7. Tenant binding (Pattern 2, if approved) uses a verified proof, not a raw `app.tenant_id` comparison.

Note on `current_user`: inside a `SECURITY DEFINER` function, `current_user` becomes the function owner. Policies that call such functions must be reviewed. **TO VERIFY** in the prototype.

## 4. Policy shape (design, not migration)

Current shape (Session 8, `inventory.json`):

```
USING ( tenant_id = NULLIF(current_setting('app.tenant_id', true), '')
        OR app_is_super_admin() )
```

Target shape under Pattern 1 (platform part only):

```
USING ( tenant_id = <verified tenant expression>   -- Pattern 2, if approved; until then tenant part is unchanged
        OR pg_has_role(current_user, 'wmpc_platform', 'MEMBER') )
```

Notes:

- The tenant part cannot be made safe by Pattern 1 alone. Until Pattern 2 is approved, cross-tenant isolation remains at risk from T2. This must be stated in any release decision.
- Null-tenant rows and public rows (`is_public`) need explicit rules. Session 8 showed `realtime_public_read` as a separate SELECT policy; each special case needs its own test.
- Rows where `tenant_id IS NULL` (platform-owned, e.g. 21 audit rows in the clone) must have a deliberate rule: platform only.

## 5. Remediation sequence (each step a separate approval, separate migration, separate commit)

| Step | Content | Depends on | Approval needed |
|---|---|---|---|
| S0 | Header containment (no migration): stop copying `x-service-identity` and `x-tenant-role` into database context; protect `/api-keys` list, get and prefix routes; keep `X-Tenant-ID` for public routes only | None (code change with tests) | Yes (D-25, section 9) |
| S1 | Non-owner application login (D-24) on disposable DB, then staging | None | Yes (D-24) |
| S2 | Role hierarchy (section 3) as a new migration with checksum review | S1 | Yes |
| S3 | `FORCE ROW LEVEL SECURITY` reconciliation (section 6) | S2 | Yes |
| S4 | Platform login path (Pattern 1): new pool, admin routes and named jobs moved; policies rewritten via new migration generated by `scripts/generate-rls-migrations.py` | S2, S3 | Yes |
| S5 | Tenant proof (Pattern 2), behind a flag, with latency measurement | S4 | Yes |
| S6 | Retire `app_is_super_admin()` and the `SUPER_ADMIN` literal paths (AUTHZ-06) | S4 | Yes |
| S7 | Activate pending tests; full suite; independent verification | S0–S6 | Yes |

Each migration: new file, never edit an applied migration, preserve every checksum (standing constraint), rehearse on a freshly created disposable database **and** on a database built from current migrations plus existing data.

## 6. FORCE RLS and migration-history reconciliation

Facts from Session 8:

- 837 tables reference the super-admin clause; 141 are FORCE, 696 are not (clone).
- The 696 non-FORCE tables equal exactly the statements in `backend/scripts/force-rls-cutover.sql`.
- The migration set contains 72 FORCE statements over 64 distinct tables.
- The clone never received the out-of-band cutover.
- A historical cutover record (`docs/ops/force-rls-cutover-evidence-2026-08-14.md`, 648 FORCE) does not match the clone. **Three counts disagree (648, 141, 837−696).** The reconciliation must establish which state is production's.

Plan:

1. **Read-only census (D-23)** on each environment: which tables are FORCE, which login the application uses, owner of each table, memberships, `rolsuper`, `rolbypassrls`. No write.
2. Build the expected set from the migration files and the cutover script, and compare with the census. Record the difference table by table.
3. Add a **new migration** (never edit old ones) that brings FORCE state to the agreed set, idempotently. Verify on a rebuilt disposable database.
4. Add a CI check (new, unverified on hosted CI) that every table with a tenant policy is either FORCE or appears in an explicit, reviewed exception list.
5. Retire the out-of-band script once the migration is applied and verified (or keep it generated and identical, if the owner prefers).

## 7. Pooling, session reuse and workers

- Transaction-local settings (`set_config(..., true)`) do not leak across pooled transactions (Session 8 `pooling_probe.json` A).
- A session-level setting persists (B). No session-level setting exists in `backend/src` today. Add a guard (lint or test) so it stays that way.
- **Workers:** jobs and queue consumers currently run with a hard-coded `SUPER_ADMIN` context (AUTHZ-10). Under this design each job gets a named context: either `wmpc_platform_svc` (for cross-tenant named tasks) or a tenant context (for tenant-scoped tasks). Jobs that need only one tenant should receive one tenant.
- The outbox worker (realtime) must not rely on the `x-service-identity` header. It should run as `wmpc_platform_svc` with a named membership, after S4.

## 8. D-24 — non-owner application login: mandatory deployment requirement

Recorded as a **documented mandatory deployment requirement with acceptance criteria**. No login role is created by this document. Implementation and verification are separate steps (S1).

| # | Requirement | Acceptance test (to be written) |
|---|---|---|
| D24-1 | The application's connection login is not the owner of any table, sequence, function or schema in WMPC | Census query returns zero owned objects for the login |
| D24-2 | The login is not superuser and not `BYPASSRLS` | Catalogue check |
| D24-3 | The login is a member of `wmpc_runtime` WITH INHERIT, WITH SET, and of no other WMPC role | Catalogue check on memberships |
| D24-4 | From an application session, `SET ROLE wmpc_owner` and `SET ROLE wmpc_platform` fail | Negative test (not yet written) |
| D24-5 | From an application session, `RESET ROLE` returns to the login, never to owner | Test (not yet written) |
| D24-6 | Application startup refuses to serve traffic if D24-1 to D24-3 fail | Startup check (not yet written) |
| D24-7 | Each environment's census (dev, CI, staging, production) is recorded with the date and the login name (no password) | Evidence record, created after D-23 |

Until D24-1 to D24-7 pass in an environment, that environment's RLS guarantees must not be reported as enforced. Production certification is blocked on D24-7 for production.

## 9. Items for owner approval in this document

| ID | Item | Recommendation |
|---|---|---|
| D-21c | Pattern order: Pattern 3, then 1, then 2 (section 2) | Approve order; each step separately |
| D-21d | Whether Pattern 2 (HMAC proof) is acceptable, or per-tenant roles (fallback) | Decide after the prototype measures cost (not yet built) |
| D-24 | Requirement D24-1 to D24-7 as mandatory deployment requirement | Approve as requirement only |
| D-25 | Header containment S0 (code change with tests, no database change) | Approve as the first implementation step, separately from design work |
| D-23 | Read-only production census | Required before any FORCE or role decision |

No item has been approved. The Session 9 design investigation is complete only when the owner has decided D-21c and D-21d.
