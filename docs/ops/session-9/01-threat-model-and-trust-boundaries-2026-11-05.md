# Session 9 — Threat model and trust boundaries (design, D-21)

**Status: DRAFT for owner review. Design only. No implementation, no migration, no database change.**
**Release status: NOT_PRODUCTION_CERTIFIED (unchanged).**
Evidence references use the Session 8 folders: `docs/ops/evidence/session8/authz/` and `docs/ops/evidence/session8/http/` and `docs/ops/evidence/session8/static/`.

---

## 1. Problem statement

The database makes two authorization decisions from values that the connected session itself can set:

- `app_is_super_admin()` returns true when `app.platform_role = 'SUPER_ADMIN'` (`forgery_probe.json` S2).
- Tenant policies compare rows with `app.tenant_id` (`forgery_probe.json` S3, S6).

A database session cannot prove who set a session variable. Any value set with `set_config` or `SET` on that session is, from the database's point of view, a claim. The session that makes the claim is the one the runtime controls. So any authorization decision that reads only a session variable is decided by the caller. This is the root cause of AUTHZ-01 and AUTHZ-02.

A second, independent route was found in Session 9 static work: the application copies **HTTP request headers** into the same session variables (AUTHZ-16). The database then trusts them. This is covered in section 4.

**Design rule derived from this:** no authorization decision may depend on a value that the runtime SQL session can set, unless that value is verifiable by the database with a secret or a credential the runtime cannot read or use.

## 2. Assets

| Asset | Examples (from the schema and Session 8 inventory) | Impact of compromise |
|---|---|---|
| Tenant business data | Orders, catalogue, customers (`users`), vendor records | Cross-tenant disclosure; regulatory exposure |
| Personal data | `users` contact fields, data-subject export | Privacy breach; DSR obligations |
| Financial ledgers | `wallet_ledger`, gift-card ledgers, payouts | Money movement; reconciliation integrity |
| Audit trail | `audit_logs`, `security_audit_events` | Loss of evidence; forgery of history |
| Realtime and event payloads | `realtime_events.payload` (jsonb), outbox | Cross-tenant event disclosure (AUTHZ-16) |
| API credentials | `api_keys` (`key_hash`, `key_prefix`, scopes) | Credential-metadata disclosure (AUTHZ-17); misuse if combined with other flaws |
| Platform configuration | Feature flags, tenants, roles | Platform-wide change |

## 3. Actors

| ID | Actor | Authority the design must allow | Must not be able to |
|---|---|---|---|
| A1 | Anonymous internet client | Public catalogue, storefront, login, register | Read any non-public tenant row; set any tenant or platform context |
| A2 | Authenticated customer or vendor | Own tenant's rows, own user rows | Read or write another tenant; read platform-only rows |
| A3 | Tenant administrator | Own tenant's administration | Another tenant; platform configuration |
| A4 | Legitimate platform super-admin | Cross-tenant administration through an authenticated admin route | Be impersonated by a request that did not authenticate as one |
| A5 | Background job or queue worker | Narrow, named platform tasks (e.g. outbox publish, reconciliation) | Global authority by default |
| A6 | Compromised application process | Whatever the application process holds (its credentials and any signing key) | Be treated as the database itself (see section 6) |
| A7 | SQL injection inside one request | Whatever that request's database session holds | Escalate beyond the request's own tenant or role (bounding goal) |
| A8 | Database operator or table owner | Schema changes, migrations | Be the everyday application login (AUTHZ-03, AUTHZ-04) |
| A9 | Developer with repository access | Source, history, documentation | Use leaked credentials on any live system (SEC-15) |

## 4. Trust boundaries

| # | Boundary | What crosses it | Current trust decision | Status |
|---|---|---|---|---|
| B1 | Internet → HTTP | Headers, query, body, cookies | Untrusted in principle | Mixed: see B2 |
| B2 | HTTP headers → database session context | `X-Tenant-ID`, `X-Tenant-Role`, `X-Service-Identity`, `X-Request-Id` | `databaseContext.middleware.ts` copies `x-tenant-role` and `x-service-identity` into `app.tenant_role` and `app.service_identity` for **every** request. `tenantMiddleware` resolves tenant from `X-Tenant-ID` or subdomain before authentication | **Broken for `x-service-identity`** (AUTHZ-16). `X-Tenant-ID` on public routes is by design (public catalogue per tenant) and must stay limited to public-by-design reads |
| B3 | Verified token → user identity | `req.user` from `authenticate` | Trusted (signed token, checked role in DB) | Acceptable; not re-verified by the database |
| B4 | Application → database login | Connection credential (`DATABASE_URL`) | Trusted by the database. Development examples and CI use the **table owner** login (AUTHZ-04) | **Broken** |
| B5 | Runtime login → its own session settings | `set_config`, `SET`, `SET ROLE` | Not restricted: `REVOKE SET ON PARAMETER` does not apply to placeholder settings (`param_revoke_probe.json`) | **Broken** (AUTHZ-05) |
| B6 | Session settings → policy decisions | `app.platform_role`, `app.tenant_id`, `app.service_identity` | Trusted by 837 policies and by one realtime clause | **Broken** (AUTHZ-01, AUTHZ-02, AUTHZ-16) |
| B7 | Application code → platform context | `platformRole: 'SUPER_ADMIN'` in 212 literal sites; `tenantId === null` escalation in 64 files; 151 helper functions | Absence of tenant context is treated as platform authority in several places | **Broken** (AUTHZ-06) |
| B8 | Worker → database | Jobs and queue consumers use `SUPER_ADMIN` context by design | Global by default | **Excessive** (AUTHZ-10) |
| B9 | Migrations → schema | Migration files, out-of-band FORCE script | Migrations and the cutover script disagree on FORCE state (AUTHZ-03) | **Inconsistent** |
| B10 | Repository → secrets | Development credential in files and history | Credential valid on the disposable clone (SEC-15) | **Broken** (owner decision D-22) |

## 5. Security guarantees the design must provide

These are testable. Each maps to a test in `backend/tests/authzBoundarySession8.test.ts` or to a new test to be written.

| ID | Guarantee | Test (active or pending) |
|---|---|---|
| G1 | An anonymous request cannot read any non-public row of any tenant | Pending: new HTTP-level test per pre-auth route (section 4.3 of report 03) |
| G2 | A request authenticated as tenant T cannot read or write rows of tenant U ≠ T, even when it sets `app.tenant_id` to U | Pending tests 2 and 3 |
| G3 | Platform authority is held only by a credential that the runtime login cannot assume | Pending test 1 and a new `SET ROLE` denial test |
| G4 | Ledger rows are append-only for the runtime role | Pending test 5 |
| G5 | No request header can change database authority | New test: forged `x-service-identity` and `x-tenant-role` must not change the database-visible realtime or tenant context (reproduced failing, `service_identity_header_probe.json`) |
| G6 | SQL injection inside a request cannot exceed that request's own tenant and role | New test with a deliberately injected statement in a disposable database (not yet written; no injection point is known) |
| G7 | The application login is not the table owner, not superuser, not BYPASSRLS, and cannot become the owner | New startup and database test (D-24, section 8 of report 02) |
| G8 | The migration set and the FORCE state of every tenant table agree | New CI census test (section 6 of report 02) |
| G9 | Legitimate platform access still works | Pending positive control (test 6) |

## 6. Threat model statement (for D-21 approval)

The design must hold against:

- **T1 — application defect** (missing tenant filter, wrong context helper). Covered by RLS.
- **T2 — SQL-level compromise inside a request** (injection, malicious extension of a query). With the current design, T2 gives the request's full database authority and, through AUTHZ-01 and AUTHZ-02, potentially more. The design target is **bounding**: T2 cannot read other tenants or obtain platform authority.
- **T3 — anonymous HTTP attacker** using headers, query strings or unauthenticated routes. Covered by G1 and G5.
- **T4 — compromised background worker**. Limited to its named platform role (G3, B8).
- **T5 — compromised application process**. The process holds whatever credentials and secrets it is given. The design does not defend against a process that can already act as the platform login. It must not be possible for the process to act as the **database owner** (G7).
- **T6 — database operator**. Out of the application's trust model; controlled by operational separation and audit. Not solved by RLS.
- **T7 — leaked credentials** (SEC-15). Requires rotation and revocation of old copies.

**Not defended by the design:** a database superuser or the cluster owner; a compromised database server; a compromised secret store. These must be handled operationally and are listed as residual risks in report 02.

**Owner decision needed (D-21a):** confirm T1–T7 as the design threat model. If T2 is not in scope, the design can be simpler but findings AUTHZ-01 and AUTHZ-02 remain critical under any SQL-level compromise.

## 7. Why this is an architecture problem, not a policy problem

Changing policy text does not help while the decisive input is a session setting. Each of these was tested or inspected:

- Making the policy compare against a different setting name: the runtime can set that name too.
- Revoking privileges on the setting: not possible for placeholder settings on PostgreSQL 17 (tested).
- Adding a middleware check: the database accepts the setting regardless of the middleware (Session 8, section 1).
- Relying on `FORCE ROW LEVEL SECURITY`: FORCE stops the owner bypass (AUTHZ-03) but not a runtime session setting the context itself, and it does not stop superusers or `BYPASSRLS` roles.

Therefore the fix must do one of the following, and the design documents (report 02) compare them:

1. Make the platform identity a **login identity** (who authenticated to the database), not a setting; or
2. Make the tenant context a **value the database can verify** (a proof, not a claim); or
3. Both.

## 8. Items for owner approval in this document

| ID | Item |
|---|---|
| D-21a | Threat model T1–T7 and guarantees G1–G9 |
| D-21b | Header trust: the design treats `x-service-identity` and `x-tenant-role` as untrusted input (B2). Confirm |
| D-21c | Residual risks in section 6 accepted or rejected |

No item has been approved.
