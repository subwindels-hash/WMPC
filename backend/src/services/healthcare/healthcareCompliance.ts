// ============================================================
// WMPC — Pharmacy & Healthcare compliance rules (2026-10-25)
//
// Pure, deterministic policy functions. No database, no clock of its own, no
// network: every caller passes the records and the current time, so the rules
// can be unit-tested exhaustively and the API layer cannot "helpfully" relax
// them.
//
// The governing principle is FAIL CLOSED:
//   • no region policy row  → the service is unavailable there,
//   • region not ACTIVE     → the service is unavailable there,
//   • credential expired    → the provider is not verified for that purpose,
//   • approval missing      → the listing is not published and checkout fails,
//   • prescription missing  → a prescription-only line cannot be ordered.
//
// Nothing here invents a licence, a registration number or a regulator result.
// A verification is only ever recorded from evidence an administrator or a
// configured regulator adapter actually produced.
// ============================================================

export const HEALTHCARE_CATEGORIES = [
  {
    slug: 'online-pharmacy',
    label: 'Online Pharmacy',
    icon: '💊',
    description: 'Licensed pharmacies dispensing prescription and over-the-counter medicines.',
    kind: 'PHARMACY',
  },
  {
    slug: 'prescription-medications',
    label: 'Prescription Medications',
    icon: '📋',
    description: 'Prescription-only medicines requiring a valid prescription and pharmacist review.',
    kind: 'PRESCRIPTION',
  },
  {
    slug: 'otc-medicines',
    label: 'Over-the-Counter Medicines',
    icon: '🧴',
    description: 'Non-prescription medicines approved for self-selection.',
    kind: 'OTC',
  },
  {
    slug: 'vitamins-health',
    label: 'Vitamins & Health Products',
    icon: '🍊',
    description: 'Vitamins, minerals and food supplements from verified sellers.',
    kind: 'VITAMIN',
  },
  {
    slug: 'medical-equipment',
    label: 'Medical Equipment & Devices',
    icon: '🩺',
    description: 'Verified medical devices and equipment, including regulated device classes.',
    kind: 'MEDICAL_DEVICE',
  },
  {
    slug: 'first-aid-personal-care',
    label: 'First Aid & Personal Care',
    icon: '🩹',
    description: 'First-aid supplies and personal care products.',
    kind: 'FIRST_AID',
  },
  {
    slug: 'medical-supplies',
    label: 'Medical Supplies',
    icon: '🧰',
    description: 'Consumables and supplies for clinics, pharmacies and home care.',
    kind: 'MEDICAL_SUPPLY',
  },
  {
    slug: 'healthcare-services',
    label: 'Healthcare Services',
    icon: '🏥',
    description: 'Consultations, screenings and clinic appointments from verified professionals.',
    kind: 'SERVICE',
  },
  {
    slug: 'verified-providers',
    label: 'Pharmacies, Clinics & Verified Providers',
    icon: '✅',
    description: 'Directory of providers whose licences WMPC has reviewed and verified.',
    kind: 'PROVIDER_DIRECTORY',
  },
] as const;

export type HealthcareCategorySlug = (typeof HEALTHCARE_CATEGORIES)[number]['slug'];

export function healthcareCategory(slug: string) {
  return HEALTHCARE_CATEGORIES.find((category) => category.slug === slug) ?? null;
}

/** Wording shown wherever a clinical service is offered. */
export const SERVICE_META = {
  deliveredBy: 'INDEPENDENT_LICENSED_PROVIDER',
  marketplaceNotice:
    'WMPC is a marketplace. Clinical services are delivered by the independently licensed provider named on each booking; WMPC does not itself practise medicine.',
  wellnessNotice:
    'General wellness products are not medicines and are not a substitute for diagnosis or treatment by a licensed professional.',
};

export const MEDICINE_TYPES = [
  'PRESCRIPTION',
  'PHARMACY_ONLY',
  'OTC',
  'CONTROLLED',
  'VITAMIN',
  'MEDICAL_DEVICE',
  'FIRST_AID',
  'MEDICAL_SUPPLY',
] as const;
export type MedicineType = (typeof MEDICINE_TYPES)[number];

export const PROVIDER_TYPES = [
  'PHARMACY',
  'DISTRIBUTOR',
  'EQUIPMENT_VENDOR',
  'CLINIC',
  'DOCTOR',
  'PHARMACIST',
  'OTHER',
] as const;
export type ProviderType = (typeof PROVIDER_TYPES)[number];

export const CREDENTIAL_TYPES = [
  'BUSINESS_REGISTRATION',
  'PHARMACY_PERMIT',
  'PHARMACIST_LICENCE',
  'PHARMACY_SUPERINTENDENT_LICENCE',
  'MEDICAL_LICENCE',
  'FACILITY_LICENCE',
  'MEDICAL_DIRECTOR_LICENCE',
  'MEDICINE_DISTRIBUTION_PERMIT',
  'IMPORT_PERMIT',
  'PRODUCT_REGISTRATION',
  'TAX_ID',
  'PROFESSIONAL_INDEMNITY',
  'OTHER',
] as const;
export type CredentialType = (typeof CREDENTIAL_TYPES)[number];

/**
 * Credentials each provider type must hold, and what the type is allowed to do.
 * `required` is the minimum set that must reach VERIFIED status before the
 * provider can perform `capabilities`. Region policies may add further
 * requirements (the service intersects and logs the difference).
 */
export const PROVIDER_TYPE_RULES: Record<ProviderType, {
  label: string;
  required: CredentialType[];
  capabilities: Array<'LIST_MEDICINES' | 'DISPENSE' | 'ACCEPT_PRESCRIPTIONS' | 'OFFER_SERVICES' | 'LIST_DEVICES'>;
  mayHoldClinicalData: boolean;
}> = {
  PHARMACY: {
    label: 'Licensed pharmacy',
    required: ['BUSINESS_REGISTRATION', 'PHARMACY_PERMIT', 'PHARMACY_SUPERINTENDENT_LICENCE'],
    capabilities: ['LIST_MEDICINES', 'DISPENSE', 'ACCEPT_PRESCRIPTIONS', 'OFFER_SERVICES'],
    mayHoldClinicalData: true,
  },
  DISTRIBUTOR: {
    label: 'Authorised medicine distributor',
    required: ['BUSINESS_REGISTRATION', 'MEDICINE_DISTRIBUTION_PERMIT'],
    capabilities: ['LIST_MEDICINES'],
    mayHoldClinicalData: false,
  },
  EQUIPMENT_VENDOR: {
    label: 'Medical equipment vendor',
    required: ['BUSINESS_REGISTRATION'],
    capabilities: ['LIST_DEVICES'],
    mayHoldClinicalData: false,
  },
  CLINIC: {
    label: 'Registered clinic / healthcare facility',
    required: ['BUSINESS_REGISTRATION', 'FACILITY_LICENCE', 'MEDICAL_DIRECTOR_LICENCE'],
    capabilities: ['OFFER_SERVICES'],
    mayHoldClinicalData: true,
  },
  DOCTOR: {
    label: 'Licensed doctor',
    required: ['MEDICAL_LICENCE', 'PROFESSIONAL_INDEMNITY'],
    capabilities: ['OFFER_SERVICES'],
    mayHoldClinicalData: true,
  },
  PHARMACIST: {
    label: 'Registered pharmacist',
    required: ['PHARMACIST_LICENCE'],
    capabilities: ['OFFER_SERVICES'],
    mayHoldClinicalData: true,
  },
  OTHER: {
    label: 'Other healthcare business',
    required: ['BUSINESS_REGISTRATION'],
    capabilities: [],
    mayHoldClinicalData: false,
  },
};

export function providerCapabilities(types: readonly string[]): Set<string> {
  const out = new Set<string>();
  for (const type of types) {
    const rule = PROVIDER_TYPE_RULES[type as ProviderType];
    if (rule) for (const capability of rule.capabilities) out.add(capability);
  }
  return out;
}

export function requiredCredentialsFor(types: readonly string[]): CredentialType[] {
  const required = new Set<CredentialType>();
  for (const type of types) {
    const rule = PROVIDER_TYPE_RULES[type as ProviderType];
    if (rule) for (const credential of rule.required) required.add(credential);
  }
  return [...required];
}

/** Types that may publish a medicine of the given kind. */
export function medicineTypesForProvider(types: readonly string[]): MedicineType[] {
  const caps = providerCapabilities(types);
  const out = new Set<MedicineType>();
  if (caps.has('LIST_MEDICINES')) {
    out.add('OTC');
    out.add('PHARMACY_ONLY');
    out.add('PRESCRIPTION');
    out.add('VITAMIN');
    out.add('CONTROLLED');
  }
  if (caps.has('LIST_DEVICES')) {
    out.add('MEDICAL_DEVICE');
    out.add('FIRST_AID');
    out.add('MEDICAL_SUPPLY');
  }
  if (caps.has('DISPENSE')) {
    out.add('FIRST_AID');
    out.add('MEDICAL_SUPPLY');
  }
  return [...out];
}

export function isPrescriptionMedicine(input: {
  medicine_type?: string | null;
  prescription_required?: boolean | null;
  is_controlled?: boolean | null;
}): boolean {
  return Boolean(
    input.prescription_required ||
    input.is_controlled ||
    input.medicine_type === 'PRESCRIPTION' ||
    input.medicine_type === 'CONTROLLED' ||
    input.medicine_type === 'PHARMACY_ONLY',
  );
}

// ------------------------------------------------------------------
// Region capability
// ------------------------------------------------------------------

export type RegionCapability =
  | 'PHARMACY'
  | 'OTC'
  | 'PRESCRIPTION'
  | 'CONTROLLED'
  | 'TELEHEALTH'
  | 'HEALTHCARE_SERVICES';

export interface RegionPolicyShape {
  country_code?: string | null;
  status?: string | null;
  pharmacy_enabled?: boolean | null;
  otc_enabled?: boolean | null;
  prescription_enabled?: boolean | null;
  controlled_medicines_enabled?: boolean | null;
  telehealth_enabled?: boolean | null;
  provider_types_allowed?: readonly string[] | null;
  medicine_categories_allowed?: readonly string[] | null;
}

export interface RegionDecision {
  allowed: boolean;
  code: string;
  reason: string;
  /** Present but false means the region is known and simply not ready. */
  regionConfigured: boolean;
}

/**
 * Is the capability lawfully available in this country right now?
 * A missing policy row is NOT permission: it means nobody has completed the
 * legal review, so the answer is no.
 */
export function evaluateRegionCapability(
  policy: RegionPolicyShape | null | undefined,
  capability: RegionCapability,
  countryCode?: string | null,
): RegionDecision {
  const country = (policy?.country_code ?? countryCode ?? '').toUpperCase();
  if (!country) {
    return { allowed: false, code: 'REGION_NOT_SPECIFIED', reason: 'A delivery country is required to check healthcare availability.', regionConfigured: false };
  }
  if (!policy) {
    return {
      allowed: false,
      code: 'REGION_NOT_CONFIGURED',
      reason: `Pharmacy and healthcare services are not yet available in ${country}. WMPC activates a country only after its licensing and prescription rules have been reviewed.`,
      regionConfigured: false,
    };
  }
  if (policy.status !== 'ACTIVE') {
    return {
      allowed: false,
      code: `REGION_${String(policy.status ?? 'NOT_CONFIGURED')}`,
      reason: `Pharmacy and healthcare services are currently ${String(policy.status ?? 'NOT_CONFIGURED').toLowerCase().replace(/_/g, ' ')} in ${country}.`,
      regionConfigured: true,
    };
  }
  const flag: Record<RegionCapability, boolean> = {
    PHARMACY: Boolean(policy.pharmacy_enabled),
    OTC: Boolean(policy.pharmacy_enabled && policy.otc_enabled),
    PRESCRIPTION: Boolean(policy.pharmacy_enabled && policy.prescription_enabled),
    CONTROLLED: Boolean(policy.pharmacy_enabled && policy.prescription_enabled && policy.controlled_medicines_enabled),
    TELEHEALTH: Boolean(policy.telehealth_enabled),
    HEALTHCARE_SERVICES: Boolean(policy.telehealth_enabled || policy.pharmacy_enabled),
  };
  if (!flag[capability]) {
    return {
      allowed: false,
      code: `CAPABILITY_NOT_ENABLED_${capability}`,
      reason: `This healthcare capability (${capability.toLowerCase().replace(/_/g, ' ')}) is not enabled in ${country}.`,
      regionConfigured: true,
    };
  }
  return { allowed: true, code: 'ALLOWED', reason: `Available in ${country}.`, regionConfigured: true };
}

/** Which capability a medicine type needs in its destination country. */
export function capabilityForMedicineType(medicineType: string | null | undefined): RegionCapability {
  switch (medicineType) {
    case 'CONTROLLED': return 'CONTROLLED';
    case 'PRESCRIPTION':
    case 'PHARMACY_ONLY': return 'PRESCRIPTION';
    case 'OTC': return 'OTC';
    default: return 'PHARMACY';
  }
}

// ------------------------------------------------------------------
// Credentials & provider verification
// ------------------------------------------------------------------

export interface CredentialShape {
  id?: number;
  credential_type: string;
  status?: string | null;
  expires_at?: Date | string | null;
  mandatory?: boolean | null;
}

export function credentialIsValid(credential: CredentialShape, now: Date): boolean {
  if (credential.status !== 'VERIFIED') return false;
  if (!credential.expires_at) return true; // registrations without expiry are valid while VERIFIED
  const expiry = credential.expires_at instanceof Date ? credential.expires_at : new Date(credential.expires_at);
  if (Number.isNaN(expiry.getTime())) return false;
  return expiry.getTime() > now.getTime();
}

export function daysUntil(date: Date | string | null | undefined, now: Date): number | null {
  if (!date) return null;
  const value = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(value.getTime())) return null;
  return Math.floor((value.getTime() - now.getTime()) / 86_400_000);
}

export interface VerificationEvaluation {
  verifiable: boolean;
  status: 'VERIFIED' | 'RENEWAL_DUE' | 'PENDING_VERIFICATION' | 'REJECTED' | 'SUSPENDED';
  missing: string[];
  invalid: string[];
  expiringSoon: string[];
  reasons: string[];
}

/**
 * Can this provider be verified (or stay verified) on the evidence on file?
 * Applies to every capability the provider claims, so a pharmacy missing its
 * superintendent licence cannot be verified even if its business registration
 * is impeccable.
 */
export function evaluateProviderVerification(input: {
  providerTypes: readonly string[];
  credentials: readonly CredentialShape[];
  now: Date;
  renewalWindowDays?: number;
}): VerificationEvaluation {
  const now = input.now;
  const window = input.renewalWindowDays ?? 30;
  const required = requiredCredentialsFor(input.providerTypes);
  const verifiedValid = new Set<string>();
  const invalid: string[] = [];
  const expiringSoon: string[] = [];
  for (const credential of input.credentials) {
    if (credential.mandatory === false) continue;
    const required_here = required.includes(credential.credential_type as CredentialType);
    if (!required_here) continue;
    if (credentialIsValid(credential, now)) {
      verifiedValid.add(credential.credential_type);
      const days = daysUntil(credential.expires_at, now);
      if (days !== null && days <= window) expiringSoon.push(credential.credential_type);
    } else if (credential.status === 'VERIFIED') {
      invalid.push(credential.credential_type);
    }
  }
  const missing = required.filter((type) => !verifiedValid.has(type) && !invalid.includes(type));
  const reasons: string[] = [];
  if (missing.length) reasons.push(`Missing verified credential: ${missing.join(', ')}`);
  if (invalid.length) reasons.push(`Expired or revoked credential: ${invalid.join(', ')}`);
  const verifiable = missing.length === 0 && invalid.length === 0;
  return {
    verifiable,
    status: verifiable ? (expiringSoon.length ? 'RENEWAL_DUE' : 'VERIFIED') : 'PENDING_VERIFICATION',
    missing,
    invalid,
    expiringSoon,
    reasons,
  };
}

// ------------------------------------------------------------------
// Listing approval
// ------------------------------------------------------------------

export interface MedicineListingInput {
  medicine: {
    medicine_type: string;
    is_controlled?: boolean | null;
    prescription_required?: boolean | null;
    product_registration_number?: string | null;
    registration_country?: string | null;
    registration_expires_at?: Date | string | null;
    regulatory_status?: string | null;
    listing_status?: string | null;
    cold_chain_required?: boolean | null;
  };
  product: {
    price?: number | string | { toString(): string } | null;
    stock?: number | null;
    status?: string | null;
  };
  provider: {
    status?: string | null;
    is_published?: boolean | null;
    provider_types?: readonly string[] | null;
    operating_countries?: readonly string[] | null;
    suspended_scope?: readonly string[] | null;
  };
  region: RegionPolicyShape | null | undefined;
  countryCode: string;
  batches?: ReadonlyArray<{ status?: string | null; quantity_available?: number | null; expiry_date?: Date | string | null }>;
  requiresBatchTracking?: boolean;
  now: Date;
}

export interface ListingDecision {
  allowed: boolean;
  targetStatus: 'DRAFT' | 'PENDING_REVIEW' | 'APPROVED' | 'PUBLISHED' | 'SUSPENDED';
  reasons: string[];
}

/**
 * Should this medicine listing be publishable? Runs on every publish attempt
 * and on the periodic licence/batch sweep, so a listing cannot outlive the
 * evidence that justified it.
 */
export function evaluateMedicineListing(input: MedicineListingInput): ListingDecision {
  const reasons: string[] = [];
  const { medicine, product, provider, region, now } = input;
  const country = (input.countryCode || '').toUpperCase();

  if (provider.status !== 'VERIFIED') reasons.push('PROVIDER_NOT_VERIFIED');
  if (provider.is_published === false) reasons.push('PROVIDER_NOT_PUBLISHED');
  if ((provider.suspended_scope ?? []).includes('LISTINGS')) reasons.push('LISTINGS_SUSPENDED');
  if (!(provider.operating_countries ?? []).map((c) => c.toUpperCase()).includes(country)) {
    reasons.push('PROVIDER_NOT_LICENSED_FOR_COUNTRY');
  }

  const allowedTypes = medicineTypesForProvider(provider.provider_types ?? []);
  if (!allowedTypes.includes(medicine.medicine_type as MedicineType)) {
    reasons.push('MEDICINE_TYPE_NOT_ALLOWED_FOR_PROVIDER');
  }

  const capability = capabilityForMedicineType(medicine.medicine_type);
  const regionDecision = evaluateRegionCapability(region, capability, country);
  if (!regionDecision.allowed) reasons.push(regionDecision.code);

  if (isPrescriptionMedicine(medicine) && !(region?.prescription_enabled && region?.status === 'ACTIVE')) {
    // Already covered for PRESCRIPTION/PHARMACY_ONLY; CONTROLLED adds its own.
    if (!reasons.includes('CAPABILITY_NOT_ENABLED_PRESCRIPTION')) reasons.push('PRESCRIPTION_NOT_ENABLED');
  }
  if ((medicine.is_controlled || medicine.medicine_type === 'CONTROLLED') && !region?.controlled_medicines_enabled) {
    reasons.push('CONTROLLED_MEDICINES_NOT_ENABLED');
  }
  if ((region?.medicine_categories_allowed ?? []).length > 0 && !(region?.medicine_categories_allowed ?? []).includes(medicine.medicine_type)) {
    reasons.push('MEDICINE_CATEGORY_NOT_ALLOWED_IN_REGION');
  }

  if (medicine.regulatory_status === 'RECALLED' || medicine.listing_status === 'RECALLED') reasons.push('MEDICINE_RECALLED');
  if (medicine.regulatory_status === 'SUSPENDED') reasons.push('MEDICINE_SUSPENDED');

  if (isPrescriptionMedicine(medicine) || medicine.medicine_type === 'MEDICAL_DEVICE') {
    if (!medicine.product_registration_number) reasons.push('PRODUCT_REGISTRATION_MISSING');
    if (medicine.registration_country && medicine.registration_country.toUpperCase() !== country) {
      reasons.push('PRODUCT_REGISTRATION_COUNTRY_MISMATCH');
    }
    const expiry = medicine.registration_expires_at ? new Date(medicine.registration_expires_at) : null;
    if (expiry && !Number.isNaN(expiry.getTime()) && expiry.getTime() <= now.getTime()) {
      reasons.push('PRODUCT_REGISTRATION_EXPIRED');
    }
  }

  const price = Number(product.price ?? 0);
  if (!(price > 0)) reasons.push('PRICE_NOT_SET');
  if ((product.stock ?? 0) <= 0) reasons.push('NO_STOCK');
  if (product.status === 'INACTIVE' || product.status === 'DRAFT') reasons.push('PRODUCT_NOT_ACTIVE');

  if (input.requiresBatchTracking) {
    const usable = (input.batches ?? []).filter((batch) => {
      if (batch.status !== 'ACTIVE') return false;
      if ((batch.quantity_available ?? 0) <= 0) return false;
      const expiry = batch.expiry_date ? new Date(batch.expiry_date) : null;
      return Boolean(expiry && !Number.isNaN(expiry.getTime()) && expiry.getTime() > now.getTime());
    });
    if (usable.length === 0) reasons.push('NO_VALID_UNEXPIRED_BATCH');
    if (medicine.cold_chain_required && usable.length === 0) reasons.push('COLD_CHAIN_BATCH_REQUIRED');
  }

  return {
    allowed: reasons.length === 0,
    targetStatus: reasons.length === 0 ? 'PUBLISHED' : 'SUSPENDED',
    reasons: [...new Set(reasons)],
  };
}

// ------------------------------------------------------------------
// Prescription checkout gate
// ------------------------------------------------------------------

export interface CheckoutLineInput {
  productId: number;
  name: string;
  quantity: number;
  /** From healthcare_medicines; null for ordinary marketplace products. */
  medicineType?: string | null;
  prescriptionRequired: boolean;
  medicineId?: number | null;
  coldChainRequired?: boolean | null;
  maxQuantityPerOrder?: number | null;
}

export interface PrescriptionShape {
  id: number;
  patient_user_id: number;
  status: string;
  valid_until?: Date | string | null;
  assigned_provider_id?: number | null;
  items: Array<{
    id?: number;
    medicine_id?: number | null;
    prescribed_name?: string | null;
    status?: string | null;
    approved_quantity?: number | null;
    quantity?: number | null;
  }>;
}

export interface CheckoutGateDecision {
  allowed: boolean;
  code: string;
  reasons: string[];
  /** Lines that require a prescription, for the client to explain the block. */
  prescriptionLines: number[];
}

/**
 * The single authoritative checkout rule for prescription medicines.
 *
 * Called from `order.service.createOrder` for EVERY order, inside the same
 * transaction that charges the customer. A caller that skips the pharmacy UI
 * and posts straight to `POST /orders` hits exactly this function, so the
 * prescription requirement cannot be bypassed through a direct API request.
 */
export function evaluatePrescriptionCheckout(input: {
  customerId: number;
  vendorId: number;
  lines: readonly CheckoutLineInput[];
  prescription: PrescriptionShape | null;
  now: Date;
  requirePharmacistReview?: boolean;
}): CheckoutGateDecision {
  const now = input.now;
  const prescriptionLines = input.lines.filter((line) => line.prescriptionRequired);
  if (prescriptionLines.length === 0) {
    return { allowed: true, code: 'NO_PRESCRIPTION_REQUIRED', reasons: [], prescriptionLines: [] };
  }
  const ids = prescriptionLines.map((line) => line.productId);
  const reasons: string[] = [];

  for (const line of input.lines) {
    if (line.maxQuantityPerOrder != null && line.quantity > line.maxQuantityPerOrder) {
      reasons.push(`QUANTITY_LIMIT_EXCEEDED:${line.productId}`);
    }
    if (line.quantity <= 0) reasons.push(`INVALID_QUANTITY:${line.productId}`);
  }

  if (!input.prescription) {
    return {
      allowed: false,
      code: 'PRESCRIPTION_REQUIRED',
      reasons: ['A valid prescription, reviewed by a licensed pharmacist, is required for this order.'],
      prescriptionLines: ids,
    };
  }

  const rx = input.prescription;
  if (rx.patient_user_id !== input.customerId) {
    // Do not confirm that another patient's prescription exists.
    return {
      allowed: false,
      code: 'PRESCRIPTION_NOT_FOUND',
      reasons: ['No prescription on your account covers this order.'],
      prescriptionLines: ids,
    };
  }
  if (rx.status !== 'APPROVED' && rx.status !== 'PARTIALLY_APPROVED') {
    return {
      allowed: false,
      code: 'PRESCRIPTION_NOT_APPROVED',
      reasons: [`Your prescription is ${String(rx.status).toLowerCase().replace(/_/g, ' ')} and cannot be dispensed yet.`],
      prescriptionLines: ids,
    };
  }
  if (rx.valid_until) {
    const validUntil = rx.valid_until instanceof Date ? rx.valid_until : new Date(rx.valid_until);
    if (Number.isNaN(validUntil.getTime()) || validUntil.getTime() <= now.getTime()) {
      return {
        allowed: false,
        code: 'PRESCRIPTION_EXPIRED',
        reasons: ['Your prescription has expired. Upload a current prescription to continue.'],
        prescriptionLines: ids,
      };
    }
  }

  const approved = rx.items.filter((item) => item.status === 'APPROVED' || item.status === 'SUBSTITUTED');
  const remaining = new Map(approved.map((item) => [
    item.medicine_id ?? -1,
    Math.max(0, Number(item.approved_quantity ?? item.quantity ?? 0)),
  ]));

  for (const line of prescriptionLines) {
    const key = line.medicineId ?? -1;
    if (key === -1) {
      reasons.push(`PRESCRIPTION_LINE_UNMATCHED:${line.productId}`);
      continue;
    }
    const available = remaining.get(key) ?? 0;
    if (available < line.quantity) {
      reasons.push(`PRESCRIPTION_QUANTITY_NOT_COVERED:${line.productId}`);
      continue;
    }
    remaining.set(key, available - line.quantity);
    // Cold-chain handling is enforced at dispensing (delivery method +
    // cold-chain courier) rather than at checkout, where the destination
    // provider has not been chosen yet.
  }

  if (reasons.length > 0) {
    return {
      allowed: false,
      code: reasons[0]!.split(':')[0]!,
      reasons: [
        'The prescription on file does not cover every prescription-only item in this order.',
        ...reasons,
      ],
      prescriptionLines: ids,
    };
  }

  return { allowed: true, code: 'PRESCRIPTION_VERIFIED', reasons: [], prescriptionLines: ids };
}

// ------------------------------------------------------------------
// Batch allocation (FEFO) & dispensing
// ------------------------------------------------------------------

export interface BatchShape {
  id: number;
  batch_number: string;
  expiry_date: Date | string;
  quantity_available: number;
  status?: string | null;
}

export interface BatchAllocation {
  ok: boolean;
  allocations: Array<{ batchId: number; batchNumber: string; quantity: number; expiryDate: Date }>;
  shortfall: number;
  reason?: string;
}

/**
 * First-expired-first-out allocation. Expired, quarantined, recalled and
 * depleted batches are never selected, and a shortfall fails the whole
 * allocation rather than silently dispensing part of a prescription.
 */
export function allocateBatches(
  batches: readonly BatchShape[],
  requested: number,
  now: Date,
): BatchAllocation {
  if (!Number.isInteger(requested) || requested <= 0) {
    return { ok: false, allocations: [], shortfall: requested, reason: 'INVALID_QUANTITY' };
  }
  const usable = batches
    .filter((batch) => (batch.status ?? 'ACTIVE') === 'ACTIVE')
    .filter((batch) => Number(batch.quantity_available) > 0)
    .map((batch) => ({ batch, expiry: new Date(batch.expiry_date) }))
    .filter(({ expiry }) => !Number.isNaN(expiry.getTime()) && expiry.getTime() > now.getTime())
    .sort((a, b) => a.expiry.getTime() - b.expiry.getTime() || a.batch.id - b.batch.id);

  const allocations: BatchAllocation['allocations'] = [];
  let remaining = requested;
  for (const { batch, expiry } of usable) {
    if (remaining === 0) break;
    const take = Math.min(remaining, Number(batch.quantity_available));
    allocations.push({
      batchId: batch.id,
      batchNumber: batch.batch_number,
      quantity: take,
      expiryDate: expiry,
    });
    remaining -= take;
  }
  if (remaining > 0) {
    return { ok: false, allocations, shortfall: remaining, reason: 'INSUFFICIENT_VALID_STOCK' };
  }
  return { ok: true, allocations, shortfall: 0 };
}

// ------------------------------------------------------------------
// Retention & consent
// ------------------------------------------------------------------

export const HEALTHCARE_CONSENT_PURPOSES = [
  'PRESCRIPTION_PROCESSING',
  'PHI_SHARING_WITH_PROVIDER',
  'HEALTHCARE_MARKETING',
  'RESEARCH',
] as const;
export type HealthcareConsentPurpose = (typeof HEALTHCARE_CONSENT_PURPOSES)[number];

export const HEALTHCARE_CONSENT_VERSION = '2026-10-25';

/**
 * Which purposes require explicit consent for the pharmacy flow. Marketing is
 * NEVER required for a lawful prescription and is never bundled with it.
 */
export const REQUIRED_CONSENTS_FOR_PRESCRIPTION: HealthcareConsentPurpose[] = [
  'PRESCRIPTION_PROCESSING',
  'PHI_SHARING_WITH_PROVIDER',
];

/** Booking a clinical service shares health information with that provider. */
export const REQUIRED_CONSENTS_FOR_SERVICE: HealthcareConsentPurpose[] = [
  'PHI_SHARING_WITH_PROVIDER',
];

export function consentsSatisfied(
  consents: ReadonlyArray<{ purpose: string; granted: boolean; withdrawn_at?: Date | string | null }>,
  required: readonly HealthcareConsentPurpose[],
): { satisfied: boolean; missing: string[] } {
  const missing = required.filter((purpose) => {
    const record = consents.find((consent) => consent.purpose === purpose);
    return !record || !record.granted || Boolean(record.withdrawn_at);
  });
  return { satisfied: missing.length === 0, missing };
}

/** When a prescription record becomes eligible for deletion. */
export function retentionExpiry(createdAt: Date | string, retentionDays: number): Date {
  const start = createdAt instanceof Date ? createdAt : new Date(createdAt);
  const days = Number.isFinite(retentionDays) && retentionDays > 0 ? retentionDays : 365;
  return new Date(start.getTime() + days * 86_400_000);
}

export function isRetentionExpired(createdAt: Date | string, retentionDays: number, now: Date): boolean {
  return retentionExpiry(createdAt, retentionDays).getTime() <= now.getTime();
}

/** Public-safe provider label: never leaks licence numbers or contact details. */
export function publicProviderName(provider: {
  trading_name?: string | null;
  legal_name?: string | null;
}): string {
  return (provider.trading_name || provider.legal_name || 'Verified healthcare provider').trim();
}
