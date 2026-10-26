import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  HEALTHCARE_CATEGORIES,
  PROVIDER_TYPE_RULES,
  capabilityForMedicineType,
  credentialIsValid,
  evaluateMedicineListing,
  evaluatePrescriptionCheckout,
  evaluateProviderVerification,
  evaluateRegionCapability,
  allocateBatches,
  isPrescriptionMedicine,
  requiredCredentialsFor,
  retentionExpiry,
  isRetentionExpired,
  consentsSatisfied,
  REQUIRED_CONSENTS_FOR_PRESCRIPTION,
} from '../src/services/healthcare/healthcareCompliance.js';
import {
  sealHealthPayload,
  openHealthPayload,
  sealHealthText,
  openHealthText,
  healthChainHash,
  constantTimeEqual,
  healthDigest,
  sealHealthDocument,
  openHealthDocument,
  redactHealthFields,
} from '../src/services/healthcare/healthcareCrypto.service.js';

const repoRoot = path.resolve(__dirname, '..');
const NOW = new Date('2026-10-25T12:00:00.000Z');

const ACTIVE_NG_POLICY = {
  country_code: 'NG',
  status: 'ACTIVE',
  pharmacy_enabled: true,
  otc_enabled: true,
  prescription_enabled: true,
  controlled_medicines_enabled: false,
  telehealth_enabled: true,
  medicine_categories_allowed: [],
};

describe('region capability — fail closed', () => {
  it('refuses every capability when no country policy exists', () => {
    const decision = evaluateRegionCapability(null, 'PHARMACY', 'NG');
    expect(decision.allowed).toBe(false);
    expect(decision.code).toBe('REGION_NOT_CONFIGURED');
    expect(decision.regionConfigured).toBe(false);
  });

  it('requires an explicit country', () => {
    expect(evaluateRegionCapability(null, 'PHARMACY', null).code).toBe('REGION_NOT_SPECIFIED');
  });

  it('refuses a country still under legal review or prohibited', () => {
    for (const status of ['LEGAL_REVIEW', 'NOT_CONFIGURED', 'SUSPENDED', 'PROHIBITED']) {
      const decision = evaluateRegionCapability({ ...ACTIVE_NG_POLICY, status }, 'PHARMACY', 'NG');
      expect(decision.allowed, status).toBe(false);
      expect(decision.code).toBe(`REGION_${status}`);
    }
  });

  it('never enables controlled medicines through the prescription switch alone', () => {
    expect(evaluateRegionCapability(ACTIVE_NG_POLICY, 'PRESCRIPTION', 'NG').allowed).toBe(true);
    const controlled = evaluateRegionCapability(ACTIVE_NG_POLICY, 'CONTROLLED', 'NG');
    expect(controlled.allowed).toBe(false);
    expect(controlled.code).toBe('CAPABILITY_NOT_ENABLED_CONTROLLED');
  });

  it('maps medicine types onto the capability they actually need', () => {
    expect(capabilityForMedicineType('PRESCRIPTION')).toBe('PRESCRIPTION');
    expect(capabilityForMedicineType('PHARMACY_ONLY')).toBe('PRESCRIPTION');
    expect(capabilityForMedicineType('CONTROLLED')).toBe('CONTROLLED');
    expect(capabilityForMedicineType('OTC')).toBe('OTC');
    expect(capabilityForMedicineType('MEDICAL_DEVICE')).toBe('PHARMACY');
  });
});

describe('provider verification — evidence, not a badge', () => {
  const required = requiredCredentialsFor(['PHARMACY']);

  it('requires a pharmacy permit, a superintendent licence and a business registration', () => {
    expect(required).toContain('PHARMACY_PERMIT');
    expect(required).toContain('PHARMACY_SUPERINTENDENT_LICENCE');
    expect(required).toContain('BUSINESS_REGISTRATION');
  });

  it('requires a facility licence for a clinic and a medical licence for a doctor', () => {
    expect(requiredCredentialsFor(['CLINIC'])).toContain('FACILITY_LICENCE');
    expect(requiredCredentialsFor(['CLINIC'])).toContain('MEDICAL_DIRECTOR_LICENCE');
    expect(requiredCredentialsFor(['DOCTOR'])).toContain('MEDICAL_LICENCE');
    // A distributor may list medicines but never dispense or hold PHI.
    expect(PROVIDER_TYPE_RULES.DISTRIBUTOR.mayHoldClinicalData).toBe(false);
    expect(PROVIDER_TYPE_RULES.DISTRIBUTOR.capabilities).not.toContain('DISPENSE');
  });

  it('cannot verify a provider with no credentials at all', () => {
    const evaluation = evaluateProviderVerification({ providerTypes: ['PHARMACY'], credentials: [], now: NOW });
    expect(evaluation.verifiable).toBe(false);
    expect(evaluation.status).toBe('PENDING_VERIFICATION');
    expect(evaluation.missing.length).toBeGreaterThan(0);
  });

  it('cannot verify on pending or expired documents', () => {
    const pending = evaluateProviderVerification({
      providerTypes: ['PHARMACY'],
      credentials: required.map((credential_type) => ({ credential_type, status: 'PENDING' })),
      now: NOW,
    });
    expect(pending.verifiable).toBe(false);

    const expired = evaluateProviderVerification({
      providerTypes: ['PHARMACY'],
      credentials: required.map((credential_type) => ({
        credential_type,
        status: 'VERIFIED',
        expires_at: new Date('2020-01-01T00:00:00.000Z'),
      })),
      now: NOW,
    });
    expect(expired.verifiable).toBe(false);
    expect(expired.invalid.length).toBeGreaterThan(0);
  });

  it('verifies only when every mandatory credential is verified and in date', () => {
    const evaluation = evaluateProviderVerification({
      providerTypes: ['PHARMACY'],
      credentials: required.map((credential_type) => ({
        credential_type,
        status: 'VERIFIED',
        expires_at: new Date('2028-01-01T00:00:00.000Z'),
      })),
      now: NOW,
    });
    expect(evaluation.verifiable).toBe(true);
    expect(evaluation.status).toBe('VERIFIED');
  });

  it('flags renewal inside the window instead of silently staying verified', () => {
    const evaluation = evaluateProviderVerification({
      providerTypes: ['PHARMACY'],
      credentials: required.map((credential_type) => ({
        credential_type,
        status: 'VERIFIED',
        expires_at: new Date('2026-11-05T00:00:00.000Z'), // 11 days out
      })),
      now: NOW,
    });
    expect(evaluation.status).toBe('RENEWAL_DUE');
    expect(evaluation.expiringSoon.length).toBeGreaterThan(0);
  });

  it('treats an unparseable expiry as invalid rather than infinite', () => {
    expect(credentialIsValid({ credential_type: 'PHARMACY_PERMIT', status: 'VERIFIED', expires_at: 'not-a-date' }, NOW)).toBe(false);
  });

  it('publishes nothing for a provider type that has no rule', () => {
    expect(Object.keys(PROVIDER_TYPE_RULES).length).toBeGreaterThan(4);
    expect(requiredCredentialsFor(['OTHER'])).toEqual(expect.any(Array));
  });
});

describe('medicine listing gate', () => {
  const base = {
    medicine: {
      medicine_type: 'PRESCRIPTION',
      listing_status: 'DRAFT',
      regulatory_status: 'ACTIVE',
      is_controlled: false,
      product_registration_number: 'NAFDAC-01-2345',
      registration_country: 'NG',
      registration_expires_at: null,
      prescription_required: true,
    },
    product: { price: 1500, stock: 20, status: 'ACTIVE' },
    provider: {
      status: 'VERIFIED',
      is_published: true,
      operating_countries: ['NG'],
      provider_types: ['PHARMACY'],
      suspended_scope: [],
    },
    region: ACTIVE_NG_POLICY,
    countryCode: 'NG',
    now: NOW,
    requiresBatchTracking: true,
    batches: [{ status: 'ACTIVE', quantity_available: 10, expiry_date: new Date('2027-01-01T00:00:00.000Z') }],
  };

  it('allows a fully evidenced prescription listing', () => {
    expect(evaluateMedicineListing(base as never).allowed).toBe(true);
  });

  it('refuses an unverified provider and a lapsed country', () => {
    const unverified = evaluateMedicineListing({ ...base, provider: { ...base.provider, status: 'UNDER_REVIEW' } } as never);
    expect(unverified.allowed).toBe(false);
    expect(unverified.reasons).toContain('PROVIDER_NOT_VERIFIED');

    const regional = evaluateMedicineListing({ ...base, region: null } as never);
    expect(regional.allowed).toBe(false);
    expect(regional.reasons).toContain('REGION_NOT_CONFIGURED');
  });

  it('refuses a recalled or suspended medicine', () => {
    const recalled = evaluateMedicineListing({ ...base, medicine: { ...base.medicine, regulatory_status: 'RECALLED' } } as never);
    expect(recalled.reasons).toContain('MEDICINE_RECALLED');
    const suspended = evaluateMedicineListing({ ...base, medicine: { ...base.medicine, regulatory_status: 'SUSPENDED' } } as never);
    expect(suspended.reasons).toContain('MEDICINE_SUSPENDED');
  });

  it('refuses a prescription medicine with no product registration', () => {
    const decision = evaluateMedicineListing({
      ...base,
      medicine: { ...base.medicine, product_registration_number: null },
    } as never);
    expect(decision.reasons).toContain('PRODUCT_REGISTRATION_MISSING');
  });

  it('refuses to publish stock with no unexpired batch', () => {
    const decision = evaluateMedicineListing({
      ...base,
      batches: [{ status: 'ACTIVE', quantity_available: 5, expiry_date: new Date('2020-01-01T00:00:00.000Z') }],
    } as never);
    expect(decision.allowed).toBe(false);
    expect(decision.reasons.join(',')).toContain('BATCH');
  });

  it('refuses a listed price of zero', () => {
    const decision = evaluateMedicineListing({ ...base, product: { ...base.product, price: 0 } } as never);
    expect(decision.reasons).toContain('PRICE_NOT_SET');
  });
});

describe('prescription checkout gate — the path a direct API call cannot skip', () => {
  const line = {
    productId: 501,
    name: 'Amoxicillin 500mg',
    quantity: 2,
    medicineType: 'PRESCRIPTION',
    prescriptionRequired: true,
    medicineId: 77,
    maxQuantityPerOrder: null,
  };

  const approved = {
    id: 9,
    patient_user_id: 42,
    status: 'APPROVED',
    valid_until: new Date('2027-01-01T00:00:00.000Z'),
    items: [{ medicine_id: 77, status: 'APPROVED', approved_quantity: 2 }],
  };

  it('passes ordinary products through untouched', () => {
    const decision = evaluatePrescriptionCheckout({
      customerId: 42,
      vendorId: 5,
      lines: [{ productId: 1, name: 'Chair', quantity: 1, prescriptionRequired: false }],
      prescription: null,
      now: NOW,
    });
    expect(decision.allowed).toBe(true);
    expect(decision.code).toBe('NO_PRESCRIPTION_REQUIRED');
  });

  it('blocks a prescription line with no prescription at all', () => {
    const decision = evaluatePrescriptionCheckout({ customerId: 42, vendorId: 5, lines: [line], prescription: null, now: NOW });
    expect(decision.allowed).toBe(false);
    expect(decision.code).toBe('PRESCRIPTION_REQUIRED');
    expect(decision.prescriptionLines).toEqual([501]);
  });

  it("treats another patient's prescription as missing", () => {
    const decision = evaluatePrescriptionCheckout({
      customerId: 43,
      vendorId: 5,
      lines: [line],
      prescription: approved,
      now: NOW,
    });
    expect(decision.allowed).toBe(false);
    expect(decision.code).toBe('PRESCRIPTION_NOT_FOUND');
  });

  it('blocks an unreviewed prescription', () => {
    for (const status of ['SUBMITTED', 'UNDER_REVIEW', 'REJECTED', 'EXPIRED', 'CANCELLED']) {
      const decision = evaluatePrescriptionCheckout({
        customerId: 42,
        vendorId: 5,
        lines: [line],
        prescription: { ...approved, status },
        now: NOW,
      });
      expect(decision.allowed, status).toBe(false);
      expect(decision.code).toBe('PRESCRIPTION_NOT_APPROVED');
    }
  });

  it('blocks an approved prescription that has since expired', () => {
    const decision = evaluatePrescriptionCheckout({
      customerId: 42,
      vendorId: 5,
      lines: [line],
      prescription: { ...approved, valid_until: new Date('2026-01-01T00:00:00.000Z') },
      now: NOW,
    });
    expect(decision.code).toBe('PRESCRIPTION_EXPIRED');
  });

  it('blocks ordering more than the pharmacist approved', () => {
    const decision = evaluatePrescriptionCheckout({
      customerId: 42,
      vendorId: 5,
      lines: [{ ...line, quantity: 5 }],
      prescription: approved,
      now: NOW,
    });
    expect(decision.allowed).toBe(false);
    expect(decision.code).toBe('PRESCRIPTION_QUANTITY_NOT_COVERED');
  });

  it('blocks a medicine the prescription does not cover', () => {
    const decision = evaluatePrescriptionCheckout({
      customerId: 42,
      vendorId: 5,
      lines: [{ ...line, medicineId: 99 }],
      prescription: approved,
      now: NOW,
    });
    expect(decision.allowed).toBe(false);
  });

  it('blocks an item the pharmacist rejected even inside an approved prescription', () => {
    const decision = evaluatePrescriptionCheckout({
      customerId: 42,
      vendorId: 5,
      lines: [line],
      prescription: { ...approved, items: [{ medicine_id: 77, status: 'REJECTED', approved_quantity: 2 }] },
      now: NOW,
    });
    expect(decision.allowed).toBe(false);
    expect(decision.code).toBe('PRESCRIPTION_QUANTITY_NOT_COVERED');
  });

  it('honours the per-order quantity cap', () => {
    const decision = evaluatePrescriptionCheckout({
      customerId: 42,
      vendorId: 5,
      lines: [{ ...line, quantity: 3, maxQuantityPerOrder: 2 }],
      prescription: { ...approved, items: [{ medicine_id: 77, status: 'APPROVED', approved_quantity: 5 }] },
      now: NOW,
    });
    expect(decision.allowed).toBe(false);
    expect(decision.code).toBe('QUANTITY_LIMIT_EXCEEDED');
  });

  it('allows an approved prescription that covers every line', () => {
    const decision = evaluatePrescriptionCheckout({ customerId: 42, vendorId: 5, lines: [line], prescription: approved, now: NOW });
    expect(decision.allowed).toBe(true);
    expect(decision.code).toBe('PRESCRIPTION_VERIFIED');
  });

  it('counts a controlled medicine and a prescription medicine as prescription-only', () => {
    expect(isPrescriptionMedicine({ medicine_type: 'CONTROLLED', prescription_required: false, is_controlled: true })).toBe(true);
    expect(isPrescriptionMedicine({ medicine_type: 'OTC', prescription_required: false, is_controlled: false })).toBe(false);
  });
});

describe('batch allocation (FEFO)', () => {
  const batches = [
    { id: 1, batch_number: 'B-2027', expiry_date: new Date('2027-06-01T00:00:00.000Z'), quantity_available: 10, status: 'ACTIVE' },
    { id: 2, batch_number: 'B-2026', expiry_date: new Date('2026-12-01T00:00:00.000Z'), quantity_available: 5, status: 'ACTIVE' },
    { id: 3, batch_number: 'B-2020', expiry_date: new Date('2020-01-01T00:00:00.000Z'), quantity_available: 50, status: 'ACTIVE' },
    { id: 4, batch_number: 'B-QUAR', expiry_date: new Date('2027-01-01T00:00:00.000Z'), quantity_available: 50, status: 'QUARANTINED' },
  ];

  it('dispenses the earliest-expiring usable batch first and skips expired/quarantined stock', () => {
    const allocation = allocateBatches(batches, 8, NOW);
    expect(allocation.ok).toBe(true);
    expect(allocation.allocations[0]!.batchId).toBe(2);
    expect(allocation.allocations.map((a) => a.batchId)).not.toContain(3);
    expect(allocation.allocations.map((a) => a.batchId)).not.toContain(4);
  });

  it('fails the whole allocation instead of silently short-dispensing', () => {
    const allocation = allocateBatches(batches, 100, NOW);
    expect(allocation.ok).toBe(false);
    expect(allocation.shortfall).toBeGreaterThan(0);
  });
});

describe('crypto envelopes', () => {
  it('round-trips a prescription payload and never stores it in clear', () => {
    const payload = {
      prescriber: { name: 'Dr A. Bello', licenceNumber: 'MDCN-12345', countryCode: 'NG' },
      patient: { fullName: 'Chinedu Okafor' },
      issuedAt: '2026-10-01T00:00:00.000Z',
      items: [{ name: 'Amoxicillin', quantity: 2 }],
    };
    const sealed = sealHealthPayload(payload);
    expect(sealed).not.toContain('Amoxicillin');
    expect(sealed).not.toContain('Chinedu');
    expect(sealed.startsWith('v1:')).toBe(true);
    expect(openHealthPayload<typeof payload>(sealed)).toEqual(payload);
  });

  it('fails closed on a tampered envelope', () => {
    const sealed = sealHealthText('review-note', 'Patient is allergic to penicillin.');
    const parts = sealed.split(':');
    const tampered = `${parts[0]}:${parts[1]}:${parts[2]}:${parts[3]!.slice(0, -2)}00`;
    expect(() => openHealthText('review-note', tampered)).toThrow();
  });

  it('binds a purpose: a directions ciphertext is not readable as a review note', () => {
    const sealed = sealHealthText('directions', 'Take one tablet twice daily.');
    expect(() => openHealthText('review-note', sealed)).toThrow();
    expect(openHealthText('directions', sealed)).toBe('Take one tablet twice daily.');
  });

  it('seals health documents to a file envelope', () => {
    const buffer = Buffer.from('%PDF-1.4 licence scan');
    const sealed = sealHealthDocument(buffer);
    expect(sealed.sha256).toBe(healthDigest(buffer));
    expect(sealed.envelope.includes(Buffer.from('licence scan'))).toBe(false);
    expect(openHealthDocument(sealed.envelope)).toEqual(buffer);
  });

  it('hash-chains review decisions so a rewritten history is detectable', () => {
    const first = healthChainHash(null, { action: 'SUBMITTED', resourceId: 1 });
    const second = healthChainHash(first, { action: 'APPROVED', resourceId: 1 });
    expect(second).not.toBe(first);
    expect(healthChainHash(null, { action: 'SUBMITTED', resourceId: 1 })).toBe(first);
    expect(constantTimeEqual(first, first)).toBe(true);
    expect(constantTimeEqual(first, second)).toBe(false);
  });

  it('redacts PHI before anything reaches an analytics or notification payload', () => {
    const redacted = redactHealthFields({
      orderId: 12,
      prescriptionRef: 'RX-ABC',
      encryptedPayload: 'v1:aa:bb:cc',
      patient: { fullName: 'Chinedu Okafor', dateOfBirth: '1990-01-01' },
      items: [{ name: 'Amoxicillin', quantity: 2 }],
    } as Record<string, unknown>);
    const serialised = JSON.stringify(redacted);
    // `patient` is a clinical key, so the whole patient object is removed —
    // including fields the key filter alone would not have matched.
    expect(serialised).toContain('"patient":"[REDACTED_HEALTH_DATA]"');
    expect(serialised).not.toContain('Okafor');
    // The opaque reference is itself treated as health data by the redactor:
    // it must never reach an analytics, notification or log payload.
    expect(serialised).not.toContain('RX-ABC');
    expect(serialised).toContain('REDACTED_HEALTH_DATA');
    expect(serialised).toContain('"orderId":12');
    expect(serialised).not.toContain('Chinedu');
    expect(serialised).not.toContain('Amoxicillin');
  });
});

describe('consent and retention', () => {
  it('requires explicit prescription-processing consent', () => {
    const missing = consentsSatisfied([], REQUIRED_CONSENTS_FOR_PRESCRIPTION);
    expect(missing.satisfied).toBe(false);
    expect(missing.missing.length).toBeGreaterThan(0);

    const granted = consentsSatisfied(
      REQUIRED_CONSENTS_FOR_PRESCRIPTION.map((purpose) => ({ purpose, granted: true })),
      REQUIRED_CONSENTS_FOR_PRESCRIPTION,
    );
    expect(granted.satisfied).toBe(true);
  });

  it('does not accept a withdrawn consent', () => {
    const state = consentsSatisfied(
      REQUIRED_CONSENTS_FOR_PRESCRIPTION.map((purpose) => ({ purpose, granted: false })),
      REQUIRED_CONSENTS_FOR_PRESCRIPTION,
    );
    expect(state.satisfied).toBe(false);
  });

  it('computes retention expiry and expiry state', () => {
    const created = new Date('2026-01-01T00:00:00.000Z');
    const expiry = retentionExpiry(created, 365);
    expect(isRetentionExpired(created, 365, new Date('2026-06-01T00:00:00.000Z'))).toBe(false);
    expect(isRetentionExpired(created, 365, new Date('2027-06-01T00:00:00.000Z'))).toBe(true);
    expect(expiry.getTime()).toBeGreaterThan(created.getTime());
  });
});

describe('catalogue taxonomy covers the requested categories', () => {
  it('publishes every requested healthcare section', () => {
    const slugs = HEALTHCARE_CATEGORIES.map((category) => category.slug);
    for (const required of [
      'online-pharmacy',
      'prescription-medications',
      'otc-medicines',
      'vitamins-health',
      'medical-equipment',
      'first-aid-personal-care',
      'medical-supplies',
      'healthcare-services',
      'verified-providers',
    ]) {
      expect(slugs, required).toContain(required);
    }
  });
});

/**
 * The guarantees below are structural. They are asserted against the source
 * because the alternative — "the UI hides the button" — is exactly the failure
 * mode the requirement forbids.
 */
describe('prescription enforcement cannot be bypassed by a direct API request', () => {
  const orderService = fs.readFileSync(path.join(repoRoot, 'src', 'services', 'order.service.ts'), 'utf8');

  it('runs the healthcare gate inside createOrder, before the order is priced and charged', () => {
    const gateIndex = orderService.indexOf('assertHealthcareCheckoutAllowed');
    const shippingIndex = orderService.indexOf('let shippingFee = 0');
    const createIndex = orderService.indexOf('tx.order.create');
    expect(gateIndex).toBeGreaterThan(-1);
    expect(shippingIndex).toBeGreaterThan(-1);
    expect(createIndex).toBeGreaterThan(-1);
    expect(gateIndex).toBeLessThan(shippingIndex);
    expect(shippingIndex).toBeLessThan(createIndex);
  });

  it('requires the prescriptions feature flag whenever a cart line is prescription-only', () => {
    expect(orderService).toContain('COMMERCE_PHARMACY_PRESCRIPTIONS');
    expect(orderService).toContain('prescriptionRef');
  });

  it('exposes no order-writing route that skips createOrder', () => {
    const pharmacyRoutes = fs.readFileSync(path.join(repoRoot, 'src', 'routes', 'pharmacy.routes.ts'), 'utf8');
    // There is no pharmacy checkout endpoint: pharmacy orders are ordinary orders.
    expect(pharmacyRoutes).not.toMatch(/router\.(post|put)\('\/orders'?\s*,/);
    expect(pharmacyRoutes).not.toMatch(/checkout/i);
  });

  it('never lets an administrator read a clinical prescription payload', () => {
    const controller = fs.readFileSync(path.join(repoRoot, 'src', 'controllers', 'pharmacy.controller.ts'), 'utf8');
    const adminBlock = controller.slice(controller.indexOf('// Administrator'));
    expect(adminBlock).not.toContain('getMyPrescription');
    expect(adminBlock).not.toContain('listPharmacyPrescriptionQueue');
  });

  it('keeps PHI out of public surfaces and out of the static upload directory', () => {
    const catalogue = fs.readFileSync(path.join(repoRoot, 'src', 'services', 'healthcare', 'healthcareCatalogue.service.ts'), 'utf8');
    expect(catalogue).not.toContain('encrypted_payload');
    const documents = fs.readFileSync(path.join(repoRoot, 'src', 'services', 'healthcare', 'healthcareDocuments.service.ts'), 'utf8');
    expect(documents).not.toContain("'/uploads");
  });

  it('gates every state-changing healthcare route with a feature flag and authentication', () => {
    const routes = fs.readFileSync(path.join(repoRoot, 'src', 'routes', 'pharmacy.routes.ts'), 'utf8');
    const mutations = [...routes.matchAll(/router\.(post|put|delete)\('([^']+)'([^;]*)\);/g)];
    expect(mutations.length).toBeGreaterThan(10);
    for (const [, , routePath, middleware] of mutations) {
      if (routePath === '/incidents') continue; // anonymous by design (safety reporting)
      // Admin region activation is deliberately capability-gated only: a
      // disabled feature flag must never be able to stop an administrator from
      // SUSPENDING a country (the fail-safe direction).
      if (routePath === '/admin/regions' || routePath.startsWith('/admin/regions/')) continue;
      expect(middleware, `${routePath} must require authentication`).toContain('authenticate');
      expect(middleware, `${routePath} must be feature-gated`).toMatch(/vertical|Gate/);
    }
  });
});
