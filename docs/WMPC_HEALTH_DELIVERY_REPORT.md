# WMPC Health — Delivery Report (2026-10-26)

## 1. Reference pages & workflows reviewed (Amazon Health / Amazon Pharmacy)

Reviewed live on 2026-10-26 (signed-in flows redirect to Amazon sign-in and were mapped from their public entry points):

| Reference | Workflow understood | WMPC equivalent |
|---|---|---|
| health.amazon.com home | Unified health hub; condition-based care entry points; scheduled vs on-demand care; pharmacy cross-sell | `/health` hub linking every WMPC Health section |
| Browse-all-health flyout | One Medical membership, On-Demand Care, Pharmacy, Health Benefits Connector, FSA/HSA, OTC benefits | WMPC Health sections: consultations, pharmacy, benefits, wellness (no FSA/HSA — US-specific, explained as insurer/HMO cover instead) |
| health.amazon.com/health-ai | Health AI assistant for education/navigation with provider escalation | `/health/assistant` + `POST /api/v1/pharmacy/assistant` (guardrailed, below) |
| Health Benefits Connector (`/health-condition-programs`) | Programme categories (weight, nutrition, mental health, diabetes, BP, MSK) with coverage check | `/health/wellness` (provider-run programmes) + `/health/benefits` coverage check |
| Health topics / condition pages | Condition education leading to care | `/health/education` + 8 original articles with seek-care guidance |
| pharmacy.amazon.com home | Medicine ordering, insurance check, refill benefits, pharmacist access | `/pharmacy` (pre-existing vertical: catalogue, Rx-gated checkout) |
| pharmacy.amazon.com/how-it-works | Add prescription (transfer/new) → order → delivery workflow | `/health/how-it-works`, `/pharmacy/prescriptions`, pharmacist review queue |
| pharmacy.amazon.com/pillpack, /pricing, /help (nav-mapped) | Packaging programme, pricing/insurance, help & FAQ | PillPack-style packaging is provider-specific (not claimed); help/FAQ at `/health/faq`, safety reporting at `/pharmacy/support` |

## 2. WMPC pages created or updated

**Created this delivery:** `/health` (hub), `/health/consultations`, `/health/wellness`, `/health/benefits`, `/health/education`, `/health/education/[slug]`, `/health/assistant`, `/health/how-it-works`, `/health/faq`; shared `components/health/HealthServiceBrowser.tsx` (real booking UI); site-catalog registration for all pages.

**Pre-existing (verified, reused, not redesigned):** `/pharmacy`, `/pharmacy/medicines/[productId]`, `/pharmacy/providers(+/[slug])`, `/pharmacy/services` (booking), `/pharmacy/prescriptions`, `/pharmacy/apply`, `/pharmacy/support`, `/bookings`. Homepage and unrelated pages untouched.

## 3. Working features & completed integrations

- **Pharmacy & ordering** (pre-existing, verified): verified-provider catalogue, batch expiry/stock, prescription submission with encrypted documents, pharmacist review queue, Rx-gated checkout enforced server-side, dispensing records, order manifest.
- **Provider onboarding & verification** (pre-existing): VENDOR application, credential upload/review, staff, admin review centre with named capabilities, expiring-credential sweep, regulator-vs-document verification levels shown honestly.
- **Consultations & appointments** (pre-existing booking + new UI): slot booking reusing the platform appointment service; consent, region and separate telehealth flag gates enforced server-side; new consultations page with booking dialog.
- **Wellness programmes** (new): `WELLNESS_PROGRAMME` service type; `GET /pharmacy/wellness`; enrolment = real provider booking.
- **Health Assistant** (new): deterministic, reviewed responses; emergency escalation (incl. self-harm), diagnosis & prescribing refusals, terminology glossary, navigation to real workflows; authenticated + rate-limited + feature-gated.
- **Education** (new): 8 original articles via API (centrally correctable), each with when-to-seek-care guidance.
- **Benefits** (new): overview + coverage check that returns `NOT_INTEGRATED` unless an operator configures a real integration (`HEALTHCARE_INSURER_INTEGRATIONS`).
- **Safety/privacy** (pre-existing): encrypted health payloads/documents, hash-chained audit log, consent purposes, retention rules, region fail-closed policies, public incident reporting, admin audit verification.

## 4. Real providers or partners onboarded

**None — and none claimed.** No real healthcare business was onboarded during this sandbox delivery; the provider directory contains only providers who complete application + credential review. No insurer/HMO partnership is claimed (Benefits page says so explicitly). Seed/demo accounts are platform test accounts, not presented as healthcare providers.

## 5. Awaiting external providers, credentials, regulatory approval or API access

- Country activation: `healthcare_region_policies` rows (licensing review per country) — all regulated trading stays fail-closed until an operator activates a country.
- Real provider supply: pharmacies/clinics/doctors must apply and pass verification.
- Insurer/HMO direct billing: requires signed integrations; configure via `HEALTHCARE_INSURER_INTEGRATIONS` only when real.
- Telehealth: requires the telehealth feature flag + country enablement + licensed professionals per service.
- Production secrets/infrastructure per existing production-readiness status (unchanged by this task).

## 6. Automated tests & end-to-end verification evidence

- `backend/tests/healthAssistant.test.ts` (new, 10 tests): emergency/self-harm escalation, diagnosis & prescribing refusals, terminology, navigation, disclaimer-on-every-reply, education integrity, benefits honesty (unconfigured vs configured integrations). **10/10 pass.**
- `backend/tests/healthcareCompliance.test.ts` (pre-existing, 48 tests incl. route-gating invariants — new routes comply): **48/48 pass** (58/58 total for the health suites).
- TypeScript: backend health modules and frontend health pages compile clean (`tsc --noEmit` filtered to changed modules: no errors).
- Frontend production build: all 9 `/health` routes built successfully.
- Live E2E (embedded PostgreSQL 17 + Redis + migrated schema + seed): `GET /pharmacy/education`, `/education/:slug`, `/benefits`, `/assistant` (capabilities), `/wellness` (correct fail-closed `REGION_NOT_CONFIGURED` for NG), overview — all 200 with correct payloads; authenticated `POST /assistant` returned `EMERGENCY` escalation and `PRESCRIBING_REFUSAL`; `POST /benefits/check` returned `NOT_INTEGRATED`; all 10 frontend health/pharmacy pages returned HTTP 200 from the running site.
- Known pre-existing issue (not introduced here): migration `20261026000000_private_security_hire` fails on a fresh DB with "constraint already exists"; the pharmacy/healthcare migration applies cleanly. Flagged for the owning module.
