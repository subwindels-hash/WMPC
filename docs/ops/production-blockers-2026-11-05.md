# Production blockers — status after the verification phase, 2026-11-05

**Status: NOT_PRODUCTION_CERTIFIED. DRAFT. No production deployment approval is requested by this document.** The verification tasks in this phase are complete, but the blockers below remain. Statuses are recorded as they stand in the backlog (`production-stabilization-backlog.md`); this document does not change any backlog status (BL-08, BL-09 and BL-13 vocabulary is an owner decision and is not normalised here).

## 1. External blockers (cannot be closed from this sandbox)

| Blocker | Requirement (from the backlog) | State after this phase |
|---|---|---|
| **BL-05** Live AWS staging | Provision the staging account, run smoke verification. | **Open.** No hosted environment. RDS source settings (PostgreSQL 17, private, encrypted, 14-day retention, Multi-AZ) are source-level only. |
| **BL-07** Live provider sandbox | Execute priority 1–8 provider certification with sandbox credentials in the GitHub `provider-certification` environment (Flutterwave, Paystack, VTpass, Twilio, Vonage, Airalo, and others listed in the backlog). | **Open.** No credentials in this sandbox. **Payment sandbox evidence is therefore absent.** |
| **BL-10** Hosted RDS snapshot and PITR | Execute a snapshot and point-in-time restore in AWS, with an S3 `dr-evidence/<run_id>.json`. | **Open.** Depends on BL-05 and a DR role. Local restore rehearsals (1M rows, about 16 s, fingerprint exact) are not a substitute. |

## 2. Internal blockers still open

| Item | State |
|---|---|
| **BL-06** Provider fail-closed, webhook and chaos verification | Depends on BL-07. Not run in this phase. |
| **BL-08** Multi-tenant RLS, runtime least-privilege role and financial security | Database suites were run on disposable databases in this phase (see §3). The backlog still requires an approved non-production PostgreSQL run. |
| **BL-09** Local full-catalogue backup and restore, business invariants, incident drills | Re-run required when an approved runtime exists. |
| **BL-13** Build, Prisma generation, memory and bundle performance | Owner vocabulary decision outstanding. Not normalised. |
| **BL-15** Machine-readable production status | Must reflect `BLOCKED` for BL-05, BL-07, BL-10 until evidence exists. |
| **Runtime role grant on `_prisma_migrations`** (`docs/ops/runtime-role-prisma-grant-finding-2026-11-05.md`) | A fresh `migrate deploy` as owner gives `wmpc_runtime` SELECT/INSERT/UPDATE/DELETE on the migration ledger via default privileges. Fails `securityAndDisasterRecoverySession5` in the full run. Fix is a new migration (needs approval) or a runbook REVOKE. Not applied. |
| Finance model spec gaps; vendor payout go-live criteria | Listed in the deployment plan §6. Not reviewed in this phase. |
| Feature-freeze exception `FF-2026-11-05` | Owner decision pending (in-repo ticket). |

## 3. Items closed or advanced by this phase (local, disposable evidence only)

| Item | Result | Evidence |
|---|---|---|
| Prisma `migrate deploy` for the refresh migration | Real CLI run on disposable databases. Compatibility **not** claimed for the native engine (not runnable here). Superseded record is silently accepted by the CLI; the checked runner rejects it. | `prisma-migrate-deploy-verification-2026-11-05.md` |
| Reconciliation script | v1 reviewed (findings F1–F5). v2 written with preconditions, lock timeout and digest invariant. 11-scenario matrix on disposable databases. Not run against any shared or production database. | `reconciliation-script-review-2026-11-05.md`; `docs/ops/evidence/reconciliation-matrix-2026-11-05.json` |
| API fingerprint pins | Per-pin review extended. Pin 3 (`event.service.ts`) is runtime-breaking in the pinned file (`ReferenceError`, rolled back). Pins 4 and 5 show compile errors in the pinned versions. **No pin changed.** | `api-fingerprint-pin-review-2026-11-05.md` §5 |
| Event website-sync regression | New real-DB test: HEAD 2/2 pass, pinned file 0/2. Committed. | `backend/tests/eventUpdateWebsiteSyncDb.test.ts` (commit `a669027e`) |
| Test isolation, `retailOmnichannelDb` | Root cause found and reproduced: unscoped `reference_id` lookups. Fixed, and order dependencies removed. Passes individually (12/12), collided-sequence database (12/12), parallel 3/3 runs. | commit `80d46a08` |
| Test isolation, `nameResolutionDb` | Root cause: the file asserted on a seeded catalogue no environment holds. Rewritten as a deterministic fixture suite (7/7); the live-catalogue evidence is kept, gated behind `WMPC_NAME_RESOLUTION_LIVE_CATALOGUE=1`. | commit `da4aebd8` |
| Refresh-token family revocation | Threat analysis and proposal written. **No change made.** Needs owner decisions. | `refresh-token-family-revocation-analysis-2026-11-05.md` |

## 4. Owner decisions outstanding (none granted)

1. Refresh-token family revocation: direction, grace window, migration approval, and the change to the assertion at `refreshTokenSessionDb.test.ts` line 113.
2. Each API pin separately (pins 1–6). Pin 3 approval would record the HEAD digest, which is the correct file; it should be approved with the regression test above.
3. Reconciliation per environment: approval, backup, and v2 (not v1). The local shared database's record (`b3b7…`, data final) is a separate decision.
4. Acceptance of the one-time re-login after the migration.
5. Feature-freeze exception `FF-2026-11-05`.
6. Backlog status vocabulary (BL-08, BL-09, BL-13).
7. Push of the local commits (not authorised; see §5).
8. Production migration and session revocation (not requested).

## 5. Unpushed commits

Branch `arena/bc854844-wmpc`. Nothing has been pushed; no history has been rewritten; no commit has been amended. **36 commits** are not on `origin/main` (`git rev-list --count origin/main..HEAD`, taken at the time of writing). The figure of 27 in earlier session notes is superseded by this count.

Oldest first:

1. `2ebfca0f` fix(security): require admin auth on audit-log API; remove DELETE; park ledger immutability
2. `f884a9c8` test: fix fresh-DB sequence collisions; regenerate derived API artefacts after audit-log DELETE removal
3. `55905644` docs(sbom): regenerate SBOM from committed lockfiles (separate change)
4. `8af16127` docs(governance): in-repo owner ticket FF-2026-11-05 for audit-log feature-freeze exception
5. `260bc4f7` docs(certification): classify test failures and record confirmed auth/assistant defects (NOT certified)
6. `1bc41308` docs(api): fingerprint review for five mismatched pins (analysis only; pins NOT updated)
7. `2eb5f44b` fix(security): exact-token refresh sessions; SHA-256 lookup replaces bcrypt scan
8. `30f117a8` fix(security): assistant turns are bound to the caller's own tenant session
9. `5b6063aa` docs(security): record refresh-token and assistant-ownership remediation; certification status unchanged (NOT READY)
10. `002d724a` fix(migration): refresh-token legacy revocation fails loudly under FORCE RLS
11. `a34151c6` fix(assistant): tenant-less accounts keep their assistant sessions under a request tenant
12. `36cb9be1` docs(security): record migration fail-loud guard and tenant-less assistant ownership; certification status unchanged
13. `27ab6238` docs(api-reference): auth.service.ts fingerprint review; pin NOT updated, awaiting owner approval
14. `ca0c191e` test(harness): advance fixture sequences on the owner connection, not the runtime role
15. `6233bffa` test(visibility): check every super-admin route, not the overlay's extra pages only
16. `7853cad7` fix(assistant): gift-card purchase and browse requests reach the catalogue route
17. `6a824648` fix(assistant): named pages reach content search; category questions return their cards
18. `4c48f2ce` test(website): draft-leak check looks at draft content, not the echoed probe
19. `e3ded404` test(iac): match HCL attributes, not their alignment padding
20. `70390a53` test(queue): match the ECS stopTimeout attribute, not its alignment padding
21. `8e9c041d` docs(portal): regenerate the internal docs portal from current sources
22. `0369bcd6` test(governance): accept a dated Verification Evidence label in the backlog
23. `4fbb5463` docs(certification): record the post-fix test results and the remaining owner decisions
24. `84c61f2e` docs(ops): deployment and rollback plan for the 2026-11-05 security remediation (DRAFT, not executed)
25. `97759324` test(refresh): give the migration rollback checks a transaction timeout that fits a populated table
26. `b500aefa` test(refresh): give the migration idempotency check its own 120 s test timeout
27. `cc1d27d3` test(refresh): one-time re-login regression — legacy session refused, fresh sign-in rotates
28. `a119e7ca` docs(ops): migration consistency, reconciliation runbook, rehearsal evidence, pin review
29. `2b8b67a9` docs(ops): correct test-run addendum (two runs; retail intermittent, not reproduced); regenerate portal
30. `a669027e` test(events): real-database regression for updateEvent website sync
31. `22ac4cb0` docs(ops): pin review — runtime and type verification of pinned files
32. `80d46a08` test(retail): make omnichannel DB assertions order- and sequence-independent
33. `da4aebd8` test(name-resolution): deterministic fixture-based suite; live-catalogue evidence gated
34. `79d88155` docs(ops): reconciliation v2 with preconditions, lock timeout and digest invariant
35. `923b6596` docs(ops): Prisma migrate deploy verification and reconciliation review
36. `2d349d24` docs(ops): refresh-token family revocation on reuse — threat analysis and proposal

The push of these commits is **not** authorised.

## 6. What this document does not claim

- It does not claim production readiness, staging verification, provider certification, RDS recovery, or Prisma native-engine compatibility.
- Local database results are from disposable PostgreSQL 17.10 databases on port 5433 and the shared 5432 instance was not written to. They are not evidence for an approved non-production environment.
