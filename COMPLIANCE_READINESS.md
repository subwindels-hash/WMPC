# WINDELS Compliance Readiness

> **Status:** ⬜ NOT STARTED — Application-level controls present; external legal/compliance sign-offs pending.
> **Last Updated:** 2026-08-16
> **Owner:** Legal / Compliance / Engineering

---

## Overview

This document tracks compliance certification across three regimes:

| Regime | Primary Authority | Scope | Status |
|--------|-----------------|-------|--------|
| **NDPR** | Nigeria Data Protection Regulation | Primary regime (marketplace operates from Abuja, NG) | ⬜ NOT STARTED |
| **GDPR** | EU General Data Protection Regulation | Applies for EU data subjects | ⬜ NOT STARTED |
| **PCI-DSS** | Payment Card Industry Data Security Standard | SAQ-A scope (card data delegated to providers) | ⬜ NOT STARTED |

---

## 1. NDPR (Nigeria Data Protection Regulation)

### Status: ⬜ NOT STARTED

### Existing Controls
- Lawful-basis and consent capture implemented
- Data-subject access/erasure paths implemented (auto-delete + legal/GDPR module, Session 7)
- Audit logging tenant-attributed across all 31 ad-hoc `auditLog.create` sites
- Tenant isolation via RLS (645/664 tables, 97.1%)
- Encrypted transport (HTTPS)
- RBAC with no self-service privilege escalation

### Required Actions

| # | Item | Owner | Deadline | Status | Evidence |
|---|------|-------|----------|--------|----------|
| N1 | Register DPO information | Legal | TBD | ⬜ NOT STARTED | — |
| N2 | Complete NDPR registration/documentation | Legal | TBD | ⬜ NOT STARTED | — |
| N3 | Prepare annual audit filing | Legal | TBD | ⬜ NOT STARTED | — |
| N4 | Complete data protection documentation | Legal | TBD | ⬜ NOT STARTED | — |
| N5 | Establish evidence archive | Legal | TBD | ⬜ NOT STARTED | — |

### Sign-off
- **Required:** DPO / Legal counsel
- **Status:** ⬜ EXTERNAL SIGN-OFF REQUIRED

---

## 2. GDPR (EU General Data Protection Regulation)

### Status: ⬜ NOT STARTED

### Existing Controls
- Right to access / erasure / portability implemented (Session 7 legal module)
- Data minimisation: reverse geocoding resolves to city granularity, stores no coordinates
- Consent capture implemented
- Tenant isolation prevents cross-tenant data leakage
- Audit logging for data-access events

### Required Actions

| # | Item | Owner | Deadline | Status | Evidence |
|---|------|-------|----------|--------|----------|
| G1 | Sign DPAs with applicable subprocessors | Legal | TBD | ⬜ NOT STARTED | — |
| G2 | Complete Records of Processing Activities (ROPA) | Legal | TBD | ⬜ NOT STARTED | — |
| G3 | Complete data-processing inventory | Legal | TBD | ⬜ NOT STARTED | — |
| G4 | Document data retention requirements | Legal | TBD | ⬜ NOT STARTED | — |
| G5 | Document data subject rights procedures | Legal | TBD | ⬜ NOT STARTED | — |
| G6 | Complete international transfer documentation (where applicable) | Legal | TBD | ⬜ NOT STARTED | — |

### Sign-off
- **Required:** Legal counsel
- **Status:** ⬜ EXTERNAL SIGN-OFF REQUIRED

---

## 3. PCI-DSS (Payment Card Industry Data Security Standard)

### Status: ⬜ NOT STARTED

### Scope Assessment
WINDELS uses a **scope-reduction strategy**:
- **No card data is stored, processed or transmitted by WINDELS.** Card capture is delegated to payment providers (Flutterwave / Paystack / Stripe).
- This keeps the platform in **SAQ-A** scope.
- Tokenised references only; secret scanning enforced in the release gate.

### Required Actions

| # | Item | Owner | Deadline | Status | Evidence |
|---|------|-------|----------|--------|----------|
| P1 | Complete SAQ-A self-assessment | Security | TBD | ⬜ NOT STARTED | — |
| P2 | Complete production-domain ASV scanning | Security | TBD | ⬜ NOT STARTED | — |
| P3 | Validate payment architecture | Security | TBD | ⬜ NOT STARTED | — |
| P4 | Collect compliance evidence | Security | TBD | ⬜ NOT STARTED | — |

### Sign-off
- **Required:** QSA / Security lead
- **Status:** ⬜ EXTERNAL SIGN-OFF REQUIRED

---

## 4. Cross-Cutting Technical Controls

These controls apply across all three regimes and are already implemented:

| Control | Location | Verified |
|---------|----------|----------|
| Tenant isolation via RLS | 645/664 tables (97.1%), all tenant-bound tables covered | ✅ |
| Encrypted transport (HTTPS) | ALB HTTP→HTTPS redirect in Terraform | ✅ |
| Rate limiting + helmet | Backend middleware | ✅ |
| RBAC (no self-service privilege escalation) | `requirePermission` middleware | ✅ |
| Immutable financial ledgers | Escrow ledger, wallet ledger | ✅ |
| Audit logging (tenant-attributed) | 31/31 `auditLog.create` sites | ✅ |
| Consent capture | Consent records model | ✅ |
| Data subject access/erasure | Legal module (Session 7) | ✅ |
| Secret scanning | Release gate | ✅ |

---

## 5. Risk Register

| Risk | Likelihood | Impact | Mitigation | Status |
|------|-----------|--------|------------|--------|
| NDPR non-compliance penalty | Medium | High | Controls implemented; registration pending | ✅ Mitigated at code level |
| GDPR cross-tenant data exposure | Low | Critical | RLS on all tenant-bound tables (645/645) | ✅ Mitigated |
| PCI-DSS scope creep | Low | High | Card data fully delegated; SAQ-A scope | ✅ Mitigated |
| DPA not signed with sub-processor | Medium | Medium | Blocking DPAs until providers selected | ⬜ PENDING |

---

## 6. Change Log

| Date | Item | Change |
|------|------|--------|
| 2026-08-16 | Initial | Compliance readiness document created |