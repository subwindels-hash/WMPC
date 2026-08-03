import { PrismaClient, ProductType, Prisma } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient();

// ============================================================
// Session 14 — Unified Commerce Product Engine (Step 129)
// Polymorphic product_type on the existing products table + variations +
// attributes + 6 genuinely-new type-specific extensions. The 5 existing
// types are re-tagged; the new ones are thin 1:1 extensions that reuse
// existing platform systems (billing/streaming/calendar/certification).
// ============================================================

export const PRODUCT_TYPES = [
  'PHYSICAL', 'DIGITAL', 'EVENT_TICKET', 'SUBSCRIPTION', 'SERVICE',
  'COURSE', 'BOOKING', 'BUNDLE', 'MEMBERSHIP', 'STREAM', 'INSTALLMENT', 'COMMUNITY',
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

// ---- Product type management ----

export async function setProductType(vendorId: number, productId: number, type: string) {
  if (!isValidProductType(type)) throw createError(400, 'INVALID_TYPE', `type must be one of ${PRODUCT_TYPES.join(', ')}`);
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  return prisma.product.update({ where: { id: productId }, data: { product_type: type as ProductType } });
}

export async function getWithType(productId: number) {
  return prisma.product.findUnique({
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
    },
  });
}

// ---- Variations ----

export async function createVariation(vendorId: number, productId: number, input: {
  sku?: string; name: string; attributes: Record<string, unknown>; priceAdjustment?: number; stock?: number; weightGrams?: number;
}) {
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  return prisma.productVariation.create({
    data: {
      product_id: productId,
      sku: input.sku,
      name: input.name,
      attributes: input.attributes as Prisma.InputJsonValue,
      price_adjustment: input.priceAdjustment ?? 0,
      stock: input.stock ?? 0,
      weight_grams: input.weightGrams,
    },
  });
}

export async function listVariations(productId: number) {
  return prisma.productVariation.findMany({ where: { product_id: productId }, orderBy: { name: 'asc' } });
}

// ---- Attributes ----

export async function createAttribute(vendorId: number, productId: number, input: { name: string; value: string; isFilterable?: boolean }) {
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  return prisma.productAttribute.create({ data: { product_id: productId, name: input.name, value: input.value, is_filterable: input.isFilterable ?? true } });
}

export async function listFilterableAttributes(productId?: number) {
  return prisma.productAttribute.findMany({
    where: { is_filterable: true, ...(productId ? { product_id: productId } : {}) },
    orderBy: { name: 'asc' },
  });
}

// ---- Type-specific extension creation ----

export async function createServiceExtension(vendorId: number, productId: number, input: { intakeForm?: Record<string, unknown>; milestones?: Array<Record<string, unknown>> }) {
  await assertOwnsAndType(vendorId, productId, 'SERVICE');
  return prisma.serviceProduct.create({ data: { product_id: productId, intake_form: (input.intakeForm ?? {}) as Prisma.InputJsonValue, milestones: (input.milestones ?? []) as Prisma.InputJsonValue } });
}

export async function createCourseExtension(vendorId: number, productId: number, input: { lessons?: Array<Record<string, unknown>>; certificateTemplate?: string }) {
  await assertOwnsAndType(vendorId, productId, 'COURSE');
  const lessons = input.lessons ?? [];
  const totalMin = lessons.reduce((sum, l) => sum + Number((l as { duration_min?: number }).duration_min ?? 0), 0);
  return prisma.courseProduct.create({ data: { product_id: productId, lessons: lessons as Prisma.InputJsonValue, certificate_template: input.certificateTemplate, total_duration_min: totalMin } });
}

export async function createBookingExtension(vendorId: number, productId: number, input: { availability?: Record<string, unknown>; timezone?: string; maxPerSlot?: number }) {
  await assertOwnsAndType(vendorId, productId, 'BOOKING');
  return prisma.bookingProduct.create({ data: { product_id: productId, availability: (input.availability ?? {}) as Prisma.InputJsonValue, timezone: input.timezone ?? 'Africa/Lagos', max_per_slot: input.maxPerSlot ?? 1 } });
}

export async function createMembershipExtension(vendorId: number, productId: number, input: { tierName: string; benefits?: string[]; billingPlanId?: number }) {
  await assertOwnsAndType(vendorId, productId, 'MEMBERSHIP');
  return prisma.membershipProduct.create({ data: { product_id: productId, tier_name: input.tierName, benefits: (input.benefits ?? []) as Prisma.InputJsonValue, billing_plan_id: input.billingPlanId } });
}

export async function createStreamExtension(vendorId: number, productId: number, input: { streamId?: number; drmEnabled?: boolean; replayUrl?: string }) {
  await assertOwnsAndType(vendorId, productId, 'STREAM');
  return prisma.streamProduct.create({ data: { product_id: productId, stream_id: input.streamId, drm_enabled: input.drmEnabled ?? false, replay_url: input.replayUrl } });
}

export async function createCommunityExtension(vendorId: number, productId: number, input: { description?: string; accessType?: string }) {
  await assertOwnsAndType(vendorId, productId, 'COMMUNITY');
  return prisma.communityProduct.create({ data: { product_id: productId, description: input.description, access_type: input.accessType ?? 'PAID' } });
}

async function assertOwnsAndType(vendorId: number, productId: number, expectedType: ProductType) {
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product || product.vendor_id !== vendorId) throw createError(403, 'FORBIDDEN', 'Not your product');
  if (product.product_type !== expectedType) throw createError(400, 'TYPE_MISMATCH', `Product must be type ${expectedType} (got ${product.product_type})`);
}
