// ============================================================
// WMPC — Healthcare catalogue (medicines, devices, supplies)
//
// Medicines are ordinary Product rows plus a HealthcareMedicine extension, so
// they live in the SAME catalogue, search, cart and order engine. This service
// adds what regulated products require: registration evidence, batch/expiry
// tracking, listing approval and country eligibility.
//
// Publishing rules:
//   1. provider must be verified AND published,
//   2. destination country policy must be ACTIVE for the medicine type,
//   3. prescription-only / controlled / device items need a product
//      registration number that has not expired,
//   4. prescription items need at least one valid, unexpired batch,
//   5. an administrator approves every listing (nothing self-publishes).
// ============================================================

import { Prisma } from '@prisma/client';
import { withTenantContext, withTenantId, getServiceContext } from '../../config/database.js';
import { createError } from '../../middleware/errorHandler.js';
import { recordAdminAudit } from '../adminAudit.service.js';
import {
  MEDICINE_TYPES,
  capabilityForMedicineType,
  evaluateMedicineListing,
  evaluateRegionCapability,
  isPrescriptionMedicine,
  medicineTypesForProvider,
  publicProviderName,
  type MedicineType,
} from './healthcareCompliance.js';
import {
  healthcarePlatformContext,
  recordReviewDecision,
  type HealthcareActor,
} from './healthcareAudit.service.js';
import { getRegionPolicy } from './healthcareRegion.service.js';

const BATCH_TRACKED_TYPES: ReadonlySet<string> = new Set([
  'PRESCRIPTION', 'PHARMACY_ONLY', 'OTC', 'CONTROLLED', 'VITAMIN',
]);

function normaliseMedicineType(value: string): MedicineType {
  const type = String(value || '').trim().toUpperCase();
  if (!(MEDICINE_TYPES as readonly string[]).includes(type)) {
    throw createError(400, 'INVALID_MEDICINE_TYPE', `medicineType must be one of ${MEDICINE_TYPES.join(', ')}`);
  }
  return type as MedicineType;
}

async function requireProviderForVendor(
  tx: Prisma.TransactionClient,
  userId: number,
): Promise<{ id: number; status: string; is_published: boolean; provider_types: string[]; operating_countries: string[]; suspended_scope: string[]; tenant_id: number | null }> {
  const provider = await tx.healthcareProviderProfile.findUnique({ where: { vendor_user_id: userId } });
  if (!provider) throw createError(404, 'PROVIDER_APPLICATION_NOT_FOUND', 'A verified healthcare provider profile is required');
  if (provider.status !== 'VERIFIED') {
    throw createError(403, 'PROVIDER_NOT_VERIFIED', 'Only verified healthcare providers can list regulated products', {
      status: provider.status,
    });
  }
  if ((provider.suspended_scope ?? []).includes('LISTINGS')) {
    throw createError(403, 'LISTINGS_SUSPENDED', 'Listings are suspended for this provider pending review');
  }
  return provider;
}

export interface MedicineListingInput {
  productId: number;
  medicineType: string;
  genericName?: string;
  brandName?: string;
  manufacturer?: string;
  strength?: string;
  dosageForm?: string;
  packageSize?: string;
  ingredients?: Record<string, unknown> | Array<unknown>;
  activeIngredients?: string[];
  approvedIndications?: string;
  warnings?: string;
  storageConditions?: string;
  productRegistrationNumber?: string;
  registrationCountry?: string;
  registrationExpiresAt?: string;
  isControlled?: boolean;
  controlledSchedule?: string;
  prescriptionRequired?: boolean;
  pharmacistReviewRequired?: boolean;
  importRestricted?: boolean;
  coldChainRequired?: boolean;
  maxQuantityPerOrder?: number;
  leafletUrl?: string;
  approvedInformation?: Record<string, unknown>;
  regulatoryStatus?: string;
}

/**
 * Create or update the regulated extension of a vendor's own product. The
 * listing always starts in DRAFT/PENDING_REVIEW — a vendor cannot publish
 * regulated stock by editing its own product row.
 */
export async function upsertMedicineListing(userId: number, input: MedicineListingInput) {
  const medicineType = normaliseMedicineType(input.medicineType);
  const registrationCountry = input.registrationCountry?.toUpperCase();
  if (registrationCountry && !/^[A-Z]{2}$/.test(registrationCountry)) {
    throw createError(400, 'INVALID_COUNTRY', 'registrationCountry must be a two-letter ISO country code');
  }
  return withTenantContext(getServiceContext('healthcare.catalogue.upsert'), async (tx) => {
    const provider = await requireProviderForVendor(tx, userId);
    const allowedTypes = medicineTypesForProvider(provider.provider_types);
    if (!allowedTypes.includes(medicineType)) {
      throw createError(403, 'MEDICINE_TYPE_NOT_ALLOWED', `Your provider type cannot list ${medicineType} products`, {
        allowedTypes,
      });
    }
    const product = await tx.product.findUnique({ where: { id: input.productId } });
    if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
    if (product.vendor_id !== userId) {
      throw createError(403, 'PRODUCT_NOT_OWNED', 'You can only attach healthcare details to your own product');
    }
    // Every operating country must have a lawful capability for this product
    // type before the listing can even be submitted.
    for (const country of provider.operating_countries) {
      const policy = await getRegionPolicy(country);
      const decision = evaluateRegionCapability(policy, capabilityForMedicineType(medicineType), country);
      if (!decision.allowed && policy?.status !== 'LEGAL_REVIEW') {
        throw createError(403, decision.code, decision.reason, { countryCode: country });
      }
    }
    const existing = await tx.healthcareMedicine.findUnique({ where: { product_id: input.productId } });
    if (existing && ['PUBLISHED', 'APPROVED'].includes(existing.listing_status)) {
      // Material changes to a live regulated listing go back to review.
      await tx.healthcareMedicine.update({
        where: { id: existing.id },
        data: { listing_status: 'PENDING_REVIEW' },
      });
    }
    const prescriptionRequired = input.prescriptionRequired ?? (
      medicineType === 'PRESCRIPTION' || medicineType === 'CONTROLLED' || medicineType === 'PHARMACY_ONLY'
    );
    const data = {
      provider_id: provider.id,
      medicine_type: medicineType,
      generic_name: input.genericName?.trim() || null,
      brand_name: input.brandName?.trim() || product.name,
      manufacturer: input.manufacturer?.trim() || null,
      strength: input.strength?.trim() || null,
      dosage_form: input.dosageForm?.trim() || null,
      package_size: input.packageSize?.trim() || null,
      ingredients: (input.ingredients ?? undefined) as Prisma.InputJsonValue | undefined,
      active_ingredients: input.activeIngredients ?? [],
      approved_indications: input.approvedIndications?.trim() || null,
      warnings: input.warnings?.trim() || null,
      storage_conditions: input.storageConditions?.trim() || null,
      product_registration_number: input.productRegistrationNumber?.trim() || null,
      registration_country: registrationCountry ?? null,
      registration_expires_at: input.registrationExpiresAt ? new Date(input.registrationExpiresAt) : null,
      is_controlled: Boolean(input.isControlled) || medicineType === 'CONTROLLED',
      controlled_schedule: input.controlledSchedule?.trim() || null,
      prescription_required: Boolean(prescriptionRequired),
      pharmacist_review_required: input.pharmacistReviewRequired !== false,
      import_restricted: Boolean(input.importRestricted),
      cold_chain_required: Boolean(input.coldChainRequired),
      max_quantity_per_order: input.maxQuantityPerOrder ?? null,
      leaflet_url: input.leafletUrl?.trim() || null,
      approved_information: (input.approvedInformation ?? undefined) as Prisma.InputJsonValue | undefined,
      regulatory_status: input.regulatoryStatus?.toUpperCase() || (prescriptionRequired ? 'PENDING' : 'UNREGISTERED'),
    };
    const saved = existing
      ? await tx.healthcareMedicine.update({ where: { id: existing.id }, data })
      : await tx.healthcareMedicine.create({
          data: withTenantId({ ...data, product_id: input.productId, listing_status: 'DRAFT' }),
        });
    return saved;
  });
}

export async function listMyMedicines(userId: number) {
  return withTenantContext(getServiceContext('healthcare.catalogue.mine'), async (tx) => {
    const provider = await tx.healthcareProviderProfile.findUnique({ where: { vendor_user_id: userId } });
    if (!provider) return [];
    const medicines = await tx.healthcareMedicine.findMany({
      where: { provider_id: provider.id },
      orderBy: { created_at: 'desc' },
    });
    const ids = medicines.map((medicine) => medicine.product_id);
    const products = ids.length
      ? await tx.product.findMany({
          where: { id: { in: ids } },
          select: { id: true, name: true, price: true, currency: true, stock: true, status: true, images: true, slug: true },
        })
      : [];
    const now = new Date();
    const batches = ids.length
      ? await tx.healthcareMedicineBatch.findMany({ where: { product_id: { in: ids } }, orderBy: { expiry_date: 'asc' } })
      : [];
    return medicines.map((medicine) => ({
      ...medicine,
      product: products.find((product) => product.id === medicine.product_id) ?? null,
      batches: batches
        .filter((batch) => batch.medicine_id === medicine.id)
        .map((batch) => ({
          ...batch,
          expired: batch.expiry_date.getTime() <= now.getTime(),
        })),
    }));
  });
}

export async function addMedicineBatch(
  userId: number,
  productId: number,
  input: {
    batchNumber: string;
    expiryDate: string;
    quantityReceived: number;
    supplier?: string;
    storageLocation?: string;
  },
) {
  const expiry = new Date(input.expiryDate);
  if (Number.isNaN(expiry.getTime())) throw createError(400, 'INVALID_EXPIRY_DATE', 'The batch expiry date is not valid');
  if (expiry.getTime() <= Date.now()) {
    throw createError(400, 'BATCH_ALREADY_EXPIRED', 'A batch that has already expired cannot be received into sellable stock');
  }
  if (!Number.isInteger(input.quantityReceived) || input.quantityReceived <= 0) {
    throw createError(400, 'INVALID_QUANTITY', 'quantityReceived must be a positive integer');
  }
  if (!input.batchNumber?.trim()) throw createError(400, 'BATCH_NUMBER_REQUIRED', 'A batch/lot number is required');
  return withTenantContext(getServiceContext('healthcare.catalogue.batch'), async (tx) => {
    const provider = await requireProviderForVendor(tx, userId);
    const medicine = await tx.healthcareMedicine.findUnique({ where: { product_id: productId } });
    if (!medicine || medicine.provider_id !== provider.id) {
      throw createError(404, 'MEDICINE_LISTING_NOT_FOUND', 'Create the medicine listing before recording batches');
    }
    const batch = await tx.healthcareMedicineBatch.upsert({
      where: { product_id_batch_number: { product_id: productId, batch_number: input.batchNumber.trim() } },
      update: {
        expiry_date: expiry,
        quantity_received: input.quantityReceived,
        quantity_available: input.quantityReceived,
        supplier: input.supplier?.trim() || null,
        storage_location: input.storageLocation?.trim() || null,
        status: 'ACTIVE',
        recalled_at: null,
        recall_reason: null,
      },
      create: withTenantId({
        medicine_id: medicine.id,
        product_id: productId,
        batch_number: input.batchNumber.trim(),
        expiry_date: expiry,
        quantity_received: input.quantityReceived,
        quantity_available: input.quantityReceived,
        supplier: input.supplier?.trim() || null,
        storage_location: input.storageLocation?.trim() || null,
        status: 'ACTIVE',
      }),
    });
    await recordAdminAudit(userId, 'healthcare.batch.received', 'healthcare_medicine_batch', batch.id, {
      productId,
      expiryDate: expiry.toISOString(),
      quantity: input.quantityReceived,
    });
    return batch;
  });
}

export async function listMedicineBatches(userId: number, productId: number) {
  return withTenantContext(getServiceContext('healthcare.catalogue.batches'), async (tx) => {
    const provider = await tx.healthcareProviderProfile.findUnique({ where: { vendor_user_id: userId } });
    if (!provider) return [];
    const medicine = await tx.healthcareMedicine.findUnique({ where: { product_id: productId } });
    if (!medicine || medicine.provider_id !== provider.id) return [];
    return tx.healthcareMedicineBatch.findMany({
      where: { medicine_id: medicine.id },
      orderBy: { expiry_date: 'asc' },
    });
  });
}

/** Provider requests publication. Administrator approval is still required. */
export async function submitMedicineForReview(userId: number, productId: number) {
  return withTenantContext(getServiceContext('healthcare.catalogue.submit'), async (tx) => {
    const provider = await requireProviderForVendor(tx, userId);
    const medicine = await tx.healthcareMedicine.findUnique({ where: { product_id: productId } });
    if (!medicine || medicine.provider_id !== provider.id) {
      throw createError(404, 'MEDICINE_LISTING_NOT_FOUND', 'Medicine listing not found');
    }
    if (['SUSPENDED', 'RECALLED'].includes(medicine.listing_status)) {
      throw createError(409, 'LISTING_SUSPENDED', 'A suspended or recalled listing cannot be resubmitted; contact healthcare support');
    }
    if (isPrescriptionMedicine(medicine) && !medicine.product_registration_number) {
      throw createError(400, 'PRODUCT_REGISTRATION_REQUIRED', 'A product registration number is required for prescription and controlled medicines');
    }
    const saved = await tx.healthcareMedicine.update({
      where: { id: medicine.id },
      data: { listing_status: 'PENDING_REVIEW' },
    });
    await recordReviewDecision(tx, {
      resourceType: 'MEDICINE',
      resourceId: medicine.id,
      providerId: provider.id,
      action: 'SUBMITTED',
      previousStatus: medicine.listing_status,
      newStatus: saved.listing_status,
      reason: 'Submitted for listing review',
      actor: { userId, role: 'VENDOR' },
      tenantId: provider.tenant_id,
    });
    return saved;
  });
}

/** Admin approval: re-runs the full compliance evaluation before publishing. */
export async function reviewMedicineListing(
  actor: HealthcareActor,
  medicineId: number,
  input: { decision: 'APPROVE' | 'REJECT' | 'SUSPEND' | 'RECALL'; reason?: string },
) {
  return withTenantContext(getServiceContext('healthcare.catalogue.review'), async (tx) => {
    const medicine = await tx.healthcareMedicine.findUnique({ where: { id: medicineId } });
    if (!medicine) throw createError(404, 'MEDICINE_LISTING_NOT_FOUND', 'Medicine listing not found');
    const provider = await tx.healthcareProviderProfile.findUnique({ where: { id: medicine.provider_id } });
    if (!provider) throw createError(404, 'PROVIDER_NOT_FOUND', 'Provider not found');
    const product = await tx.product.findUnique({ where: { id: medicine.product_id } });
    if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Product not found');

    if (input.decision === 'APPROVE') {
      const country = provider.registration_country;
      const policy = await getRegionPolicy(country);
      const batches = await tx.healthcareMedicineBatch.findMany({ where: { medicine_id: medicine.id } });
      const decision = evaluateMedicineListing({
        medicine,
        product,
        provider,
        region: policy,
        countryCode: country,
        batches,
        requiresBatchTracking: BATCH_TRACKED_TYPES.has(medicine.medicine_type),
        now: new Date(),
      });
      if (!decision.allowed) {
        throw createError(409, 'LISTING_NOT_PUBLISHABLE', 'This listing does not yet satisfy the healthcare publishing rules', {
          reasons: decision.reasons,
        });
      }
      const saved = await tx.healthcareMedicine.update({
        where: { id: medicine.id },
        data: {
          listing_status: 'PUBLISHED',
          approved_by: actor.userId,
          approved_at: new Date(),
          rejection_reason: null,
        },
      });
      // A published regulated product must be active in the catalogue.
      if (product.status !== 'ACTIVE') {
        await tx.product.update({ where: { id: product.id }, data: { status: 'ACTIVE' } });
      }
      await recordReviewDecision(tx, {
        resourceType: 'MEDICINE', resourceId: medicine.id, providerId: provider.id,
        action: 'APPROVED', previousStatus: medicine.listing_status, newStatus: saved.listing_status,
        reason: input.reason ?? 'Listing approved', evidence: { medicineType: medicine.medicine_type, country },
        actor, tenantId: provider.tenant_id,
      });
      await recordAdminAudit(actor.userId, 'healthcare.listing.approve', 'healthcare_medicine', medicine.id, {});
      return saved;
    }

    if (!input.reason?.trim()) throw createError(400, 'REASON_REQUIRED', 'A reason is required for this decision');
    const nextStatus = input.decision === 'REJECT'
      ? 'SUSPENDED'
      : input.decision === 'RECALL'
        ? 'RECALLED'
        : 'SUSPENDED';
    const saved = await tx.healthcareMedicine.update({
      where: { id: medicine.id },
      data: {
        listing_status: nextStatus,
        regulatory_status: input.decision === 'RECALL' ? 'RECALLED' : medicine.regulatory_status,
        rejection_reason: input.reason.trim(),
      },
    });
    if (input.decision === 'RECALL') {
      await tx.healthcareMedicineBatch.updateMany({
        where: { medicine_id: medicine.id },
        data: { status: 'RECALLED', recalled_at: new Date(), recall_reason: input.reason.trim() },
      });
      // Quarantine the catalogue row so it cannot be bought while recalled.
      await tx.product.update({ where: { id: product.id }, data: { status: 'INACTIVE' } });
    }
    await recordReviewDecision(tx, {
      resourceType: 'MEDICINE', resourceId: medicine.id, providerId: provider.id,
      action: input.decision === 'RECALL' ? 'SUSPENDED' : 'REJECTED',
      previousStatus: medicine.listing_status, newStatus: saved.listing_status,
      reason: input.reason, actor, tenantId: provider.tenant_id,
    });
    await recordAdminAudit(actor.userId, `healthcare.listing.${input.decision.toLowerCase()}`, 'healthcare_medicine', medicine.id, {
      reason: input.reason,
    });
    return saved;
  });
}

// ------------------------------------------------------------------
// Public catalogue
// ------------------------------------------------------------------

/**
 * Public healthcare catalogue for one destination country.
 *
 * A country with no ACTIVE policy returns an empty list plus an explicit
 * `unavailable` reason — the storefront shows "not available in your region"
 * instead of a demo catalogue, and no medicine information is disclosed.
 */
export async function listPublicMedicines(filter: {
  country: string;
  q?: string;
  medicineType?: string;
  providerSlug?: string;
  page?: number;
  limit?: number;
}) {
  const country = String(filter.country || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) {
    throw createError(400, 'COUNTRY_REQUIRED', 'A destination country is required to show healthcare availability');
  }
  const policy = await getRegionPolicy(country);
  const regionDecision = evaluateRegionCapability(policy, 'PHARMACY', country);
  if (!regionDecision.allowed) {
    return {
      items: [],
      unavailable: true,
      reason: regionDecision.reason,
      code: regionDecision.code,
      country,
      page: 1,
      limit: 0,
      total: 0,
    };
  }
  return withTenantContext(healthcarePlatformContext('healthcare.catalogue.public'), async (tx) => {
    const page = Math.max(1, Number(filter.page) || 1);
    const limit = Math.min(60, Math.max(1, Number(filter.limit) || 20));
    const providers = await tx.healthcareProviderProfile.findMany({
      where: {
        status: 'VERIFIED',
        is_published: true,
        operating_countries: { has: country },
        ...(filter.providerSlug ? { public_slug: filter.providerSlug } : {}),
      },
      select: { id: true, public_slug: true, trading_name: true, legal_name: true, verification_level: true, logo_url: true },
    });
    if (providers.length === 0) {
      return { items: [], unavailable: false, reason: null, code: 'NO_PROVIDERS', country, page, limit, total: 0 };
    }
    const providerIds = providers.map((provider) => provider.id);
    const medicines = await tx.healthcareMedicine.findMany({
      where: {
        provider_id: { in: providerIds },
        listing_status: 'PUBLISHED',
        regulatory_status: { notIn: ['RECALLED', 'SUSPENDED'] },
        ...(filter.medicineType ? { medicine_type: filter.medicineType.toUpperCase() } : {}),
      },
      orderBy: { approved_at: 'desc' },
    });
    const productIds = medicines.map((medicine) => medicine.product_id);
    const products = productIds.length
      ? await tx.product.findMany({
          where: {
            id: { in: productIds },
            status: 'ACTIVE',
            ...(filter.q
              ? {
                  OR: [
                    { name: { contains: filter.q, mode: 'insensitive' as const } },
                    { description: { contains: filter.q, mode: 'insensitive' as const } },
                  ],
                }
              : {}),
          },
          select: { id: true, name: true, slug: true, price: true, currency: true, stock: true, images: true, description: true, average_rating: true, rating_count: true },
        })
      : [];
    const batches = productIds.length
      ? await tx.healthcareMedicineBatch.findMany({
          where: { product_id: { in: productIds }, status: 'ACTIVE', quantity_available: { gt: 0 }, expiry_date: { gt: new Date() } },
          select: { product_id: true, expiry_date: true },
        })
      : [];
    const now = new Date();
    const items = products
      .map((product) => {
        const medicine = medicines.find((row) => row.product_id === product.id)!;
        const provider = providers.find((row) => row.id === medicine.provider_id)!;
        const nearestExpiry = batches
          .filter((batch) => batch.product_id === product.id)
          .map((batch) => batch.expiry_date)
          .sort((a, b) => a.getTime() - b.getTime())[0] ?? null;
        return {
          productId: product.id,
          slug: product.slug,
          name: product.name,
          price: product.price,
          currency: product.currency,
          inStock: product.stock > 0 && (nearestExpiry ? nearestExpiry > now : true),
          images: product.images,
          averageRating: product.average_rating,
          ratingCount: product.rating_count,
          medicineType: medicine.medicine_type,
          genericName: medicine.generic_name,
          brandName: medicine.brand_name,
          manufacturer: medicine.manufacturer,
          strength: medicine.strength,
          dosageForm: medicine.dosage_form,
          packageSize: medicine.package_size,
          prescriptionRequired: isPrescriptionMedicine(medicine),
          pharmacistReviewRequired: medicine.pharmacist_review_required,
          controlled: medicine.is_controlled,
          coldChain: medicine.cold_chain_required,
          maxQuantityPerOrder: medicine.max_quantity_per_order,
          warnings: medicine.warnings,
          leafletUrl: medicine.leaflet_url,
          nearestExpiry,
          provider: {
            slug: provider.public_slug,
            name: publicProviderName(provider),
            verificationLevel: provider.verification_level,
            logoUrl: provider.logo_url,
          },
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
    return {
      items: items.slice((page - 1) * limit, page * limit),
      unavailable: false,
      reason: null,
      code: 'OK',
      country,
      page,
      limit,
      total: items.length,
    };
  });
}

/** Public detail for one medicine product, gated by the same region policy. */
export async function getPublicMedicine(productId: number, country: string) {
  const code = String(country || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) throw createError(400, 'COUNTRY_REQUIRED', 'A destination country is required');
  const policy = await getRegionPolicy(code);
  const decision = evaluateRegionCapability(policy, 'PHARMACY', code);
  if (!decision.allowed) throw createError(403, decision.code, decision.reason, { countryCode: code });
  return withTenantContext(healthcarePlatformContext('healthcare.catalogue.public.detail'), async (tx) => {
    const medicine = await tx.healthcareMedicine.findUnique({ where: { product_id: productId } });
    if (!medicine || medicine.listing_status !== 'PUBLISHED') {
      throw createError(404, 'MEDICINE_NOT_FOUND', 'Medicine not found');
    }
    const [product, provider, batches] = await Promise.all([
      tx.product.findUnique({ where: { id: productId } }),
      tx.healthcareProviderProfile.findUnique({ where: { id: medicine.provider_id } }),
      tx.healthcareMedicineBatch.findMany({
        where: { medicine_id: medicine.id, status: 'ACTIVE', quantity_available: { gt: 0 }, expiry_date: { gt: new Date() } },
        orderBy: { expiry_date: 'asc' },
      }),
    ]);
    if (!product || !provider || provider.status !== 'VERIFIED' || !provider.is_published) {
      throw createError(404, 'MEDICINE_NOT_FOUND', 'Medicine not found');
    }
    if (!provider.operating_countries.map((c) => c.toUpperCase()).includes(code)) {
      throw createError(404, 'MEDICINE_NOT_FOUND', 'Medicine not found');
    }
    return {
      productId: product.id,
      vendorId: product.vendor_id,
      slug: product.slug,
      name: product.name,
      description: product.description,
      price: product.price,
      currency: product.currency,
      stock: product.stock,
      images: product.images,
      averageRating: product.average_rating,
      ratingCount: product.rating_count,
      medicine: {
        medicineType: medicine.medicine_type,
        genericName: medicine.generic_name,
        brandName: medicine.brand_name,
        manufacturer: medicine.manufacturer,
        strength: medicine.strength,
        dosageForm: medicine.dosage_form,
        packageSize: medicine.package_size,
        activeIngredients: medicine.active_ingredients,
        approvedIndications: medicine.approved_indications,
        warnings: medicine.warnings,
        storageConditions: medicine.storage_conditions,
        prescriptionRequired: isPrescriptionMedicine(medicine),
        pharmacistReviewRequired: medicine.pharmacist_review_required,
        controlled: medicine.is_controlled,
        coldChainRequired: medicine.cold_chain_required,
        maxQuantityPerOrder: medicine.max_quantity_per_order,
        leafletUrl: medicine.leaflet_url,
        approvedInformation: medicine.approved_information,
        productRegistrationNumber: medicine.product_registration_number,
        registrationCountry: medicine.registration_country,
      },
      provider: {
        slug: provider.public_slug,
        name: publicProviderName(provider),
        verificationLevel: provider.verification_level,
        country: provider.registration_country,
        offersDelivery: provider.offers_delivery,
        offersPickup: provider.offers_pickup,
        acceptsPrescriptions: provider.accepts_prescriptions,
        logoUrl: provider.logo_url,
      },
      availability: {
        country: code,
        batches: batches.map((batch) => ({ batchNumber: batch.batch_number, expiryDate: batch.expiry_date, available: batch.quantity_available })),
      },
    };
  });
}

/** Expired-batch sweep: never leave expired stock counted as sellable. */
export async function sweepMedicineBatches(now = new Date()) {
  return withTenantContext(
    { ...healthcarePlatformContext('healthcare.catalogue.sweep'), tenantId: null },
    async (tx) => {
      const expired = await tx.healthcareMedicineBatch.updateMany({
        where: { status: 'ACTIVE', expiry_date: { lte: now } },
        data: { status: 'EXPIRED' },
      });
      // Suspend published listings with no valid batch left.
      const published = await tx.healthcareMedicine.findMany({ where: { listing_status: 'PUBLISHED' } });
      const ids = published.map((medicine) => medicine.id);
      const validBatches = ids.length
        ? await tx.healthcareMedicineBatch.findMany({
            where: { medicine_id: { in: ids }, status: 'ACTIVE', quantity_available: { gt: 0 }, expiry_date: { gt: now } },
            select: { medicine_id: true },
          })
        : [];
      const withStock = new Set(validBatches.map((batch) => batch.medicine_id));
      const withoutStock = published.filter((medicine) =>
        BATCH_TRACKED_TYPES.has(medicine.medicine_type) && !withStock.has(medicine.id),
      );
      let listingsSuspended = 0;
      for (const medicine of withoutStock) {
        await tx.healthcareMedicine.update({ where: { id: medicine.id }, data: { listing_status: 'SUSPENDED' } });
        await recordReviewDecision(tx, {
          resourceType: 'MEDICINE',
          resourceId: medicine.id,
          providerId: medicine.provider_id,
          action: 'EXPIRED',
          previousStatus: medicine.listing_status,
          newStatus: 'SUSPENDED',
          reason: 'No unexpired batch remains in stock',
          actor: { userId: null, role: 'SYSTEM' },
          tenantId: medicine.tenant_id,
        });
        listingsSuspended += 1;
      }
      return { batchesExpired: expired.count, listingsSuspended };
    },
  );
}

/** Administrator listing review queue. */
export async function listMedicinesForReview(filter: { status?: string; limit?: number } = {}) {
  return withTenantContext(healthcarePlatformContext('healthcare.catalogue.admin.list'), async (tx) => {
    const medicines = await tx.healthcareMedicine.findMany({
      where: filter.status ? { listing_status: filter.status } : {},
      orderBy: [{ listing_status: 'asc' }, { created_at: 'asc' }],
      take: Math.min(200, Math.max(1, filter.limit ?? 100)),
    });
    const productIds = medicines.map((medicine) => medicine.product_id);
    const providerIds = [...new Set(medicines.map((medicine) => medicine.provider_id))];
    const [products, providers, batches] = await Promise.all([
      productIds.length
        ? tx.product.findMany({
            where: { id: { in: productIds } },
            select: { id: true, name: true, price: true, currency: true, stock: true, status: true, vendor_id: true, images: true },
          })
        : Promise.resolve([]),
      providerIds.length
        ? tx.healthcareProviderProfile.findMany({
            where: { id: { in: providerIds } },
            select: {
              id: true, public_slug: true, legal_name: true, trading_name: true, status: true,
              is_published: true, provider_types: true, registration_country: true, operating_countries: true,
              verification_level: true,
            },
          })
        : Promise.resolve([]),
      productIds.length
        ? tx.healthcareMedicineBatch.findMany({ where: { product_id: { in: productIds } }, orderBy: { expiry_date: 'asc' } })
        : Promise.resolve([]),
    ]);
    return medicines.map((medicine) => ({
      ...medicine,
      product: products.find((product) => product.id === medicine.product_id) ?? null,
      provider: providers.find((provider) => provider.id === medicine.provider_id) ?? null,
      batches: batches.filter((batch) => batch.medicine_id === medicine.id),
    }));
  });
}

/** Dashboard counters for the healthcare review centre (no personal data). */
export async function healthcareAdminStats() {
  return withTenantContext(healthcarePlatformContext('healthcare.catalogue.admin.stats'), async (tx) => {
    const [
      providersPending, providersVerified, providersSuspended,
      listingsPending, listingsPublished, listingsSuspended,
      prescriptionsAwaitingReview, pharmacyOrdersPending,
      openIncidents, activeRegions, configuredRegions,
    ] = await Promise.all([
      tx.healthcareProviderProfile.count({ where: { status: { in: ['PENDING_VERIFICATION', 'UNDER_REVIEW'] } } }),
      tx.healthcareProviderProfile.count({ where: { status: 'VERIFIED' } }),
      tx.healthcareProviderProfile.count({ where: { status: 'SUSPENDED' } }),
      tx.healthcareMedicine.count({ where: { listing_status: 'PENDING_REVIEW' } }),
      tx.healthcareMedicine.count({ where: { listing_status: 'PUBLISHED' } }),
      tx.healthcareMedicine.count({ where: { listing_status: 'SUSPENDED' } }),
      tx.healthcarePrescription.count({ where: { status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'INFO_REQUESTED'] } } }),
      tx.healthcarePharmacyOrder.count({ where: { pharmacist_review_status: 'PENDING' } }),
      tx.healthcareIncident.count({ where: { status: { in: ['OPEN', 'TRIAGE', 'INVESTIGATING'] } } }),
      tx.healthcareRegionPolicy.count({ where: { status: 'ACTIVE' } }),
      tx.healthcareRegionPolicy.count(),
    ]);
    return {
      providers: { pending: providersPending, verified: providersVerified, suspended: providersSuspended },
      listings: { pending: listingsPending, published: listingsPublished, suspended: listingsSuspended },
      prescriptionsAwaitingReview,
      pharmacyOrdersPending,
      openIncidents,
      regions: { active: activeRegions, configured: configuredRegions },
      generatedAt: new Date().toISOString(),
    };
  });
}
