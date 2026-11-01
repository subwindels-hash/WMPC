# WMPC capability and status matrix

<!-- GENERATED FILE — DO NOT EDIT BY HAND.
     Source: scripts/generate-capability-matrix.mjs
     Regenerate: npm run capability:matrix
     Drift guard: npm run capability:check (runs in CI and the release gate) -->

Every figure below is measured from the repository at generation time.
No count in this file is maintained by hand, and no status tier can be
claimed without the evidence described in "How a tier is earned".

Release status (docs/ops/production-status.json): **NOT_PRODUCTION_CERTIFIED** as of 2026-11-01.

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
| Prisma models | 862 | `backend/prisma/schema.prisma` |
| Prisma enums | 114 | `backend/prisma/schema.prisma` |
| Migrations | 135 | `backend/prisma/migrations/` |
| Mounted API route groups | 235 | `backend/src/routes/index.ts` |
| Route modules | 234 | `backend/src/routes/*.routes.ts` |
| Service modules | 490 | `backend/src/services/` |
| Queue workers | 4 | `backend/src/queue/*.worker.ts` |
| Backend test files | 450 | `backend/tests/` |
| Frontend test files | 170 | `frontend/tests/` |
| Browser E2E specs | 8 | `frontend/e2e/` |
| Frontend pages | 323 | `frontend/src/app/**/page.tsx` |
| CI/CD workflows | 9 | `.github/workflows/` |
| Operational runbooks | 15 | `docs/ops/*-runbook.md` |

## Release phases

| # | Phase | Status |
|---|---|---|
| 1 | CI/CD and automated deployment | `COMPLETE` |
| 2 | Real staging infrastructure | `EXTERNAL_CONFIGURATION_REQUIRED` |
| 3 | Real external services | `CREDENTIAL_CERTIFICATION_REQUIRED` |
| 4 | Redis, workers, and queues | `COMPLETE` |
| 5 | Observability | `HOSTED_EVIDENCE_REQUIRED` |
| 6 | Disaster recovery | `HOSTED_EVIDENCE_REQUIRED` |
| 7 | Security hardening | `EXTERNAL_REVIEW_REQUIRED` |
| 8 | Accessibility | `FORMAL_AUDIT_REQUIRED` |
| 9 | Compliance and legal readiness | `ORGANIZATIONAL_SIGNOFF_REQUIRED` |

## Open release blockers

| Blocker | Owner | Required evidence |
|---|---|---|
| `gift-card-buyback-provider` | integration-operations | Provider authorization and contract; official API documentation; approved sandbox report proving submission, card verification, final funds settlement, signature/replay controls, duplicate handling, reconciliation, and payout lifecycle end-to-end. Issuance-only Reloadly capabilities do not satisfy this requirement. |
| `delivery-provider-access` | integration-operations | Signed carrier agreement and WMPC-issued credentials; official API documentation for the contracted account; sandbox transcript covering quote, shipment creation, label, webhook verification/replay, tracking, cancellation and invoice reconciliation; one small authorised live shipment whose tracking reference resolves on the public tracking page. |
| `hosted-staging` | platform-operations | Successful staging workflow URL, Terraform outputs, deployment health, and staging smoke report. |
| `provider-certification` | integration-operations | Credentialed certification reports for all seven targets: payments, Nigerian services, storage, malware scanning, email, and AI services. Missing configuration is reported as a failure, never a silent pass. |
| `hosted-disaster-recovery` | database-operations | Restored database identifiers, timestamps, checksum results, RTO/RPO measurements, and retained drill artifacts. |
| `accessibility-compliance` | governance | Approved audit reports, remediation dispositions, and signed release attestations. |
| `github-actions-billing` | github-account-owner | Successful hosted CI, browser-journey and deployment workflow URLs for the current marketplace revision. Historical success and local checks do not substitute for this evidence. |
| `tripgic-supplier-contract` | integration-operations | Official per-product schemas, authentication/base URL confirmation, webhook signature/replay contract, idempotency and duplicate-charge guarantees, credentialed sandbox transcripts for search→verify→book→pay→confirm→issue→cancel/refund→status, and Super Admin approval. See docs/tripgic/INTEGRATION_STATUS.md. |

---

Blockers, phases, and certification sign-offs live in
`docs/ops/production-status.json`. Edit that file — never this one.
