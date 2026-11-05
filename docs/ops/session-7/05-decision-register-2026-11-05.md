# Session 7 — Decision register (owner approval required)

**Date:** 2026-11-05 · **Branch:** `arena/bc854844-wmpc` · **Status of every decision below: NOT GRANTED.**
Recommendations are not approvals. An agent must not act on any row until the owner records a decision here, in a dated note.

| ID | Matter | Options | Recommendation (evidence) | Owner | Blocks |
|---|---|---|---|---|---|
| D-01 | Runtime-role access to `_prisma_migrations` (SEC-02) | A: additive revoke migration `20261105120000_runtime_role_ledger_revoke`. B: runbook `REVOKE` after deploy. | **A**, with a CI guard that no later migration re-grants on the ledger. Evidence: `runtime-role-ledger-remediation-2026-11-05.md`. Per-environment grant state still unknown. | Owner + DB ops | Migration set change; deployment |
| D-02 | Runtime role DML scope and ledger immutability (SEC-01, SEC-04) | (a) Grant-level restriction on append-only tables; (b) apply parked immutability migration after test-isolation refactor; (c) accept application-only protection with monitoring. | **(b) then (a)**. `backend/prisma/pending/` holds the parked migration. Its README records 17/17 on a fresh DB (VERIFIED-EARLIER, not re-run this session). Applying it breaks 19 finance suites on the shared test DB because fixtures delete protected rows. Needs an approved test-isolation plan (README §"To apply"). | Owner + finance + engineering | Financial-integrity claims |
| D-03 | Six fingerprint pins (SEC-12) | Approve each individually; or reject; or regenerate. | **Individually.** Pin 3 (`event.service.ts`) only as a repair with regression test `eventUpdateWebsiteSyncDb`. Pin 6 (`auth.service.ts`) only with security sign-off. Pins 1, 2, 4, 5 are type-only or runtime-equivalent (`fingerprint-approval-register`). `publicApiReference` checks all six together. | Owner (each pin separately) | `publicApiReference` (2 tests) |
| D-04 | Refresh-token family revocation policy (SEC-07) | Policy in `refresh-token-implementation-proposal` §9: family revocation direction, grace window (5–30 s), race handling, legacy rows. | Approve §9 in writing, then a flagged, additive migration. Do **not** change the test at `refreshTokenSessionDb.test.ts` line 113 without explicit approval. | Owner + security | Refresh-token implementation |
| D-05 | Reconciliation v2 per environment (and shared local `wmpc`) | v1 or v2; read-only pre-check first; owner authorisation per run. | **v2**, after a read-only pre-check of the named environment. Shared local `wmpc` and production: no run without written authorisation. | Owner + DB ops | Production migration |
| D-06 | DEMO vendors on live food rail (FE-01) | (a) Keep demo vendors visible with `DEMO` label; (b) hide demo vendors on live homepage. | Owner decides. If (a): update test to assert the label; keep invalid-dish assertions. If (b): fix the component (application defect). | Product owner | FE-01 |
| D-07 | Enterprise service card link (FE-12) | (a) `/services`; (b) product detail `/products/{id}`. | Owner decides. (a) is a one-line application fix (separate commit). (b) requires updating the test with the requirement recorded. | Product owner | FE-12 |
| D-08 | Classic product editor still supported? (FE-03–07) | (a) Tests move to the wizard save contract; (b) keep classic editor and re-point its fixture. | Owner decides; the honesty guarantees ("never reports a failed save as saved") must stay tested on the path the owner keeps. | Product owner + frontend | 5 tests |
| D-09 | Footer label "Food vendors (legacy link)" (FE-02) | Keep, reword, or remove from footer. Register the English copy either way. | Owner confirms wording. Engineering registers the strings through the copy process. | Product owner | FE-02 |
| D-10 | Backlog status vocabulary for BL-08, BL-09, BL-13 | Canonical enum decision. Statuses are owner-set, never tool-normalised. | Owner decides vocabulary; then update the backlog document by hand. `featureFreezeGovernance` fails until then. | Owner | 1 backend test |
| D-11 | Feature-freeze exception `FF-2026-11-05` | Keep, narrow, or close. | Owner decides; record in `production-status.json` only after the decision. | Owner | Feature-freeze scope |
| D-12 | Queue test isolation and queue evidence (SEC-09, SEC-10) | (a) Per-file queue namespaces + change `assertTestQueueNamespace`; (b) remove destructive drains; (c) real Redis/Valkey for disposable runs. | (a) and (b) as separate tested commits; (c) provided by ops. Until then, state queue claims as unverified. | Owner + engineering + ops | Vendor-payout and notification delivery claims |
| D-13 | Test database safety (SEC-08) | Refuse non-test database names in `dbGate`; remove default URL for DB runs. | Approve the guard. It protects the shared 5432 server from a mis-set flag. | Owner + engineering | Safe DB test runs |
| D-14 | Branch and `origin/main` reconciliation | (a) Merge `origin/main` into the branch (4 conflicts, including `production-status.json`); (b) rebase (rewrites history — not permitted); (c) keep divergent and open separate PRs. | Owner decides. (a) requires a human-resolved conflict in the release-gate file. Do not resolve the status file automatically. | Owner | Single release line |
| D-15 | Push of branch commits | Push 52 local-only commits (2 already on remote), or hold. | **Not authorised.** Requires explicit written authorisation. | Owner | Any remote evidence |
| D-16 | Prisma native verification (SEC-14) | Commission native `prisma migrate deploy` on a runner with binary access; or accept the claim as unverified. | Commission the native run against a disposable database. Do not claim compatibility before it passes. | Owner + engineering | Deployment claims |
| D-17 | Accept one-time re-login at deployment (earlier sessions) | Accept or reject. | Owner decides; record in the deployment plan. | Owner | Deployment approval |
| D-18 | 15 pre-existing frontend unit-test failures | Accept as known, or fix in separate commits per `02` §4. | **Do not accept silently.** Owner records accept or fix. Recommended order in `02` §4. | Owner + frontend | "Frontend green" claims |
| D-19 | Deployment approval request | Request now, or after all verification tasks complete. | **Do not request.** Verification tasks are not complete (see `07` §3). | Owner | Any production action |
| D-20 | Development credential in committed documents (SEC-15) | (a) Owner confirms it is used only for local disposable databases; accept as known. (b) If used elsewhere, rotate on that system. | **(a) after confirmation.** Do not edit historical records to remove it without owner approval. | Owner + engineering | Portal access hygiene only |

## Decisions already needed before any further implementation

1. D-01 (runtime grant) — blocks any migration-set change.
2. D-03 (pins) — blocks `publicApiReference` going green.
3. D-04 (refresh policy) — blocks SEC-07 work.
4. D-14 (branch reconciliation) — blocks a single release line.

## Standing restrictions that remain in force

- No push, deploy, production migration, production session revocation, or financial transaction without explicit written authorisation.
- No fingerprint pin approved automatically.
- No migration-set change without approval; checksums preserved.
- No shared-database write.
- No edit to historical records; no status normalisation of BL items.
- Passing local tests do not establish production certification.
