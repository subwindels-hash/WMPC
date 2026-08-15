import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { authIdentityContext } from './auth.service.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Step 196 — Vendor Growth & Intelligence (Part XVI)
// Advanced vendor analytics + AI-powered recommendations.
// Extends the existing analytics.service vendorDashboard with:
//  - Customer behavior insights (repeat, retention, LTV)
//  - Inventory trends + risk detection
//  - Promotion performance
//  - Refunds & reviews analytics
//  - AI recommendations (promote, price, bundle, stock, retain)
// Strict vendor data isolation.
// ============================================================

export function vendorIntelligenceContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'vendorIntelligence.service',
    requestId: undefined,
  };
}

export async function resolveVendorTenant(vendorId: number): Promise<number | null> {
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: vendorId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

// ---- Customer behavior insights ----

export async function customerInsights(vendorId: number, opts: { days?: number } = {}) {
  const days = opts.days ?? 90;
  const since = new Date(Date.now() - days * 86400000);

  return withTenantContext(vendorIntelligenceContext(await resolveVendorTenant(vendorId)), async (dbtx) => {
    const orders = await dbtx.order.findMany({
      where: {
        vendor_id: vendorId,
        created_at: { gte: since },
        status: { in: ['PAID', 'PROCESSING', 'SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED'] },
      },
      select: { id: true, customer_id: true, total_amount: true, created_at: true },
    });

    const customerTotals = new Map<number, { orders: number; spend: number; firstSeen: Date; lastSeen: Date }>();
    for (const order of orders) {
      const existing = customerTotals.get(order.customer_id);
      if (existing) {
        existing.orders += 1;
        existing.spend += Number(order.total_amount);
        if (order.created_at < existing.firstSeen) existing.firstSeen = order.created_at;
        if (order.created_at > existing.lastSeen) existing.lastSeen = order.created_at;
      } else {
        customerTotals.set(order.customer_id, {
          orders: 1,
          spend: Number(order.total_amount),
          firstSeen: order.created_at,
          lastSeen: order.created_at,
        });
      }
    }

    const customers = [...customerTotals.entries()];
    const totalCustomers = customers.length;
    const repeatCustomers = customers.filter(([, c]) => c.orders > 1).length;
    const totalSpend = orders.reduce((s, o) => s + Number(o.total_amount), 0);

    // New vs returning (returning = had order before the window)
    const priorOrders = await dbtx.order.count({
      where: { vendor_id: vendorId, customer_id: { in: customers.map(([id]) => id) }, created_at: { lt: since } },
    });
    const returningCustomers = priorOrders > 0 ? Math.min(priorOrders, totalCustomers) : 0;

    return {
      periodDays: days,
      totalCustomers,
      repeatCustomers,
      repeatRate: totalCustomers ? Math.round((repeatCustomers / totalCustomers) * 10000) / 100 : 0,
      newCustomers: Math.max(0, totalCustomers - returningCustomers),
      returningCustomers,
      totalSpend,
      averageOrderValue: orders.length ? Math.round((totalSpend / orders.length) * 100) / 100 : 0,
      customerLifetimeValue: totalCustomers ? Math.round((totalSpend / totalCustomers) * 100) / 100 : 0,
      topCustomers: customers
        .sort((a, b) => b[1].spend - a[1].spend)
        .slice(0, 10)
        .map(([customerId, data]) => ({ customerId, ...data })),
    };
  });
}

// ---- Inventory trends & risk ----

export async function inventoryInsights(vendorId: number) {
  return withTenantContext(vendorIntelligenceContext(await resolveVendorTenant(vendorId)), async (dbtx) => {
    const products = await dbtx.product.findMany({
      where: { vendor_id: vendorId },
      select: { id: true, name: true, stock: true, sales_count: true, status: true, images: true },
      orderBy: { sales_count: 'desc' },
    });

    const lowStock: any[] = [];
    const outOfStock: any[] = [];
    const overstocked: any[] = [];

    for (const product of products) {
      const stock = product.stock;
      const sales = product.sales_count;
      const monthlySales = Math.max(1, Math.round(sales / 6)); // approx (products live ~6 months)
      const monthsOfStock = monthlySales > 0 ? stock / monthlySales : Infinity;

      if (stock === 0 && product.status !== 'INACTIVE') outOfStock.push(product);
      else if (stock <= 5) lowStock.push({ ...product, monthsOfStock: Math.round(monthsOfStock * 10) / 10 });
      else if (stock > monthlySales * 6 && stock > 50) overstocked.push({ ...product, monthsOfStock: Math.round(monthsOfStock * 10) / 10 });
    }

    return {
      totalProducts: products.length,
      outOfStock: outOfStock.slice(0, 20),
      lowStock: lowStock.slice(0, 20),
      overstocked: overstocked.slice(0, 10),
      stockRiskCount: outOfStock.length + lowStock.length,
    };
  });
}

// ---- Promotion performance ----

export async function promotionPerformance(vendorId: number, opts: { days?: number } = {}) {
  const days = opts.days ?? 60;
  const since = new Date(Date.now() - days * 86400000);

  return withTenantContext(vendorIntelligenceContext(await resolveVendorTenant(vendorId)), async (dbtx) => {
    const promos = await dbtx.promotion.findMany({
      where: {
        scope: 'VENDOR',
        scope_id: vendorId,
        created_at: { gte: since },
      },
      include: { usages: true },
    });

    return {
      promotionCount: promos.length,
      promotions: promos.map((p) => ({
        id: p.id,
        name: p.name,
        type: p.type,
        discountValue: Number(p.discount_value),
        isActive: p.is_active,
        usageCount: p.usages.length,
        totalDiscount: p.usages.reduce((s, u) => s + Number(u.discount_applied), 0),
        startDate: p.starts_at,
        endDate: p.ends_at,
      })),
    };
  });
}

// ---- Refunds & reviews ----

export async function refundAndReviewInsights(vendorId: number, opts: { days?: number } = {}) {
  const days = opts.days ?? 90;
  const since = new Date(Date.now() - days * 86400000);

  return withTenantContext(vendorIntelligenceContext(await resolveVendorTenant(vendorId)), async (dbtx) => {
    const [refunds, reviews, reviewAgg] = await Promise.all([
      dbtx.refund.findMany({
        where: { order: { vendor_id: vendorId }, created_at: { gte: since } },
        select: { id: true, amount: true, reason: true, status: true, created_at: true },
      }),
      dbtx.review.findMany({
        where: { product: { vendor_id: vendorId }, created_at: { gte: since } },
        select: { id: true, rating: true, status: true, created_at: true, is_verified_purchase: true },
      }),
      dbtx.review.aggregate({
        where: { product: { vendor_id: vendorId }, created_at: { gte: since }, status: 'PUBLISHED' },
        _avg: { rating: true },
        _count: true,
      }),
    ]);

    const refundAmount = refunds.reduce((s, r) => s + Number(r.amount), 0);
    const approvedRefunds = refunds.filter((r) => r.status === 'COMPLETED').length;
    const refundRate = refunds.length ? Math.round((approvedRefunds / Math.max(refunds.length, 1)) * 10000) / 100 : 0;

    return {
      refunds: {
        count: refunds.length,
        approvedCount: approvedRefunds,
        totalAmount: refundAmount,
        rate: refundRate,
        byReason: refunds.reduce((acc: Record<string, number>, r) => {
          acc[r.reason] = (acc[r.reason] ?? 0) + 1;
          return acc;
        }, {}),
      },
      reviews: {
        count: reviewAgg._count,
        averageRating: Number(reviewAgg._avg.rating ?? 0),
        published: reviews.filter((r) => r.status === 'PUBLISHED').length,
        pending: reviews.filter((r) => r.status === 'PENDING').length,
        ratingDistribution: reviews.reduce((acc: Record<number, number>, r) => {
          acc[r.rating] = (acc[r.rating] ?? 0) + 1;
          return acc;
        }, {}),
      },
    };
  });
}

// ---- AI-powered recommendations ----

export interface VendorRecommendation {
  type: string;
  title: string;
  detail: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  productId?: number;
  productName?: string;
  metrics?: Record<string, number | string>;
}

export async function aiRecommendations(vendorId: number): Promise<VendorRecommendation[]> {
  const recommendations: VendorRecommendation[] = [];

  return withTenantContext(vendorIntelligenceContext(await resolveVendorTenant(vendorId)), async (dbtx) => {
    const [products, orders, reviews, refunds] = await Promise.all([
      dbtx.product.findMany({
        where: { vendor_id: vendorId },
        select: { id: true, name: true, stock: true, sales_count: true, price: true, average_rating: true, rating_count: true, created_at: true },
        orderBy: { sales_count: 'desc' },
      }),
      dbtx.order.findMany({
        where: { vendor_id: vendorId, created_at: { gte: new Date(Date.now() - 90 * 86400000) } },
        select: { id: true, total_amount: true, created_at: true },
      }),
      dbtx.review.aggregate({
        where: { product: { vendor_id: vendorId }, status: 'PUBLISHED' },
        _avg: { rating: true },
        _count: true,
      }),
      dbtx.refund.count({ where: { order: { vendor_id: vendorId } } }),
    ]);

    // 1. Products with declining sales (created early, low recent sales)
    for (const product of products) {
      const ageDays = (Date.now() - new Date(product.created_at).getTime()) / 86400000;
      if (ageDays > 30 && product.sales_count === 0) {
        recommendations.push({
          type: 'DECLINING_SALES',
          title: `Product "${product.name}" has no sales`,
          detail: `Created ${Math.round(ageDays)} days ago with 0 sales. Consider promotion, price adjustment, or delisting.`,
          priority: 'MEDIUM',
          productId: product.id,
          productName: product.name,
          metrics: { ageDays: Math.round(ageDays), sales: product.sales_count },
        });
      }
      // 2. Low rating products
      if (product.rating_count >= 2 && Number(product.average_rating) < 3) {
        recommendations.push({
          type: 'PRICE_ADJUSTMENT',
          title: `"${product.name}" has low ratings (${Number(product.average_rating).toFixed(1)}★)`,
          detail: 'Consider quality improvements, better descriptions, or pricing adjustment.',
          priority: 'MEDIUM',
          productId: product.id,
          productName: product.name,
          metrics: { rating: Number(product.average_rating), reviews: product.rating_count },
        });
      }
      // 3. High stock risk
      if (product.stock === 0) {
        recommendations.push({
          type: 'INVENTORY_RISK',
          title: `"${product.name}" is out of stock`,
          detail: 'Restock to avoid losing sales. This product has strong demand.',
          priority: product.sales_count > 10 ? 'HIGH' : 'MEDIUM',
          productId: product.id,
          productName: product.name,
          metrics: { stock: 0, sales: product.sales_count },
        });
      }
      // 4. Promotion candidates: high views/sales but could be boosted
      if (product.sales_count > 20 && product.sales_count < 100 && product.rating_count < 10) {
        recommendations.push({
          type: 'PROMOTE',
          title: `Promote "${product.name}"`,
          detail: 'Good seller with few reviews. A promotion could drive reviews and more sales.',
          priority: 'LOW',
          productId: product.id,
          productName: product.name,
          metrics: { sales: product.sales_count, reviews: product.rating_count },
        });
      }
      // 5. Bundle candidates
      if (product.sales_count > 15 && product.price && Number(product.price) > 5000) {
        recommendations.push({
          type: 'BUNDLE',
          title: `Bundle opportunity: "${product.name}"`,
          detail: 'Higher-priced item with steady sales. Consider bundling with accessories to raise order value.',
          priority: 'LOW',
          productId: product.id,
          productName: product.name,
          metrics: { price: Number(product.price), sales: product.sales_count },
        });
      }
    }

    // 6. Customer retention
    const orderCount = orders.length;
    const uniqueCustomers = new Set(orders.map((o) => o.customer_id)).size;
    if (orderCount > 10 && uniqueCustomers < orderCount * 0.7) {
      recommendations.push({
        type: 'CUSTOMER_RETENTION',
        title: 'Increase repeat purchases',
        detail: `${Math.round(((orderCount - uniqueCustomers) / orderCount) * 100)}% of orders come from repeat customers. Offer a loyalty reward to boost retention.`,
        priority: 'MEDIUM',
        metrics: { orderCount, uniqueCustomers, repeatRate: Math.round(((orderCount - uniqueCustomers) / orderCount) * 100) },
      });
    }

    // 7. Review velocity
    if (Number(reviews._avg.rating ?? 0) >= 4 && reviews._count < 5) {
      recommendations.push({
        type: 'CUSTOMER_RETENTION',
        title: 'Collect more reviews',
        detail: `Great average rating (${Number(reviews._avg.rating).toFixed(1)}★) but only ${reviews._count} reviews. Encourage customers to review.`,
        priority: 'LOW',
        metrics: { rating: Number(reviews._avg.rating), reviews: reviews._count },
      });
    }

    // 8. Refund risk
    if (refunds > orders.length * 0.2 && orders.length > 10) {
      recommendations.push({
        type: 'REFUND_RISK',
        title: 'High refund rate detected',
        detail: `Refund count (${refunds}) is above 20% of orders (${orders.length}). Review product quality and descriptions.`,
        priority: 'HIGH',
        metrics: { refunds, orders: orders.length },
      });
    }

    // Sort by priority
    const priorityOrder = { HIGH: 0, MEDIUM: 1, LOW: 2 };
    recommendations.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);

    return recommendations.slice(0, 15);
  });
}

// ---- Full vendor intelligence summary ----

export async function getVendorIntelligenceSummary(vendorId: number) {
  const [customers, inventory, promos, refundReviews, recommendations] = await Promise.all([
    customerInsights(vendorId),
    inventoryInsights(vendorId),
    promotionPerformance(vendorId),
    refundAndReviewInsights(vendorId),
    aiRecommendations(vendorId),
  ]);

  return {
    customers,
    inventory,
    promotions: promos,
    refundsAndReviews: refundReviews,
    aiRecommendations: recommendations,
    generatedAt: new Date().toISOString(),
  };
}