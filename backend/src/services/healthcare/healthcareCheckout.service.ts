// ============================================================
// WMPC — Healthcare checkout gate
//
// This function is called from `order.service.createOrder` — inside the same
// transaction that prices and charges the order — for EVERY order that
// contains a healthcare product. There is no separate pharmacy checkout:
// calling `POST /api/v1/orders` directly with a prescription medicine hits
// exactly this gate, which is what makes the prescription requirement
// impossible to bypass through the API.
//
// Fail-closed checks, in order:
//   1. feature flag for the pharmacy vertical,
//   2. destination country capability for each medicine type,
//   3. provider verified + published + licensed for the destination,
//   4. listing approved (no draft/suspended/recalled stock),
//   5. at least one valid unexpired batch where batches are tracked,
//   6. an APPROVED prescription covering every prescription-only line.
// ============================================================

import { Prisma } from '@prisma/client';
import { createError } from '../../middleware/errorHandler.js';
import { withTenantId } from '../../config/database.js';
import {
  capabilityForMedicineType,
  evaluateRegionCapability,
  evaluatePrescriptionCheckout,
  isPrescriptionMedicine,
  type CheckoutLineInput,
  type PrescriptionShape,
} from './healthcareCompliance.js';
import { loadPrescriptionForCheckout } from './prescription.service.js';

const BATCH_TRACKED_TYPES = new Set(['PRESCRIPTION', 'PHARMACY_ONLY', 'OTC', 'CONTROLLED', 'VITAMIN']);

export interface HealthcareCheckoutContext {
  required: boolean;
  providerId: number | null;
  prescriptionId: number | null;
  lines: CheckoutLineInput[];
  reason?: string;
}

type Tx = Prisma.TransactionClient;

/**
 * Resolve + enforce the healthcare rules for one order. Throws a documented
 * error (403/409) with machine-readable reasons when the order is not lawful.
 */
export async function assertHealthcareCheckoutAllowed(
  tx: Tx,
  input: {
    customerId: number;
    vendorId: number;
    items: ReadonlyArray<{ productId: number; quantity: number; productName?: string }>;
    prescriptionRef?: string | null;
    destinationCountry?: string | null;
    now?: Date;
  },
): Promise<HealthcareCheckoutContext> {
  const now = input.now ?? new Date();
  const productIds = input.items.map((item) => item.productId);
  if (productIds.length === 0) return { required: false, providerId: null, prescriptionId: null, lines: [] };

  const medicines = await tx.healthcareMedicine.findMany({ where: { product_id: { in: productIds } } });
  if (medicines.length === 0) {
    return { required: false, providerId: null, prescriptionId: null, lines: [] };
  }

  // Gate 1 — feature flags. Checked here as well as on the healthcare routes so
  // that a direct POST /orders cannot reach regulated stock while the vertical
  // (or one of its regulated capabilities) is disabled.
  const needsPrescriptions = medicines.some((medicine) => isPrescriptionMedicine(medicine));
  const needsControlled = medicines.some((medicine) => medicine.is_controlled);
  const [{ assertFeatureEnabled }, { FEATURE_KEYS }] = await Promise.all([
    import('../platformFeatureControl.service.js'),
    import('../platformFeatureControl.catalog.js'),
  ]);
  await assertFeatureEnabled(FEATURE_KEYS.COMMERCE_PHARMACY);
  if (needsPrescriptions) await assertFeatureEnabled(FEATURE_KEYS.COMMERCE_PHARMACY_PRESCRIPTIONS);
  if (needsControlled) await assertFeatureEnabled(FEATURE_KEYS.COMMERCE_PHARMACY_CONTROLLED_MEDICINES);

  const provider = await tx.healthcareProviderProfile.findUnique({ where: { vendor_user_id: input.vendorId } });
  if (!provider) {
    throw createError(409, 'HEALTHCARE_PROVIDER_REQUIRED', 'This order contains regulated healthcare products but the seller has no healthcare provider profile');
  }
  if (provider.status !== 'VERIFIED' || !provider.is_published) {
    throw createError(403, 'PROVIDER_NOT_VERIFIED', 'This pharmacy is not currently verified to sell healthcare products');
  }
  if ((provider.suspended_scope ?? []).length > 0 && (provider.suspended_scope ?? []).includes('LISTINGS')) {
    throw createError(403, 'LISTINGS_SUSPENDED', 'This pharmacy’s listings are suspended pending review');
  }

  const country = String(input.destinationCountry ?? '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) {
    throw createError(400, 'DELIVERY_COUNTRY_REQUIRED', 'A delivery country is required for healthcare products');
  }
  if (!provider.operating_countries.map((code) => code.toUpperCase()).includes(country)) {
    throw createError(403, 'PROVIDER_NOT_LICENSED_FOR_COUNTRY', 'This pharmacy is not licensed to supply products to the delivery country', {
      country,
    });
  }
  const policy = await tx.healthcareRegionPolicy.findUnique({ where: { country_code: country } });

  const lines: CheckoutLineInput[] = [];
  const products = await tx.product.findMany({
    where: { id: { in: productIds } },
    select: { id: true, name: true, status: true },
  });

  for (const item of input.items) {
    const medicine = medicines.find((row) => row.product_id === item.productId);
    if (!medicine) continue;
    const product = products.find((row) => row.id === item.productId);
    if (!product || product.status !== 'ACTIVE') {
      throw createError(409, 'PRODUCT_NOT_AVAILABLE', 'One of the healthcare products in this order is not available');
    }
    if (medicine.listing_status !== 'PUBLISHED') {
      throw createError(403, 'LISTING_NOT_APPROVED', 'This healthcare product is not approved for sale', {
        productId: item.productId,
        listingStatus: medicine.listing_status,
      });
    }
    if (medicine.regulatory_status === 'RECALLED') {
      throw createError(409, 'PRODUCT_RECALLED', 'This product has been recalled and cannot be supplied');
    }
    const capability = capabilityForMedicineType(medicine.medicine_type);
    const decision = evaluateRegionCapability(policy, capability, country);
    if (!decision.allowed) {
      throw createError(403, decision.code, decision.reason, { countryCode: country, capability });
    }
    if (medicine.is_controlled && !policy?.controlled_medicines_enabled) {
      throw createError(403, 'CONTROLLED_MEDICINES_NOT_ENABLED', 'Controlled medicines cannot be supplied to this country');
    }
    if ((policy?.medicine_categories_allowed ?? []).length > 0
      && !(policy?.medicine_categories_allowed ?? []).includes(medicine.medicine_type)) {
      throw createError(403, 'MEDICINE_CATEGORY_NOT_ALLOWED_IN_REGION', 'This medicine category is not enabled in the delivery country');
    }
    if (medicine.max_quantity_per_order != null && item.quantity > medicine.max_quantity_per_order) {
      throw createError(409, 'QUANTITY_LIMIT_EXCEEDED', `This product is limited to ${medicine.max_quantity_per_order} per order`, {
        productId: item.productId,
      });
    }
    if (BATCH_TRACKED_TYPES.has(medicine.medicine_type)) {
      const validBatch = await tx.healthcareMedicineBatch.findFirst({
        where: {
          medicine_id: medicine.id,
          status: 'ACTIVE',
          quantity_available: { gt: 0 },
          expiry_date: { gt: now },
        },
        select: { id: true },
      });
      if (!validBatch) {
        throw createError(409, 'NO_VALID_BATCH', 'This product has no unexpired batch in stock and cannot be ordered');
      }
    }
    lines.push({
      productId: item.productId,
      name: product.name,
      quantity: item.quantity,
      medicineType: medicine.medicine_type,
      prescriptionRequired: isPrescriptionMedicine(medicine),
      medicineId: medicine.id,
      coldChainRequired: medicine.cold_chain_required,
      maxQuantityPerOrder: medicine.max_quantity_per_order,
    });
  }

  const prescription = input.prescriptionRef
    ? await loadPrescriptionForCheckout(tx, input.customerId, input.prescriptionRef)
    : null;

  const gate = evaluatePrescriptionCheckout({
    customerId: input.customerId,
    vendorId: input.vendorId,
    lines,
    prescription: prescription as PrescriptionShape | null,
    now,
  });
  if (!gate.allowed) {
    throw createError(403, gate.code, gate.reasons[0] ?? 'This order cannot be completed without a valid prescription', {
      code: gate.code,
      reasons: gate.reasons,
      prescriptionLines: gate.prescriptionLines,
      prescriptionRef: input.prescriptionRef ?? null,
    });
  }

  return {
    required: true,
    providerId: provider.id,
    prescriptionId: prescription?.id ?? null,
    lines,
  };
}

/** Persist the pharmacy fulfilment record alongside the order, same tx. */
export async function recordPharmacyOrder(
  tx: Tx,
  input: {
    orderId: number;
    providerId: number;
    prescriptionId: number | null;
    requiresPharmacistReview: boolean;
    deliveryMethod?: 'DELIVERY' | 'PICKUP' | 'COLD_CHAIN_COURIER';
    tenantId?: number | null;
  },
) {
  const { healthReference } = await import('./healthcareCrypto.service.js');
  const now = new Date();
  return tx.healthcarePharmacyOrder.create({
    data: withTenantId({
      order_uid: healthReference('HPO'),
      order_id: input.orderId,
      provider_id: input.providerId,
      prescription_id: input.prescriptionId ?? null,
      prescription_verified_at: input.prescriptionId ? now : null,
      pharmacist_review_status: input.requiresPharmacistReview ? 'PENDING' : 'NOT_REQUIRED',
      delivery_method: input.deliveryMethod ?? 'DELIVERY',
    }),
  });
}
