# Global Logistics — Security Release-Gate Report

**Date:** 2026-11-05 · **Branch:** `arena/0efdb6e5-wmpc` (uncommitted, unmerged)
**Overall decision: DO NOT MERGE / DO NOT DEPLOY.** F-02, F-04 and F-06 are now
closed with local evidence; F-03 is substantially remediated but not exhaustively
closed. Independent review and remote CI remain outstanding.
All fail-closed controls are preserved: country-admin provisioning disabled,
agents unverified/unavailable, assignment disabled, global wallet/payouts unimplemented.

## Gate summary

| # | Gate | Status | Evidence |
|---|------|--------|----------|
| 1 | Country-admin password-reset / auth / session revocation | **PASS** (F-02 closed) | `countryAdminAuthSecurity.db.test.ts` — 8 tests incl. multi-instance revocation |
| 2 | Full platform + webhook authorization audit | **PARTIAL — remediated, residual NOT TESTED** (F-03) | 236-file inventory (`ROUTE_AUTHORIZATION_INVENTORY.md`); 27 internal CRUD surfaces locked down; negative tests pass |
| 3 | Historical wallet-credit reconciliation | **PASS (local, read-only); production NOT TESTED** | `wallet-credit-reconciliation.sql`: 0 suspect credits in disposable DB |
| 4 | Audit-store immutability | **PASS** (F-04 closed) | `auditImmutability.db.test.ts` (4) + updated `auditLogAuthorization.db.test.ts` |
| 5 | ISO country/currency validation | **PASS with limitations** | `isoReference.ts` unit + DB tests; ICU-dependent (F-05) |
| 6 | Migration privilege-restoration regression | **PASS** | `migrationPrivilegeRegression.db.test.ts` |
| 7 | Migration rollback / recovery rehearsal | **PASS (separate instance); production tooling BLOCKED** (F-06) | `global-logistics-restore-rehearsal.mjs` executed: restore into second cluster + smoke tests pass |
| 8 | Independent security-review evidence pack | **BLOCKED** | This report is the pack; no independent sign-off |
| 9 | Local tests + remote CI | **Local PASS (97/97); remote CI BLOCKED** | Fresh-DB run 87/87 on the DB-gated subset; CI needs a reviewed push, intentionally not performed |

## Findings

### F-01 — Unauthenticated audit-log disclosure & deletion (CRITICAL) — REMEDIATED (previous milestone)
- `GET /api/v1/audit-logs/*` was anonymous; `DELETE` needed any account. All routes now admin-only, DELETE removed. Regression: `auditLogAuthorization.db.test.ts`. Residual: historical exposure cannot be reconstructed.

### F-02 — Access-token revocation (MEDIUM) — CLOSED
- **Was:** password reset revoked refresh tokens only; stateless access tokens (15 m) survived.
- **Design chosen:** per-user `auth_token_version` (migration `20261105103000_auth_token_version`) embedded as a `tokenVersion` claim at issuance (login, 2FA completion, refresh rotation). The auth middleware — which already reads the user row on every request — rejects missing/mismatched versions with `401 TOKEN_REVOKED`. **No legacy fallback**: every pre-F-02 token is invalid; users sign in again (documented rollout impact).
- **Bump points:** password reset, password change, any account-status change, any role change (`auth.service.ts`, `user.service.ts`).
- **Multi-instance/cache:** there is no token cache anywhere; each instance reads the version from PostgreSQL per request, so revocation is immediately consistent across instances — proven by a two-server test (`countryAdminAuthSecurity.db.test.ts`). A pre-reset token now returns 401 on both instances; a version-less legacy token is rejected.
- **Performance/availability:** zero added queries (the user-row read already existed; one extra integer column/comparison). PostgreSQL outage already broke authentication before this change; no new dependency. Suspension and demotion were already effective immediately via the same row read and remain so.
- **Alternatives rejected:** server-side session allowlist (extra write/read per request, new state to replicate) and short-TTL-only (leaves a revocation window). Token-version gives immediate revocation at no extra round-trip.
- **Residual risk:** tokens for accounts whose version is bumped by *direct DB writes* are handled (version is DB state), but an attacker with DB write access is out of scope. OAuth-issued sessions share `issueSessionForUser` and carry the version.

### F-03 — Platform authorization audit (HIGH) — SUBSTANTIALLY REMEDIATED, NOT EXHAUSTIVELY CLOSED
- **Method:** static inventory of all 236 route files / 2,276 routes (`docs/ROUTE_AUTHORIZATION_INVENTORY.md`), tracing pre-guard routes into controllers/services. Most pre-guard GETs are intentional public catalog/storefront reads.
- **Critical pattern found:** 27 generated internal CRUD surfaces (`apiKey`, `assessmentResult`, `b2bAccount`, `b2bQuote`, `asset*`, `attackPrediction`, `apiGateway`, `appReview`, AB-test/AI-admin resources, etc.) exposed **anonymous reads** — including `api_keys.key_hash`, per-user assessment results, and B2B account data — and mutations to **any authenticated user** (no RBAC/ownership). No frontend/mobile consumer exists for any of them.
- **Remediation:** all 27 now require `authenticate` + `requireRoles('ADMIN','SUPER_ADMIN','CONTROL_ADMIN')` for every route. Regression: `platformAuthorization.db.test.ts` (anonymous 401, customer 403 on read/create/delete, admin passes guard) over a representative sample.
- **Webhook tracing:** delivery webhook = HMAC-verified before processing with replay dedupe (accepted); gift-card merchant API = merchant-credential middleware (accepted); WhatsApp/Telegram/payment webhooks rely on provider signatures in controllers — **signature-verification depth NOT TESTED per provider**.
- **Residual / NOT TESTED:** service-level ownership checks inside the other ~200 route files (guard presence ≠ correct ownership logic), SMM reseller API-key handling, per-provider webhook secret storage/rotation, workers/jobs authorization. Country-admin provisioning must remain disabled until a deeper per-service audit is independently reviewed.

### F-04 — Audit immutability (HIGH) — CLOSED
- **Design (migration `20261105104000_audit_logs_immutability`):** separates immutable evidence (`action_type`, `entity_type`, `entity_id`, `user_id`, timestamps) from mutable personal data (`ip_address`, `device_info`). DELETE is always rejected; UPDATE is rejected except inside `anonymise_audit_log_personal_data(user_id)` (SECURITY DEFINER), which sets a transaction-local GUC the guard trigger requires and may only null the two personal-data columns with all evidence byte-identical. `wmpc_runtime` also loses UPDATE/DELETE privileges (migration + runner exception re-applied after blanket grants).
- **GDPR fit:** `audit_logs` is RETAIN-disposition (never auto-erased); anonymisation is a manual/DPO action via the function, scrubbing network identifiers while preserving actor accountability. Inserts (normal audit writes) are unaffected — proven.
- **Tests:** `auditImmutability.db.test.ts` — privilege absence, evidence update/delete rejection, insert success, function scrub (evidence + actor preserved), and evidence-change rejection even with the GUC set.
- **Residual risk:** a principal holding the runtime DB role could set the GUC and null IP/device columns (personal data only, never evidence); table-owner/superuser access is governed outside the DB. Global-logistics and security audit trails were already trigger-protected.

### F-05 — ISO validation ICU dependence (LOW) — ACCEPTED LIMITATION
ICU/CLDR version-dependent; no country↔currency association or exponent checks. No payment calculation consumes rates yet.

### F-06 — Recovery rehearsal (MEDIUM) — CLOSED for rehearsal; production backup tooling BLOCKED
- **Procedure (now in-repo):** `backend/scripts/pg-evidence/global-logistics-restore-rehearsal.mjs` — checksummed server-side COPY backup → **separate embedded PostgreSQL instance** (own cluster, port 55434) → full migration run (145 migrations incl. F-02/F-04) → load with FK triggers deferred → sequence realignment → verification → app smoke tests.
- **Executed evidence:** all 7 backed-up tables restored with matching row counts (users 109, grants 19, agents 26, rates 30, registry audit 88, audit_logs 119); RLS on 4 registry tables, 4 registry/audit triggers, runtime DELETE on registry audit = false, runtime UPDATE on audit_logs = false, `auth_token_version` column present, 0 orphan grants, sequences realigned (agent seq 29); smoke suites (`legacyCourierSecurity`, `auditImmutability`) pass against the restored instance (5/5).
- **Rollback limitations (unchanged):** migrations are forward-only; the `LOGISTICS_COUNTRY_ADMIN` enum value cannot be dropped safely; production rollback = restore from backup per this procedure, rehearsed on representative data. Production backup itself (pg_dump/pg_basebackup/PITR or provider snapshots) is **not** provided by this sandbox and remains a production gate.

### F-07 — Pre-existing delivery workflow DB test failure (informational)
`deliveryWorkflow.db.test.ts` fixture `setval()` fails under `wmpc_runtime` (sequence UPDATE not granted) on local and fresh DBs; pre-existing and unrelated. Also: ad-hoc single-file `tsc` invocations show pre-existing Express `Request` augmentation errors; the project's own checks used here are ESLint (clean) and the frontend `tsc` (clean). A full backend build was not run.

## Regression evidence (this milestone)
- Local gate suite: **97/97 pass** (11 files). Baseline was 91/91; +6 explained: F-04 suite (4), F-03 negative-authorization suite (1), F-02 multi-instance test (1). The former F-02 "KNOWN LIMITATION" test was flipped to assert immediate revocation (401).
- Fresh disposable DB: 145 migrations apply cleanly; DB-gated subset **87/87 pass** (excludes `migrationPrivilegeRegression`, which needs a pre-seeded audit row, and offline-only files).
- Backend ESLint clean on all changed files; frontend `tsc --noEmit` clean; Prisma schema check clean; `git diff --check` clean.

## Outstanding before merge (unchanged stance)
F-03 residual per-service ownership audit + webhook secret review · independent security review (Gate 8) · remote CI evidence (Gate 9) · production wallet reconciliation run (Gate 3) · production backup/PITR implementation (Gate 7). Until then: **do not merge, deploy, provision country administrators, or enable verification/availability/assignment/wallets/payouts.**

---

## Maintenance update — 2026-11-05 (quality & access-control pass)

**Production readiness: NOT READY — unchanged.** No merge, deployment, provisioning or activation performed.

### Completed in this pass
- **Task 1 (route review):** Inventory regenerated with mounts resolved (233/236) and post-remediation guards. One further concrete finding fixed: `GET /recommendations/for-you/:userId` was anonymous and returned personalised picks derived from *any* user's browsing history (the frontend even hard-coded user `1`). It now requires authentication with self-or-admin enforcement in the controller; the frontend component uses the signed-in user's id and token, and anonymous visitors receive no personalised picks. Public product-similarity endpoints remain public by design. New regression suite: `recommendationAuthorization.db.test.ts` (anonymous 401, other-user 403, self 200, admin 200). Remaining pre-guard endpoints were triaged as by-design public/auth/webhook surfaces with their own authentication (API keys, HMAC, provider tokens) — see inventory.
- **Task 2 (audit retention):** Confirmed historical evidence is unchanged (append-only triggers + privilege design hold; no audit rows were modified by this work). Added a privilege assertion: `anonymise_audit_log_personal_data` is executable by `wmpc_runtime` and **not** by PUBLIC, and remains the only update path. `auditImmutability.db.test.ts` now 5 tests, all passing.
- **Task 3 (integration reliability):** Documented in `docs/INTEGRATION_RELIABILITY_REVIEW.md` (delivery/payment/merchant/reseller: auth config, validation, dedupe, error handling, credential procedures, coverage). No provider contacted, no credential touched. Offline integration suites re-run as evidence: telegram/WhatsApp webhook, payment adapter verification, delivery engine — **79/79 pass**.
- **Task 4 (recovery documentation):** `docs/PRODUCTION_RECOVERY_REQUIREMENTS.md` now records production backup requirements, retention policy, RPO/RTO targets and the rehearsed restore procedure. **Production recovery readiness remains BLOCKED** until an authorized production-equivalent rehearsal is completed.

### Test results (this pass)
- Local gate suite: **99/99 pass** (12 files; 97 previous + 1 new audit-privilege test + 1 recommendation-authorization test).
- Offline integration suites: **79/79 pass** (5 files).
- Backend ESLint clean on changed files; frontend `tsc --noEmit` clean; `git diff --check` clean.

### Status summary
- **PASS:** Gates 1, 4, 5, 6; F-02; F-04; Task 2 confirmations; Task 3 documentation + offline evidence.
- **FAIL:** none newly found in this pass.
- **BLOCKED:** Gate 7 production recovery readiness; Gate 8 independent review; Gate 9 remote CI (requires a reviewed push, not performed).
- **NOT TESTED:** per-service ownership depth across all remaining route files; provider-side webhook behaviour and credential rotation rehearsals; proxy log-scrubbing for body-carried API keys; production wallet reconciliation data; `deliveryWorkflow.db.test.ts` end-to-end (pre-existing F-07 fixture failure).

Until the BLOCKED/NOT TESTED items are closed: **do not merge, deploy, provision country administrators, or enable verification/availability/assignment/wallets/payouts.**

---

## Reconciliation with `main` — 2026-11-05

The branch was 1,134 commits behind `main`, and `main` had independently fixed
several issues this branch also addressed. Merge performed on the branch (not a
rebase) so both histories are preserved.

**Where `main` won:** `auditLog.controller.ts` now derives the audit actor from
the authenticated token (`req.user`), never from the request body — strictly
stricter than this branch's version, so `main`'s implementation is kept.
`main`'s route ordering (`/recent`, `/summary/*` before `/:id`) is kept.

**Where this branch's stricter behaviour is kept:**
- `auditLog.routes.ts` and `apiKey.routes.ts` require an administrator
  (`ADMIN` / `SUPER_ADMIN` / `CONTROL_ADMIN`). `main`'s D-25 test asserted that
  any authenticated user — including `CUSTOMER` — may read API-key metadata;
  that expectation was updated to 403 for non-admins. This is a deliberate
  tightening, consistent with F-03.
- F-02 token versioning, F-04 database-level audit immutability, and the global
  logistics surface are unchanged by the merge.

**Test-suite adaptations required by the merge:**
- 13 suites signed access tokens without the F-02 `tokenVersion` claim and were
  updated to carry it (the mocked-identity suites instead expose
  `auth_token_version` on the mocked user).
- 9 suites deleted `audit_logs` rows in teardown. F-04's trigger refuses DELETE
  for **every** role, so those statements were removed; audit fixtures are
  retained by design.

**Verified after the merge (local):** gate suite 99/99 (12 files); adapted
suites green — `auditLog`, `auditLogAccessDb`, `apiKeyExposureD25`,
`authProvidersDb`, `assistantGroundingDb`, `eventTicketCleanupRlsDb`,
`eventUpdateWebsiteSyncDb`, `paymentGatewayWebhookRlsDb`,
`windelsPaymentLifecycleAuditRlsDb`, `assistantKnowledgeDb`,
`assistantReleaseSecurityDb`, `authFoundation`, `authPortalDb`,
`livestreamSessionEndToEnd`, `paymentAndSettlementHttpApiRlsDb`,
`productReactionsRlsDb`, `smsHttpDb`, `vendorPayoutHttpApiRlsDb`,
`countryAdminAuthSecurity`, `authzHeaderContainmentD25`; ESLint clean on all 62
changed TypeScript files; frontend `tsc --noEmit` clean.

**NOT TESTED:** `notificationQueueDeliveryRlsDb` (requires Redis; sandbox has no
Redis — `ECONNREFUSED 6379`), the full 499-file backend suite, hosted CI, and
provider-side behaviour. Independent security review (Gate 8) and remote CI
(Gate 9) remain **BLOCKED**; production recovery readiness remains **BLOCKED**.
