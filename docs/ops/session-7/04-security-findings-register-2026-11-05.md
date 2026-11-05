# Session 7 — Security findings register

**Date:** 2026-11-05 · **Branch:** `arena/bc854844-wmpc` · **Code:** HEAD `c5444309` (backend and frontend code identical to `e035fadc`).
**Release status:** NOT_PRODUCTION_CERTIFIED (unchanged). This register records findings and recommendations. **Nothing in it is approved, applied or deployed.**

Severity scale: **Critical** (exploitable now, cross-tenant or financial loss), **High** (material weakness that a single failure can expose), **Medium** (defence-in-depth or process gap), **Low** (hygiene). Status values: `FIXED-ON-BRANCH`, `OPEN`, `OPEN-OWNER-DECISION`, `PROPOSAL-ONLY`, `NOT-VERIFIED`.

Evidence paths are relative to `docs/ops/evidence/session7/` unless stated.

---

## SEC-01 — Runtime role has full DML on every public relation, including ledgers and audit tables

- **Severity:** High
- **Status:** OPEN-OWNER-DECISION
- **Evidence:** `docs/ops/evidence/session7/privilege/runtime_privileges_t_s5_head.json`; probe `docs/ops/evidence/session7/privilege/runtime_privileges.mjs` (catalog SELECTs only).
  - `wmpc_runtime`: not superuser, no BYPASSRLS, no CREATEDB/CREATEROLE, not login-capable. No CREATE on schema `public`.
  - SELECT, INSERT, UPDATE, DELETE on **866** relations in `public`. No TRUNCATE, REFERENCES or TRIGGER.
  - 141 tables have FORCE RLS; 837 have RLS enabled.
- **Impact:** Table-level privilege is broad. Protection for ledger and audit rows depends on RLS policies (SEC-03) and on application code, not on the grant model.
- **Mitigating facts:** Not superuser; no BYPASSRLS; no TRUNCATE; no CREATE on `public`; `_prisma_migrations` DML is the only table-level finding that a test asserts (SEC-02).
- **Recommended next action:** (1) Restrict DELETE and UPDATE at the grant level on append-only tables (`audit_logs`, `wallet_ledger`, `escrow_ledger`, `gift_card_payment_ledger`, `flight_ledger_entries`, `financial_domain_events`, `security_audit_events`) after confirming by test which statements the application needs. (2) Adopt the parked immutability migration (SEC-04). Both changes need owner approval and must not edit verified migrations.

## SEC-02 — Runtime role can read and write Prisma's migration ledger (`_prisma_migrations`)

- **Severity:** Medium (High if the ledger is ever used as evidence of schema state)
- **Status:** OPEN-OWNER-DECISION (candidate fix verified on disposable DB only; not applied)
- **Evidence:**
  - `securityAndDisasterRecoverySession5.test.ts` line 86–106 asserts `wmpc_runtime` is denied on `SELECT count(*) FROM "_prisma_migrations"`.
  - Fresh run on `t_s5_head` (this session): test fails with `promise resolved "Result{ command: 'SELECT', …}" instead of rejecting` (`docs/ops/evidence/session7/security5-t_s5_head-run1.log`).
  - Mechanism and candidate: `docs/ops/runtime-role-ledger-remediation-2026-11-05.md`; candidate `docs/ops/proposals/20261105120000_runtime_role_ledger_revoke.proposal.sql`.
- **Impact:** The runtime role could alter migration checksums or history. Migration integrity relies on an operator not doing that.
- **Recommended next action:** Owner chooses Option A (additive revoke migration) or Option B (runbook). Option A requires a CI check that no later migration re-grants on this table. Per-environment grant state is still unknown (production and staging not checked). Do not edit the 40 earlier grant migrations (checksum change).

## SEC-03 — Tenant policies allow a session to escalate to cross-tenant read by setting one GUC

- **Severity:** High (defence in depth against SQL-level compromise; cross-tenant read of audit data)
- **Status:** OPEN-OWNER-DECISION
- **Evidence:**
  - `docs/ops/evidence/session7/privilege/fn_def.mjs` output: `app_is_super_admin()` is `SELECT current_setting('app.platform_role', true) = 'SUPER_ADMIN'`.
  - `audit_logs` policy `tenant_isolation` (cmd ALL, role `wmpc_runtime`) includes `OR app_is_super_admin()` in USING and WITH CHECK.
  - `docs/ops/evidence/session7/privilege/superadmin_probe.mjs` (rolled back, no data written), run this session on `t_s5_head` as `wmpc_runtime` with no tenant context:
    - `audit_logs` rows visible with no context: **21**.
    - After `SET LOCAL app.platform_role = 'SUPER_ADMIN'` (no other change): `app_is_super_admin()` = true; rows visible: **1135**.
- **Impact:** Any SQL that the application runtime can execute can set `app.platform_role` and read every tenant's audit rows. The application-level guard is therefore only as strong as the code that sets the GUC. The same pattern appears in the tenant policies on the financial ledger tables.
- **Recommended next action:** Owner review of the super-admin model. Candidate direction: derive super-admin from database role membership (`pg_has_role(current_user, '<super-admin role>', 'MEMBER')`) or from a session token verified by a SECURITY DEFINER function, instead of a settable GUC. Requires a migration (approval, checksum rules) and full RLS test coverage. Do not change the function in this session.

## SEC-04 — Financial ledger immutability is not enforced in the database

- **Severity:** High (financial record integrity)
- **Status:** OPEN-OWNER-DECISION (migration parked deliberately)
- **Evidence:**
  - `backend/prisma/pending/README.md` (parked, not applied): the migration makes `wallet_ledger`, `marketplace_funding_entries`, `escrow_events`, `settlement_audit_entries`, `vendor_settlement_triggers`, `vendor_delivery_confirmations` and `audit_logs` append-only, and column-guards several financial tables. It explicitly does **not** guard `escrow_ledger` or `vendor_settlements.net_amount`.
  - Commit `2ebfca0f` message: "park ledger immutability … applying it breaks 19 finance suites on the shared test DB".
  - `docs/ops/evidence/session7/privilege/audit_ledger_guards_t_s5_head.json`: 72 audit/ledger/log tables matched; only `security_audit_events` has a guard trigger (`security_audit_events_immutable`). `wallet_ledger`, `escrow_ledger`, `gift_card_payment_ledger`, `flight_ledger_entries` and `audit_logs` have an UPDATE and DELETE policy for `wmpc_runtime`.
  - `flight_ledger_entries` and `gift_card_payment_ledger` are **not named** in the parked migration (grep: 0 matches).
- **Impact:** Posted financial rows can be updated or deleted by any runtime session in tenant scope, and by super-admin sessions across tenants (SEC-03). Protection is application-code only.
- **Recommended next action:** (1) Owner approves the test-isolation refactor that the README describes (unique fixture IDs, no deletes of protected tables). (2) Extend the parked migration's coverage to `flight_ledger_entries` and `gift_card_payment_ledger` after review (requires the same isolation work). (3) Apply via the normal migration path only after a fresh-database run of the finance set. No change in this session.

## SEC-05 — Audit-log API: anonymous reads and any-user DELETE

- **Severity:** High (before fix)
- **Status:** FIXED-ON-BRANCH (commit `2ebfca0f`, already on `origin/arena/bc854844-wmpc`); not yet on `origin/main`.
- **Evidence:** commit message of `2ebfca0f`; `backend/tests/auditLogAccessDb.test.ts` (run this session on `t_s5_head`: passed; see `security-files-t_s5_head-summary.txt`).
- **Residual:** The DB-level DELETE permission from SEC-01 still exists; the fix is API-level.
- **Recommended next action:** Keep the test; carry the fix to `main` through the normal review path (owner decision D-14).

## SEC-06 — Assistant turns could be bound to another tenant's session

- **Severity:** High (before fix)
- **Status:** FIXED-ON-BRANCH (`30f117a8`, `a34151c6`; both not on `origin/main`).
- **Evidence:** `backend/tests/assistantSessionOwnershipDb.test.ts` (run this session: passed). Earlier full-suite runs (Session 5) also passed this area.
- **Recommended next action:** Carry to `main` with the other branch fixes.

## SEC-07 — Refresh tokens: a stolen token that rotates first keeps a session alive

- **Severity:** High
- **Status:** PROPOSAL-ONLY (no code change; owner policy decision required)
- **Evidence:**
  - `docs/ops/refresh-token-family-revocation-analysis-2026-11-05.md` (gap T2).
  - `docs/ops/refresh-token-implementation-proposal-2026-11-05.md` §9 (owner decisions) and §10 (migration and rollback).
  - Run this session on `t_s5_head`: `refreshTokenSessionDb.test.ts` passes; `refreshTokenFamilyPolicyDb.test.ts` has 4 active passes and 5 PENDING specifications (skipped by design).
- **Impact:** After reuse of a rotated token, the legitimate holder and the attacker are not separated; reuse outside the grace window does not revoke the family, so a session can persist for up to 7 days without a signal.
- **Recommended next action:** Owner approves the policy in §9 (family revocation direction, grace window 5–30 s, race handling). Only then implement behind a flag (`REFRESH_FAMILY_REVOCATION`, default off). The test at `refreshTokenSessionDb.test.ts` line 113 asserts a newer token still works after reuse; changing it needs explicit approval.

## SEC-08 — Test default database URL points at the shared local PostgreSQL server

- **Severity:** Medium (operational hazard)
- **Status:** OPEN
- **Evidence:** `backend/tests/setup.ts` line 7: default `DATABASE_URL` points at `localhost:5432/wmpc_test` with a development credential (redacted here). Port 5432 is the shared local `wmpc` server, which must not be written to. DB suites are gated by `WMPC_RUN_DB_TESTS=1` (`tests/dbGate.ts` line 45), so the default is inert unless that flag is set.
- **Impact:** Running DB suites with the flag set and without an explicit `DATABASE_URL` writes to whichever server listens on 5432. The development credential is in the repository.
- **Recommended next action:** Make `dbGate` refuse any database whose name does not match an explicit test pattern, and remove the default URL for DB-gated runs. Engineering change; needs approval for the shared-tests path. This session always set `DATABASE_URL` explicitly to a 5433 clone.

## SEC-09 — Queue behaviour is verified only against an in-repo emulator

- **Severity:** High (for production readiness of notification and payout delivery)
- **Status:** OPEN (evidence gap)
- **Evidence:**
  - CI runs queue tests with `node scripts/miniredis.mjs` (`.github/workflows/ci.yml` lines 253, 615, 733). The script header says it is a "DEVELOPMENT/EVIDENCE tool … Production must use a real Redis/Valkey server."
  - This session: Redis on port 6379 was that emulator (`ps`: `node scripts/miniredis.mjs`). `redis-cli` is not installed.
- **Impact:** No pipeline evidence shows BullMQ delivery semantics on a real Redis or Valkey (persistence, eviction, reconnect, Lua behaviour). Queue-related production claims are unverified.
- **Recommended next action:** Owner/ops: provide a real Redis or Valkey instance for a disposable run of the notification and payout suites, and record the result. Until then, state the limitation everywhere queue behaviour is discussed.

## SEC-10 — Shared notification queue across concurrent DB test files

- **Severity:** Medium (test reliability; can hide delivery defects)
- **Status:** OPEN (mechanism demonstrated; causal link to observed failures not proven)
- **Evidence:** `docs/ops/session-7/01-technical-investigation-2026-11-05.md` §5; `docs/ops/evidence/session7/queue_interference.json` (drain removed a pending job of another producer: waiting 3 → 0; two workers from other files consumed all 10 jobs of a third producer, 5 and 5). Source: `tests/dbGate.ts` line 309; `tests/notificationQueueDeliveryRlsDb.test.ts` (drain and worker start in `beforeAllDb`).
- **Recommended next action:** Per-file queue namespace (requires changing `assertTestQueueNamespace` which currently accepts only the exact name `test`), in a separate, tested commit. Owner approval (D-12).

## SEC-11 — Vendor settlement amount fields not protected at DB level

- **Severity:** Medium
- **Status:** OPEN-OWNER-DECISION
- **Evidence:** `backend/prisma/pending/README.md`: "Deliberately NOT guarded: `vendor_settlements.net_amount` and `refund_adjustment` (rewritten by the refund flow)".
- **Recommended next action:** Owner decides whether the refund flow should write compensating rows rather than rewrite these fields. Part of SEC-04 scope.

## SEC-12 — Fingerprint pins: six mismatches, one pinned-file runtime break

- **Severity:** Medium (process; pin 3 is a functional defect in the pinned file)
- **Status:** OPEN-OWNER-DECISION (no pin changed or approved)
- **Evidence:** `docs/ops/fingerprint-approval-register-2026-11-05.md`; pinned sources are unchanged between `6de6645d` and `origin/main` (checked this session: 0 changes), so the six mismatches also apply to `main`.
- **Recommended next action:** Individual approvals (decision register D-03). Pin 3 (`event.service.ts`) only as a repair with its regression test.

## SEC-13 — Stats-less vendor dashboard fails completely on partial data

- **Severity:** Low
- **Status:** OPEN
- **Evidence:** `frontend/src/app/vendor/products/page.tsx` line 111 reads `stats.totalViews` without a guard; reproduced by `VendorCatalog.test.tsx` (FE-13 to FE-15 in `02-frontend-failure-classification-2026-11-05.md`).
- **Recommended next action:** Owner approval, then a guarded render in a separate commit with a test.

## SEC-14 — Prisma migration compatibility not verified with the native engine

- **Severity:** High (for any production deployment claim)
- **Status:** NOT-VERIFIED
- **Evidence:** `docs/ops/prisma-migrate-deploy-verification-2026-11-05.md` (Session 1–3). Session 7 check: the installed Prisma CLI 6.19.3 expects engines commit `c2990dca…` and the WASM schema engine `@prisma/schema-engine-wasm@7.1.1-3.c2990dca…` is published on npm; the native binary host is not reachable from this sandbox. Previous attempts recorded in the Session 1–3 report (adapter 6.19.3 fails on the `name` column; adapter 7.1.0 needs a patched statement splitter).
- **Recommended next action:** Run native `prisma migrate deploy` on a runner with access to the Prisma binary host, against a disposable database, and record the result. Do not claim compatibility before that.

---

## SEC-15 — Development database credential appears in committed documents and the portal

- **Severity:** Low (development credential; exposure risk if the same credential is used anywhere else)
- **Status:** OPEN (no change made; historical records preserved)
- **Evidence (Session 7, corrected in Session 8):** the Session 7 text quoted the credential literal here and stated "7 occurrences" and "The Session 7 documents redact it". Both were wrong: this entry quoted the literal, and a Session 8 re-run (`git grep -n` for the literal at `HEAD -- docs`) found 25 lines in 9 committed files, including `docs/ops/ci-workflow.yml`, `docs/ops/dashboard-audit-2026-10-19.md`, `docs/ops/dr-full-catalog-drill-2026-08-14.md`, `docs/ops/force-rls-cutover-evidence-2026-08-14.md`, `docs/ops/embedded-pg-evidence-2026-08-12.md`, `docs/archive/SESSION_35_AUDIT.md`, `docs/ops/session-7/04-security-findings-register-2026-11-05.md` (this file, quotation removed in Session 8), and the generated `docs/portal/index.{html,json}`. The literal is deliberately not reproduced in this document.
- **Impact:** Credential is for the local test server. It is not evidence that any shared or production system uses it. Its presence in the portal makes it visible to anyone with portal access.
- **Recommended next action:** Owner confirms the credential is used only for local disposable databases. If so, accept it as known. If not, rotate it on the affected system. Do not edit historical records; any change needs owner approval and a dated note.
- **Owner:** engineering + owner (confirmation).
- **Session 8 update (2026-11-05):** Validity established on the disposable clone only: the credential authenticated to the local disposable database on 127.0.0.1:5433 during Session 8 probes. Not tested against the shared database (5432) or any production system. The detect-secrets scanner flags the credential as Basic Auth Credentials in six current repository files; gitleaks (the CI scanner, `.github/workflows/ci.yml` job `secret-scan`) could not be run in this sandbox and its detection of this value is UNVERIFIED. Severity re-rating to High is recommended, pending owner decision D-22 (`docs/ops/session-8/02-sec-15-credential-exposure-2026-11-05.md`). Status remains OPEN. No rotation has been performed.

## Summary by severity

| Severity | Open | Fixed on branch (not on `main`) |
|---|---|---|
| Critical | 0 | 0 |
| High | 6 — SEC-01, SEC-03, SEC-04, SEC-07, SEC-09, SEC-14 | 2 — SEC-05, SEC-06 |
| Medium | 5 — SEC-02, SEC-08, SEC-10, SEC-11, SEC-12 | — |
| Low | 2 — SEC-13, SEC-15 | — |

Open total: 6 High + 5 Medium + 2 Low = 13. Fixed on branch: 2. Total register entries: 15.

## What this register does not establish

- It is not a penetration test. Findings come from catalog inspection and probes on a disposable clone.
- SEC-03 was demonstrated on a clone with the Session 5 migration set. Production behaviour, and whether production sets `app.platform_role` in the same way, are not verified.
- No environment other than the disposable clone was inspected for grants (see SEC-02).
