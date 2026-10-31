import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { PrismaClient, ProductType, Prisma } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { createError } from '../middleware/errorHandler.js';
import { recordListingPrice } from './listingPricing.service.js';
import { catalogPlatformContext } from './storefront.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 14 — Unified Commerce Product Engine (Step 129)
// Polymorphic product_type on the existing products table + variations +
// attributes + 6 genuinely-new type-specific extensions. The 5 existing
// types are re-tagged; the new ones are thin 1:1 extensions that reuse
// existing platform systems (billing/streaming/calendar/certification).
// ============================================================

export const PRODUCT_TYPES = [
  'PHYSICAL', 'DIGITAL', 'EVENT_TICKET', 'SUBSCRIPTION', 'SERVICE',
  'COURSE', 'BOOKING', 'BUNDLE', 'MEMBERSHIP', 'STREAM', 'INSTALLMENT', 'COMMUNITY', 'ANIMAL',
] as const;

export function isValidProductType(type: string): type is ProductType {
  return (PRODUCT_TYPES as readonly string[]).includes(type);
}

/** Compute the effective price of a variation (base + adjustment). Pure (unit-tested). */
export function variationPrice(basePrice: number, adjustment: number): number {
  return Math.max(0, Math.round((basePrice + adjustment) * 100) / 100);
}

/** Resolve which extension table a product type needs. Pure (unit-tested). */
export function extensionTableFor(type: ProductType): string | null {
  const map: Partial<Record<ProductType, string>> = {
    SERVICE: 'service_extension',
    COURSE: 'course_extension',
    BOOKING: 'booking_extension',
    MEMBERSHIP: 'membership_extension',
    STREAM: 'stream_extension',
    COMMUNITY: 'community_extension',
  };
  return map[type] ?? null;
}

// ---- Enterprise catalog pure helpers (Session 14) ----

export function bundleSavings(itemsTotal: number, bundlePrice: number): number {
  return Math.max(0, Math.round((itemsTotal - bundlePrice) * 100) / 100);
}

export function itemsTotal(items: Array<{ unit_price: number; quantity: number }>): number {
  return items.reduce((sum, it) => sum + it.unit_price * it.quantity, 0);
}

export function computeCourseProgress(completed: number, total: number): number {
  if (total === 0) return 0;
  return Math.min(100, Math.round((completed / total) * 100));
}

export function resolveRegionPricing(basePrice: number, regionPrices: Array<{ country_id: number; state_id?: number | null; city_id?: number | null; price: number; is_active: boolean }>, customerLocation?: { country_id?: number; state_id?: number; city_id?: number }): number {
  if (!customerLocation) return basePrice;
  // most-specific-match-wins: city > state > country
  const active = regionPrices.filter(r => r.is_active);
  const cityMatch = active.find(r => r.city_id && r.city_id === customerLocation.city_id);
  if (cityMatch) return Number(cityMatch.price);
  const stateMatch = active.find(r => r.state_id && r.state_id === customerLocation.state_id);
  if (stateMatch) return Number(stateMatch.price);
  const countryMatch = active.find(r => r.country_id === customerLocation.country_id);
  if (countryMatch) return Number(countryMatch.price);
  return basePrice;
}

export function seoTitle(productName: string, brandName?: string): string {
  return `${productName} | ${brandName ? `${brandName} | ` : ''}WMPC Marketplace`.slice(0, 60);
}

export function shippingRate(base: number, perKg: number, weightKg: number, freeThreshold?: number, cartTotal?: number): number {
  if (freeThreshold !== undefined && cartTotal !== undefined && cartTotal >= freeThreshold) return 0;
  return Math.round((base + perKg * weightKg) * 100) / 100;
}

// ---- Product type management ----

export async function setProductType(vendorId: number, productId: number, type: string) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('unifiedProduct.service'), async (dbtx) => {
  const prisma = dbtx;

  if (!isValidProductType(type)) throw createError(400, 'INVALID_TYPE', `type must be one of ${PRODUCT_TYPES.join(', ')}`);
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  return prisma.product.update({ where: { id: productId }, data: { product_type: type as ProductType } });
  });}

export async function getWithType(productId: number) {
  const product = await withTenantContext(catalogPlatformContext(), (tx) =>
    tx.product.findUnique({
      where: { id: productId },
      include: {
        variations: { where: { is_active: true }, orderBy: { name: 'asc' } },
        attributes: true,
        service_extension: true,
        course_extension: true,
        booking_extension: true,
        membership_extension: true,
        stream_extension: true,
        community_extension: true,
        animal_extension: true,
      },
    }),
  );
  // Public read (GET /unified-products/:id): never expose the vendor's cost price.
  if (!product) return product;
  const { cost_price: _cost, ...safe } = product as unknown as Record<string, unknown>;
  return safe as typeof product;
}

// ---- Variations ----

export async function createVariation(vendorId: number, productId: number, input: {
  sku?: string; name: string; attributes: Record<string, unknown>; priceAdjustment?: number; stock?: number; weightGrams?: number;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('unifiedProduct.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  const created = await prisma.productVariation.create({
    data: withTenantId({
      product_id: productId,
      sku: input.sku,
      name: input.name,
      attributes: input.attributes as Prisma.InputJsonValue,
      price_adjustment: input.priceAdjustment ?? 0,
      stock: input.stock ?? 0,
      weight_grams: input.weightGrams,
    }),
  });
  // Multi-currency: the variation's effective price (base + adjustment, in the
  // product's currency) is converted and audited in the same transaction.
  await recordListingPrice(prisma, {
    entityType: 'VARIATION',
    entityId: created.id,
    amount: new Prisma.Decimal(product.price.toString()).plus(new Prisma.Decimal(String(input.priceAdjustment ?? 0))),
    currency: product.currency,
    actorId: vendorId,
    reason: 'variation.created',
  });
  return created;
  });}

export async function listVariations(productId: number) {
  return withTenantContext(catalogPlatformContext(), (tx) =>
    tx.productVariation.findMany({ where: { product_id: productId }, orderBy: { name: 'asc' } }),
  );
}

// ---- Attributes ----

export async function createAttribute(vendorId: number, productId: number, input: { name: string; value: string; isFilterable?: boolean }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('unifiedProduct.service'), async (dbtx) => {
  const prisma = dbtx;

  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  return prisma.productAttribute.create({ data: withTenantId({ product_id: productId, name: input.name, value: input.value, is_filterable: input.isFilterable ?? true }) });
  });}

export async function listFilterableAttributes(productId?: number) {
  return withTenantContext(catalogPlatformContext(), (tx) =>
    tx.productAttribute.findMany({
      where: { is_filterable: true, ...(productId ? { product_id: productId } : {}) },
      orderBy: { name: 'asc' },
    }),
  );
}

// ---- Type-specific extension creation ----

export async function createServiceExtension(vendorId: number, productId: number, input: { intakeForm?: Record<string, unknown>; milestones?: Array<Record<string, unknown>> }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('unifiedProduct.service'), async (dbtx) => {
  const prisma = dbtx;

  await assertOwnsAndType(vendorId, productId, 'SERVICE');
  return prisma.serviceProduct.create({ data: withTenantId({ product_id: productId, intake_form: (input.intakeForm ?? {}) as Prisma.InputJsonValue, milestones: (input.milestones ?? []) as Prisma.InputJsonValue }) });
  });}

export async function createCourseExtension(vendorId: number, productId: number, input: { lessons?: Array<Record<string, unknown>>; certificateTemplate?: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('unifiedProduct.service'), async (dbtx) => {
  const prisma = dbtx;

  await assertOwnsAndType(vendorId, productId, 'COURSE');
  const lessons = input.lessons ?? [];
  const totalMin = lessons.reduce((sum, l) => sum + Number((l as { duration_min?: number }).duration_min ?? 0), 0);
  return prisma.courseProduct.create({ data: withTenantId({ product_id: productId, lessons: lessons as Prisma.InputJsonValue, certificate_template: input.certificateTemplate, total_duration_min: totalMin }) });
  });}

export async function createBookingExtension(vendorId: number, productId: number, input: { availability?: Record<string, unknown>; timezone?: string; maxPerSlot?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('unifiedProduct.service'), async (dbtx) => {
  const prisma = dbtx;

  await assertOwnsAndType(vendorId, productId, 'BOOKING');
  return prisma.bookingProduct.create({ data: withTenantId({ product_id: productId, availability: (input.availability ?? {}) as Prisma.InputJsonValue, timezone: input.timezone ?? 'Africa/Lagos', max_per_slot: input.maxPerSlot ?? 1 }) });
  });}

export async function createMembershipExtension(vendorId: number, productId: number, input: { tierName: string; benefits?: string[]; billingPlanId?: number }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('unifiedProduct.service'), async (dbtx) => {
  const prisma = dbtx;

  await assertOwnsAndType(vendorId, productId, 'MEMBERSHIP');
  return prisma.membershipProduct.create({ data: withTenantId({ product_id: productId, tier_name: input.tierName, benefits: (input.benefits ?? []) as Prisma.InputJsonValue, billing_plan_id: input.billingPlanId }) });
  });}

export async function createStreamExtension(vendorId: number, productId: number, input: { streamId?: number; drmEnabled?: boolean; replayUrl?: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('unifiedProduct.service'), async (dbtx) => {
  const prisma = dbtx;

  await assertOwnsAndType(vendorId, productId, 'STREAM');
  return prisma.streamProduct.create({ data: withTenantId({ product_id: productId, stream_id: input.streamId, drm_enabled: input.drmEnabled ?? false, replay_url: input.replayUrl }) });
  });}

export async function createCommunityExtension(vendorId: number, productId: number, input: { description?: string; accessType?: string }) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('unifiedProduct.service'), async (dbtx) => {
  const prisma = dbtx;

  await assertOwnsAndType(vendorId, productId, 'COMMUNITY');
  return prisma.communityProduct.create({ data: withTenantId({ product_id: productId, description: input.description, access_type: input.accessType ?? 'PAID' }) });
  });}

export async function createAnimalExtension(vendorId: number, productId: number, input: Record<string, unknown>) {
  await assertOwnsAndType(vendorId, productId, 'ANIMAL');
  const { createAnimalListing } = await import('./animalMarketplace.service.js');
  const restInput: unknown = input;
  const rest = { ...(restInput as Record<string, unknown>) };
  delete rest.vendorId;
  delete rest.productId;
  return createAnimalListing(Object.assign({ vendorId, productId }, rest) as never);
}

async function assertOwnsAndType(vendorId: number, productId: number, expectedType: ProductType) {
  const product = await withTenantContext(catalogPlatformContext(), (tx) =>
    tx.product.findUnique({ where: { id: productId } }),
  );
  if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  if (product.product_type !== expectedType) throw createError(400, 'TYPE_MISMATCH', `Product must be type ${expectedType} (got ${product.product_type})`);
}
