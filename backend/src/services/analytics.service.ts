import { Prisma, PrismaClient, AnalyticsEventType } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, withFreshTenantContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { authIdentityContext } from './auth.service.js';
import { catalogPlatformContext } from './storefront.service.js';
import { createError } from '../middleware/errorHandler.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 17 (2026-08-12) — Analytics read posture.
// Vendor dashboards/performance are the VENDOR's OWN data: they run
// under the vendor's OWN tenant (record-derived from the user/product
// row — module 12 doctrine), so a header-less API client resolves its
// data correctly post-FORCE (a NULL GUC returns zero rows). Admin
// platform stats / event listing are PLATFORM-wide and run under an
// explicit SUPER_ADMIN context (constructed directly — the ambient
// request context always wins inside getServiceContext). Server-side
// attribution (resolveVendorForEntity) resolves a product/event across
// tenants (public track endpoint may reference any tenant's entity).
// ------------------------------------------------------------------
export function analyticsPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'analytics.admin',
    requestId: undefined,
  };
}

export function vendorAnalyticsContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'analytics.vendor',
    requestId: undefined,
  };
}

// ---- Step 16 — Vendor analytics ----
// Event tracking (views/clicks/add-to-cart/purchases) + aggregation endpoints:
// revenue, order counts, top products, traffic, and conversion funnel.

// ---- Event tracking (client + server) ----

export async function trackEvent(input: {
  userId?: number | null;
  vendorId?: number | null;
  eventType: AnalyticsEventType;
  entityType?: string;
  entityId?: number;
  sessionId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}) {
  // Attribution is derived from server records, never an arbitrary tenant
  // header or JSON metadata. Public entity views belong to the entity owner;
  // account events belong to that account; entity-less guest events are
  // platform telemetry. The elevated scope below performs this ONE INSERT,
  // not a client-directed query. Existing tenant RLS policies stay unchanged.
  const attribution = await withFreshTenantContext(analyticsPlatformContext(), async db => {
    if (input.entityType === 'product' && input.entityId) {
      const entity = await db.product.findFirst({ where: { id: input.entityId, status: 'ACTIVE' }, select: { tenant_id: true, vendor_id: true } });
      if (!entity) throw createError(404, 'NOT_FOUND', 'Public analytics entity not found');
      return { tenantId: entity.tenant_id, vendorId: entity.vendor_id };
    }
    if (input.entityType === 'event' && input.entityId) {
      const entity = await db.event.findFirst({ where: { id: input.entityId, status: { in: ['PUBLISHED', 'LIVE', 'COMPLETED'] } }, select: { tenant_id: true, vendor_id: true } });
      if (!entity) throw createError(404, 'NOT_FOUND', 'Public analytics entity not found');
      return { tenantId: entity.tenant_id, vendorId: entity.vendor_id };
    }
    const ownerId = input.vendorId ?? input.userId;
    const owner = ownerId ? await db.user.findUnique({ where: { id: ownerId }, select: { tenant_id: true } }) : null;
    if (ownerId && !owner) throw createError(404, 'NOT_FOUND', 'Analytics account not found');
    return { tenantId: owner?.tenant_id ?? null, vendorId: input.vendorId ?? null };
  });
  const context: RequestContext = {
    tenantId: attribution.tenantId, userId: input.userId ?? null,
    platformRole: attribution.tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null, serviceIdentity: 'analytics.track.insert', requestId: undefined,
  };
  return withFreshTenantContext(context, db => db.analyticsEvent.create({
    data: withTenantId({
      tenant_id: attribution.tenantId,
      user_id: input.userId ?? undefined,
      vendor_id: attribution.vendorId ?? undefined,
      event_type: input.eventType,
      entity_type: input.entityType,
      entity_id: input.entityId,
      session_id: input.sessionId,
      metadata: input.metadata ? JSON.parse(JSON.stringify(input.metadata)) : undefined,
      ip_address: input.ipAddress,
    }),
  }));
}

// Resolve the vendor owning a product/event for server-side attribution
export async function resolveVendorForEntity(entityType: string, entityId: number): Promise<number | null> {
  // Module 17 — cross-tenant attribution (public track endpoint may
  // reference any tenant's entity).
  return withTenantContext(analyticsPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    if (entityType === 'product') {
      const product = await prisma.product.findUnique({ where: { id: entityId }, select: { vendor_id: true } });
      return product?.vendor_id ?? null;
    }
    if (entityType === 'event') {
      const event = await prisma.event.findUnique({ where: { id: entityId }, select: { vendor_id: true } });
      return event?.vendor_id ?? null;
    }
    return null;
  });
}

// ---- Aggregations ----

function rangeFilter(days: number) {
  const since = new Date();
  since.setDate(since.getDate() - days);
  return { gte: since };
}

export async function vendorDashboard(vendorId: number, opts: { days?: number } = {}) {
  const days = opts.days ?? 30;
  const since = rangeFilter(days);
  // Raw SQL needs the value, not the Prisma `{ gte }` filter wrapper.
  const sinceAt = since.gte;

  // Module 17 — identity read (module 12 doctrine): resolve the vendor's
  // user row regardless of any tenant header. Only the tenant id and the
  // role check are needed here; the full profile join was dead weight on
  // every dashboard load (one extra relation read, payload discarded).
  const vendor = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findFirst({
      where: { id: vendorId, role: { name: 'VENDOR' } },
      select: { tenant_id: true },
    }),
  );
  if (!vendor) throw createError(403, 'NOT_VENDOR', 'Only vendors can access vendor analytics');

  // Module 17 — the dashboard is the VENDOR's OWN data: run under the
  // vendor's OWN tenant (record-derived) so header-less clients resolve
  // it correctly post-FORCE.
  return withTenantContext(vendorAnalyticsContext(vendor.tenant_id ?? null), async (dbtx) => {
  const prisma = dbtx;

  const paidStatuses = ['PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED'];

  // Before: one full order list (every paid order in range, all columns),
  // a second full scan for the aggregate, four separate analyticsEvent
  // counts and a fifth analytics groupBy — eight scans whose results overlap.
  // Now: one SQL daily aggregate returns revenue + order count + the exact
  // per-day series, and one analytics groupBy produces every traffic number.
  // Same response contract, a fraction of the rows scanned/transferred.
  const [dailyRevenue, analyticsByType, products] = await Promise.all([
    prisma.$queryRaw<Array<{ day: Date; revenue: unknown; orders: bigint }>>`
      SELECT date_trunc('day', created_at) AS day,
             SUM(total_amount) AS revenue,
             COUNT(*)::bigint AS orders
        FROM orders
       WHERE vendor_id = ${vendorId}
         AND created_at >= ${sinceAt}
         AND status::text IN (${Prisma.join(paidStatuses)})
       GROUP BY 1
       ORDER BY 1 ASC
    `,
    prisma.analyticsEvent.groupBy({
      by: ['event_type'],
      where: { vendor_id: vendorId, created_at: since },
      _count: true,
      orderBy: { event_type: 'asc' },
    }),
    prisma.product.findMany({
      where: { vendor_id: vendorId },
      orderBy: { sales_count: 'desc' },
      take: 10,
      select: { id: true, name: true, price: true, sales_count: true, average_rating: true, rating_count: true, status: true, images: true },
    }),
  ]);

  const revenueByDay: Record<string, number> = {};
  let revenueTotal = 0;
  let orderCount = 0;
  for (const row of dailyRevenue) {
    const day = new Date(row.day).toISOString().slice(0, 10);
    const amount = Number(row.revenue);
    revenueByDay[day] = (revenueByDay[day] ?? 0) + amount;
    revenueTotal += amount;
    orderCount += Number(row.orders);
  }

  const countFor = (type: string) =>
    analyticsByType.find((row) => row.event_type === type)?._count ?? 0;
  const views = countFor('VIEW');
  const clicks = countFor('CLICK');
  const addToCarts = countFor('ADD_TO_CART');
  const sales = countFor('PURCHASE');

  const conversionRate = views > 0 ? Math.round((sales / views) * 10000) / 100 : 0;

  return {
    rangeDays: days,
    revenue: revenueTotal,
    orderCount,
    revenueByDay,
    products,
    traffic: { views, clicks, addToCarts, sales, conversionRate },
    events: analyticsByType,
    topProducts: products.slice(0, 5),
  };
  });
}

export async function vendorProductPerformance(vendorId: number, productId: number, opts: { days?: number } = {}) {
  const days = opts.days ?? 30;
  const since = rangeFilter(days);

  // Module 17 — resolve the product + its tenant under the catalog
  // context (the vendor_id filter enforces ownership; cross-tenant
  // products resolve regardless of header).
  const product = await withTenantContext(catalogPlatformContext(), async (dbtx) =>
    dbtx.product.findFirst({
      where: { id: productId, vendor_id: vendorId },
      select: { id: true, name: true, price: true, stock: true, tenant_id: true },
    }),
  );
  if (!product) throw createError(404, 'NOT_FOUND', 'Product not found');

  // Module 17 — performance reads run under the PRODUCT's own tenant
  // (record-derived) so header-less clients resolve them post-FORCE.
  return withTenantContext(vendorAnalyticsContext(product.tenant_id ?? null), async (dbtx) => {
  const prisma = dbtx;

  const [views, addToCarts, purchases, ordersAgg] = await Promise.all([
    prisma.analyticsEvent.count({ where: { vendor_id: vendorId, entity_type: 'product', entity_id: productId, event_type: 'VIEW', created_at: since } }),
    prisma.analyticsEvent.count({ where: { vendor_id: vendorId, entity_type: 'product', entity_id: productId, event_type: 'ADD_TO_CART', created_at: since } }),
    prisma.analyticsEvent.count({ where: { vendor_id: vendorId, entity_type: 'product', entity_id: productId, event_type: 'PURCHASE', created_at: since } }),
    prisma.orderItem.aggregate({
      where: { product_id: productId, order: { vendor_id: vendorId, created_at: since } },
      _sum: { total_price: true, quantity: true },
      _count: true,
    }),
  ]);

  return {
    product: { id: product.id, name: product.name, price: product.price, stock: product.stock },
    traffic: { views, addToCarts, purchases },
    conversionRate: views > 0 ? Math.round((purchases / views) * 10000) / 100 : 0,
    sales: {
      revenue: ordersAgg._sum.total_price ?? 0,
      units: ordersAgg._sum.quantity ?? 0,
      orderCount: ordersAgg._count,
    },
  };
  });
}

export async function adminPlatformStats(opts: { days?: number } = {}) {
  // Module 17 — platform-wide admin stats under the explicit admin context.
  return withTenantContext(analyticsPlatformContext(), async (dbtx) => {
  const prisma = dbtx;

  const days = opts.days ?? 30;
  const since = rangeFilter(days);

  const [revenue, orderCount, vendorCount, productCount, events, topVendors] = await Promise.all([
    prisma.order.aggregate({
      where: { created_at: since, status: { in: ['PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED'] } },
      _sum: { total_amount: true },
    }),
    prisma.order.count({ where: { created_at: since } }),
    prisma.user.count({ where: { role: { name: 'VENDOR' }, created_at: since } }),
    prisma.product.count({ where: { created_at: since } }),
    prisma.analyticsEvent.count({ where: { created_at: since } }),
    prisma.order.groupBy({
      by: ['vendor_id'],
      where: { created_at: since, status: { in: ['PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED'] } },
      _sum: { total_amount: true },
      _count: true,
      orderBy: { vendor_id: 'desc' },
      take: 10,
    }),
  ]);

  // One batched read instead of one findUnique per top vendor (N+1): the
  // previous loop issued up to 10 sequential round trips after the parallel
  // batch had already finished, dominating this endpoint's latency.
  const vendorUsers = topVendors.length
    ? await prisma.user.findMany({
        where: { id: { in: topVendors.map((tv) => tv.vendor_id) } },
        select: { id: true, email: true, vendor_profile: { select: { business_name: true } } },
      })
    : [];
  const vendorUserById = new Map(vendorUsers.map((user) => [user.id, user]));
  const topVendorsDetailed = topVendors.map((tv) => ({ ...tv, user: vendorUserById.get(tv.vendor_id) ?? null }));

  return {
    rangeDays: days,
    platformRevenue: revenue._sum.total_amount ?? 0,
    orderCount,
    newVendors: vendorCount,
    newProducts: productCount,
    analyticsEvents: events,
    topVendors: topVendorsDetailed,
  };
  });
}

export async function listAnalyticsEvents(query: { page?: number; limit?: number; vendorId?: number; eventType?: AnalyticsEventType }) {
  // Module 17 — admin event listing is platform-wide (optional vendorId
  // filter still applies under the SUPER_ADMIN GUC).
  return withTenantContext(analyticsPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const { page, limit, skip } = getPagination(query);
    const where: Record<string, unknown> = {};
    if (query.vendorId) where.vendor_id = query.vendorId;
    if (query.eventType) where.event_type = query.eventType;

    const [items, total] = await Promise.all([
      prisma.analyticsEvent.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
      }),
      prisma.analyticsEvent.count({ where }),
    ]);
    return { items, meta: paginationMeta(page, limit, total) };
  });
}
