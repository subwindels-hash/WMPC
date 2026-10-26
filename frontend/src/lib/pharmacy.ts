/**
 * Pharmacy & Healthcare — shared frontend helpers.
 *
 * Two rules encoded here:
 *   1. The UI never decides that a prescription is optional. It renders the
 *      server's flags and blocks checkout itself, while the server enforces the
 *      same rule independently (order.service → assertHealthcareCheckoutAllowed).
 *   2. The selected prescription reference is an opaque identifier held in
 *      localStorage only so the checkout request can carry it. No clinical
 *      content is ever cached in the browser or placed in a URL.
 */

export const CHECKOUT_RX_KEY = 'wmpc_checkout_prescription_ref';

export interface MedicineFlag {
  productId: number;
  medicineType: string;
  prescriptionRequired: boolean;
  controlled: boolean;
  maxQuantityPerOrder: number | null;
  coldChain: boolean;
  listingStatus: string;
}

export interface AvailabilityDecision {
  allowed: boolean;
  code: string;
  reason: string;
  regionConfigured: boolean;
}

export const MEDICINE_TYPE_LABELS: Record<string, string> = {
  PRESCRIPTION: 'Prescription only',
  PHARMACY_ONLY: 'Pharmacy only',
  OTC: 'Over the counter',
  CONTROLLED: 'Controlled medicine',
  VITAMIN: 'Vitamin & supplement',
  MEDICAL_DEVICE: 'Medical device',
  FIRST_AID: 'First aid',
  MEDICAL_SUPPLY: 'Medical supply',
};

export const PROVIDER_TYPE_LABELS: Record<string, string> = {
  PHARMACY: 'Licensed pharmacy',
  DISTRIBUTOR: 'Authorised distributor',
  EQUIPMENT_VENDOR: 'Medical equipment vendor',
  CLINIC: 'Clinic / facility',
  DOCTOR: 'Licensed doctor',
  PHARMACIST: 'Registered pharmacist',
  OTHER: 'Healthcare business',
};

export const VERIFICATION_LABELS: Record<string, string> = {
  NONE: 'Not verified',
  DOCUMENT_VERIFIED: 'Documents verified',
  REGULATOR_VERIFIED: 'Regulator-checked',
};

export const CONSENT_PURPOSE_LABELS: Record<string, string> = {
  PRESCRIPTION_PROCESSING: 'Process my prescription and dispense it',
  PHI_SHARING_WITH_PROVIDER: 'Share health information with the pharmacy or clinician I choose',
  HEALTHCARE_MARKETING: 'Send me healthcare offers (optional, never bundled with care)',
  RESEARCH: 'Use de-identified data for research (optional)',
};

export const PRESCRIPTION_STATUS_LABELS: Record<string, string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Submitted — awaiting a pharmacist',
  UNDER_REVIEW: 'Under pharmacist review',
  INFO_REQUESTED: 'More information requested',
  APPROVED: 'Approved — ready to order',
  PARTIALLY_APPROVED: 'Partially approved',
  REJECTED: 'Not approved',
  EXPIRED: 'Expired',
  CANCELLED: 'Cancelled',
  DISPENSED: 'Dispensed',
};

export function medicineTypeLabel(type?: string | null): string {
  if (!type) return 'Healthcare product';
  return MEDICINE_TYPE_LABELS[type] ?? type.replace(/_/g, ' ').toLowerCase();
}

export function providerTypeLabel(type?: string | null): string {
  if (!type) return 'Healthcare provider';
  return PROVIDER_TYPE_LABELS[type] ?? type.replace(/_/g, ' ').toLowerCase();
}

export function verificationLabel(level?: string | null): string {
  if (!level) return VERIFICATION_LABELS.NONE!;
  return VERIFICATION_LABELS[level] ?? level.replace(/_/g, ' ').toLowerCase();
}

export function prescriptionStatusLabel(status?: string | null): string {
  if (!status) return 'Unknown';
  return PRESCRIPTION_STATUS_LABELS[status] ?? status.replace(/_/g, ' ').toLowerCase();
}

/** True when at least one cart line needs a prescription. */
export function cartRequiresPrescription(flags: MedicineFlag[]): boolean {
  return flags.some((flag) => flag.prescriptionRequired);
}

/**
 * Which prescription references may be offered at checkout. Only APPROVED or
 * PARTIALLY_APPROVED prescriptions that are not expired are selectable; the
 * server re-validates coverage item by item.
 */
export function selectablePrescriptions<T extends { status: string; validUntil?: string | null }>(
  prescriptions: T[],
  now: Date = new Date(),
): T[] {
  return prescriptions.filter((prescription) => {
    if (prescription.status !== 'APPROVED' && prescription.status !== 'PARTIALLY_APPROVED') return false;
    if (!prescription.validUntil) return true;
    const until = new Date(prescription.validUntil);
    return !Number.isNaN(until.getTime()) && until.getTime() > now.getTime();
  });
}

/** Blocks before the request is sent; the server performs the same check. */
export function checkoutPrescriptionProblem(
  flags: MedicineFlag[],
  prescriptionRef: string | null,
): string | null {
  if (!cartRequiresPrescription(flags)) return null;
  if (!prescriptionRef) {
    return 'One or more items need a prescription. Choose an approved prescription before paying.';
  }
  return null;
}

export function saveCheckoutPrescription(ref: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!ref) window.localStorage.removeItem(CHECKOUT_RX_KEY);
    else window.localStorage.setItem(CHECKOUT_RX_KEY, ref);
  } catch {
    /* storage may be unavailable in private mode */
  }
}

export function getCheckoutPrescription(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(CHECKOUT_RX_KEY);
  } catch {
    return null;
  }
}

/** Display helper for the availability banner. */
export function availabilityBanner(decision: AvailabilityDecision | null): {
  tone: 'available' | 'unavailable' | 'unknown';
  title: string;
  detail: string;
} {
  if (!decision) {
    return {
      tone: 'unknown',
      title: 'Checking availability',
      detail: 'Select your country to see whether pharmacy services are available.',
    };
  }
  if (decision.allowed) {
    return {
      tone: 'available',
      title: 'Pharmacy services available',
      detail: 'Prescription and over-the-counter medicines from verified providers are available in your country.',
    };
  }
  return {
    tone: 'unavailable',
    title: 'Not available in this country yet',
    detail: decision.reason,
  };
}

/** Format the batch expiry so a customer can see the earliest stock date. */
export function formatBatchExpiry(value?: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short' });
}
