/**
 * Live data for custom Homepage Builder sections. Everything comes from real
 * marketplace records; demo rows are excluded and a section with nothing to
 * show stays empty rather than being padded.
 */
import type { Prisma } from '@prisma/client';
import { withTenantContext } from '../config/database.js';
import { catalogPlatformContext } from './storefront.service.js';
import type { HomepageLayout, HomepageSection } from './homepageLayout.schema.js';

type Tx = Prisma.TransactionClient;
const PAID = ['PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED'] as const;
const WEEK = 7 * 24 * 60 * 60 * 1000;
const live: Prisma.ProductWhereInput = { status: 'ACTIVE', is_demo: false };

const productSelect = {
  id: true, name: true, slug: true, price: true, sale_price: true, currency: true, images: true, stock: true,
  product_type: true, average_rating: true, rating_count: true, promotion_starts_at: true, promotion_ends_at: true,
  vendor: { select: { vendor_profile: { select: { business_name: true } } } },
} satisfies Prisma.ProductSelect;
type ProductRow = Prisma.ProductGetPayload<{ select: typeof productSelect }>;

export interface ProductCard {
  id: number; name: string; url: string; images: string[]; currency: string; price: number; wasPrice: number | null;
  rating: number | null; ratingCount: number; vendor: string | null; inStock: boolean; endsAt: string | null;
}

export function productImages(images: unknown): string[] {
  const list = Array.isArray(images) ? images : (images as { images?: unknown } | null)?.images;
  return Array.isArray(list) ? list.filter((v): v is string => typeof v === 'string').slice(0, 4) : [];
}

export function productCard(row: ProductRow, flash?: { sale_price: unknown; ends_at: Date }, now = new Date()): ProductCard {
  const list = Number(row.price);
  const promoActive = row.sale_price != null
    && (!row.promotion_starts_at || row.promotion_starts_at <= now)
    && (!row.promotion_ends_at || row.promotion_ends_at > now);
  const price = flash ? Number(flash.sale_price) : promoActive ? Number(row.sale_price) : list;
  return {
    id: row.id, name: row.name, url: `/products/${row.id}`, images: productImages(row.images), currency: row.currency,
    price, wasPrice: price < list ? list : null,
    rating: row.rating_count > 0 ? Number(row.average_rating) : null, ratingCount: row.rating_count,
    vendor: row.vendor.vendor_profile?.business_name ?? null,
    inStock: row.product_type !== 'PHYSICAL' || row.stock > 0,
    endsAt: flash ? flash.ends_at.toISOString() : null,
  };
}

async function byIds(tx: Tx, ids: number[], extra: Prisma.ProductWhereInput = {}) {
  const rows = await tx.product.findMany({ where: { AND: [live, extra, { id: { in: ids } }] }, select: productSelect });
  const found = new Map(rows.map((row) => [row.id, row]));
  return ids.map((id) => found.get(id)).filter((row): row is ProductRow => !!row);
}

/** Views and paid units over the last seven days; a sale counts five views. */
async function trendingIds(tx: Tx, now: Date) {
  const since = new Date(now.getTime() - WEEK);
  const [views, sales] = await Promise.all([
    tx.productView.groupBy({ by: ['product_id'], where: { created_at: { gte: since } }, _count: { product_id: true }, orderBy: { _count: { product_id: 'desc' } }, take: 100 }),
    tx.orderItem.groupBy({ by: ['product_id'], where: { order: { status: { in: [...PAID] }, created_at: { gte: since } } }, _sum: { quantity: true }, orderBy: { _sum: { quantity: 'desc' } }, take: 100 }),
  ]);
  const score = new Map<number, number>();
  for (const v of views) score.set(v.product_id, v._count.product_id);
  for (const s of sales) score.set(s.product_id, (score.get(s.product_id) ?? 0) + 5 * (s._sum.quantity ?? 0));
  return [...score].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([id]) => id);
}

async function productList(tx: Tx, section: HomepageSection, now: Date): Promise<ProductCard[]> {
  const { source = 'newest', ids = [], limit = 8 } = section.settings;
  const flashRows = await tx.flashSale.findMany({ where: { is_active: true, starts_at: { lte: now }, ends_at: { gt: now } }, select: { product_id: true, sale_price: true, ends_at: true }, orderBy: { ends_at: 'asc' }, take: 200 });
  const flash = new Map(flashRows.map((row) => [row.product_id, row]));
  const find = (where: Prisma.ProductWhereInput, orderBy: Prisma.ProductOrderByWithRelationInput[] = [{ created_at: 'desc' }]) =>
    tx.product.findMany({ where: { AND: [live, where] }, orderBy, take: limit, select: productSelect });

  let rows: ProductRow[];
  switch (source) {
    case 'manual': rows = (await byIds(tx, ids)).slice(0, limit); break;
    case 'featured': rows = await find({ is_featured: true }); break;
    case 'newest': rows = await find({}, [{ published_at: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }]); break;
    case 'trending': rows = (await byIds(tx, await trendingIds(tx, now))).slice(0, limit); break;
    case 'bestSelling': {
      const sold = await tx.orderItem.groupBy({ by: ['product_id'], where: { order: { status: { in: [...PAID] } } }, _sum: { quantity: true }, orderBy: { _sum: { quantity: 'desc' } }, take: 100 });
      rows = (await byIds(tx, sold.map((s) => s.product_id))).slice(0, limit); break;
    }
    case 'flash': rows = (await byIds(tx, [...flash.keys()])).slice(0, limit); break;
    case 'deals': rows = await find({ sale_price: { not: null }, AND: [
      { OR: [{ promotion_starts_at: null }, { promotion_starts_at: { lte: now } }] },
      { OR: [{ promotion_ends_at: null }, { promotion_ends_at: { gt: now } }] },
    ] }); break;
    case 'digital': rows = await find({ product_type: 'DIGITAL' }); break;
    case 'services': rows = await find({ product_type: { in: ['SERVICE', 'BOOKING'] } }); break;
    case 'courses': rows = await find({ product_type: 'COURSE' }); break;
    case 'communities': rows = await find({ product_type: { in: ['COMMUNITY', 'MEMBERSHIP'] } }); break;
    case 'automotive': {
      const listed = await tx.mobilityListing.findMany({ select: { product_id: true }, orderBy: { created_at: 'desc' }, take: 200 });
      rows = (await byIds(tx, listed.map((l) => l.product_id))).slice(0, limit); break;
    }
  }
  return rows.map((row) => productCard(row, flash.get(row.id), now));
}

async function vendorList(tx: Tx, section: HomepageSection) {
  const { ids = [], limit = 8, source } = section.settings;
  const manual = source === 'manual';
  const rows = await tx.vendorProfile.findMany({
    where: { is_verified: true, is_demo: false, user: { products: { some: live } }, ...(manual ? { id: { in: ids } } : {}) },
    select: { id: true, user_id: true, business_name: true, logo_url: true, user: { select: { _count: { select: { products: { where: live } } } } } },
    orderBy: { id: 'asc' },
    take: manual ? 24 : 200,
  });
  const ordered = manual
    ? ids.map((id) => rows.find((r) => r.id === id)).filter((r): r is (typeof rows)[number] => !!r)
    : [...rows].sort((a, b) => b.user._count.products - a.user._count.products);
  return ordered.slice(0, limit).map((r) => ({ id: r.id, name: r.business_name, logoUrl: r.logo_url, url: `/stores/${r.user_id}`, productCount: r.user._count.products }));
}

async function categoryList(tx: Tx, section: HomepageSection) {
  const { ids = [], limit = 12, source } = section.settings;
  const manual = source === 'manual';
  const rows = await tx.productCategory.findMany({
    where: manual ? { id: { in: ids } } : { parent_id: null },
    select: { id: true, name: true, icon: true },
    orderBy: { name: 'asc' },
    take: manual ? 24 : limit,
  });
  const ordered = manual ? ids.map((id) => rows.find((r) => r.id === id)).filter((r): r is (typeof rows)[number] => !!r) : rows;
  return ordered.map((r) => ({ id: r.id, name: r.name, icon: r.icon, url: `/products?categoryId=${r.id}` }));
}

async function liveStreams(tx: Tx, section: HomepageSection, now: Date) {
  const rows = await tx.liveStream.findMany({
    where: { OR: [{ status: 'LIVE' }, { status: 'SCHEDULED', scheduled_at: { gt: now } }] },
    select: { id: true, title: true, status: true, scheduled_at: true, vendor: { select: { vendor_profile: { select: { business_name: true, logo_url: true } } } } },
    orderBy: [{ status: 'asc' }, { scheduled_at: 'asc' }],
    take: section.settings.limit ?? 8,
  });
  return rows.map((r) => ({ id: r.id, title: r.title, status: r.status, scheduledAt: r.scheduled_at?.toISOString() ?? null, imageUrl: r.vendor.vendor_profile?.logo_url ?? null, vendor: r.vendor.vendor_profile?.business_name ?? null, url: `/stream/${r.id}` }));
}

async function eventList(tx: Tx, section: HomepageSection, now: Date) {
  const rows = await tx.event.findMany({
    where: { status: 'PUBLISHED', cancelled_at: null, start_time: { gt: now } },
    select: { id: true, title: true, start_time: true, location_name: true, is_virtual: true },
    orderBy: { start_time: 'asc' },
    take: section.settings.limit ?? 6,
  });
  return rows.map((r) => ({ id: r.id, title: r.title, startsAt: r.start_time.toISOString(), place: r.is_virtual ? 'Online' : r.location_name, url: `/events/${r.id}` }));
}

const LOADERS: Partial<Record<HomepageSection['type'], (tx: Tx, section: HomepageSection, now: Date) => Promise<unknown[]>>> = {
  productList, vendorList, categoryList, liveStreams, eventList,
};

/** Rows keyed by section id. */
export async function resolveSectionData(layout: HomepageLayout, now = new Date()): Promise<Record<string, unknown[]>> {
  const dynamic = layout.sections.filter((s) => LOADERS[s.type]);
  if (!dynamic.length) return {};
  return withTenantContext(catalogPlatformContext(), async (tx) => {
    const data: Record<string, unknown[]> = {};
    for (const section of dynamic) data[section.id] = await LOADERS[section.type]!(tx, section, now);
    return data;
  });
}

/** Search used by the editor's manual-selection pickers. */
export async function searchOptions(kind: 'products' | 'vendors' | 'categories', q: string, ids: number[]) {
  return withTenantContext(catalogPlatformContext(), async (tx) => {
    const contains = { contains: q, mode: 'insensitive' as const };
    const match = ids.length ? { id: { in: ids } } : null;
    if (kind === 'products') {
      const rows = await tx.product.findMany({ where: { AND: [live, match ?? { name: contains }] }, select: { id: true, name: true }, orderBy: { created_at: 'desc' }, take: 24 });
      return rows.map((r) => ({ id: r.id, label: r.name }));
    }
    if (kind === 'vendors') {
      const rows = await tx.vendorProfile.findMany({ where: { is_verified: true, is_demo: false, ...(match ?? { business_name: contains }) }, select: { id: true, business_name: true }, orderBy: { business_name: 'asc' }, take: 24 });
      return rows.map((r) => ({ id: r.id, label: r.business_name }));
    }
    const rows = await tx.productCategory.findMany({ where: match ?? { name: contains }, select: { id: true, name: true }, orderBy: { name: 'asc' }, take: 24 });
    return rows.map((r) => ({ id: r.id, label: r.name }));
  });
}
