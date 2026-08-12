import { PrismaClient, AnalyticsEventType } from '@prisma/client';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';

const prisma = new PrismaClient();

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
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('analytics.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.analyticsEvent.create({
    data: withTenantId({
      user_id: input.userId ?? undefined,
      vendor_id: input.vendorId ?? undefined,
      event_type: input.eventType,
      entity_type: input.entityType,
      entity_id: input.entityId,
      session_id: input.sessionId,
      metadata: input.metadata ? JSON.parse(JSON.stringify(input.metadata)) : undefined,
      ip_address: input.ipAddress,
    }),
  });
  });}

// Resolve the vendor owning a product/event for server-side attribution
export async function resolveVendorForEntity(entityType: string, entityId: number): Promise<number | null> {
  if (entityType === 'product') {
    const product = await prisma.product.findUnique({ where: { id: entityId }, select: { vendor_id: true } });
    return product?.vendor_id ?? null;
  }
  if (entityType === 'event') {
    const event = await prisma.event.findUnique({ where: { id: entityId }, select: { vendor_id: true } });
    return event?.vendor_id ?? null;
  }
  return null;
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

  const vendor = await prisma.user.findFirst({
    where: { id: vendorId, role: { name: 'VENDOR' } },
    include: { vendor_profile: true },
  });
  if (!vendor) throw createError(403, 'NOT_VENDOR', 'Only vendors can access vendor analytics');

  const [orders, revenueAgg, products, views, clicks, addToCarts, sales, ordersByDay] = await Promise.all([
    prisma.order.findMany({
      where: { vendor_id: vendorId, created_at: since, status: { in: ['PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED'] } },
      select: { id: true, total_amount: true, created_at: true, status: true },
    }),
    prisma.order.aggregate({
      where: { vendor_id: vendorId, created_at: since, status: { in: ['PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED'] } },
      _sum: { total_amount: true },
      _count: true,
    }),
    prisma.product.findMany({
      where: { vendor_id: vendorId },
      orderBy: { sales_count: 'desc' },
      take: 10,
      select: { id: true, name: true, price: true, sales_count: true, average_rating: true, rating_count: true, status: true, images: true },
    }),
    prisma.analyticsEvent.count({ where: { vendor_id: vendorId, event_type: 'VIEW', created_at: since } }),
    prisma.analyticsEvent.count({ where: { vendor_id: vendorId, event_type: 'CLICK', created_at: since } }),
    prisma.analyticsEvent.count({ where: { vendor_id: vendorId, event_type: 'ADD_TO_CART', created_at: since } }),
    prisma.analyticsEvent.count({ where: { vendor_id: vendorId, event_type: 'PURCHASE', created_at: since } }),
    prisma.analyticsEvent.groupBy({
      by: ['event_type'],
      where: { vendor_id: vendorId, created_at: since },
      _count: true,
      orderBy: { event_type: 'asc' },
    }),
  ]);

  const revenueByDay: Record<string, number> = {};
  for (const order of orders) {
    const day = order.created_at.toISOString().slice(0, 10);
    revenueByDay[day] = (revenueByDay[day] ?? 0) + Number(order.total_amount);
  }

  const conversionRate = views > 0 ? Math.round((sales / views) * 10000) / 100 : 0;

  return {
    rangeDays: days,
    revenue: revenueAgg._sum.total_amount ?? 0,
    orderCount: revenueAgg._count,
    revenueByDay,
    products,
    traffic: { views, clicks, addToCarts, sales, conversionRate },
    events: ordersByDay,
    topProducts: products.slice(0, 5),
  };
}

export async function vendorProductPerformance(vendorId: number, productId: number, opts: { days?: number } = {}) {
  const days = opts.days ?? 30;
  const since = rangeFilter(days);

  const product = await prisma.product.findFirst({ where: { id: productId, vendor_id: vendorId } });
  if (!product) throw createError(404, 'NOT_FOUND', 'Product not found');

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
}

export async function adminPlatformStats(opts: { days?: number } = {}) {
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

  const topVendorsDetailed = [];
  for (const tv of topVendors) {
    const u = await prisma.user.findUnique({
      where: { id: tv.vendor_id },
      select: { id: true, email: true, vendor_profile: { select: { business_name: true } } },
    });
    topVendorsDetailed.push({ ...tv, user: u });
  }

  return {
    rangeDays: days,
    platformRevenue: revenue._sum.total_amount ?? 0,
    orderCount,
    newVendors: vendorCount,
    newProducts: productCount,
    analyticsEvents: events,
    topVendors: topVendorsDetailed,
  };
}

export async function listAnalyticsEvents(query: { page?: number; limit?: number; vendorId?: number; eventType?: AnalyticsEventType }) {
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
}
