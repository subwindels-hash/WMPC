# Global logistics security review — work in progress

**Decision: do not merge or deploy yet.** This is a scoped engineering review, not a certification. No external CI run, formal approval, production rollout, or complete platform-wide authorization audit is claimed.

## Containment

- Country-admin account creation, role assignment and grant activation are blocked in the service layer regardless of environment. There is no configuration flag to bypass the hold. Existing grants can be revoked; database operators must not provision accounts or grants directly. These gates do not automatically revoke pre-existing grants.
- New agents are unverified and unavailable. A database trigger blocks activation and changes/deletion until a reviewed verification and availability workflow is implemented.
- Legacy manual driver assignment and `assignInHouseCourier` return `ASSIGNMENT_DISABLED`; no global automatic assignment path exists. This intentionally disrupts legacy manual assignment until safeguards are in place.
- The legacy shipment status endpoint no longer accepts `DELIVERED`, flips orders, or credits driver wallets. Use the existing verified delivery confirmation workflow. Historical wallet credits are not reversed by this change and require separate reconciliation. The global wallet and payout systems are not implemented.

## Legacy courier endpoint audit

| Endpoint(s) | Access and result | Remaining concern |
| --- | --- | --- |
| `GET /shipments/track/:trackingNumber` | Public tracking credential, rate limited; returns status, timestamps and status-only history, not address, notes or proof. | Tracking numbers have a small random component; evaluate entropy, throttling and abuse monitoring. Compatibility: sensitive fields and history notes were removed. |
| `GET /shipments/:id` | Now authenticated and checked against customer, order vendor, assigned courier, or ADMIN/SUPER_ADMIN. | Platform-wide staff access is legacy and not country-scoped. |
| `GET /shipments/order/:orderId` | Authenticated; service checks order owner/vendor or platform admin. | Review split shipments and tenant context for all caller paths. |
| `POST /shipments` | Orders permission plus vendor ownership or platform-admin check. | Review state, tenant scope, duplicate requests and downstream notifications. |
| `POST /shipments/:id/assign` | Orders permission; assignment currently fails closed. | Replace with verified-agent assignment, capacity reservation, conditional writes, reassignment and concurrency tests. |
| `GET /shipments/vendor/all`, `GET /shipments/driver/jobs` | Permission/vendor scoped, and DELIVERY role/assigned-user scoped respectively. | Broader tenant and privacy coverage remains needed. |
| `PUT /shipments/:id/status` | Authenticated, service checks vendor/assigned courier/admin; unverified completion disabled. | Review all non-completion transitions and race cases. |
| `POST /shipments/:id/proof` | Authenticated, service checks assigned driver/admin; storing a URL is **not** verified delivery. | Evidence provenance, URL validation and retention need review. |
| `GET /logistics/couriers` | ADMIN/SUPER_ADMIN; selects only id, name and catalog status, never config. | Historical plaintext config may contain credentials; audit and rotate them. |
| `POST /logistics/couriers` | SUPER_ADMIN only; accepts name only, writes an audit record transactionally. | Legacy audit store has not been proven append-only. A catalog row is not an integration. |
| `POST /logistics/routes` | ADMIN/SUPER_ADMIN; bounded valid waypoints, transactional audit. | Route creation is not a production route planner; validate fleet/order association and tenant authorization before use. Legacy audit store has not been proven immutable. |

These are the legacy `/shipments` and `/logistics` routes, not an exhaustive audit of every authenticated route in the platform, webhook adapter, or newer delivery API. The country-admin provisioning hold must remain until that wider review is completed.

## Migration and access evidence

- All 143 migrations, including the three new global-logistics migrations, applied to a freshly created disposable PostgreSQL 17 database. The DB-backed registry, legacy HTTP, policy and portal suites passed there (68 tests in the targeted run). Tests use actual `SET LOCAL ROLE wmpc_runtime` and exercise cross-country reads and writes, grant revocation, concurrent duplicate rates, role escalation, expired tokens and suspended accounts.
- The new country audit table has a database trigger rejecting update/delete. Rates are immutable except deactivation; agents cannot be activated. Tests cover role-scoped audit reads and mutation denial, including a privileged application context. The DB owner/superuser can disable triggers; separate access governance and external tamper-evident storage are still required.
- `scripts/pg-evidence/apply-migrations.mjs` previously re-granted broad DML after migration. It now re-applies the registry's restricted grants after its blanket grant; the trigger guards also fail closed if grants drift. Other administrative scripts and deployment roles must be audited for privilege drift.
- The `ADMIN` role is a legacy global admin, **not** a global logistics registry role: it is denied registry access. `SUPER_ADMIN` is global and country admins are grant-scoped. A separately authorized global logistics admin has not been designed.
- Rate overlap is serialized per country, with half-open distance/time bands; currencies are stored separately as integer minor units. Code validates ISO-shaped strings only, not an authoritative ISO currency list, currency exponent, or country-currency association. No payment calculation consumes these rates.
- CI now includes a named PostgreSQL security step in the RLS job, but **no remote CI evidence is available for this unmerged branch**. Run and inspect all required checks before approval.

## Rollback and open release gates

The migrations have no tested one-command rollback. PostgreSQL enum values cannot be safely removed with a simple `DROP VALUE`; rolling back role/data changes may lose audit records or invalidate users. Production rollback requires a reviewed backup/restore and role/data migration plan, rehearsal on representative data, and owner approval. Do not drop registry tables or audit records as an improvised rollback.

Remaining gates include password-reset/session-revocation tests specific to this role, the complete legacy and broader platform authorization audit, provider/webhook review, currency and country reference validation, further cross-tenant/concurrent mutation tests, historical wallet reconciliation, legacy audit-store immutability, migration rollback rehearsal, independent security review, and successful remote CI evidence. Assignment, verification, availability, global wallet and payouts remain disabled or unimplemented; do not interpret this document as deployment approval.

## Known pre-existing test failure (unrelated to this change)

`backend/tests/deliveryWorkflow.db.test.ts` fails in fixture setup on both the long-lived local database and a freshly migrated database: its `setval(...)` calls run under `wmpc_runtime`, which the migration runner grants only `USAGE, SELECT` on sequences (`setval` requires `UPDATE`). This predates the global-logistics changes and is untouched by them; the verified OTP delivery-confirmation flow it exercises must be re-run once the fixture/grant issue is resolved separately. It is listed here so the failure is not mistaken for evidence either way.

## Update 2026-11-05 (release gates)
See `GLOBAL_LOGISTICS_RELEASE_GATES.md` for the consolidated PASS/FAIL/BLOCKED/NOT TESTED report. New critical finding fixed since the first audit: `/api/v1/audit-logs` GET routes were anonymously readable and DELETE was available to any authenticated user (F-01, remediated + regression-tested). The generic `audit_logs` table remains mutable at DB level (F-04, FAIL), and the full 236-file platform audit remains incomplete (F-03). Decision unchanged: do not merge or deploy.

## Update 2026-11-05 (F-02/F-03/F-04/F-06 milestone)
F-02 closed via per-user `auth_token_version` (no legacy-token fallback; multi-instance proven). F-04 closed: `audit_logs` trigger + privilege narrowing with a SECURITY DEFINER anonymisation exception for ip/device columns only. F-03: 27 generated internal CRUD surfaces that allowed anonymous reads (incl. API-key hashes) and unprivileged mutations are now admin-only with negative tests; full inventory in `ROUTE_AUTHORIZATION_INVENTORY.md`; per-service ownership depth remains NOT TESTED. F-06: separate-instance restore rehearsal executed and scripted in-repo; production backup/PITR remains outstanding. Local gate suite 97/97. Decision unchanged: do not merge or deploy.
