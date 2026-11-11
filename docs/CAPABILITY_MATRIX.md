# WMPC capability and status matrix

<!-- GENERATED FILE — DO NOT EDIT BY HAND.
     Source: scripts/generate-capability-matrix.mjs
     Regenerate: npm run capability:matrix
     Drift guard: npm run capability:check (runs in CI and the release gate) -->

Every figure below is measured from the repository at generation time.
No count in this file is maintained by hand, and no status tier can be
claimed without the evidence described in "How a tier is earned".

Release status (docs/ops/production-status.json): **NOT_PRODUCTION_CERTIFIED** as of 2026-11-05.

## How a tier is earned

| Tier | Evidence required | Where the generator looks |
|---|---|---|
| `IMPLEMENTED` | The HTTP surface is mounted in code | `backend/src/routes/` |
| `TESTED` | An automated test exercises the capability | `backend/tests/`, `frontend/tests/` |
| `STAGED` | A browser journey or hosted workflow exercises it | `frontend/e2e/`, `.github/workflows/`, staging scripts |
| `PRODUCTION_CERTIFIED` | Explicit sign-off recorded against the capability id | `certifiedCapabilities` in `docs/ops/production-status.json` |

Tiers are cumulative: a capability cannot be `STAGED` without being `TESTED`.
An empty `certifiedCapabilities` list means nothing is production-certified yet —
which is the correct reading while hosted blockers remain open.

## Capabilities

### Core commerce

| Capability | Implemented | Tested | Staged | Certified | Tier |
|---|---|---|---|---|---|
| Authentication & sessions (`auth`) | yes | yes | yes | no | `STAGED` |
| Product catalog (`catalog`) | yes | yes | yes | no | `STAGED` |
| Search & discovery (`search`) | yes | yes | yes | no | `STAGED` |
| Multi-vendor cart (`cart`) | yes | yes | yes | no | `STAGED` |
| Orders & fulfillment (`orders`) | yes | yes | yes | no | `STAGED` |

### Money movement

| Capability | Implemented | Tested | Staged | Certified | Tier |
|---|---|---|---|---|---|
| Payments (`payments`) | yes | yes | yes | no | `STAGED` |
| Wallet (`wallet`) | yes | yes | yes | no | `STAGED` |
| Escrow (`escrow`) | yes | yes | yes | no | `STAGED` |
| Settlements & payouts (`settlements`) | yes | yes | yes | no | `STAGED` |
| Refunds & disputes (`refunds`) | yes | yes | yes | no | `STAGED` |

### Golden path

| Capability | Implemented | Tested | Staged | Certified | Tier |
|---|---|---|---|---|---|
| Vendor onboarding (`vendor-onboarding`) | yes | yes | yes | no | `STAGED` |
| Checkout (`checkout`) | yes | yes | yes | no | `STAGED` |

### Operations

| Capability | Implemented | Tested | Staged | Certified | Tier |
|---|---|---|---|---|---|
| Logistics & delivery (`logistics`) | yes | yes | yes | no | `STAGED` |
| Support & incidents (`support`) | yes | yes | yes | no | `STAGED` |
| Operations command center (`ops-center`) | yes | yes | yes | no | `STAGED` |
| Notifications (`notifications`) | yes | yes | yes | no | `STAGED` |

### Regional

| Capability | Implemented | Tested | Staged | Certified | Tier |
|---|---|---|---|---|---|
| Nigerian services (`nigerian-services`) | yes | yes | yes | no | `STAGED` |
| TripGic travel control plane (`tripgic`) | yes | yes | no | no | `TESTED` |

### Segments

| Capability | Implemented | Tested | Staged | Certified | Tier |
|---|---|---|---|---|---|
| B2B commerce (`b2b`) | yes | yes | yes | no | `STAGED` |
| Creator tools (`creator`) | yes | yes | yes | no | `STAGED` |

### Intelligence

| Capability | Implemented | Tested | Staged | Certified | Tier |
|---|---|---|---|---|---|
| AI services (`ai`) | yes | yes | yes | no | `STAGED` |
| AI workforce orchestration (`ai-workforce`) | yes | yes | yes | no | `STAGED` |
| Analytics & reporting (`analytics`) | yes | yes | yes | no | `STAGED` |

### Tier totals

| Tier | Capabilities |
|---|---|
| `PRODUCTION_CERTIFIED` | 0 |
| `STAGED` | 22 |
| `TESTED` | 1 |
| `IMPLEMENTED` | 0 |
| `ABSENT` | 0 |

## Measured inventory

| Artifact | Count | Measured from |
|---|---|---|
| Prisma models | 874 | `backend/prisma/schema.prisma` |
| Prisma enums | 114 | `backend/prisma/schema.prisma` |
| Migrations | 153 | `backend/prisma/migrations/` |
| Mounted API route groups | 238 | `backend/src/routes/index.ts` |
| Route modules | 237 | `backend/src/routes/*.routes.ts` |
| Service modules | 505 | `backend/src/services/` |
| Queue workers | 4 | `backend/src/queue/*.worker.ts` |
| Backend test files | 509 | `backend/tests/` |
| Frontend test files | 194 | `frontend/tests/` |
| Browser E2E specs | 10 | `frontend/e2e/` |
| Frontend pages | 337 | `frontend/src/app/**/page.tsx` |
| CI/CD workflows | 9 | `.github/workflows/` |
| Operational runbooks | 15 | `docs/ops/*-runbook.md` |

## Release phases

| # | Phase | Status |
|---|---|---|
| 1 | CI/CD and automated deployment | `BLOCKED_GITHUB_ACTIONS_BILLING` |
| 2 | Real staging infrastructure | `BLOCKED_AWS_ACCOUNT_AND_HOSTED_RUN` |
| 3 | Real external services | `BLOCKED_PROVIDER_SANDBOX_CREDENTIALS_AND_RUN` |
| 4 | Redis, workers, and queues | `CODE_PRESENT_HOSTED_EVIDENCE_PENDING` |
| 5 | Observability | `LOCAL_CHECK_PASS_HOSTED_EVIDENCE_PENDING` |
| 6 | Disaster recovery | `BLOCKED_HOSTED_RDS_PITR` |
| 7 | Security hardening | `PARTIAL_LOCAL_DB_AND_AWS_IAM_REVALIDATION_REQUIRED` |
| 8 | Accessibility | `FORMAL_AUDIT_REQUIRED` |
| 9 | Compliance and legal readiness | `ORGANIZATIONAL_SIGNOFF_REQUIRED` |

## Open release blockers

| Blocker | Owner | Required evidence |
|---|---|---|
| `BL-04` | platform-operations + AWS security | Current Checkov results with every finding cleared or individually justified and approved; successful provider-backed init/validate; IAM simulation; account-reviewed plan; explicit state/KMS/Multi-AZ decisions. |
| `BL-05` | platform-operations | Successful provider-backed validation and account-reviewed plan/apply; healthy API/frontend/worker, RDS, Redis, storage, monitoring and migrations; approved marketplace smoke and rollback artifacts. |
| `BL-07` | integration-operations | Redacted credentialed sandbox reports for each requested integration, including Nigerian services and successful/failed/invalid/replay/reconciliation cases as applicable; no production keys or real money movement. |
| `BL-08` | database-operations + security | Fresh approved PostgreSQL evidence for FORCE RLS, runtime-role privileges, tenant negative probes, balanced ledger/wallet/escrow, webhook replay protection, and withdrawal/payout controls. |
| `BL-09` | database-operations | Current local full-catalog restore artifact with checksums and post-restore business invariants. |
| `BL-10` | database-operations | Hosted AWS snapshot and PITR restore identifiers/timestamps, verifier and checksums, measured RTO/RPO, and retained redacted S3 evidence. |
| `github-actions-billing` | github-account-owner | Successful hosted CI/release artifacts and workflow URLs with runners assigned and steps executed on the current branch. |
| `delivery-provider-access` | integration-operations | Signed authorized carrier agreement, official account docs, sandbox quote/label/webhook/tracking/cancel/reconciliation transcript, and approved live shipment/tracking evidence if required. |
| `commercial-approval-initial-launch` | business-owner + legal/compliance | Signed provider agreements/merchant approvals and written commercial/legal authorization for each capability before activation. |
| `accessibility-compliance` | governance | Independent accessibility/privacy/compliance/legal audit reports, remediation dispositions, and signed approvals. |
| `production-approval` | product-owner + operations + governance | Signed controlled-pilot or production decision with capability-level approvals after all critical technical and governance gates pass. |
| `runtime-role-ledger-grant` | database-operations + security | Fresh install and existing install evidence on the approved migration set; security file passing on a copy of the target database; read-only grant check on the target database. |
| `fingerprint-pins` | owner (individual approvals) | A per-pin approval record naming the row and the digest; public API reference check passing after the approved pins are set; regression test in place for pin 3. |
| `refresh-token-family-policy` | security + owner | Approved policy record; enabled pending tests in backend/tests/refreshTokenFamilyPolicyDb.test.ts passing; client single-flight changes reviewed in web, mobile and SDK. |
| `featureFreeze-status-vocabulary` | owner | featureFreezeGovernance passing with the decided vocabulary; no change to the meaning of any backlog status. |
| `notification-queue-test-isolation` | engineering | At least 10 concurrent runs of the three-file set (vendorPayoutEngineDb, vendorPayoutFundingDb, notificationQueueDeliveryRlsDb) with zero failures; per-file namespace evidence. |
| `reconciliation-production-run` | database-operations | Pre-check output; v2 script run with ON_ERROR_STOP=1; before and after ledger and digest fingerprint; rollback evidence if refused. |

---

Blockers, phases, and certification sign-offs live in
`docs/ops/production-status.json`. Edit that file — never this one.
