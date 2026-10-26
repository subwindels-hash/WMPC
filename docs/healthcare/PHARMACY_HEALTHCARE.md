# Pharmacy & Healthcare Marketplace — Pharmacy, Prescriptions and Verified Providers

**Status:** ✅ Implemented (infrastructure + enforcement). **No country is activated by this work.**
**Added:** 2026-10-25 · **Vertical:** `commerce.pharmacy_healthcare` · **Surface:** `/api/v1/pharmacy`, `/pharmacy` (web), mobile router
**Related:** [`../FEATURE_CONTROL_SYSTEM.md`](../../FEATURE_CONTROL_SYSTEM.md), [`../CAPABILITY_MATRIX.md`](../CAPABILITY_MATRIX.md), [`../ARCHITECTURE.md`](../../ARCHITECTURE.md)

---

## 1. What this is, and what it deliberately is not

This is a **regulated vertical on top of the one WMPC catalogue**. A medicine is an ordinary
`Product` row plus a `HealthcareMedicine` extension; a clinic appointment is an ordinary
`Appointment` plus a `HealthcareServiceOffering`. Cart, checkout, payments, escrow, settlement,
reviews, search, vendor dashboards and admin tooling are reused unchanged — there is no parallel
commerce system.

It is **not** a demo page. There is no seeded pharmacy, doctor, clinic or medicine anywhere in this
module. The public surfaces read `healthcare_provider_profiles` and `healthcare_medicines`, which can
only be populated by a real vendor account after an administrator has verified the licences the
provider type requires (see `PROVIDER_TYPE_RULES` in `healthcareCompliance.ts`).

When a country has not been activated — which is **every** country at the time of writing — the
public API does not return an empty-but-working storefront. It returns:

```json
{ "items": [], "unavailable": true, "code": "REGION_NOT_CONFIGURED",
  "reason": "Pharmacy and healthcare services are not yet available in NG. …" }
```

and the UI states that in words. Fabricating availability is the one failure mode this module is
built to prevent.

---

## 2. Three independent gates (none implies another)

| Gate | Stored in | Default | Effect when closed |
|---|---|---|---|
| **Feature flag** | `platform_features` / `platform_feature_states` (`commerce.pharmacy_healthcare*`) | OFF | new use blocked with `423 FEATURE_DISABLED`; existing records untouched |
| **Country policy** | `healthcare_region_policies.country_code` | `NOT_CONFIGURED` | catalogue empty + `unavailable: true`; checkout throws `403` |
| **Per-item compliance** | provider/credential/medicine/batch/prescription rows | fail-closed | that specific order or listing is refused with a machine-readable code |

A feature flag can never make a country available: `assertHealthcareCheckoutAllowed` reads the region
policy directly from the database inside the pricing transaction. Conversely, activating a country
does not bypass the feature flag.

---

## 3. Provider onboarding and verification

`POST /pharmacy/provider/apply` → `POST /pharmacy/provider/credentials` → `POST /pharmacy/provider/submit-verification`
→ administrator review (`POST /pharmacy/admin/providers/:id/review`, `POST /pharmacy/admin/credentials/:id/review`).

* The applicant must own a **WMPC vendor account with a vendor profile**. Healthcare onboarding reuses
  `vendor_profiles`; the existing vendor dashboard keeps working unchanged.
* `PROVIDER_TYPE_RULES` decides what each type must supply — e.g. a `PHARMACY` needs
  `BUSINESS_REGISTRATION` + `PHARMACY_PERMIT` + `PHARMACIST_LICENCE`; a `CLINIC` needs
  `BUSINESS_REGISTRATION` + `FACILITY_LICENCE` + `MEDICAL_DIRECTOR_LICENCE`.
* **Verification is state, not a badge.** `APPROVE`/`REINSTATE` re-evaluate every mandatory credential
  and throw `409 VERIFICATION_INCOMPLETE` with `{missing, invalid}`, so an administrator cannot approve
  a provider whose licence is absent, unverified or expired. `SUSPEND` cascades to listings, services
  and staff.
* Documents are sealed with AES-256-GCM (`healthcareCrypto.service.ts`) and written under
  `HEALTHCARE_DOCUMENT_DIR` — **never** `/uploads`, so no licence scan is reachable from the public
  static mount. Only `document_ref` (`HDOC-[A-F0-9]{32}`) is stored with the row.
* Every decision is appended to `healthcare_review_decisions`, a hash-chained table
  (`prev_hash` → `entry_hash`, HMAC key `hmac:audit-chain`). Rows are never updated or deleted.

### Licence expiry

`sweepHealthcareLicences()` runs hourly from `jobs/sweeps.job.ts` (18th timer): it expires stale
credentials, downgrades the provider to `EXPIRED`, unpublishes it, suspends its listings and flags
`RENEWAL_DUE` inside 30 days. A pharmacy cannot silently keep selling on a lapsed permit.

---

## 4. Prescriptions and the checkout gate

Flow: consent → document upload → `POST /pharmacy/prescriptions` (encrypted payload) → pharmacist
review (`POST /pharmacy/prescriptions/:ref/review`, with a mandatory clinical checklist) →
`APPROVED` / `PARTIALLY_APPROVED` → checkout with `prescriptionRef`.

The gate lives in **`order.service.createOrder`**, inside the same transaction that prices and charges
the order:

```
POST /api/v1/orders { ..., prescriptionRef }
  → assertHealthcareCheckoutAllowed(tx, …)
      1. feature flags (vertical, prescriptions, controlled medicines)
      2. country capabilities per medicine type
      3. provider VERIFIED + published + licensed for the destination
      4. listing PUBLISHED (not draft/suspended/recalled)
      5. an unexpired batch where batches are tracked
      6. an APPROVED prescription covering every prescription-only line
```

Documented error codes: `PRESCRIPTION_REQUIRED`, `PRESCRIPTION_NOT_FOUND`, `PRESCRIPTION_NOT_APPROVED`,
`PRESCRIPTION_EXPIRED`, `QUANTITY_NOT_COVERED`, `QUANTITY_LIMIT_EXCEEDED`, `PROVIDER_NOT_VERIFIED`,
`PROVIDER_NOT_LICENSED_FOR_COUNTRY`, `LISTING_NOT_APPROVED`, `PRODUCT_RECALLED`, `NO_VALID_BATCH`,
`CONTROLLED_MEDICINES_NOT_ENABLED`, `MEDICINE_CATEGORY_NOT_ALLOWED_IN_REGION`,
`HEALTHCARE_PROVIDER_REQUIRED`, `DELIVERY_COUNTRY_REQUIRED`.

Because the check is inside `createOrder`, **there is no request shape that bypasses it**: not a
different controller, not a missing field, not a cart built through the public product API. A
prescription belonging to another patient is indistinguishable from a missing one (404, not 403), so
the endpoint cannot be used to probe for references.

---

## 5. PHI handling

| Concern | Implementation |
|---|---|
| Encryption at rest | `healthcare_prescriptions.encrypted_payload`, `…items.directions_encrypted`, `healthcare_incidents.description_encrypted`, licence documents — AES-256-GCM, HKDF domain `wmpc-healthcare-v1`, purpose-bound keys |
| Encryption in transit | platform-wide TLS termination; no PHI in query strings |
| Public storefronts | prescriptions never appear; public medicine pages expose product facts only |
| URLs | only opaque refs (`RX-…`, `HDOC-…`); no clinical content |
| Notifications | title + opaque ref + screen name only |
| Analytics | `redactHealthFields()` strips PHI before anything reaches an analytics payload; it matches clinical *keys* (`patient`, `prescriber`, `items`, `…encrypted…`, `diagnosis`, `medicine`, `prescription…`) and drops the whole value, so nested patient objects cannot slip through as a container |
| Access logging | `healthcare_access_logs` — every PHI read records actor, actor type, purpose, lawful basis, IP, request id; the patient can read their own log |
| Chain integrity | `GET /pharmacy/admin/audit/verify?chain=access|review` recomputes the chain |
| Administrator access | `blockAdminClinicalAccess` — platform staff cannot open clinical content at all; they see the audit trail |
| Consent | purpose-scoped rows (`PRESCRIPTION_PROCESSING`, `PHI_SHARING_WITH_PROVIDER` required; `HEALTHCARE_MARKETING`, `RESEARCH` strictly optional), versioned, withdrawable, with an evidence hash |
| Retention | `prescription_retention_days` per country (default 365); `sweepPrescriptionRetention()` destroys expired payloads |

---

## 6. Access control

`HEALTHCARE_ROLE_CAPABILITIES` (`middleware/healthcare.middleware.ts`):

| Capability | SUPER_ADMIN | ADMIN | CONTROL_ADMIN | everyone else |
|---|---|---|---|---|
| `healthcare.provider.view` | ✅ | ✅ | ✅ | ❌ |
| `healthcare.provider.decide` | ✅ | ✅ | ❌ | ❌ |
| `healthcare.credential.decide` | ✅ | ✅ | ❌ | ❌ |
| `healthcare.listing.decide` | ✅ | ✅ | ❌ | ❌ |
| `healthcare.service.decide` | ✅ | ✅ | ❌ | ❌ |
| `healthcare.region.manage` | ✅ | ❌ | ❌ | ❌ |
| `healthcare.incident.manage` | ✅ | ✅ | ❌ | ❌ |
| `healthcare.audit.view` | ✅ | ✅ | ✅ | ❌ |
| `healthcare.sweep.run` | ✅ | ✅ | ❌ | ❌ |

The role is **re-read from the database on every request** (never trusted from the JWT), and every
denial is written to `admin_audit_logs` as `healthcare.capability.denied`.

---

## 7. Country activation (why nothing is available yet)

`upsertRegionPolicy` requires `assertActivationEvidence`: `regulator_name`, `law_reference`,
`pharmacy_licensing_rule`, `prescription_rule`, `medicine_registration_rule`, `data_protection_rule`
(each ≥ 3 characters) plus at least one enabled capability. `PROHIBITED` enables nothing. Every
transition writes a `REGION` decision.

Ship-it honestly: until a market's licensing, prescription handling and data-protection rules have
been reviewed and recorded, that market shows **"Not available in this country yet"** with the reason.
That is the intended state, not an unfinished one.

---

## 8. Surfaces

* Web: `/pharmacy`, `/pharmacy/medicines/[productId]`, `/pharmacy/providers`, `/pharmacy/providers/[slug]`,
  `/pharmacy/services`, `/pharmacy/prescriptions`, `/pharmacy/apply`, `/pharmacy/support`,
  `/dashboard/vendor/pharmacy`, `/dashboard/admin/pharmacy`.
* Checkout: `/checkout` fetches prescription flags for the cart, blocks payment without an approved
  prescription, and sends only `prescriptionRef`.
* Mobile: the Menu sheet carries *Pharmacy & healthcare* and *Healthcare services* rows, and every
  `/pharmacy*` deep link maps through `mobile/src/navigation/linkRouter.ts` to the mobile info page
  `pharmacy` (translated in all 12 storefront languages via the shared web copy catalogue). The app has
  no native pharmacy screens yet and never fakes a storefront: prescription intake and pharmacist review
  stay on the web, where the checkout gate runs. Covered by `mobile/__tests__/pharmacyLinks.test.tsx`.
* Health: `GET /api/v1/health` unchanged; the vertical adds no boot-time dependency.

---

## 9. Rollback and data lifecycle

`backend/scripts/pharmacy-healthcare-rollback.sql` drops the sixteen `healthcare_*` tables and is
**destructive** (`DROP TABLE … CASCADE`). Before running it:

1. **Export before drop.** `SELECT * FROM healthcare_review_decisions` and
   `SELECT * FROM healthcare_access_logs` are accountability records that may be required by a
   regulator; export them (they are the only copy of "who decided what, and who read what").
2. Export patient prescriptions **only** with a documented legal basis, and store the export encrypted.
   The payloads are sealed with the platform key, so an export without the key is not readable —
   export the key reference, not the key.
3. Record the deletion itself in `admin_audit_logs`.
4. Deactivate the feature flag first (`commerce.pharmacy_healthcare` → `DISABLED`) so no request can
   reach a half-dropped schema.

---

## 10. Verification

| Check | Command |
|---|---|
| Schema validity | `npm --prefix backend run db:migrate:baseline:check` |
| RLS completeness (758 tenant-bound tables, 16 new) | `npx vitest run tests/tenantRlsMigrationIntegrity.test.ts` |
| Feature census (185 entries) | `npx vitest run tests/platformFeatureControl.test.ts` |
| Sweep wiring (18 timers) | `npx vitest run tests/sweepSchedulerWiring.test.ts` |
| Route reachability | `npx vitest run tests/routeReachability.test.ts` |
| Rules (compliance/crypto/region/Rx gate) | `npx vitest run tests/healthcareCompliance.test.ts` |
| OpenAPI/SDK/graphql drift | `npm --prefix backend run openapi:check` · `sdk:check` · `graphql:check` |
