import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import { createError } from '../../middleware/errorHandler.js';
import { withFreshTenantContext } from '../../config/database.js';
import { catalogPlatformContext } from '../storefront.service.js';
import { storePrivateFile, readPrivateFile } from '../../middleware/upload.middleware.js';
import { debitWalletInTx } from '../wallet.service.js';
import { recordAdminAudit } from '../adminAudit.service.js';
import { type Actor, type Tx, assertMarketplaceOpen, configFor, inTenant, record, tell } from './common.js';
import type { SellerInput, VehicleInput, SearchInput } from './validation.js';

export const LIVE_ORDER_STATUSES = ['RESERVED', 'PAID', 'HANDOVER', 'BUYER_CONFIRMED', 'DISPUTED'] as const;

export function maskVin(vin: string | null): string | null {
  if (!vin) return null;
  return `${'•'.repeat(Math.max(0, vin.length - 4))}${vin.slice(-4)}`;
}

const sellerPublic = (s: { id: number; seller_type: string; display_name: string; city: string; state: string | null; country: string; status: string; about: string | null; created_at: Date }) => ({
  id: s.id, sellerType: s.seller_type, displayName: s.display_name, city: s.city, state: s.state, country: s.country,
  verified: s.status === 'VERIFIED', about: s.about, memberSince: s.created_at,
});

type VehicleRow = Prisma.AutoVehicleGetPayload<{ include: { seller: true } }>;

/** The only shape anonymous visitors ever receive. */
export function publicVehicle(v: VehicleRow) {
  const { vin, seller, seller_id: _s, tenant_id: _t, review_note: _n, reviewed_by: _r, listing_fee_paid: _f, ...rest } = v;
  return { ...rest, price: Number(v.price), vinMasked: maskVin(vin), seller: sellerPublic(seller) };
}

// ── Vehicle categories ─────────────────────────────────────────

const VEHICLE_DEPARTMENTS = ['automotive-vehicles', 'motorcycles-bikes'];
const NOT_VEHICLES = ['automotive-vehicles--car-parts-accessories', 'automotive-vehicles--vehicle-auctions', 'motorcycles-bikes--motorcycle-parts-accessories'];

/** Platform categories are not tenant rows, so they are read in platform scope. */
const vehicleCategories = () => withFreshTenantContext(catalogPlatformContext(), (tx) => tx.productCategory.findMany({
  where: { parent: { slug: { in: VEHICLE_DEPARTMENTS } }, slug: { notIn: NOT_VEHICLES } }, include: { parent: true },
}));
const isOpen = (c: { is_active: boolean; parent: { is_active: boolean } | null }) => c.is_active && c.parent?.is_active !== false;

function defaultCategory(v: VehicleInput): string {
  const used = v.condition !== 'BRAND_NEW';
  if (v.body_type === 'MOTORCYCLE') return `motorcycles-bikes--${v.fuel_type === 'ELECTRIC' ? 'electric' : used ? 'used' : 'brand-new'}-motorcycles`;
  // Same NGN threshold as the showroom's luxury shelf.
  const name = v.currency === 'NGN' && v.price >= 60_000_000 ? 'luxury-cars'
    : ['ELECTRIC', 'HYBRID'].includes(v.fuel_type) ? 'electric-hybrid-cars'
    : ['TRUCK', 'PICKUP'].includes(v.body_type) ? 'trucks-commercial-vehicles'
    : ['VAN', 'BUS'].includes(v.body_type) ? 'vans-buses'
    : v.body_type === 'SUV' ? 'suvs-crossovers'
    : v.condition === 'NIGERIAN_USED' ? 'nigerian-used-cars'
    : used ? 'foreign-used-cars' : 'brand-new-cars';
  return `automotive-vehicles--${name}`;
}

/** The chosen (or derived) category must be an open vehicle category of the right department. */
export async function categoryFor(input: VehicleInput): Promise<number | null> {
  const all = await vehicleCategories();
  const chosen = input.category_id ? all.find((c) => c.id === input.category_id) : all.find((c) => c.slug === defaultCategory(input));
  if (!chosen) {
    if (input.category_id) throw createError(400, 'INVALID_CATEGORY', 'Choose a vehicle or motorcycle category');
    return null;
  }
  if ((chosen.parent?.slug === 'motorcycles-bikes') !== (input.body_type === 'MOTORCYCLE')) {
    throw createError(400, 'CATEGORY_BODY_MISMATCH', 'Motorcycles go in Motorcycles & Bikes; other vehicles go in Cars & Vehicles');
  }
  if (!isOpen(chosen)) throw createError(409, 'CATEGORY_DISABLED', `${chosen.name} is currently closed to listings`);
  return chosen.id;
}

/** Hides vehicles filed under a category the Super Admin has switched off. */
async function openCategoryFilter(slug?: string): Promise<Prisma.AutoVehicleWhereInput> {
  const all = await vehicleCategories();
  const closed = all.filter((c) => !isOpen(c)).map((c) => c.id);
  const open: Prisma.AutoVehicleWhereInput = { OR: [{ category_id: null }, { category_id: { notIn: closed } }] };
  if (!slug) return open;
  return { AND: [open, { category_id: all.find((c) => c.slug === slug)?.id ?? -1 }] };
}

export async function assertVehicleCategoryOpen(categoryId: number | null) {
  if (categoryId && (await vehicleCategories()).some((c) => c.id === categoryId && !isOpen(c))) {
    throw createError(409, 'CATEGORY_DISABLED', 'This vehicle category is currently closed');
  }
}

// ── Sellers ────────────────────────────────────────────────────

export function mySeller(actor: Actor) {
  return inTenant(actor.tenantId, actor.userId, (tx) => tx.autoSeller.findUnique({ where: { user_id: actor.userId } }));
}

export function applyAsSeller(actor: Actor, input: SellerInput) {
  return inTenant(actor.tenantId, actor.userId, async (tx) => {
    await assertMarketplaceOpen(tx, actor.tenantId);
    const existing = await tx.autoSeller.findUnique({ where: { user_id: actor.userId } });
    if (existing?.status === 'REVOKED') throw createError(403, 'SELLER_REVOKED', 'This seller account was revoked. Contact support.');
    // Identity changes on a verified profile go back to review.
    const identityChanged = !existing || ['seller_type', 'display_name', 'phone', 'country', 'registration_number']
      .some((k) => (existing as Record<string, unknown>)[k] !== ((input as Record<string, unknown>)[k] ?? null));
    const status = identityChanged ? 'PENDING' : existing!.status;
    const seller = await tx.autoSeller.upsert({
      where: { user_id: actor.userId },
      create: { ...input, user_id: actor.userId, tenant_id: actor.tenantId },
      update: { ...input, status, review_note: null },
    });
    await record(tx, actor.tenantId, 'seller', seller.id, existing ? 'seller_updated' : 'seller_applied', actor.userId, { status: seller.status });
    return seller;
  });
}

async function verifiedSeller(tx: Tx, actor: Actor) {
  const seller = await tx.autoSeller.findUnique({ where: { user_id: actor.userId } });
  if (!seller) throw createError(403, 'SELLER_REQUIRED', 'Create your automotive seller profile first');
  if (seller.status !== 'VERIFIED') throw createError(403, 'SELLER_NOT_VERIFIED', 'Your seller profile must be verified before you can manage listings');
  return seller;
}

/** 404 (not 403) for other people's listings so ids cannot be probed. */
async function ownVehicle(tx: Tx, actor: Actor, id: number) {
  const vehicle = await tx.autoVehicle.findFirst({ where: { id, seller: { user_id: actor.userId } }, include: { seller: true } });
  if (!vehicle) throw createError(404, 'VEHICLE_NOT_FOUND', 'Vehicle not found');
  return vehicle;
}

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);

export async function createVehicle(actor: Actor, input: VehicleInput) {
  const category_id = await categoryFor(input);
  return inTenant(actor.tenantId, actor.userId, async (tx) => {
    await assertMarketplaceOpen(tx, actor.tenantId);
    const seller = await verifiedSeller(tx, actor);
    const title = `${input.year} ${input.make} ${input.model}${input.trim ? ` ${input.trim}` : ''}`;
    const vehicle = await tx.autoVehicle.create({
      data: { ...input, category_id, title, slug: `${slugify(title)}-${crypto.randomBytes(4).toString('hex')}`, seller_id: seller.id, tenant_id: actor.tenantId },
    });
    await record(tx, actor.tenantId, 'vehicle', vehicle.id, 'created', actor.userId, { price: input.price, currency: input.currency });
    return vehicle;
  });
}

async function lockVehicle(tx: Tx, id: number) {
  await tx.$queryRaw`SELECT id FROM "auto_vehicles" WHERE id = ${id} FOR UPDATE`;
}

export async function updateVehicle(actor: Actor, id: number, input: VehicleInput) {
  const category_id = await categoryFor(input);
  return inTenant(actor.tenantId, actor.userId, async (tx) => {
    await verifiedSeller(tx, actor);
    await lockVehicle(tx, id);
    const current = await ownVehicle(tx, actor, id);
    if (current.availability !== 'AVAILABLE') throw createError(409, 'VEHICLE_LOCKED', 'A reserved or sold vehicle cannot be edited');
    if (current.status === 'SUSPENDED') throw createError(409, 'VEHICLE_SUSPENDED', 'This listing is suspended by an administrator');
    const title = `${input.year} ${input.make} ${input.model}${input.trim ? ` ${input.trim}` : ''}`;
    // Every edit is re-reviewed before it is public again.
    const status = current.status === 'DRAFT' ? 'DRAFT' : 'PENDING_REVIEW';
    const vehicle = await tx.autoVehicle.update({ where: { id }, data: { ...input, category_id, title, status, featured: false, review_note: null } });
    await record(tx, actor.tenantId, 'vehicle', id, 'updated', actor.userId,
      Number(current.price) === input.price ? {} : { priceFrom: Number(current.price), priceTo: input.price });
    return vehicle;
  });
}

export function setListingState(actor: Actor, id: number, action: 'submit' | 'archive' | 'mark_sold') {
  return inTenant(actor.tenantId, actor.userId, async (tx) => {
    await verifiedSeller(tx, actor);
    await lockVehicle(tx, id);
    const v = await ownVehicle(tx, actor, id);
    if (v.availability !== 'AVAILABLE') throw createError(409, 'VEHICLE_LOCKED', 'This vehicle is reserved or already sold');
    let data: Prisma.AutoVehicleUpdateInput;
    if (action === 'submit') {
      if (!['DRAFT', 'REJECTED', 'ARCHIVED'].includes(v.status)) throw createError(409, 'INVALID_STATE', 'This listing cannot be submitted');
      data = { status: 'PENDING_REVIEW' };
    } else if (action === 'archive') {
      if (v.status === 'SUSPENDED') throw createError(409, 'INVALID_STATE', 'Suspended listings cannot be archived');
      data = { status: 'ARCHIVED', featured: false };
    } else {
      if (v.status !== 'APPROVED') throw createError(409, 'INVALID_STATE', 'Only a published vehicle can be marked sold');
      data = { availability: 'SOLD' };
    }
    const updated = await tx.autoVehicle.update({ where: { id }, data });
    await record(tx, actor.tenantId, 'vehicle', id, action, actor.userId);
    return updated;
  });
}

export function myVehicles(actor: Actor) {
  return inTenant(actor.tenantId, actor.userId, async (tx) => {
    const rows = await tx.autoVehicle.findMany({
      where: { seller: { user_id: actor.userId } }, orderBy: { created_at: 'desc' }, take: 200,
      include: { _count: { select: { inquiries: true, orders: true } } },
    });
    return rows.map((v) => ({ ...v, price: Number(v.price) }));
  });
}

// ── Admin moderation ───────────────────────────────────────────

export async function reviewSeller(actor: Actor, id: number, status: 'VERIFIED' | 'REJECTED' | 'REVOKED', note?: string) {
  const seller = await inTenant(actor.tenantId, actor.userId, async (tx) => {
    const row = await tx.autoSeller.findUnique({ where: { id } });
    if (!row) throw createError(404, 'SELLER_NOT_FOUND', 'Seller not found');
    if (row.user_id === actor.userId) throw createError(403, 'SELF_REVIEW', 'You cannot review your own seller profile');
    const updated = await tx.autoSeller.update({ where: { id }, data: { status, review_note: note ?? null, reviewed_by: actor.userId, reviewed_at: new Date() } });
    // A seller who loses verification loses their public listings too.
    if (status !== 'VERIFIED') {
      await tx.autoVehicle.updateMany({ where: { seller_id: id, status: { in: ['APPROVED', 'PENDING_REVIEW'] } }, data: { status: 'SUSPENDED', featured: false, review_note: 'Seller verification withdrawn' } });
    }
    await record(tx, actor.tenantId, 'seller', id, `seller_${status.toLowerCase()}`, actor.userId, { note });
    return updated;
  });
  await recordAdminAudit(actor.userId, `automotive_seller_${status.toLowerCase()}`, 'auto_seller', id, { note });
  await tell(seller.user_id, 'MARKETPLACE', `Seller verification: ${status.toLowerCase()}`, note ?? `Your automotive seller profile is now ${status.toLowerCase()}.`);
  return seller;
}

export async function moderateVehicle(actor: Actor, id: number, action: 'approve' | 'reject' | 'suspend' | 'feature' | 'unfeature', note?: string) {
  const vehicle = await inTenant(actor.tenantId, actor.userId, async (tx) => {
    await lockVehicle(tx, id);
    const v = await tx.autoVehicle.findUnique({ where: { id }, include: { seller: true } });
    if (!v) throw createError(404, 'VEHICLE_NOT_FOUND', 'Vehicle not found');
    if (v.seller.user_id === actor.userId) throw createError(403, 'SELF_REVIEW', 'You cannot moderate your own listing');
    let data: Prisma.AutoVehicleUncheckedUpdateInput;
    if (action === 'approve') {
      if (!['PENDING_REVIEW', 'SUSPENDED'].includes(v.status)) throw createError(409, 'INVALID_STATE', 'Only pending or suspended listings can be approved');
      if (v.seller.status !== 'VERIFIED') throw createError(409, 'SELLER_NOT_VERIFIED', 'Verify the seller first');
      const config = await configFor(tx, actor.tenantId);
      const fee = Number(config.listing_fee);
      if (fee > 0 && !v.listing_fee_paid && !v.is_demo) {
        const wallet = await tx.wallet.findUnique({ where: { user_id: v.seller.user_id } });
        if (!wallet) throw createError(409, 'LISTING_FEE_UNPAID', 'The seller has no wallet balance to cover the listing fee');
        await debitWalletInTx(tx, wallet.id, fee, `AUTO-FEE-${v.id}`, {
          category: 'PLATFORM_FEE', description: `Listing fee: ${v.title}`, relatedEntity: 'auto_vehicle', relatedEntityId: v.id,
          metadata: { contra: 'platform_service_revenue' },
        });
      }
      data = { status: 'APPROVED', listing_fee_paid: v.listing_fee_paid || fee > 0, published_at: v.published_at ?? new Date(), review_note: null };
    } else if (action === 'reject') {
      if (v.status !== 'PENDING_REVIEW') throw createError(409, 'INVALID_STATE', 'Only pending listings can be rejected');
      data = { status: 'REJECTED', review_note: note ?? 'Rejected by administrator' };
    } else if (action === 'suspend') {
      data = { status: 'SUSPENDED', featured: false, review_note: note ?? 'Suspended by administrator' };
    } else {
      if (action === 'feature' && v.status !== 'APPROVED') throw createError(409, 'INVALID_STATE', 'Only published listings can be featured');
      data = { featured: action === 'feature' };
    }
    const updated = await tx.autoVehicle.update({ where: { id }, data: { ...data, reviewed_by: actor.userId } });
    await record(tx, actor.tenantId, 'vehicle', id, `admin_${action}`, actor.userId, { note });
    return { ...updated, sellerUserId: v.seller.user_id };
  });
  await recordAdminAudit(actor.userId, `automotive_vehicle_${action}`, 'auto_vehicle', id, { note });
  if (action !== 'feature' && action !== 'unfeature') {
    await tell(vehicle.sellerUserId, 'MARKETPLACE', `Listing ${action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'suspended'}`, `${vehicle.title}${note ? ` — ${note}` : ''}`, { vehicleId: id });
  }
  return vehicle;
}

// ── Public catalogue ───────────────────────────────────────────

export function buildWhere(q: SearchInput): Prisma.AutoVehicleWhereInput {
  const where: Prisma.AutoVehicleWhereInput = {
    status: 'APPROVED',
    availability: q.availability ?? { in: ['AVAILABLE', 'RESERVED'] },
  };
  const eq = (v?: string) => (v ? { equals: v, mode: 'insensitive' as const } : undefined);
  if (q.make) where.make = eq(q.make);
  if (q.model) where.model = eq(q.model);
  if (q.condition) where.condition = q.condition;
  if (q.bodyType) where.body_type = { in: q.bodyType.split(',') };
  if (q.transmission) where.transmission = q.transmission;
  if (q.fuelType) where.fuel_type = { in: q.fuelType.split(',') };
  if (q.drivetrain) where.drivetrain = q.drivetrain;
  if (q.customsStatus) where.customs_status = q.customsStatus;
  if (q.registrationStatus) where.registration_status = q.registrationStatus;
  if (q.country) where.country = q.country;
  if (q.state) where.state = eq(q.state);
  if (q.city) where.city = eq(q.city);
  if (q.minYear || q.maxYear) where.year = { gte: q.minYear, lte: q.maxYear };
  if (q.minMileage != null || q.maxMileage != null) where.mileage_km = { gte: q.minMileage, lte: q.maxMileage };
  // Amounts in different currencies are not comparable: price filters and
  // price sorting are applied within one currency (NGN unless chosen).
  const priceAware = q.minPrice != null || q.maxPrice != null || q.sort === 'price_asc' || q.sort === 'price_desc';
  if (q.currency || priceAware) where.currency = q.currency ?? 'NGN';
  if (q.minPrice != null || q.maxPrice != null) where.price = { gte: q.minPrice, lte: q.maxPrice };
  if (q.sellerType || q.verifiedOnly || q.sellerId) {
    where.seller = { seller_type: q.sellerType, status: q.verifiedOnly ? 'VERIFIED' : undefined, id: q.sellerId };
  }
  if (q.featured) where.featured = true;
  if (q.q) {
    where.AND = q.q.split(/\s+/).filter(Boolean).slice(0, 6).map((term) => {
      const year = /^(19|20)\d\d$/.test(term) ? Number(term) : undefined;
      return { OR: [{ title: { contains: term, mode: 'insensitive' as const } }, { description: { contains: term, mode: 'insensitive' as const } }, ...(year ? [{ year }] : [])] };
    });
  }
  return where;
}

const ORDERINGS: Record<SearchInput['sort'], Prisma.AutoVehicleOrderByWithRelationInput[]> = {
  best: [{ featured: 'desc' }, { view_count: 'desc' }, { published_at: 'desc' }],
  featured: [{ featured: 'desc' }, { published_at: 'desc' }],
  newest: [{ published_at: 'desc' }],
  price_asc: [{ price: 'asc' }],
  price_desc: [{ price: 'desc' }],
  mileage: [{ mileage_km: 'asc' }],
};

export async function search(tenantId: number, q: SearchInput) {
  const categoryFilter = await openCategoryFilter(q.category);
  return inTenant(tenantId, null, async (tx) => {
    await assertMarketplaceOpen(tx, tenantId);
    const where: Prisma.AutoVehicleWhereInput = { AND: [buildWhere(q), categoryFilter] };
    if (q.ids) where.id = { in: q.ids };
    const [rows, total] = await Promise.all([
      tx.autoVehicle.findMany({ where, include: { seller: true }, orderBy: [...ORDERINGS[q.sort], { id: 'desc' }], skip: (q.page - 1) * q.limit, take: q.limit }),
      tx.autoVehicle.count({ where }),
    ]);
    return { items: rows.map(publicVehicle), total };
  });
}

export async function home(tenantId: number, country?: string) {
  const categoryFilter = await openCategoryFilter();
  return inTenant(tenantId, null, async (tx) => {
    const config = await assertMarketplaceOpen(tx, tenantId);
    const live: Prisma.AutoVehicleWhereInput = { status: 'APPROVED', availability: { in: ['AVAILABLE', 'RESERVED'] }, AND: [categoryFilter] };
    const list = async (extra: Prisma.AutoVehicleWhereInput, orderBy: Prisma.AutoVehicleOrderByWithRelationInput = { published_at: 'desc' }) =>
      (await tx.autoVehicle.findMany({ where: { ...live, ...extra }, include: { seller: true }, orderBy, take: 8 })).map(publicVehicle);
    const [featured, newest, affordable, luxury, electric, nearby, dealerships, makes] = await Promise.all([
      list({ featured: true }),
      list({}),
      list({ currency: 'NGN', price: { lte: 15_000_000 } }, { price: 'asc' }),
      list({ currency: 'NGN', price: { gte: 60_000_000 } }, { price: 'desc' }),
      list({ fuel_type: { in: ['ELECTRIC', 'HYBRID'] } }),
      country ? list({ country }) : Promise.resolve([]),
      tx.autoSeller.findMany({ where: { seller_type: 'DEALERSHIP', status: 'VERIFIED' }, take: 8, orderBy: { id: 'asc' }, include: { _count: { select: { vehicles: { where: live } } } } }),
      tx.autoVehicle.groupBy({ by: ['make'], where: live, _count: { _all: true }, orderBy: { make: 'asc' } }),
    ]);
    // Vehicle auctions run on the platform auction engine; this only surfaces them.
    const auctions = config.auctions_enabled ? await tx.auction.findMany({
      where: { status: { in: ['SCHEDULED', 'ACTIVE', 'ENDING'] }, product: { category: { slug: 'automotive-vehicles--vehicle-auctions' } } },
      include: { product: { select: { name: true, slug: true } } }, orderBy: { ends_at: 'asc' }, take: 8,
    }) : [];
    return {
      featured, newest, affordable, luxury, electric, nearby,
      auctions: auctions.map((a) => ({ id: a.id, title: a.product.name, productSlug: a.product.slug, status: a.status, price: Number(a.current_price ?? a.start_price), bids: a.bid_count, endsAt: a.ends_at })),
      dealerships: dealerships.map((d) => ({ ...sellerPublic(d), listings: d._count.vehicles })),
      makes: makes.map((m) => ({ make: m.make, count: m._count._all })),
      features: { inspections: config.inspections_enabled, financing: config.financing_enabled, auctions: config.auctions_enabled },
    };
  });
}

export function detail(tenantId: number, slug: string, viewer: Actor | null) {
  return inTenant(tenantId, viewer?.userId ?? null, async (tx) => {
    const config = await assertMarketplaceOpen(tx, tenantId);
    const v = await tx.autoVehicle.findUnique({ where: { slug }, include: { seller: true } });
    if (!v) throw createError(404, 'VEHICLE_NOT_FOUND', 'Vehicle not found');
    const isOwner = viewer?.userId === v.seller.user_id;
    const myOrder = viewer ? await tx.autoOrder.findFirst({ where: { vehicle_id: v.id, buyer_id: viewer.userId }, orderBy: { id: 'desc' } }) : null;
    const hasStake = !!myOrder && (LIVE_ORDER_STATUSES as readonly string[]).concat('COMPLETED').includes(myOrder.status);
    if (v.status !== 'APPROVED' && !isOwner && !viewer?.staff && !hasStake) throw createError(404, 'VEHICLE_NOT_FOUND', 'Vehicle not found');
    if (!isOwner && v.status === 'APPROVED') await tx.autoVehicle.update({ where: { id: v.id }, data: { view_count: { increment: 1 }, updated_at: v.updated_at } });

    const [questions, similar, reviews] = await Promise.all([
      tx.autoInquiry.findMany({ where: { vehicle_id: v.id, type: 'QUESTION', response: { not: null } }, orderBy: { id: 'desc' }, take: 20, select: { id: true, message: true, response: true, responded_at: true } }),
      tx.autoVehicle.findMany({ where: { id: { not: v.id }, status: 'APPROVED', availability: 'AVAILABLE', OR: [{ make: v.make }, { body_type: v.body_type }] }, include: { seller: true }, take: 4, orderBy: { published_at: 'desc' } }),
      tx.autoReview.findMany({ where: { seller_user_id: v.seller.user_id, hidden: false }, orderBy: { id: 'desc' }, take: 10, select: { id: true, rating: true, comment: true, created_at: true } }),
    ]);
    // Full VIN only for the owner, staff, or a buyer whose money is committed.
    const vin = isOwner || viewer?.staff || hasStake ? v.vin : null;
    return {
      ...publicVehicle(v),
      financing_info: config.financing_enabled ? v.financing_info : null,
      vin, isOwner, questions, reviews,
      similar: similar.map(publicVehicle),
      myOrder: myOrder ? { id: myOrder.id, status: myOrder.status } : null,
      features: { inspections: config.inspections_enabled, financing: config.financing_enabled },
      terms: { depositBps: config.deposit_bps, reservationHours: config.reservation_hours },
    };
  });
}

// ── Private documents ──────────────────────────────────────────

const DOC_MIME: Record<string, (b: Buffer) => boolean> = {
  'application/pdf': (b) => b.subarray(0, 5).toString() === '%PDF-',
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/png': (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
};

export async function uploadDocument(actor: Actor, input: { docType: string; fileName: string; mime: string; bytes: Buffer; vehicleId?: number }) {
  if (!DOC_MIME[input.mime]?.(input.bytes)) throw createError(422, 'INVALID_DOCUMENT', 'Upload a PDF, JPEG or PNG whose content matches its type');
  if (input.bytes.length > 8 * 1024 * 1024) throw createError(413, 'UPLOAD_TOO_LARGE', 'Documents are limited to 8 MB');
  const sellerId = await inTenant(actor.tenantId, actor.userId, async (tx) => {
    const seller = await tx.autoSeller.findUnique({ where: { user_id: actor.userId } });
    if (!seller) throw createError(403, 'SELLER_REQUIRED', 'Create your automotive seller profile first');
    if (input.vehicleId) await ownVehicle(tx, actor, input.vehicleId);
    if (await tx.autoDocument.count({ where: { seller_id: seller.id } }) >= 100) throw createError(429, 'DOCUMENT_LIMIT', 'Document limit reached');
    return seller.id;
  });
  const id = crypto.randomUUID();
  const sha256 = crypto.createHash('sha256').update(input.bytes).digest('hex');
  await storePrivateFile(input.bytes, actor.tenantId, id, sha256, 'automotive');
  return inTenant(actor.tenantId, actor.userId, async (tx) => {
    const doc = await tx.autoDocument.create({
      data: { id, tenant_id: actor.tenantId, seller_id: sellerId, vehicle_id: input.vehicleId ?? null, doc_type: input.docType,
        file_name: input.fileName.replace(/[^\w.\- ]/g, '_').slice(0, 120), mime_type: input.mime, size: input.bytes.length, sha256 },
    });
    await record(tx, actor.tenantId, 'seller', sellerId, 'document_uploaded', actor.userId, { documentId: id, docType: input.docType });
    return { id: doc.id, doc_type: doc.doc_type, file_name: doc.file_name, status: doc.status, vehicle_id: doc.vehicle_id };
  });
}

export function listDocuments(actor: Actor, sellerId?: number) {
  return inTenant(actor.tenantId, actor.userId, async (tx) => {
    const mine = await tx.autoSeller.findUnique({ where: { user_id: actor.userId } });
    const target = actor.staff && sellerId ? sellerId : mine?.id;
    if (!target) return [];
    return tx.autoDocument.findMany({ where: { seller_id: target }, orderBy: { created_at: 'desc' },
      select: { id: true, doc_type: true, file_name: true, mime_type: true, size: true, status: true, vehicle_id: true, created_at: true } });
  });
}

export async function downloadDocument(actor: Actor, id: string) {
  const doc = await inTenant(actor.tenantId, actor.userId, async (tx) => {
    const row = await tx.autoDocument.findUnique({ where: { id } });
    const seller = row && await tx.autoSeller.findUnique({ where: { id: row.seller_id } });
    if (!row || (!actor.staff && seller?.user_id !== actor.userId)) throw createError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
    await record(tx, actor.tenantId, 'seller', row.seller_id, 'document_accessed', actor.userId, { documentId: id });
    return row;
  });
  return { doc, bytes: await readPrivateFile(actor.tenantId, doc.id, doc.sha256, doc.size, 'automotive') };
}

export async function reviewDocument(actor: Actor, id: string, status: 'APPROVED' | 'REJECTED') {
  const doc = await inTenant(actor.tenantId, actor.userId, async (tx) => {
    const row = await tx.autoDocument.findUnique({ where: { id } });
    if (!row) throw createError(404, 'DOCUMENT_NOT_FOUND', 'Document not found');
    await record(tx, actor.tenantId, 'seller', row.seller_id, `document_${status.toLowerCase()}`, actor.userId, { documentId: id });
    return tx.autoDocument.update({ where: { id }, data: { status, reviewed_by: actor.userId }, select: { id: true, status: true } });
  });
  await recordAdminAudit(actor.userId, `automotive_document_${status.toLowerCase()}`, 'auto_document', null, { documentId: id });
  return doc;
}
