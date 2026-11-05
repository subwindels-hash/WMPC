# Session 9 — Index: authorization design and security remediation (2026-11-05)

**Status: DRAFT. Release status NOT_PRODUCTION_CERTIFIED (unchanged).**
**Classification (owner's assessment, recorded):** CRITICAL SECURITY BLOCKER. The owner decided not to change the blocker register wording (2026-11-05), so this index records the assessment without editing the register.
Branch `arena/bc854844-wmpc`. D-21 (authorization redesign) remains **design-only**. D-25 containment is implemented in application code only (commits `b9a3491f`, `4340388e`; record 04). No migration, no database change, no push, no deployment, no credential rotation, no change to release-gate status.

## Scope (owner direction)

Session 9 is exclusively authorization redesign and security remediation. No marketplace or feature work. Remediation steps are separately approved, separately tested, and separately committed.

## Deliverables

| # | Deliverable | Path |
|---|---|---|
| 1 | Threat model, actors, trust boundaries, guarantees G1–G9 | `docs/ops/session-9/01-threat-model-and-trust-boundaries-2026-11-05.md` |
| 2 | Design options (dedicated identities, verified proof, role boundaries), target role hierarchy, remediation sequence S0–S7, FORCE and history reconciliation, workers, D-24 requirement | `docs/ops/session-9/02-authorization-design-options-2026-11-05.md` |
| 3 | Static audit results: raw SQL (41 calls, 0 interpolated), pre-auth routes (320 candidates), header trust, API keys, findings AUTHZ-16 to AUTHZ-19 | `docs/ops/session-9/03-static-audit-results-2026-11-05.md` |
| 4 | Session 8 report addendum (new findings, corrected raw-SQL count) | `docs/ops/session-8/01-authorization-boundary-investigation-2026-11-05.md` (section 11) |
| 5 | SEC-15 owner inventory and rotation runbook (treated as compromised; no action) | `docs/ops/session-8/04-sec-15-owner-inventory-and-rotation-runbook-2026-11-05.md` |
| 6 | Evidence: static classifiers, pre-auth scans, HTTP probes | `docs/ops/evidence/session8/static/`, `docs/ops/evidence/session8/http/` |
| 7 | D-25 record: header containment (AUTHZ-16/18), API-key containment (AUTHZ-17), consumer audit, residuals, pins | `docs/ops/session-9/04-d25-header-containment-and-api-key-exposure-2026-11-05.md`; evidence `docs/ops/evidence/session9/d25/` |
| 8 | D-27 design and regression-test plan: API-key authorization model, findings AUTHZ-20 to AUTHZ-23, Options A/B/C, phased plan with approval gates, census design, test matrix. **Design only; no code, migration or database change** | `docs/ops/session-9/05-d27-api-key-authorization-design-and-test-plan-2026-11-05.md`; evidence `docs/ops/evidence/session9/d27/` (mock-backed reproduction probe, source and run log) |

## New findings in Session 9

| ID | Finding | Severity (provisional) | Evidence |
|---|---|---|---|
| AUTHZ-16 | An unauthenticated request can set the database's `app.service_identity` through the `x-service-identity` header and read realtime rows across tenants (52 → 1,525 visible rows) | **Critical (provisional, pending payload review)** | `service_identity_header_probe.json` |
| AUTHZ-17 | Unauthenticated `GET /api-keys` (list, get, prefix) returns credential metadata including `key_hash` | High | `apikey_public_probe.json` |
| AUTHZ-18 | `x-tenant-role` header copied into the database context; no policy reads it yet | Low (latent) | `databaseContext.middleware.ts` |
| AUTHZ-19 | 320 pre-auth route registrations need handler-level review | High (until reviewed) | `pre_auth_candidates.json` |
| AUTHZ-20 | Any authenticated account can `POST /api-keys` with another user's `userId`, a raw key it chooses (`keyHash`) and any scopes. The resulting key authenticates as the victim through the SMM reseller resolver (`smm:reseller`) and the developer-API verifier. Reseller wallet debit is by code reading only. Existing rows cannot be attributed | **Critical (provisional)** | `docs/ops/evidence/session9/d27/minting-probe-run.log` (application level, mock-backed; not a security pass) |
| AUTHZ-21 | Any authenticated account can list (all tenants, up to 50), get and prefix-look-up API keys, and `PATCH` (scopes, isActive, name) or `DELETE` any key in the same tenant. RLS `tenant_isolation` does not separate users within a tenant | High | `d27/minting-probe-run.log` |
| AUTHZ-22 | No audit record and no creator attribution for admin API-key create, update and delete. Both audit helpers are best-effort (design doc 05, section 10.3) | Medium | `d27` design doc section 3 (code reading) |
| AUTHZ-23 | Admin `/api-keys` accepts any scope string, including `smm:reseller`, which self-service never grants | Medium | `d27` design doc section 3 (code reading) |
| AUTHZ-24 | Account-level kill switches (`API_ACCESS_DISABLED`, `SANDBOX_ACCESS_DISABLED`) run only when a developer-account row exists. Keys without one skip them. Generic admin create never writes a row. `configureApp` returns 404 for such users, so account-level blocks need two admin steps or per-key revocation | Medium (provisional) | Code read: `developerApiAuth.middleware.ts`, `giftCardApiAdmin.service.ts`; design doc 05, section 10.4.2 |
| AUTHZ-25 | Sandbox developer keys work without `verified` (default `false`); production requires it. Step 272 §7 requires verification before portal access. **Owner answer (PO-3): verification required for portal access, sandbox creation and sandbox use.** Current code does not enforce this for sandbox. Reseller keys are outside this finding (D-27e) | Medium (provisional; requirement confirmed, implementation not approved) | Code read: `developer_accounts` schema, `createScopedApiKey`, `developerApiAuth.middleware.ts`; design doc 05, sections 10.3, 10.4.4a |

Corrections: raw-SQL call sites are **41**, not 46 (static, complete over `backend/src`, non-test). Import-graph reachability is **not usable** as an exposure method.

## Decisions

| ID | Question | Status |
|---|---|---|
| D-21a | Threat model T1–T7 and guarantees G1–G9 | Awaiting owner approval |
| D-21b | Header input treated as untrusted | Awaiting owner approval |
| D-21c | Remediation order: role boundaries (Pattern 3), then platform login (Pattern 1), then verified tenant proof (Pattern 2), each separately approved | Awaiting owner approval |
| D-21d | Whether an HMAC-verified tenant proof is acceptable, or per-tenant roles as a fallback | Awaiting measurement (not built) |
| D-22 | SEC-15 credential, treated as compromised: owner inventory first | **Owner inventory in progress** (report 04). No action taken |
| D-23 | Read-only production census (logins, ownership, memberships, FORCE, BYPASSRLS) | Awaiting authorisation |
| D-24 | Non-owner application login as a mandatory deployment requirement (D24-1 to D24-7) | **Recorded as requirement with acceptance criteria. No login role created** (owner decision) |
| D-25 | S0 containment as a code change with tests: stop request headers becoming database authority; authenticate `/api-keys`; remove or replace the realtime header clause in a separate migration | **Approved within stated boundaries and implemented as application containment** (commits `b9a3491f`, `4340388e`; record 04). The realtime **database** clause is NOT changed and still needs a separately approved migration (D-26 first). No migration, login role, rotation, DB change, push or deployment |
| D-26 | Payload review of `realtime_events` (schema categories only) | **Recommended** (schema and category review only; no payload values). **Awaiting owner decision.** Required before AUTHZ-16 severity is confirmed |
| D-27 | API-key authorization (AUTHZ-20 to AUTHZ-23). Register below. Design doc 05. | **Awaiting owner decision.** No access-model code, tests, credentials or database changed |
| D-28 | Reviewed-source pin for `backend/src/middleware/auth.middleware.ts` changed by D-25 (seventh mismatch; six pre-existing). Pin not updated; generator not run with `--accept-source-changes` | **Recommended: review the diff before any pin change. Awaiting owner decision** (record 04, section 6). Each pin change needs its own approval |
| D-29 | `X-Tenant-ID` header sets `app.tenant_id` on unauthenticated routes (same trust class as AUTHZ-16, different setting; storefront design) | **Recommended: keep current behaviour until the tenant-isolation redesign. Awaiting owner decision.** Not changed |

## D-27 decision register (owner interpretation accepted, 2026-11-05)

These statuses describe what the owner has and has not authorised. A recommendation, or agreement to a future approval, is not an approval now.

| Item | Recorded status | What it permits now |
|---|---|---|
| D-27a — access model | **Deferred.** Owner recommends Option A-prime for consideration (not approved; design doc 05, section 10.2). Product-owner answers recorded (section 10.4.4): PO-1 SUPER_ADMIN only; PO-2 platform-wide revoke, own-tenant read; PO-3 verification required for portal, sandbox creation and use. These answers narrow the options; **none is an approved access model**. A-prime's ADMIN column is not supported by steps 271/272 under PO-1; it rests only on the gift-card precedent | No access-model change. No Phase 0 |
| D-27b — operator justification | **Investigated** (design doc 05, section 10.1). Owner clarification needed on the word "Administrators" in the step 271 and 272 specifications | Research and documentation only. No database access, credential change, test change or implementation |
| D-27c — Phase 0 | **Deferred** until D-27a is selected and Phase 0 is explicitly approved | No test-expectation changes now. The five CUSTOMER expectation changes (`apiKeyExposureD25.test.ts`) must be in the same commit as the approved access-model change |
| D-27d — census | **Not authorised** | No database census and no access-log review |
| D-27e — reseller self-service | **Separate review required** (UI shows customers a "Generate API key" control; no documented eligibility rule) | No changes to `issueResellerKey` |
| D-27f — audit failure | **Fail closed** (owner decision) | Mandatory requirement for any future implementation of key administration. **The existing audit helpers are best-effort and do not satisfy it**; they must not be used for future credential operations. Not implemented. Note: the existing gift-card audit helper deliberately ignores audit failures for financial flows; that reasoning is not extended to credential administration |

Evidence caveat (owner): AUTHZ-20 severity remains **provisional**. The mock-store reproduction shows an application-level vulnerability. It does **not** establish verified production financial impact. Wallet-debit and production gift-card effects are **not runtime-confirmed** and must not be described as confirmed.

Evidence handling (owner): ignored `*.log` evidence (`docs/ops/evidence/session9/d25/`, `docs/ops/evidence/session9/d27/minting-probe-run.log`) must be inspected for credentials, tokens, personal information and sensitive operational data before any commit. Redact where necessary and preserve the originals securely. Not committed.

Release status: **NOT_PRODUCTION_CERTIFIED**. Documents remain **DRAFT** until the relevant evidence and approvals are complete.

## D-25 result (this session turn)

- AUTHZ-16 HTTP path and AUTHZ-18: closed at application level. Request headers no longer set `app.service_identity` or `app.tenant_role`. **AUTHZ-16 database policy: still open.**
- AUTHZ-17: `/api-keys` requires authentication; responses use an allow-list without `key_hash`. **Cross-tenant metadata visibility for authenticated users: still open (D-27).**
- Tests: 3 + 10 new suites, no database. Red on previous sources (1 of 3 and 9 of 10), green after change. Full backend suite on the committed state: 4677 passed, 817 skipped, 3 failed (1 pre-existing backlog test; 2 `publicApiReference` pin tests, pre-existing plus one new pin from this change). Whole-project `tsc` not run (sandbox out of memory).
- No migration, login role, rotation, database change, push or deployment. Release status unchanged.

## Owner decision recorded on blocker classification

The owner chose to keep the existing blocker-register wording. The "CRITICAL SECURITY BLOCKER" label in this index is the owner's assessment and is not an edit to the register. Release status stays NOT_PRODUCTION_CERTIFIED. No approval status has changed.

## Ratings (provisional, owner's assessment, not adopted)

- Implementation maturity: 6/10
- Production readiness: 2/10

## Acceptance state (Session 9)

| Criterion | State |
|---|---|
| Runtime role cannot manufacture super-admin authority through a session variable | **Not met** (design only; pending tests fail) |
| Cross-tenant access denied unless independently authenticated and explicitly authorised through a trusted database mechanism | **Not met** |
| Every affected RLS policy passes regression tests | **Not met** |
| Production certification blocked until independent verification and approvals | **Holds** |

## Not done in Session 9 (and why)

- No migration written or applied (design-only instruction).
- No database change of any kind (including on the disposable clone), beyond read-only queries and rolled-back probes in Session 8.
- No change to `app_is_super_admin()`, policies, roles, grants, or FORCE state.
- No test or rotation of the SEC-15 credential (inventory first).
- No handler-level review of the 320 pre-auth candidates (listed as AUTHZ-19).
- No payload review of `realtime_events` (intentionally not read).

## Next steps (each needs approval where marked)

1. Owner decides D-21a to D-21d. Design work continues only within the approved scope.
2. D-27: owner has not yet selected a model or approved Phase 0 (D-27a/c deferred). Product-owner answers PO-1 to PO-3 recorded. Still open: the D-27a selection itself, fail-closed audit design (D-27f, not met by current helpers), AUTHZ-24 investigation (independent of PO-3), and the transition plan for existing unverified accounts under PO-3. Then Phase 0 approval, census authorisation, and separate review of `issueResellerKey`. Next, investigate D-27b (documented operator need), then decide. Census (D-27d) not authorised. D-25 done as containment (commits `b9a3491f`, `4340388e`, docs `46db02b2`). Owner decides D-26 (payload review), then approves or rejects the realtime database migration separately. Owner decides D-27 (design doc 05; Phase 0 approval and census authorisation are separate), D-28 (pin review) and D-29 separately.
3. Owner completes the D-22 inventory (report 04) and authorises any test or rotation per row.
4. D-23 authorisation for the read-only production census. Results feed D-24 and FORCE reconciliation.
5. Handler-level review of pre-auth routes (AUTHZ-19), owner-assisted for high-risk domains (financial, identity, realtime).
6. Build the authorization prototype only on a freshly created disposable database, after the owner approves the chosen pattern.

Earlier context: `docs/ops/session-8-index-2026-11-05.md`.
