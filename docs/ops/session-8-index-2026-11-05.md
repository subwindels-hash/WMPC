# Session 8 — Index (2026-11-05)

**Status: DRAFT. Release status NOT_PRODUCTION_CERTIFIED (unchanged).**
Branch `arena/bc854844-wmpc`, base HEAD `25c9d5da`. Session 8 pushed nothing, deployed nothing, migrated no shared or production database, rotated no credential, and changed no release-gate or backlog status.

## What Session 8 found (short)

1. **Critical — super-admin and tenant forgery.** A `wmpc_runtime` session can set `app.platform_role` and `app.tenant_id`. Policies on 837 tables trust those settings. The runtime role then reads and writes other tenants' rows and obtains super-admin visibility. Reproduced on a disposable clone; all probes rolled back. Open; design needs approval (D-21).
2. **High — owner bypass.** 696 of the 837 tables are not FORCE RLS on the clone. Their FORCE statements exist only in an out-of-band script. Production state unknown.
3. **High — runtime isolation is voluntary** when the connection login owns the tables (`RESET ROLE` escapes). Production login unknown.
4. **No privilege-level fix exists** for the placeholder setting on PostgreSQL 17 (tested; `SET` still allowed after `REVOKE`).
5. **SEC-15 development credential is valid** on the disposable clone. Not tested on shared or production servers. Not rotated (D-22).
6. **Pooling is safe today** for transaction-local settings; a session-level setting would leak. Guardrail missing.

Production certification remains blocked. Passing local tests do not establish production readiness.

## Deliverables

| # | Deliverable | Path |
|---|---|---|
| 1 | Authorization boundary investigation (findings AUTHZ-01 to AUTHZ-15, options, D-21) | `docs/ops/session-8/01-authorization-boundary-investigation-2026-11-05.md` |
| 2 | SEC-15 development credential report (validity, scanners, redaction, rotation procedure, D-22) | `docs/ops/session-8/02-sec-15-credential-exposure-2026-11-05.md` |
| 3 | Test and verification record (completed, failed, blocked, awaiting approval, not tested) | `docs/ops/session-8/03-test-and-verification-record-2026-11-05.md` |
| 4 | Regression test specification (3 active, 7 pending) | `backend/tests/authzBoundarySession8.test.ts` |
| 5 | Reproducible probes and outputs | `docs/ops/evidence/session8/authz/` |
| 6 | SEC-15 guard evidence and detect-secrets summary | `docs/ops/evidence/session8/sec15/` |
| 7 | SEC-15 ratchet guard and baseline | `scripts/audit/check-dev-credential-literal.mjs`, `scripts/audit/dev-credential-baseline.txt` |
| 8 | Session 7 register correction (literal removed; dated update) | `docs/ops/session-7/04-security-findings-register-2026-11-05.md` |

## Test results in brief

- Active authorization tests: **3 passed**. Pending: **7 skipped** (by design). With pending tests forced on: **7 failed** with the defect's own messages (`authz_pending_enabled_FAILS_EXPECTED.log`).
- SEC-15 guard: **exit 0** on the repository; **exit 1** on a canary; **exit 0** on a clean tree. Hosted CI **not verified**.
- Related existing tests: **50 passed** (2 files).

Full results and what was not run: `docs/ops/session-8/03-test-and-verification-record-2026-11-05.md`.

## Decisions requested (none approved)

| ID | Decision |
|---|---|
| D-21 | Threat model (T1 application bug only, or T1 and T2 SQL-level compromise) and the authorization design (Option A tenant binding, Option B platform login) |
| D-22 | SEC-15: rotation scope (a–b), historical documents (c), history handling (d), severity (e) |
| D-23 | Read-only production RLS, role and login census |
| D-24 | Non-owner application login role in each environment |

## Next steps (in order, each separately approved where required)

1. Owner decides D-21 to D-24. No implementation before that.
2. Containment without design change: FORCE RLS on staging after approval; non-owner login; CI census of migrations against the cutover script.
3. Remove the null-tenant super-admin escalation and the anonymous platform context (AUTHZ-06, AUTHZ-08), each with tests.
4. Classify all platform-context call sites (report 01, section 6) and audit the 41 raw-SQL call sites (AUTHZ-12; static audit completed in Session 9).
5. Design and implement the approved authorization mechanism; enable the pending tests; confirm all ten pass on a fresh database and on one with existing data.
6. Then return to the Session 8 priorities 3 to 8 (fingerprints, runtime-role Options A/B, refresh-token rotation, financial reliability, frontend and CI, branch reconciliation).

Earlier context: `docs/ops/session-7-index-2026-11-05.md`.
