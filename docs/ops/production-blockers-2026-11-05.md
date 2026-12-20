# Production blockers — 2026-11-05 (verification phase, Session 6)

Release status: `NOT_PRODUCTION_CERTIFIED`. Document status: `DRAFT`.
Branch: `arena/bc854844-wmpc`. Verified at: `c735c436` (backend full run 5 was on `e035fadc`; the last commit touches documentation only).
Deployment approval: NOT REQUESTED. Verification tasks are not complete (§2 items marked OPEN).

A passing local test suite does not establish production certification. The external evidence in §1 must be supplied by people and systems outside this sandbox.

## 1. External blockers — explicitly BLOCKED

These remain BLOCKED until actual external evidence is supplied. Local disposable databases and scratch runs are not substitutes.

| ID | Requirement | Status | Evidence still required |
|---|---|---|---|
| BL-05 | Live AWS staging provisioning and smoke verification | BLOCKED | A live staging environment built from the IaC, with a workflow run that deploys and smoke-tests it. The current staging run (41482054198) was skipped with zero steps because of upstream CI/billing. |
| BL-07 | Credentialed external-provider sandbox certification (payments, delivery) | BLOCKED | Sandbox credentials approved by the provider; sandbox transcripts; fail-closed and webhook evidence from the real sandbox. The latest provider run (40484022059) had zero runner assignments. |
| BL-10 | Hosted AWS RDS snapshot and point-in-time recovery | BLOCKED | A hosted snapshot and PITR restore into an isolated AWS database; measured RTO and RPO; S3 evidence. Depends on BL-05 and a DR role. None of this exists. |
| `github-actions-billing` | Hosted Actions availability | BLOCKED | Account billing resolved; a run on the release commit. |
| `delivery-provider-access` | Commercial delivery-provider access | BLOCKED | Signed carrier agreement; approved credentials; sandbox transcript; live shipment. |
| `commercial-approval-initial-launch` | Commercial approval for launch providers | BLOCKED | Signed merchant approval (Paystack/Flutterwave); delivery agreement. |
| `accessibility-compliance` | Independent accessibility, privacy, compliance and legal review | BLOCKED | Current audit reports; remediation dispositions; signed attestations. |
| `production-approval` | Production launch approval | BLOCKED | BL-05, BL-07, BL-10 and current database-backed control evidence. |

Source: `docs/ops/production-status.json` `releaseBlockers` (BL-05, BL-07, BL-10 confirmed `BLOCKED` in that file and unchanged in this phase).

## 2. Internal blockers and verification items

| Item | Status | What closed it / what is missing |
|---|---|---|
| Runtime-role access to `_prisma_migrations` | RESOLVED 2026-12-20 (Option A, owner-approved) | Verified fix: `docs/ops/proposals/20261105120000_runtime_role_ledger_revoke.proposal.sql` (not in migrations). Existing install: 0 of 141 checksums changed; fresh install OK; runtime probe OK; security file 6/6 on a disposable copy. Not applied anywhere shared. Mechanism corrected (`runtime-role-ledger-remediation-2026-11-05.md`). — Shipped as migration `20261220130000_runtime_role_ledger_revoke`; probe + `securityAndDisasterRecoverySession5` 6/6 on two PostgreSQL 17 databases; no-re-grant rule enforced by `backend/tests/migrationRuntimeGrantGuard.test.ts`. |
| Fingerprint pins (six) | OPEN — six individual owner decisions | No pin changed. Register: `fingerprint-approval-register-2026-11-05.md`. Pin 3 (`event.service.ts`) pinned blob fails 0/2 with `ReferenceError`; HEAD 2/2. Public-API check needs all six together. |
| Reconciliation v2 | Verified on disposable databases; NOT run on any shared or production database | Matrix 21/21 reproduced; `psql` ON_ERROR_STOP path 6/6 (`reconciliation-verification-report-2026-11-05.md`). Needs owner authorisation and the read-only pre-check. |
| Refresh-token family revocation | Proposal only — owner policy decision required | `refresh-token-implementation-proposal-2026-11-05.md`. Active invariants 4/4 pass; 5 pending specifications skipped. |
| Feature-freeze backlog vocabulary (BL-08, BL-09, BL-13) | OPEN — owner decision | Three items use non-canonical statuses. `featureFreezeGovernance` fails. Not normalised. |
| Vendor / notification-queue test isolation | OPEN — not resolved | Three tests failed once each in full or concurrent runs; none alone. Probable shared-queue drain (`dbGate.ts:309`), not demonstrated. Needs a namespace fix and ≥10 concurrent passes. |
| Feature-freeze exception `FF-2026-11-05` | OPEN — owner decision | In-repo owner ticket. |
| BL-08 (tenant RLS, runtime least privilege, financial invariants) | OPEN | Database suites run on disposable databases. Needs an approved non-production PostgreSQL run. |
| BL-09 (local full-catalogue backup/restore, incident drills) | OPEN | Re-run needed when an approved runtime exists. |
| BL-13 (build, Prisma generation, performance) | OPEN — owner vocabulary decision | Not normalised. |
| BL-15 (machine-readable production status) | Must show BLOCKED for BL-05, BL-07, BL-10 | Updated in `docs/ops/production-status.json` (verification block). |
| Finance model spec gaps; vendor payout go-live criteria | OPEN | Listed in the deployment plan §6. Not reviewed in this phase. |

## 3. Verified in this phase (local, disposable evidence only)

- Full backend suite on HEAD: 5970 passed, 4 failed, 14 skipped (`backend-test-results-2026-11-05.md`).
- Frontend: typecheck 0; lint 0 errors (1 warning pre-existing on main); build 0; unit tests 15 failing, identical to `origin/main`.
- Migration consistency: `migrate deploy` on fresh and superseded-record databases (scratch adapter path; native engine not run). Existing checksums preserved by the candidate.
- Runtime role: ledger access verified removed under the candidate; application access verified unchanged.
- Reconciliation v2: matrix and `psql` path re-run; no shared-database writes.
- Refresh tokens: concurrency and reuse invariants tested; policy not approved.

## 4. Owner decisions outstanding (none granted)

1. Approve, reject or defer each of the six fingerprint pins (rows 1–6 of the register); decide whether they are approved as one set.
2. Approve or reject the runtime-role ledger migration (or choose the runbook option, which is less safe).
3. Authorise any reconciliation run on a named environment, after the read-only pre-check.
4. Refresh-token policy: family or user-wide revocation; grace window (5–30 s); `REFRESH_RACE` response; access-token gap; notifications; feature flag.
5. Backlog status vocabulary for BL-08, BL-09 and BL-13.
6. Feature-freeze exception `FF-2026-11-05`.
7. Acceptance of one-time re-login after the refresh-token change.
8. Push of the 47 local commits (not authorised).
9. Production migration and session revocation (not requested).

## 5. Unpushed commits

Branch `arena/bc854844-wmpc`. 47 commits are not on `origin/main` (`git rev-list --count origin/main..HEAD`, taken at `c735c436`). Commits made after `c735c436` in this phase (blocker record, status file, certification addendum, docs-portal regeneration) are not listed below; the total is re-verified with `git rev-list --count origin/main..HEAD` at the end of the phase. Remote state (observed with `git ls-remote origin arena/bc854844-wmpc`, 2026-11-05): the remote branch exists at `f884a9c`. It therefore already contains `2ebfca0f` and `f884a9c` from the list below. The other commits are local only. No push was made in this phase, and none is authorised. No history was rewritten or amended.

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
37. `12de92d7` docs(ops): production blockers after verification phase (NOT_PRODUCTION_CERTIFIED)
38. `c6d1c337` docs(portal): regenerate docs portal for verification-phase documents
39. `80ea7c65` docs(ops): finding — wmpc_runtime inherits grants on _prisma_migrations after fresh migrate deploy
40. `677adc9d` docs(portal): regenerate after the runtime-role grant finding document
41. `5c588b65` docs(ops): clarify the clone verification sentence in the grant finding
42. `282ebcf0` docs(ops): caller checks for fingerprint pins 2, 4, 5 and 6
43. `10036e0e` docs(portal): regenerate after the pin caller-check section
44. `7098928f` docs(ops): runtime-role access to _prisma_migrations — corrected mechanism, two remediation options, verification
45. `c02d5e1c` docs(ops): fingerprint approval register — six pins, individual recommendations (NO pin changed)
46. `e035fadc` docs(ops): reconciliation v2 verification report (matrix re-run, psql path); refresh-token implementation proposal; family-policy test file
47. `c735c436` docs(ops): backend and frontend results on current HEAD; five failures investigated individually

## 6. What this document does not claim

- It does not claim production readiness, staging readiness, provider certification, or hosted disaster recovery.
- It does not claim the local disposable databases represent production.
- It does not claim the native Prisma engine behaves as the scratch adapter path did.
- It does not claim the shared local `wmpc` database is in any particular state; its grants and checksum were not verified.
- It does not claim vendor-payout or notification-queue tests are fixed.
