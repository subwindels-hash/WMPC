import { PrismaClient, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, withFreshTenantContext, getServiceContext, onPostCommit } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { authIdentityContext } from './auth.service.js';
import { createError } from '../middleware/errorHandler.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';
import { trackEvent } from './analytics.service.js';
import { assertFeatureEnabled } from './platformFeatureControl.service.js';
import { FEATURE_KEYS } from './platformFeatureControl.catalog.js';
import { recordAdminAudit } from './adminAudit.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 38 (2026-08-12) — Animal Marketplace read posture.
// Public listings / by-id detail / active policy / checkout seam
// are CROSS-TENANT mall surfaces (any tenant's published animal
// listing must show). animalAnalytics is a platform-wide admin
// console. Vendor eligibility/listing writers use the persisted vendor
// tenant; the platform-global policy read opens a fresh platform transaction
// so it cannot inherit a vendor GUC. searchAnimalAssistant only delegates
// to listAnimalListings.
// ------------------------------------------------------------------
export function animalPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'animalMarketplace.public',
    requestId: undefined,
  };
}

// ============================================================
// WMPC Animal & Livestock commerce capability
// ONE product catalog: this module stores only animal-specific
// attributes and policy/eligibility controls. Cart, checkout,
// payment, wallet/ledger, orders, settlement, fulfillment, search,
// reviews, CRM, notifications and WhatsApp all reuse existing WMPC.
// ============================================================

export const ANIMAL_CATEGORIES = [
  'LIVESTOCK',
  'POULTRY',
  'BIRDS',
  'FISH_AQUACULTURE',
  'RABBITS',
  'GOATS',
  'SHEEP',
  'CATTLE',
  'OTHER',
] as const;

export const ANIMAL_PRICING_UNITS = ['HEAD', 'KG', 'LOT', 'UNIT'] as const;
export const ANIMAL_FULFILLMENT_METHODS = [
  'VENDOR_PICKUP',
  'CUSTOMER_PICKUP',
  'APPROVED_ANIMAL_TRANSPORT',
  'SPECIALIZED_DELIVERY',
  'FARM_COLLECTION',
] as const;

export const ANIMAL_LISTING_STATUSES = [
  'DRAFT',
  'PENDING_REVIEW',
  'APPROVED',
  'PUBLISHED',
  'SUSPENDED',
  'REJECTED',
  'SOLD',
  'EXPIRED',
] as const;

export const ANIMAL_SELLER_STATUSES = [
  'NOT_APPLIED',
  'PENDING',
  'UNDER_REVIEW',
  'APPROVED',
  'REJECTED',
  'SUSPENDED',
  'RESTRICTED',
] as const;

export const DEFAULT_DOC_TYPES = [
  'VETERINARY_CERTIFICATE',
  'VACCINATION_RECORD',
  'HEALTH_CERTIFICATE',
  'OWNERSHIP_DOCUMENT',
  'TRANSPORT_PERMIT',
  'BREED_CERTIFICATE',
  'OTHER_LEGAL_DOCUMENT',
] as const;

function asJson(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value ?? {})) as Prisma.InputJsonValue;
}

export function ageToMonths(value: number | string | null | undefined, unit: string | null | undefined): number | null {
  if (value == null || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return null;
  switch ((unit || '').toUpperCase()) {
    case 'DAYS': return Math.round((n / 30) * 100) / 100;
    case 'WEEKS': return Math.round((n / 4.345) * 100) / 100;
    case 'MONTHS': return n;
    case 'YEARS': return n * 12;
    default: return null;
  }
}

export function normalizeAnimalCategory(category: string): string {
  const upper = category.trim().toUpperCase().replace(/[-\s/]+/g, '_');
  if (upper === 'FISH' || upper === 'AQUACULTURE') return 'FISH_AQUACULTURE';
  return upper;
}

export function isAnimalProductType(productType?: string | null): boolean {
  return productType === 'ANIMAL';
}

/**
 * Deterministic compliance check. It never calls external legal data and
 * never fabricates verification. Missing configuration fails safe where the
 * policy demands seller verification/documentation.
 */
export function evaluateAnimalPolicy(input: {
  category: string;
  sellerStatus?: string | null;
  country?: string | null;
  state?: string | null;
  city?: string | null;
  destinationCountry?: string | null;
  destinationState?: string | null;
  destinationCity?: string | null;
  ageMonths?: number | null;
  quantity?: number;
  fulfillmentMethod?: string | null;
  documentsProvided?: string[];
  policy?: {
    is_active?: boolean;
    require_approval?: boolean;
    require_documentation?: boolean;
    require_seller_verification?: boolean;
    allowed_categories?: readonly string[];
    restricted_categories?: readonly string[];
    prohibited_categories?: readonly string[];
    allowed_countries?: readonly string[];
    restricted_countries?: readonly string[];
    allowed_states?: readonly string[];
    restricted_states?: readonly string[];
    allowed_cities?: readonly string[];
    restricted_cities?: readonly string[];
    pickup_only_regions?: readonly string[];
    delivery_enabled_regions?: readonly string[];
    min_age_months?: number | string | null;
    max_age_months?: number | string | null;
    min_quantity?: number | null;
    max_quantity?: number | null;
    fulfillment_methods?: readonly string[];
    documentation_requirements?: unknown;
  } | null;
}): { allowed: boolean; status: 'DRAFT' | 'PENDING_REVIEW' | 'PUBLISHED'; reasons: string[]; warnings: string[] } {
  const normalizeValue = (v: unknown): unknown => {
    if (v && typeof v === 'object' && 'toNumber' in (v as object)) return Number(v);
    if (Array.isArray(v)) return v.map(normalizeValue);
    return v;
  };
  const normalizedPolicy = input.policy
    ? Object.fromEntries(Object.entries(input.policy).map(([k, v]) => [k, normalizeValue(v)])) as unknown as typeof input.policy
    : null;
  const category = normalizeAnimalCategory(input.category);
  const reasons: string[] = [];
  const warnings: string[] = [];
  const policy = normalizedPolicy ?? {};
  const requireApproval = policy.require_approval !== false;
  const prohibited = (policy.prohibited_categories ?? []).map(normalizeAnimalCategory);
  const restricted = (policy.restricted_categories ?? []).map(normalizeAnimalCategory);
  const allowed = (policy.allowed_categories ?? []).map(normalizeAnimalCategory);

  if (policy.is_active === false) reasons.push('ANIMAL_MARKETPLACE_DISABLED');
  if (prohibited.includes(category)) reasons.push('CATEGORY_PROHIBITED');
  if (allowed.length && !allowed.includes(category)) reasons.push('CATEGORY_NOT_ALLOWED');
  if (restricted.includes(category)) reasons.push('CATEGORY_RESTRICTED');

  if (policy.require_seller_verification !== false && input.sellerStatus !== 'APPROVED') {
    reasons.push('SELLER_NOT_ANIMAL_APPROVED');
  }
  if (['SUSPENDED', 'RESTRICTED', 'REJECTED'].includes(input.sellerStatus ?? '')) {
    reasons.push(`SELLER_${input.sellerStatus}`);
  }

  const destinationCountry = input.destinationCountry || input.country;
  const destinationState = input.destinationState || input.state;
  const destinationCity = input.destinationCity || input.city;
  const allowedCountries = policy.allowed_countries ?? [];
  const restrictedCountries = policy.restricted_countries ?? [];
  const allowedStates = policy.allowed_states ?? [];
  const restrictedStates = policy.restricted_states ?? [];
  const allowedCities = policy.allowed_cities ?? [];
  const restrictedCities = policy.restricted_cities ?? [];
  if (destinationCountry && allowedCountries.length && !allowedCountries.includes(destinationCountry)) reasons.push('COUNTRY_NOT_ALLOWED');
  if (destinationCountry && restrictedCountries.includes(destinationCountry)) reasons.push('COUNTRY_RESTRICTED');
  if (destinationState && allowedStates.length && !allowedStates.includes(destinationState)) reasons.push('STATE_NOT_ALLOWED');
  if (destinationState && restrictedStates.includes(destinationState)) reasons.push('STATE_RESTRICTED');
  if (destinationCity && allowedCities.length && !allowedCities.includes(destinationCity)) reasons.push('CITY_NOT_ALLOWED');
  if (destinationCity && restrictedCities.includes(destinationCity)) reasons.push('CITY_RESTRICTED');

  const minAge = Number(policy.min_age_months);
  const maxAge = Number(policy.max_age_months);
  if (Number.isFinite(minAge) && input.ageMonths != null && input.ageMonths < minAge) reasons.push('AGE_BELOW_MINIMUM');
  if (Number.isFinite(maxAge) && input.ageMonths != null && input.ageMonths > maxAge) reasons.push('AGE_ABOVE_MAXIMUM');

  const qty = Number(input.quantity);
  // Session 36 Module 5 (§31 matrix) — NULL min/max_quantity means "no
  // limit": Number(null) is 0 and IS finite, so an unset cap previously
  // blocked every animal order (QUANTITY_ABOVE_MAXIMUM for any qty > 0).
  const minQty = policy.min_quantity;
  const maxQty = policy.max_quantity;
  if (minQty != null && Number.isFinite(qty) && Number.isFinite(Number(minQty)) && qty < Number(minQty)) reasons.push('QUANTITY_BELOW_MINIMUM');
  if (maxQty != null && Number.isFinite(qty) && Number.isFinite(Number(maxQty)) && qty > Number(maxQty)) reasons.push('QUANTITY_ABOVE_MAXIMUM');

  const method = (input.fulfillmentMethod || '').toUpperCase();
  const methods = policy.fulfillment_methods ?? [];
  if (method && methods.length && !methods.includes(method)) reasons.push('FULFILLMENT_METHOD_NOT_ALLOWED');
  if (destinationCountry && policy.pickup_only_regions?.includes(destinationCountry) && method && method !== 'VENDOR_PICKUP' && method !== 'CUSTOMER_PICKUP' && method !== 'FARM_COLLECTION') {
    reasons.push('PICKUP_ONLY_REGION');
  }
  if (destinationCountry && policy.delivery_enabled_regions?.length && !policy.delivery_enabled_regions.includes(destinationCountry) && ['APPROVED_ANIMAL_TRANSPORT', 'SPECIALIZED_DELIVERY'].includes(method)) {
    reasons.push('DELIVERY_NOT_ENABLED_IN_REGION');
  }

  if (policy.require_documentation) {
    const docs = input.documentsProvided ?? [];
    if (!docs.length) reasons.push('REQUIRED_DOCUMENTS_MISSING');
    else warnings.push('DOCUMENTS_VENDOR_PROVIDED_UNTIL_ADMIN_VERIFIED');
  }

  const hardBlockers = reasons.filter((r) => r !== 'CATEGORY_RESTRICTED');
  if (hardBlockers.length) return { allowed: false, status: 'DRAFT', reasons, warnings };
  if (requireApproval || restricted.includes(category)) return { allowed: true, status: 'PENDING_REVIEW', reasons, warnings };
  return { allowed: true, status: 'PUBLISHED', reasons, warnings };
}

export async function getActiveAnimalPolicy() {
  // The active policy is platform-global. Always open a fresh platform
  // transaction: nested use from a vendor/customer transaction must not reuse
  // that tenant's GUC and silently hide the policy under FORCE RLS.
  return withFreshTenantContext(animalPlatformContext(), async (dbtx) => {
    return dbtx.animalPolicy.findFirst({ where: { is_active: true }, orderBy: { updated_at: 'desc' } });
  });
}

export function animalVendorContext(tenantId: number | null, userId: number): RequestContext {
  if (!Number.isInteger(userId) || userId <= 0) {
    throw createError(403, 'NOT_VENDOR', 'Only vendor accounts can manage animal listings');
  }
  if (!Number.isInteger(tenantId) || tenantId === null || tenantId <= 0) {
    throw createError(403, 'VENDOR_TENANT_REQUIRED', 'Vendor account is not associated with a tenant');
  }
  return {
    tenantId,
    userId,
    platformRole: null,
    tenantRole: null,
    serviceIdentity: 'animalMarketplace.vendor',
    requestId: undefined,
  };
}

async function resolveAnimalVendorTenant(vendorId: number): Promise<number | null> {
  const vendor = await withFreshTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: vendorId }, select: { tenant_id: true, role: { select: { name: true } } } }),
  );
  if (!vendor || vendor.role.name !== 'VENDOR') {
    throw createError(403, 'NOT_VENDOR', 'Only vendor accounts can manage animal listings');
  }
  return vendor.tenant_id;
}

export async function getAnimalSellerEligibility(vendorId: number) {
  const tenantId = await resolveAnimalVendorTenant(vendorId);
  return withTenantContext(animalVendorContext(tenantId, vendorId), async (dbtx) =>
    dbtx.animalSellerEligibility.upsert({
      where: { vendor_id: vendorId },
      update: {},
      create: withTenantId({ vendor_id: vendorId, status: 'NOT_APPLIED', requested_categories: [] }),
    }),
  );
}

export async function ensureSellerEligibility(vendorId: number, category: string) {
  const tenantId = await resolveAnimalVendorTenant(vendorId);
  return withTenantContext(animalVendorContext(tenantId, vendorId), async (dbtx) => {
  const prisma = dbtx;

  const [eligibility, policy] = await Promise.all([
    prisma.animalSellerEligibility.upsert({
      where: { vendor_id: vendorId },
      update: {},
      create: withTenantId({ vendor_id: vendorId, status: 'NOT_APPLIED', requested_categories: [normalizeAnimalCategory(category)] }),
    }),
    getActiveAnimalPolicy(),
  ]);
  const decision = evaluateAnimalPolicy({
    category,
    sellerStatus: eligibility.status,
    policy: policy as never,
  });
  if (!decision.allowed) {
    throw createError(403, 'ANIMAL_SELLER_NOT_ELIGIBLE', decision.reasons.join(', '));
  }
  return { eligibility, decision };
  });}

function assertAnimalData(input: Record<string, unknown>) {
  if (!input.animalCategory || typeof input.animalCategory !== 'string') throw createError(400, 'ANIMAL_CATEGORY_REQUIRED', 'animalCategory is required');
}

export async function createAnimalListing(input: {
  // populated below
  vendorId: number;
  productId: number;
  animalCategory: string;
  species?: string;
  breed?: string;
  sex?: string;
  ageValue?: number;
  ageUnit?: string;
  dateOfBirth?: string;
  weightValue?: number;
  weightUnit?: string;
  quantity?: number;
  healthInfo?: Record<string, unknown>;
  location?: Record<string, unknown>;
  askingPrice?: number;
  pricingUnit?: string;
  availability?: string;
  sellerInfo?: Record<string, unknown>;
  fulfillmentOptions?: string[];
  requiredDocuments?: string[];
  permitsCertifications?: Record<string, unknown>;
  termsConditions?: string;
  animalId?: string;
  tagNumber?: string;
  batchId?: string;
  farmId?: string;
  breedRegistration?: string;
  certificationNumber?: string;
  documentsProvided?: Array<{ type: string; url: string; label?: string; verified?: boolean }>;
  metadata?: Record<string, unknown>;
  publish?: boolean;
}) {
  const tenantId = await resolveAnimalVendorTenant(input.vendorId);
  return withTenantContext(animalVendorContext(tenantId, input.vendorId), async (dbtx) => {
  const prisma = dbtx;

  assertAnimalData(input as unknown as Record<string, unknown>);
  await assertFeatureEnabled(FEATURE_KEYS.COMMERCE_ANIMAL_LIVESTOCK);
  const product = await prisma.product.findUnique({ where: { id: input.productId } });
  if (!product) throw createError(404, 'PRODUCT_NOT_FOUND', 'Product not found');
  if (product.vendor_id !== input.vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  if (product.product_type !== 'ANIMAL') throw createError(400, 'PRODUCT_TYPE_MISMATCH', 'Product type must be ANIMAL');

  const category = normalizeAnimalCategory(input.animalCategory);
  if (!ANIMAL_CATEGORIES.includes(category as typeof ANIMAL_CATEGORIES[number])) {
    throw createError(400, 'INVALID_ANIMAL_CATEGORY', `Animal category must be one of ${ANIMAL_CATEGORIES.join(', ')}`);
  }
  await ensureSellerEligibility(input.vendorId, category);

  const existing = await prisma.animalProduct.findUnique({ where: { product_id: input.productId } });
  if (existing) throw createError(409, 'ANIMAL_LISTING_EXISTS', 'Animal profile already exists for this product');

  const policy = await getActiveAnimalPolicy();
  const ageMonths = ageToMonths(input.ageValue, input.ageUnit);
  const docs = input.documentsProvided ?? [];
  const decision = evaluateAnimalPolicy({
    category,
    sellerStatus: (await prisma.animalSellerEligibility.findUnique({ where: { vendor_id: input.vendorId } }))?.status,
    ageMonths,
    quantity: input.quantity ?? product.stock,
    documentsProvided: docs.map((d) => d.type),
    fulfillmentMethod: input.fulfillmentOptions?.[0],
    policy: policy as never,
  });

  let productStatus: 'ACTIVE' | 'PENDING_REVIEW' | 'DRAFT' = input.publish ? (decision.status === 'PUBLISHED' ? 'ACTIVE' : 'PENDING_REVIEW') : 'DRAFT';
  const { supplierNeedsReview } = await import('./supplier.service.js');
  if (await supplierNeedsReview(prisma, input.vendorId, product.status, productStatus)) productStatus = 'PENDING_REVIEW';
  const documentStatus = docs.length ? 'VENDOR_PROVIDED' : 'NOT_SUBMITTED';
  const animal = await (async (tx) => {
    const updatedProduct = await tx.product.update({
      where: { id: input.productId },
      data: { status: productStatus, stock: input.quantity ?? product.stock },
    });
    await tx.productStatusHistory.create({
      data: withTenantId({ product_id: input.productId, to_status: productStatus, changed_by: input.vendorId, note: `Animal listing ${productStatus.toLowerCase()}` }),
    });
    const created = await tx.animalProduct.create({
      data: withTenantId({
        product_id: input.productId,
        animal_category: category,
        species: input.species,
        breed: input.breed,
        sex: input.sex ? input.sex.toUpperCase() : undefined,
        age_value: input.ageValue,
        age_unit: input.ageUnit,
        date_of_birth: input.dateOfBirth ? new Date(input.dateOfBirth) : undefined,
        weight_value: input.weightValue,
        weight_unit: input.weightUnit,
        quantity: input.quantity ?? product.stock,
        health_info: input.healthInfo ? asJson(input.healthInfo) : undefined,
        location: input.location ? asJson(input.location) : undefined,
        asking_price: input.askingPrice,
        pricing_unit: input.pricingUnit || 'HEAD',
        availability: input.availability || 'AVAILABLE',
        seller_info: input.sellerInfo ? asJson(input.sellerInfo) : undefined,
        fulfillment_options: input.fulfillmentOptions ?? ['VENDOR_PICKUP', 'CUSTOMER_PICKUP'],
        required_documents: input.requiredDocuments ?? [],
        permits_certifications: input.permitsCertifications ? asJson(input.permitsCertifications) : undefined,
        terms_conditions: input.termsConditions,
        animal_id: input.animalId,
        tag_number: input.tagNumber,
        batch_id: input.batchId,
        farm_id: input.farmId,
        breed_registration: input.breedRegistration,
        certification_number: input.certificationNumber,
        documents_provided: asJson(docs),
        document_status: documentStatus,
        metadata: input.metadata ? asJson(input.metadata) : asJson({ complianceWarnings: decision.warnings, complianceReasons: decision.reasons }),
      }),
    });
    return { product: updatedProduct, animal: created, decision };
  })(dbtx);

  onPostCommit(() => trackEvent({
    userId: input.vendorId,
    vendorId: input.vendorId,
    eventType: 'VIEW',
    entityType: 'animal_listing',
    entityId: input.productId,
    metadata: { action: 'create_animal_listing', category, status: productStatus },
  }).then(() => undefined).catch(() => undefined));

  try {
    await prisma.notification.create({ data: withTenantId({ user_id: input.vendorId, type: 'SYSTEM', channel: 'IN_APP', title: 'Animal listing received', body: `Listing status: ${productStatus}. Vendor-provided documents remain unverified until WMPC/admin verification is recorded.`, data: { productId: input.productId, category, documentStatus } }) });
  } catch { /* notification best-effort */ }

  return animal;
  });}

export async function listAnimalListings(query: {
  page?: number;
  // feature gate applied before DB access below
  limit?: number;
  category?: string;
  species?: string;
  breed?: string;
  sex?: string;
  minAgeMonths?: number;
  maxAgeMonths?: number;
  minWeight?: number;
  maxWeight?: number;
  minPrice?: number;
  maxPrice?: number;
  country?: string;
  state?: string;
  city?: string;
  distanceKm?: number;
  verifiedSeller?: boolean;
  documentsAvailable?: boolean;
  deliveryAvailable?: boolean;
  pickupAvailable?: boolean;
  available?: boolean;
  q?: string;
}) {
  await assertFeatureEnabled(FEATURE_KEYS.COMMERCE_ANIMAL_LIVESTOCK);
  // Module 38 — public animal mall catalog (any tenant's published listing).
  return withTenantContext(animalPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const { page, limit, skip } = getPagination(query);
    const animalWhere: Record<string, unknown> = {};
    if (query.category) animalWhere.animal_category = normalizeAnimalCategory(query.category);
    if (query.species) animalWhere.species = { contains: query.species, mode: 'insensitive' };
    if (query.breed) animalWhere.breed = { contains: query.breed, mode: 'insensitive' };
    if (query.sex) animalWhere.sex = query.sex.toUpperCase();
    if (query.minAgeMonths !== undefined || query.maxAgeMonths !== undefined) {
      animalWhere.age_value = {
        ...(query.minAgeMonths !== undefined ? { gte: query.minAgeMonths } : {}),
        ...(query.maxAgeMonths !== undefined ? { lte: query.maxAgeMonths } : {}),
      };
    }
    if (query.minWeight !== undefined || query.maxWeight !== undefined) {
      animalWhere.weight_value = {
        ...(query.minWeight !== undefined ? { gte: query.minWeight } : {}),
        ...(query.maxWeight !== undefined ? { lte: query.maxWeight } : {}),
      };
    }
    if (query.documentsAvailable) animalWhere.document_status = { in: ['VENDOR_PROVIDED', 'VERIFIED'] };
    if (query.pickupAvailable) animalWhere.fulfillment_options = { hasSome: ['VENDOR_PICKUP', 'CUSTOMER_PICKUP', 'FARM_COLLECTION'] };
    if (query.deliveryAvailable) animalWhere.fulfillment_options = { hasSome: ['APPROVED_ANIMAL_TRANSPORT', 'SPECIALIZED_DELIVERY'] };

    const productWhere: Record<string, unknown> = { status: 'ACTIVE', product_type: 'ANIMAL' };
    if (query.q) productWhere.OR = [{ name: { contains: query.q, mode: 'insensitive' } }, { description: { contains: query.q, mode: 'insensitive' } }];
    if (query.minPrice !== undefined || query.maxPrice !== undefined) {
      productWhere.price = {
        ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}),
        ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}),
      };
    }

    const [items, total] = await Promise.all([
      prisma.product.findMany({
        where: { ...productWhere, animal_extension: animalWhere },
        include: {
          animal_extension: true,
          category: { select: { id: true, name: true, slug: true } },
          vendor: { select: { id: true, vendor_profile: { select: { business_name: true, is_verified: true } } } },
        },
        orderBy: [{ average_rating: 'desc' }, { sales_count: 'desc' }, { created_at: 'desc' }],
        skip,
        take: limit,
      }),
      prisma.product.count({ where: { ...productWhere, animal_extension: animalWhere } }),
    ]);
    return { items, meta: paginationMeta(page, limit, total) };
  });
}

export async function getAnimalListing(productId: number) {
  // Module 38 — public by-product-id animal listing.
  return withTenantContext(animalPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const product = await prisma.product.findFirst({
      where: { id: productId, product_type: 'ANIMAL' },
      include: {
        animal_extension: true,
        category: { select: { id: true, name: true, slug: true } },
        vendor: { select: { id: true, first_name: true, last_name: true, vendor_profile: { select: { business_name: true, is_verified: true, logo_url: true } } } },
        media: true,
        documents: true,
      },
    });
    if (!product) throw createError(404, 'ANIMAL_LISTING_NOT_FOUND', 'Animal listing not found');
    return product;
  });
}

export async function searchAnimalAssistant(input: {
  message?: string;
  category?: string;
  breed?: string;
  minPrice?: number;
  maxPrice?: number;
  country?: string;
  state?: string;
  city?: string;
  deliveryAvailable?: boolean;
  pickupAvailable?: boolean;
  verifiedSeller?: boolean;
  limit?: number;
}) {
  const message = input.message?.trim() ?? '';
  const lower = message.toLowerCase();
  const category = input.category || ANIMAL_CATEGORIES.find((c) => lower.includes(c.toLowerCase().replace('_', ' ')) || (c === 'FISH_AQUACULTURE' && (lower.includes('fish') || lower.includes('aquaculture'))) || (c === 'GOATS' && lower.includes('goat')) || (c === 'CATTLE' && lower.includes('cattle')) || (c === 'SHEEP' && lower.includes('sheep')) || (c === 'POULTRY' && lower.includes('poultry')));
  const result = await listAnimalListings({
    q: message,
    category: category as string | undefined,
    breed: input.breed,
    minPrice: input.minPrice,
    maxPrice: input.maxPrice,
    country: input.country,
    state: input.state,
    city: input.city,
    deliveryAvailable: input.deliveryAvailable,
    pickupAvailable: input.pickupAvailable ?? true,
    verifiedSeller: input.verifiedSeller,
    limit: input.limit ?? 5,
    page: 1,
  });
  return {
    disclaimer: 'Health, breed, certification and legal details are shown only when vendors/admin provide them. WMPC does not fabricate unavailable information.',
    query: { message, category: category ?? null },
    ...result,
  };
}

export async function applyForAnimalSelling(vendorId: number, input: { categories?: string[]; applicationData?: Record<string, unknown> }) {
  const tenantId = await resolveAnimalVendorTenant(vendorId);
  return withTenantContext(animalVendorContext(tenantId, vendorId), async (dbtx) => {
    const current = await dbtx.animalSellerEligibility.findUnique({ where: { vendor_id: vendorId } });
    if (current?.status === 'APPROVED') {
      throw createError(409, 'ANIMAL_SELLER_ALREADY_APPROVED', 'Your animal seller application is already approved');
    }
    if (current?.status === 'PENDING' || current?.status === 'UNDER_REVIEW') {
      throw createError(409, 'ANIMAL_SELLER_APPLICATION_PENDING', 'Your animal seller application is already under review');
    }
    if (current?.status === 'SUSPENDED' || current?.status === 'RESTRICTED') {
      throw createError(403, 'ANIMAL_SELLER_REAPPLICATION_BLOCKED', 'This animal seller account cannot reapply; contact platform support');
    }
    if (current && current.status !== 'NOT_APPLIED' && current.status !== 'REJECTED') {
      throw createError(409, 'ANIMAL_SELLER_APPLICATION_STATE_INVALID', 'This animal seller application cannot be resubmitted in its current state');
    }

    const requested = (input.categories ?? ['OTHER']).map(normalizeAnimalCategory);
    return dbtx.animalSellerEligibility.upsert({
      where: { vendor_id: vendorId },
      update: { requested_categories: requested, application_data: asJson(input.applicationData), status: 'PENDING' },
      create: withTenantId({ vendor_id: vendorId, requested_categories: requested, application_data: asJson(input.applicationData), status: 'PENDING' }),
    });
  });
}

export async function reviewAnimalSeller(actorId: number, vendorId: number, status: string, note?: string, allowedCategories?: string[]) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(animalPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  if (!ANIMAL_SELLER_STATUSES.includes(status as typeof ANIMAL_SELLER_STATUSES[number])) throw createError(400, 'INVALID_STATUS', 'Invalid animal seller status');
  const updated = await prisma.animalSellerEligibility.update({
    where: { vendor_id: vendorId },
    data: {
      status,
      reviewer_id: actorId,
      review_note: note,
      reviewed_at: new Date(),
      ...(allowedCategories ? { allowed_categories: allowedCategories.map(normalizeAnimalCategory) } : {}),
    },
  });
  await prisma.auditLog.create({ data: withTenantId({ user_id: actorId, action_type: 'animal_seller_review', entity_type: 'animal_seller_eligibility', entity_id: updated.id, metadata: asJson({ vendorId, status, note }) }) }).catch(() => undefined);
  return updated;
  });}

export async function reviewAnimalListing(actorId: number, productId: number, status: 'APPROVED' | 'PUBLISHED' | 'SUSPENDED' | 'REJECTED' | 'DRAFT' | 'SOLD' | 'EXPIRED', note?: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(animalPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.product_type !== 'ANIMAL') throw createError(404, 'ANIMAL_LISTING_NOT_FOUND', 'Animal listing not found');
  const statusMap = { APPROVED: 'PENDING_REVIEW', PUBLISHED: 'ACTIVE', SUSPENDED: 'SUSPENDED', REJECTED: 'REJECTED', DRAFT: 'DRAFT', SOLD: 'OUT_OF_STOCK', EXPIRED: 'ARCHIVED' } as const;
  const productStatus = statusMap[status];
  // Sequential on the tenant-scoped tx (was array-form $transaction).
  const updated = await prisma.product.update({ where: { id: productId }, data: { status: productStatus } });
  await prisma.productStatusHistory.create({ data: withTenantId({ product_id: productId, to_status: productStatus, changed_by: actorId, note: `Animal admin review: ${status}${note ? ` — ${note}` : ''}` }) });
  return updated;
  });}

export async function upsertAnimalPolicy(actorId: number, data: Record<string, unknown>) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(animalPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const before = await getActiveAnimalPolicy();
  await prisma.animalPolicy.updateMany({ where: { is_active: true }, data: { is_active: false } });
  const policy = await prisma.animalPolicy.create({
    data: withTenantId({
      is_active: true,
      require_approval: data.requireApproval as boolean | undefined ?? true,
      require_documentation: data.requireDocumentation as boolean | undefined ?? false,
      require_seller_verification: data.requireSellerVerification as boolean | undefined ?? true,
      allowed_categories: (data.allowedCategories as string[] | undefined)?.map(normalizeAnimalCategory) ?? [],
      restricted_categories: (data.restrictedCategories as string[] | undefined)?.map(normalizeAnimalCategory) ?? [],
      prohibited_categories: (data.prohibitedCategories as string[] | undefined)?.map(normalizeAnimalCategory) ?? [],
      allowed_countries: data.allowedCountries as string[] | undefined ?? [],
      restricted_countries: data.restrictedCountries as string[] | undefined ?? [],
      allowed_states: data.allowedStates as string[] | undefined ?? [],
      restricted_states: data.restrictedStates as string[] | undefined ?? [],
      allowed_cities: data.allowedCities as string[] | undefined ?? [],
      restricted_cities: data.restrictedCities as string[] | undefined ?? [],
      pickup_only_regions: data.pickupOnlyRegions as string[] | undefined ?? [],
      delivery_enabled_regions: data.deliveryEnabledRegions as string[] | undefined ?? [],
      min_age_months: data.minAgeMonths as number | undefined,
      max_age_months: data.maxAgeMonths as number | undefined,
      min_quantity: data.minQuantity as number | undefined,
      max_quantity: data.maxQuantity as number | undefined,
      transport_rules: data.transportRules ? asJson(data.transportRules) : undefined,
      documentation_requirements: data.documentationRequirements ? asJson(data.documentationRequirements) : undefined,
      fulfillment_methods: (data.fulfillmentMethods as string[] | undefined) ?? ANIMAL_FULFILLMENT_METHODS.slice(),
      updated_by: actorId,
    }),
  });
  await prisma.animalPolicyAudit.create({ data: withTenantId({ policy_id: policy.id, action: before ? 'UPDATE' : 'CREATE', changed_by: actorId, before_data: before ? asJson(before) : undefined, after_data: asJson(policy) }) });
  return policy;
  });}

/**
 * Checkout hook invoked by the existing order engine. Returns checkout
 * metadata and creates/updates the animal fulfillment record when an order is
 * paid or placed. No separate checkout/payment system.
 */
export async function assertAnimalCheckoutAllowed(input: {
  productId: number;
  quantity: number;
  destination?: { country?: string; state?: string; city?: string } | null;
  fulfillmentMethod?: string | null;
}) {
  // Module 38 — checkout seam by-product-id (product id is the credential).
  // Nested from createOrder reuses the outer tenant tx.
  return withTenantContext(animalPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const product = await prisma.product.findUnique({ where: { id: input.productId }, include: { animal_extension: true } });
    if (!product || product.product_type !== 'ANIMAL' || !product.animal_extension) return null;
    if (product.status !== 'ACTIVE') throw createError(400, 'ANIMAL_LISTING_UNAVAILABLE', 'Animal listing is not published');
    const animal = product.animal_extension;
    const eligibility = await prisma.animalSellerEligibility.findUnique({ where: { vendor_id: product.vendor_id } });
    const policy = await getActiveAnimalPolicy();
    const decision = evaluateAnimalPolicy({
      category: animal.animal_category,
      sellerStatus: eligibility?.status,
      destinationCountry: input.destination?.country,
      destinationState: input.destination?.state,
      destinationCity: input.destination?.city,
      ageMonths: ageToMonths(animal.age_value != null ? Number(animal.age_value) : null, animal.age_unit),
      quantity: input.quantity,
      fulfillmentMethod: input.fulfillmentMethod ?? animal.fulfillment_options[0],
      documentsProvided: Array.isArray(animal.documents_provided) ? (animal.documents_provided as Array<{ type?: string }>).map((d) => d.type || 'DOCUMENT').filter(Boolean) : [],
      policy: policy as never,
    });
    if (!decision.allowed) throw createError(400, 'ANIMAL_CHECKOUT_RESTRICTED', decision.reasons.join(', '));
    return { animal, decision };
  });
}

export async function createAnimalFulfillmentForOrder(orderId: number, method = 'CUSTOMER_PICKUP') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('animalMarketplace.service'), async (dbtx) => {
  const prisma = dbtx;

  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { items: { include: { product: { include: { animal_extension: true } } } } } });
  if (!order) throw createError(404, 'ORDER_NOT_FOUND', 'Order not found');
  if (!order.items.some((i) => i.product?.product_type === 'ANIMAL')) return null;
  try {
    await prisma.notification.create({ data: withTenantId({ user_id: order.vendor_id, type: 'ORDER', channel: 'IN_APP', title: 'Animal order requires verification', body: `Arrange animal/document verification and handover for order ${order.order_number}.`, data: { orderId: order.id, orderNumber: order.order_number } }) });
  } catch { /* notification best-effort */ }
  // Session 36 Module 5 (§31 matrix) — the upsert CREATE was UNSTAMPED and
  // this call runs inside createOrder's swallowed try/catch: under FORCE RLS
  // the rejected insert ABORTED the whole order transaction (the order was
  // silently rolled back while createOrder returned an in-memory PENDING
  // row — every ANIMAL checkout then failed payment with ORDER_STATE_CHANGED).
  // Stamp the ambient tenant like every other create path.
  return prisma.animalFulfillment.upsert({
    where: { order_id: orderId },
    update: {},
    create: withTenantId({
      order_id: orderId,
      method,
      status: 'ARRANGED',
      pickup_address: order.shipping_address && typeof order.shipping_address === 'object' ? JSON.stringify(order.shipping_address) : undefined,
      notes: 'Animal fulfillment arranged through WMPC order engine',
    }),
  });
  });}

export async function updateAnimalFulfillment(actorId: number, orderId: number, status: string, input: { method?: string; transportProvider?: string; scheduledAt?: string; notes?: string } = {}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('animalMarketplace.service'), async (dbtx) => {
  const prisma = dbtx;

  const row = await prisma.animalFulfillment.upsert({
    where: { order_id: orderId },
    update: {
      ...(input.method ? { method: input.method } : {}),
      ...(input.transportProvider ? { transport_provider: input.transportProvider } : {}),
      ...(input.scheduledAt ? { scheduled_at: new Date(input.scheduledAt) } : {}),
      status,
      notes: input.notes,
      ...(status === 'HANDED_OVER' ? { handed_over_at: new Date() } : {}),
      ...(status === 'CUSTOMER_CONFIRMED' || status === 'COMPLETED' ? { confirmed_at: new Date() } : {}),
    },
    create: { order_id: orderId, method: input.method || 'CUSTOMER_PICKUP', status, transport_provider: input.transportProvider, scheduled_at: input.scheduledAt ? new Date(input.scheduledAt) : undefined, notes: input.notes },
  });
  await prisma.orderStatusHistory.create({ data: withTenantId({ order_id: orderId, status: status === 'COMPLETED' ? 'COMPLETED' : 'PROCESSING', changed_by: actorId, note: `Animal fulfillment: ${status}` }) }).catch(() => undefined);
  return row;
  });}

export async function animalAnalytics(days = 30) {
  // Module 38 — platform-wide admin console.
  return withTenantContext(animalPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const since = new Date();
    since.setDate(since.getDate() - days);
    const [activeListings, sellers, orders, gmvAgg, disputes] = await Promise.all([
      prisma.product.count({ where: { product_type: 'ANIMAL', status: 'ACTIVE' } }),
      prisma.animalSellerEligibility.count({ where: { status: 'APPROVED' } }),
      prisma.order.count({ where: { created_at: { gte: since }, items: { some: { product: { is: { product_type: 'ANIMAL' } } } } } }),
      prisma.order.aggregate({ _sum: { total_amount: true }, _count: true, where: { created_at: { gte: since }, items: { some: { product: { is: { product_type: 'ANIMAL' } } } } } }),
      prisma.dispute.count({ where: { created_at: { gte: since }, order: { is: { items: { some: { product: { is: { product_type: 'ANIMAL' } } } } } } } }),
    ]);
    const totalAmount = Number(gmvAgg._sum?.total_amount ?? 0);
    return {
      rangeDays: days,
      activeListings,
      approvedSellers: sellers,
      orders,
      gmv: totalAmount,
      completedSales: gmvAgg._count,
      disputes,
      averageSaleValue: gmvAgg._count ? totalAmount / gmvAgg._count : 0,
    };
  });
}
