/**
 * Automotive & Mobility parts, accessories and bicycles.
 * A listing is an ordinary product, so cart, checkout, wallet, ledger, escrow,
 * stock, shipping, returns and vendor settlement are the existing ones. This
 * module adds listing types, compatibility and category rules.
 */
import type { Prisma } from '@prisma/client';
import { z } from 'zod';
import { withFreshTenantContext } from '../config/database.js';
import { supplierNeedsReview } from './supplier.service.js';
import { createError } from '../middleware/errorHandler.js';
import { notify } from './notification.service.js';
import { catalogPlatformContext } from './storefront.service.js';
import { saveVendorProduct, validateForPublish } from './vendorProduct.service.js';

type Tx = Prisma.TransactionClient;
const db = <T>(fn: (tx: Tx) => Promise<T>) => withFreshTenantContext(catalogPlatformContext(), fn);

export const LISTING_TYPES = ['AUTOMOTIVE_PART', 'AUTOMOTIVE_ACCESSORY', 'MOTORCYCLE_PART', 'BICYCLE', 'BICYCLE_PART'] as const;
export type ListingType = (typeof LISTING_TYPES)[number];
export const KINDS = ['AUTOMOTIVE', 'MOTORCYCLE', 'BICYCLE'] as const;
export type Kind = (typeof KINDS)[number];
export const CONDITIONS = ['NEW', 'FOREIGN_USED', 'NIGERIAN_USED', 'REFURBISHED', 'USED'] as const;

const kindOf = (type: string): Kind => (type.startsWith('MOTORCYCLE') ? 'MOTORCYCLE' : type.startsWith('BICYCLE') ? 'BICYCLE' : 'AUTOMOTIVE');

/** Departments of this marketplace and the listing types each accepts. */
export const DEPARTMENTS: Record<string, ListingType[]> = {
  'automotive-vehicles': ['AUTOMOTIVE_PART', 'AUTOMOTIVE_ACCESSORY'],
  'automotive-parts': ['AUTOMOTIVE_PART', 'AUTOMOTIVE_ACCESSORY'],
  'motorcycles-bikes': ['MOTORCYCLE_PART'],
  'motorcycle-parts': ['MOTORCYCLE_PART'],
  bicycles: ['BICYCLE'],
  'bicycle-parts': ['BICYCLE_PART'],
};
/** Vehicle categories are for individual vehicles (/cars/sell), not stocked products. */
const PRODUCT_CATEGORIES_IN_VEHICLE_DEPARTMENTS = new Set([
  'automotive-vehicles--car-parts-accessories', 'motorcycles-bikes--motorcycle-parts-accessories',
]);
const VEHICLE_DEPARTMENTS = new Set(['automotive-vehicles', 'motorcycles-bikes']);

const text = z.string().trim().max(120).optional();
const year = z.number().int().min(1900).max(2100).optional();
export const fitmentSchema = z.object({
  make: text, model: text, yearFrom: year, yearTo: year, engineType: text, trim: text,
  engineCc: z.number().int().positive().max(10_000).optional(),
  oemNumber: text, partNumber: text, bicycleType: text, frameSize: text, wheelSize: text,
  specs: z.string().trim().max(1000).optional(),
}).strict().refine((f) => !f.yearFrom || !f.yearTo || f.yearTo >= f.yearFrom, 'Year range is reversed');

export const listingSchema = z.object({
  productId: z.number().int().positive().optional(),
  listingType: z.enum(LISTING_TYPES),
  categoryId: z.number().int().positive(),
  name: z.string().trim().min(2).max(200),
  brand: z.string().trim().min(1).max(80),
  model: z.string().trim().max(120).optional(),
  condition: z.enum(CONDITIONS),
  price: z.number().positive().max(999_999_999),
  currency: z.string().length(3).default('NGN'),
  stock: z.number().int().min(0).max(1_000_000),
  sku: z.string().trim().min(1).max(80),
  description: z.string().trim().min(10).max(5000),
  images: z.array(z.string().min(1).max(500)).min(1).max(8),
  warrantyInfo: z.string().trim().max(500).optional(),
  shippingAvailable: z.boolean(),
  deliveryLocation: z.string().trim().min(2).max(200),
  universalFit: z.boolean().default(false),
  fitments: z.array(fitmentSchema).max(50).default([]),
}).strict();
export type ListingInput = z.input<typeof listingSchema>;

/** Part numbers match regardless of spaces, dashes or case. */
export const partKey = (value?: string | null) => (value ? value.toUpperCase().replace(/[^A-Z0-9]/g, '') || null : null);

async function usableCategory(tx: Tx, categoryId: number, type: ListingType) {
  const category = await tx.productCategory.findUnique({ where: { id: categoryId }, include: { parent: true } });
  const department = category?.parent ?? category;
  if (!category || !category.parent || !department || !DEPARTMENTS[department.slug]) {
    throw createError(400, 'INVALID_CATEGORY', 'Choose a subcategory of an automotive, motorcycle or bicycle department');
  }
  if (!category.is_active || !department.is_active) throw createError(409, 'CATEGORY_DISABLED', 'This category is currently closed to listings');
  if (VEHICLE_DEPARTMENTS.has(department.slug) && !PRODUCT_CATEGORIES_IN_VEHICLE_DEPARTMENTS.has(category.slug)) {
    throw createError(400, 'VEHICLE_CATEGORY', 'Complete cars and motorcycles are listed from Sell a vehicle');
  }
  if (!DEPARTMENTS[department.slug]!.includes(type)) throw createError(400, 'TYPE_CATEGORY_MISMATCH', 'This listing type does not belong in that category');
  return category;
}

export async function saveListing(vendorId: number, raw: ListingInput) {
  const input = listingSchema.parse(raw);
  const kind = kindOf(input.listingType);
  if (input.listingType !== 'BICYCLE' && !input.universalFit && input.fitments.length === 0) {
    throw createError(400, 'FITMENT_REQUIRED', 'Add at least one compatible vehicle or bike, or mark the item universal');
  }
  for (const f of input.fitments) {
    if (kind !== 'BICYCLE' && !f.make) throw createError(400, 'FITMENT_INCOMPLETE', 'Each compatibility row needs a brand');
    if (kind === 'BICYCLE' && !(f.make || f.bicycleType || f.frameSize || f.wheelSize || f.specs)) {
      throw createError(400, 'FITMENT_INCOMPLETE', 'Describe the bicycle each row fits');
    }
  }
  await db(async (tx) => {
    await usableCategory(tx, input.categoryId, input.listingType);
    const disabled = await tx.fitmentCatalog.findMany({ where: { kind, model: '', is_active: false } });
    const blocked = [input.brand, ...input.fitments.map((f) => f.make)]
      .find((name) => name && disabled.some((d) => d.make.toLowerCase() === name.toLowerCase()));
    if (blocked) throw createError(409, 'BRAND_DISABLED', `${blocked} listings are currently disabled`);
    if (input.productId) {
      const owned = await tx.product.findFirst({ where: { id: input.productId, vendor_id: vendorId }, select: { id: true } });
      if (!owned) throw createError(404, 'NOT_FOUND', 'Listing not found');
    }
  });

  const saved = await saveVendorProduct(vendorId, {
    productId: input.productId, name: input.name, description: input.description, categoryId: input.categoryId,
    brandName: input.brand, modelNumber: input.model, sku: input.sku, condition: input.condition,
    price: input.price, currency: input.currency, stock: input.stock, warrantyInfo: input.warrantyInfo,
    productType: 'PHYSICAL', media: input.images.map((url, i) => ({ url, isPrimary: i === 0 })),
  });
  const productId = saved.product.id;

  await db(async (tx) => {
    const product = await tx.product.findUniqueOrThrow({ where: { id: productId }, select: { tenant_id: true, status: true } });
    // saveVendorProduct resolves a typed brand name only when no brand is set yet; apply edits too.
    const brand = await tx.productBrand.findFirst({ where: { name: { equals: input.brand, mode: 'insensitive' } } });
    const data = {
      listing_type: input.listingType, shipping_available: input.shippingAvailable,
      delivery_location: input.deliveryLocation, universal_fit: input.universalFit,
    };
    await tx.mobilityListing.upsert({ where: { product_id: productId }, update: data, create: { product_id: productId, tenant_id: product.tenant_id, ...data } });
    await tx.partFitment.deleteMany({ where: { product_id: productId } });
    if (input.fitments.length) {
      await tx.partFitment.createMany({ data: input.fitments.map((f) => ({
        product_id: productId, tenant_id: product.tenant_id, kind,
        make: f.make || null, model: f.model || null, year_from: f.yearFrom ?? null, year_to: f.yearTo ?? null,
        engine_type: f.engineType || null, trim: f.trim || null, engine_cc: f.engineCc ?? null,
        oem_number: partKey(f.oemNumber), part_number: partKey(f.partNumber),
        bicycle_type: f.bicycleType || null, frame_size: f.frameSize || null, wheel_size: f.wheelSize || null, specs: f.specs || null,
      })) });
    }
    if (brand) await tx.product.update({ where: { id: productId }, data: { brand_id: brand.id } });
  });

  const check = await validateForPublish(vendorId, productId);
  if (!check.ok) throw createError(400, 'NOT_READY', check.missing.join(' '));
  // Every new or edited listing is reviewed before buyers can see it.
  await setStatus(productId, 'PENDING_REVIEW', vendorId, 'Submitted for marketplace review');
  return { productId, status: 'PENDING_REVIEW' };
}

async function setStatus(productId: number, status: 'PENDING_REVIEW' | 'ACTIVE' | 'REJECTED', actorId: number, note: string) {
  return db(async (tx) => {
    const product = await tx.product.findUniqueOrThrow({ where: { id: productId } });
    await tx.product.update({ where: { id: productId }, data: { status, ...(status === 'ACTIVE' ? { published_at: new Date() } : {}) } });
    await tx.productStatusHistory.create({ data: { tenant_id: product.tenant_id, product_id: productId, from_status: product.status, to_status: status, changed_by: actorId, note } });
    return product;
  });
}

export async function reviewListing(adminId: number, productId: number, approve: boolean, note?: string) {
  const listing = await db((tx) => tx.mobilityListing.findUnique({ where: { product_id: productId } }));
  if (!listing) throw createError(404, 'NOT_FOUND', 'Listing not found');
  const current = await db((tx) => tx.product.findUniqueOrThrow({ where: { id: productId } }));
  if (approve ? current.status !== 'PENDING_REVIEW' : !['PENDING_REVIEW', 'ACTIVE'].includes(current.status)) {
    throw createError(409, 'INVALID_STATE', `A ${current.status} listing cannot be ${approve ? 'approved' : 'rejected'}`);
  }
  if (approve && await db((tx) => supplierNeedsReview(tx, current.vendor_id, 'APPROVED', 'ACTIVE'))) {
    throw createError(409, 'SUPPLIER_NOT_VERIFIED', 'Verify the supplier before approving its listings');
  }
  if (!approve && !note?.trim()) throw createError(400, 'NOTE_REQUIRED', 'Give the vendor a reason');
  await setStatus(productId, approve ? 'ACTIVE' : 'REJECTED', adminId, note ?? 'Approved');
  await notify(current.vendor_id, {
    type: 'SYSTEM' as never, title: approve ? 'Listing approved' : 'Listing rejected',
    body: approve ? `"${current.name}" is now live.` : `"${current.name}": ${note}`, data: { productId },
  }).catch(() => undefined);
  return { productId, status: approve ? 'ACTIVE' : 'REJECTED' };
}

export async function setFeatured(productId: number, featured: boolean) {
  return db(async (tx) => {
    if (!(await tx.mobilityListing.findUnique({ where: { product_id: productId } }))) throw createError(404, 'NOT_FOUND', 'Listing not found');
    await tx.product.update({ where: { id: productId }, data: { is_featured: featured } });
    return { productId, featured };
  });
}

/** Vendor status changes may not skip review of a mobility or supplier listing. */
export async function needsReview(tx: Tx, productId: number, from: string, to: string): Promise<boolean> {
  const product = await tx.product.findUnique({ where: { id: productId }, select: { vendor_id: true } });
  if (product && await supplierNeedsReview(tx, product.vendor_id, from, to)) return true;
  if (!['ACTIVE', 'PUBLISHED', 'SCHEDULED', 'FEATURED'].includes(to)) return false;
  if (['APPROVED', 'ACTIVE', 'PUBLISHED', 'FEATURED'].includes(from)) return false;
  return Boolean(await tx.mobilityListing.findUnique({ where: { product_id: productId }, select: { product_id: true } }));
}

/** Checkout gate: closed categories and collection-only items. */
export async function assertMobilityPurchasable(tx: Tx, productIds: number[], deliveryMethod?: string | null) {
  const products = await tx.product.findMany({ where: { id: { in: productIds } }, select: { id: true, name: true, category_id: true } });
  const categoryIds = products.map((p) => p.category_id).filter((id): id is number => id !== null);
  if (!categoryIds.length) return;
  // Categories are platform reference data, invisible under a buyer's tenant.
  const categories = await db((c) => c.productCategory.findMany({ where: { id: { in: categoryIds } }, include: { parent: true } }));
  for (const category of categories) {
    const department = category.parent ?? category;
    if (DEPARTMENTS[department.slug] && (!category.is_active || !department.is_active)) {
      throw createError(409, 'CATEGORY_DISABLED', `${category.name} is currently closed. Remove that item to continue.`);
    }
  }
  if (deliveryMethod === 'VENDOR_PICKUP') return;
  const pickupOnly = await db((c) => c.mobilityListing.findFirst({ where: { product_id: { in: productIds }, shipping_available: false } }));
  if (pickupOnly) {
    const name = products.find((p) => p.id === pickupOnly.product_id)?.name;
    throw createError(409, 'COLLECTION_ONLY', `${name} is collection only. Contact the vendor to arrange it.`);
  }
}

export async function categories() {
  return db((tx) => tx.productCategory.findMany({
    where: { slug: { in: Object.keys(DEPARTMENTS) }, is_active: true },
    select: { id: true, name: true, slug: true, children: { where: { is_active: true }, orderBy: { id: 'asc' }, select: { id: true, name: true, slug: true } } },
    orderBy: { id: 'asc' },
  }));
}

export const searchSchema = z.object({
  kind: z.enum(KINDS).optional(), type: z.enum(LISTING_TYPES).optional(),
  q: text, make: text, model: text, engine: text, trim: text, partNumber: text,
  bicycleType: text, frameSize: text, wheelSize: text,
  year: z.coerce.number().int().min(1900).max(2100).optional(),
  cc: z.coerce.number().int().positive().max(10_000).optional(),
  condition: z.enum(CONDITIONS).optional(),
  categoryId: z.coerce.number().int().positive().optional(),
  minPrice: z.coerce.number().nonnegative().optional(), maxPrice: z.coerce.number().nonnegative().optional(),
  sort: z.enum(['newest', 'price_asc', 'price_desc', 'rating']).default('newest'),
  page: z.coerce.number().int().positive().max(1000).default(1),
});

const ci = (value: string) => ({ equals: value, mode: 'insensitive' as const });
/** A blank value on a compatibility row means "any". */
const orAny = (field: 'model' | 'engine_type' | 'trim' | 'bicycle_type' | 'frame_size' | 'wheel_size', value?: string): Prisma.PartFitmentWhereInput[] =>
  value ? [{ OR: [{ [field]: ci(value) }, { [field]: null }] }] : [];

const cardSelect = {
  id: true, name: true, slug: true, price: true, currency: true, stock: true, images: true, condition: true,
  average_rating: true, rating_count: true, is_featured: true, vendor_id: true, sku: true, model_number: true,
  brand: { select: { name: true } }, category: { select: { id: true, name: true } },
} satisfies Prisma.ProductSelect;

export async function search(raw: z.input<typeof searchSchema>) {
  const q = searchSchema.parse(raw);
  const take = 24;
  return db(async (tx) => {
    const and: Prisma.ProductWhereInput[] = [];
    const listingWhere: Prisma.MobilityListingWhereInput = {};
    if (q.type) listingWhere.listing_type = q.type;
    else if (q.kind) listingWhere.listing_type = { in: LISTING_TYPES.filter((t) => kindOf(t) === q.kind) };
    const listings = await tx.mobilityListing.findMany({ where: listingWhere, take: 20_000 });
    and.push({ id: { in: listings.map((l) => l.product_id) } });

    // A bike-only or engine-only criterion implies which kind of item is wanted.
    const kind: Kind | undefined = q.kind
      ?? (q.bicycleType || q.frameSize || q.wheelSize ? 'BICYCLE' : q.cc ? 'MOTORCYCLE' : q.engine || q.trim ? 'AUTOMOTIVE' : undefined);
    const fit: Prisma.PartFitmentWhereInput[] = [
      ...(q.make ? [{ make: ci(q.make) }] : []),
      // "Any model" only means something once the brand is known.
      ...(q.make ? orAny('model', q.model) : q.model ? [{ model: ci(q.model) }] : []),
      ...orAny('engine_type', q.engine), ...orAny('trim', q.trim),
      ...orAny('bicycle_type', q.bicycleType), ...orAny('frame_size', q.frameSize), ...orAny('wheel_size', q.wheelSize),
      ...(q.year ? [{ OR: [{ year_from: null }, { year_from: { lte: q.year } }] }, { OR: [{ year_to: null }, { year_to: { gte: q.year } }] }] : []),
      ...(q.cc ? [{ OR: [{ engine_cc: null }, { engine_cc: q.cc }] }] : []),
    ];
    if (fit.length) {
      const rows = await tx.partFitment.findMany({ where: { AND: [...fit, ...(kind ? [{ kind }] : [])] }, select: { product_id: true }, take: 20_000 });
      const universal = listings.filter((l) => l.universal_fit && (!kind || kindOf(l.listing_type) === kind)).map((l) => l.product_id);
      const any: Prisma.ProductWhereInput[] = [{ id: { in: [...rows.map((r) => r.product_id), ...universal] } }];
      // A complete bicycle is found by its own brand and model.
      if (q.make) {
        const bikes = listings.filter((l) => l.listing_type === 'BICYCLE').map((l) => l.product_id);
        any.push({ id: { in: bikes }, brand: { is: { name: ci(q.make) } }, ...(q.model ? { model_number: ci(q.model) } : {}) });
      }
      and.push({ OR: any });
    }
    if (q.partNumber) {
      const key = partKey(q.partNumber) ?? '';
      const rows = await tx.partFitment.findMany({ where: { OR: [{ oem_number: key }, { part_number: key }] }, select: { product_id: true }, take: 5000 });
      and.push({ OR: [{ id: { in: rows.map((r) => r.product_id) } }, { sku: ci(q.partNumber) }, { model_number: ci(q.partNumber) }] });
    }
    if (q.q) {
      const contains = { contains: q.q, mode: 'insensitive' as const };
      and.push({ OR: [{ name: contains }, { description: contains }, { brand: { is: { name: contains } } }] });
    }
    const open = await tx.productCategory.findMany({ where: { is_active: true, parent: { is_active: true, slug: { in: Object.keys(DEPARTMENTS) } } }, select: { id: true, parent_id: true } });
    const categoryIds = open.filter((c) => !q.categoryId || c.id === q.categoryId || c.parent_id === q.categoryId).map((c) => c.id);
    const where: Prisma.ProductWhereInput = {
      status: 'ACTIVE', category_id: { in: categoryIds }, AND: and,
      ...(q.condition ? { condition: q.condition } : {}),
      ...(q.minPrice !== undefined || q.maxPrice !== undefined ? { price: { gte: q.minPrice, lte: q.maxPrice } } : {}),
    };
    const orderBy: Prisma.ProductOrderByWithRelationInput[] = q.sort === 'price_asc' ? [{ price: 'asc' }] : q.sort === 'price_desc' ? [{ price: 'desc' }]
      : q.sort === 'rating' ? [{ average_rating: 'desc' }] : [{ is_featured: 'desc' }, { created_at: 'desc' }];
    const [items, total] = await Promise.all([
      tx.product.findMany({ where, orderBy: [...orderBy, { id: 'desc' }], skip: (q.page - 1) * take, take, select: cardSelect }),
      tx.product.count({ where }),
    ]);
    const byId = new Map(listings.map((l) => [l.product_id, l]));
    // The cart groups lines by shop name.
    const shops = await tx.vendorProfile.findMany({ where: { user_id: { in: items.map((p) => p.vendor_id) } }, select: { user_id: true, business_name: true } });
    const shop = new Map(shops.map((v) => [v.user_id, v.business_name]));
    return {
      items: items.map((p) => {
        const l = byId.get(p.id)!;
        return { ...p, vendorName: shop.get(p.vendor_id) ?? 'WMPC vendor', listingType: l.listing_type, universalFit: l.universal_fit, shippingAvailable: l.shipping_available, deliveryLocation: l.delivery_location };
      }),
      total, page: q.page, pages: Math.max(1, Math.ceil(total / take)),
    };
  });
}

/** Public compatibility block for a product page; null for ordinary products. */
export async function compatibility(productId: number) {
  return db(async (tx) => {
    const product = await tx.product.findFirst({ where: { id: productId, status: 'ACTIVE' }, select: { id: true, vendor_id: true } });
    const listing = product && await tx.mobilityListing.findUnique({ where: { product_id: productId } });
    if (!listing) return null;
    const fitments = await tx.partFitment.findMany({ where: { product_id: productId }, orderBy: { id: 'asc' } });
    return {
      vendorId: product.vendor_id, listingType: listing.listing_type, universalFit: listing.universal_fit,
      shippingAvailable: listing.shipping_available, deliveryLocation: listing.delivery_location, fitments,
    };
  });
}

/** Vendor's own listings (vendorId) or the staff review queue (status). */
export async function listings(filter: { vendorId?: number; status?: string }) {
  return db(async (tx) => {
    const ids = (await tx.mobilityListing.findMany({ select: { product_id: true }, take: 20_000 })).map((l) => l.product_id);
    const products = await tx.product.findMany({
      where: { id: { in: ids }, ...(filter.vendorId ? { vendor_id: filter.vendorId } : {}), ...(filter.status ? { status: filter.status as never } : {}) },
      select: { ...cardSelect, status: true, description: true, warranty_info: true, category_id: true,
        status_history: { orderBy: { id: 'desc' }, take: 1, select: { note: true } } },
      orderBy: { updated_at: 'desc' }, take: 200,
    });
    const shown = products.map((p) => p.id);
    const [meta, fits] = await Promise.all([
      tx.mobilityListing.findMany({ where: { product_id: { in: shown } } }),
      tx.partFitment.findMany({ where: { product_id: { in: shown } } }),
    ]);
    return products.map((p) => ({ ...p, listing: meta.find((m) => m.product_id === p.id), fitments: fits.filter((f) => f.product_id === p.id) }));
  });
}

export const catalogSchema = z.object({
  kind: z.enum(KINDS), make: z.string().trim().min(1).max(80), model: z.string().trim().max(120).default(''),
  yearFrom: year, yearTo: year,
}).strict();

export async function catalog(kind?: Kind, includeDisabled = false) {
  return db(async (tx) => {
    const rows = await tx.fitmentCatalog.findMany({ where: kind ? { kind } : {}, orderBy: [{ kind: 'asc' }, { make: 'asc' }, { model: 'asc' }], take: 5000 });
    if (includeDisabled) return rows;
    const off = new Set(rows.filter((r) => !r.model && !r.is_active).map((r) => `${r.kind}:${r.make.toLowerCase()}`));
    return rows.filter((r) => r.is_active && !off.has(`${r.kind}:${r.make.toLowerCase()}`));
  });
}

export async function addCatalog(raw: z.input<typeof catalogSchema>) {
  const input = catalogSchema.parse(raw);
  return db(async (tx) => {
    const clash = await tx.fitmentCatalog.findFirst({ where: { kind: input.kind, make: ci(input.make), model: ci(input.model) } });
    if (clash) throw createError(409, 'DUPLICATE', 'That brand or model already exists');
    // Brands are platform reference data shared by every tenant.
    return tx.fitmentCatalog.create({ data: { tenant_id: null, kind: input.kind, make: input.make, model: input.model, year_from: input.yearFrom ?? null, year_to: input.yearTo ?? null } });
  });
}

export async function setCatalogActive(id: number, isActive: boolean) {
  return db((tx) => tx.fitmentCatalog.update({ where: { id }, data: { is_active: isActive } }));
}

/** Set one commission rate on a category, or on every subcategory of a department. */
export async function setCommission(categoryId: number, rate: number) {
  return db(async (tx) => {
    const category = await tx.productCategory.findUnique({ where: { id: categoryId }, include: { parent: true, children: true } });
    if (!category || !DEPARTMENTS[(category.parent ?? category).slug]) throw createError(400, 'INVALID_CATEGORY', 'Not a mobility category');
    const targets = category.parent ? [category] : category.children;
    for (const target of targets) {
      const rule = await tx.commissionRule.findFirst({ where: { scope: 'CATEGORY', category_id: target.id } });
      if (rule) await tx.commissionRule.update({ where: { id: rule.id }, data: { rate, is_active: true } });
      else await tx.commissionRule.create({ data: { tenant_id: null, name: `Mobility: ${target.name}`.slice(0, 190), scope: 'CATEGORY', category_id: target.id, rate } });
    }
    return { categories: targets.length, rate };
  });
}

export async function commissions() {
  return db((tx) => tx.commissionRule.findMany({ where: { scope: 'CATEGORY', is_active: true }, select: { category_id: true, rate: true } }));
}
