# Session 7 — Production blocker register (updated)

**Date:** 2026-11-05 · **Branch:** `arena/bc854844-wmpc` · **HEAD:** `c5444309`
**Release status: NOT_PRODUCTION_CERTIFIED (unchanged).** This register changes no release-gate status. Recorded statuses and owners are copied from `docs/ops/production-status.json` (`asOf` 2026-11-05) and `docs/ops/production-blockers-2026-11-05.md`. Where Session 7 found new evidence, the "Session 7 evidence" column says so; the recorded status is not changed.

Columns: **ID** · **Recorded status** · **Severity** · **Owner** (from the status file where it has one) · **Session 7 evidence** · **Recommended next action** · **Verification status**

Severity is this register's assessment for Session 7, not a field in the status file. Scale used: **Critical** = blocks production launch and cannot be closed from inside the repository; **High** = blocks a production claim or release gate, closable by an in-repo change or an owner decision; **Medium** = integrity or reliability gap with a known workaround or limited exposure; **Low** = governance or copy issue with no runtime effect.

---

## 1. External blockers (status file: BLOCKED)

| ID | Recorded status | Severity | Owner | Session 7 evidence | Recommended next action | Verification |
|---|---|---|---|---|---|---|
| BL-05 | BLOCKED | Critical | platform-operations | None. Live AWS staging not reachable from this sandbox. | Provision staging and run smoke verification when AWS access is granted. | NOT-EXECUTED |
| BL-07 | BLOCKED | Critical | integration-operations | None. No provider sandbox credentials. | Obtain sandbox credentials; certify each provider. | NOT-EXECUTED |
| BL-10 | BLOCKED | Critical | database-operations (depends on BL-05 and DR role) | None. Hosted RDS not available. Local restore (about 16 s, fingerprint exact) is not hosted PITR evidence. | Run snapshot and PITR drill after BL-05. | NOT-EXECUTED (local restore only: VERIFIED-EARLIER) |
| github-actions-billing | BLOCKED | High (closable by owner action) | github-account-owner | Hosted run `41482020932` blocked by billing. No hosted result exists for this branch. | Restore Actions billing; re-run hosted CI on the reconciled branch. | NOT-EXECUTED |
| delivery-provider-access | BLOCKED | High | integration-operations | None. | Obtain commercial delivery-provider access. | NOT-EXECUTED |
| commercial-approval-initial-launch | BLOCKED | High | business-owner + legal/compliance | None. | Record commercial approval. | NOT-EXECUTED |
| accessibility-compliance | BLOCKED | High | governance | None. | Commission independent accessibility, privacy and legal review. | NOT-EXECUTED |
| production-approval | BLOCKED | Critical (launch gate) | product-owner + operations + governance | Deployment approval not requested (see §3). | Request only after §3 is complete and the owner decides. | NOT-EXECUTED |

## 2. Internal blockers and verification items

| ID | Recorded status | Severity | Owner | Session 7 evidence | Recommended next action | Verification |
|---|---|---|---|---|---|---|
| BL-04 | IN_PROGRESS (both branch and `main`) | Medium | platform-operations + AWS security | Not changed. Shown here because the upstream status file differs in its blocker set (§4). | Keep as recorded; resolve with D-14. | Recorded only |
| BL-08 | BLOCKED | High | database-operations + security | Session 7 confirmed the runtime-role ledger grant (SEC-02), the single-GUC cross-tenant read path (SEC-03) and the missing DB append-only guard (SEC-04). The BL status is not changed by this register. | Fix per D-01 and D-02; re-evaluate the status only with evidence. | Partly verified (`01` §4–§6) |
| BL-09 | BLOCKED | High | database-operations | Local restore verified (about 16 s, fingerprint exact); incident drill not re-run in Session 7. | Re-run local drill against the reconciled state. | VERIFIED-EARLIER (restore) |
| BL-13 | Not in the status file as an entry | Low | owner (vocabulary decision) | Referenced by the failing backend test `featureFreezeGovernance` (non-canonical backlog statuses for BL-08, BL-09, BL-13). | D-10. The owner sets the canonical vocabulary; do not normalise by tool. | Test failing (VERIFIED-EARLIER, Session 5) |
| runtime-role-ledger-grant | OPEN_APPROVAL_REQUIRED | High (SEC-01, SEC-02 Medium) | database-operations + security | SEC-02: runtime role holds `ALL` on `_prisma_migrations` through explicit grants in 40 migrations. Option A tested in scratch only (141 checksums unchanged + 1 row). Production grant holders unknown. Five-file run this session: the grant test fails as expected. | D-01. No migration applied. | VERIFIED-S7 (`evidence/session7/security5-t_s5_head-run1.log`; privilege inventory) |
| fingerprint-pins | OPEN_OWNER_DECISION | Medium (SEC-12); High for pin 3 once a repair is proposed | owner (individual approvals) | SEC-12: 6 mismatched; 0 approved; `event.service.ts` pinned runtime break (`updateEvent` ReferenceError). | D-03. | Partly verified (read-only probe on scratch clone; not committed) |
| refresh-token-family-policy | OPEN_OWNER_DECISION | High | security + owner | SEC-07: 4 active tests pass; 5 PENDING specifications skipped. Refresh tests 13/13 on HEAD code (this session, `security5-t_s5_head-run1.log`). | D-04. | VERIFIED-S7 |
| featureFreeze-status-vocabulary | OPEN_OWNER_DECISION | Low | owner | Failing backend test in the full run (VERIFIED-EARLIER, Session 5). | D-10. | VERIFIED-EARLIER |
| notification-queue-test-isolation | OPEN | High (SEC-09; SEC-10 Medium) | engineering | SEC-09, SEC-10. Queue group 10/10 passed; mechanism confirmed; the intermittent failures were not reproduced in the six-file group. | D-12. | VERIFIED-S7 (10 runs) |
| reconciliation-production-run | OPEN_OWNER_AUTHORISATION | High (SEC-14 basis; production change) | database-operations | Disposable matrix 21/21; psql path 6/6. Zero shared or production runs. | D-05, per environment, with pre-check. | VERIFIED-EARLIER (disposable only) |
| prisma-native-verification (proposed new) | Not in status file | High | engineering (proposed) | SEC-14. The native engine cannot run here. | D-16. Proposed as a new releaseBlocker; not added (see §4). | NOT-EXECUTED |
| frontend-unit-tests (proposed new) | Not in status file | High | frontend + product-owner (proposed) | 15 failing tests in 7 files on HEAD. Identical failing set on `origin/main`, so not introduced by this branch. | Per `02` §4: decide D-06 to D-09, then fix in separate commits. | VERIFIED-S7 |
| vendor-async-intermittent (proposed new) | Not in status file | Medium | engineering (proposed) | Three DB files failed once each in earlier runs (`vendorPayoutFundingDb` `:158`; `vendorPayoutEngineDb` `:780`; `notificationQueueDeliveryRlsDb` `:434`). Not reproduced in 10 queue-group runs. | Investigate with a repeat-run budget; do not mark passing from one run. | UNEXPLAINED |
| security-ledger-immutability (proposed new) | Not in status file | High | owner + engineering (proposed) | SEC-04: parked migration in `backend/prisma/pending/`, not applied. | D-02. | VERIFIED-EARLIER (README) |
| settlement-amount-protection (proposed new) | Not in status file | Medium (SEC-11) | owner + finance (proposed) | SEC-11: settlement amount columns not DB-protected. | Include in D-02 scope. | NOT-EXECUTED |
| dev-credential-in-documents (SEC-15, proposed new) | Not in status file | Low | engineering + owner (proposed) | Development credential appears in 7 committed document occurrences and the portal (`git grep` on HEAD). Redacted in Session 7 documents only. | D-20. | VERIFIED-S7 (grep) |
| audit-log-api-access (SEC-05) | Not in status file | High (before fix) | engineering (proposed) | Fix committed in `2ebfca0f` (already on the remote branch). `auditLogAccessDb.test.ts` 4/4 passed this session (`security5-t_s5_head-run1.log`). API-level only; the DB-level DELETE permission from SEC-01 remains. | Carry the fix to `main` through review (D-14). | VERIFIED-S7 |

"Proposed new" rows are recommendations only. They are not written into `production-status.json`. Adding them requires an owner decision and a dated record.

## 3. Verification tasks still incomplete (blocks any deployment approval request)

| Task | State |
|---|---|
| Frontend unit-test failures classified | Done (`02`). Not fixed. |
| Frontend unit-test failures resolved or accepted by owner | **Open** (D-18) |
| Reconciliation on the named target environment | **Open** (D-05) |
| Runtime-role grant decision and application (per environment) | **Open** (D-01) |
| Fingerprint pins: each decided | **Open** (D-03) |
| Refresh-token policy decided | **Open** (D-04) |
| Native `prisma migrate deploy` run | **Open, blocked** (D-16) |
| Hosted CI on reconciled branch | **Blocked** (billing) |
| BL-05, BL-07, BL-10 | **Blocked** (external) |
| Owner decisions D-14 (branch reconciliation) and D-15 (push) | **Open** |

**Deployment approval: NOT REQUESTED.** The §3 list is not complete.

## 4. Status-file reconciliation note

- Upstream `main` (`0ce18adc`) `production-status.json` lists 11 release blockers. Its recorded statuses for the BL items are BL-04 IN_PROGRESS, BL-05 BLOCKED, BL-07 BLOCKED, BL-08 BLOCKED, BL-09 BLOCKED, BL-10 BLOCKED. The branch file has the same six BL entries with the same statuses; the difference is the set of other blockers and the verification block. The two files conflict in 4 files at merge (`mergetree_s7.txt`).
- These are not the same record. Resolving them is owner decision D-14. This register does not choose one.

## 5. What this register does not establish

- It changes no BL or releaseBlocker status.
- It does not establish that any external blocker is resolved.
- It does not establish production readiness at any level.
- Unverified rows stay unverified until a raw record exists and the owner accepts it.
