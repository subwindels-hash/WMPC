import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Step 198 — Subscription & Recurring Commerce (Part XVI)
// Extends the existing subscription system with:
//  - Dunning (escalating retry on failed payments)
//  - Expired payment method handling
//  - Subscription refunds
//  - Subscription analytics (MRR, churn, retention)
//  - Customer subscription dashboard
//  - Vendor subscription product integration
// ============================================================

export function recurringPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'recurringCommerce.service',
    requestId: undefined,
  };
}

// ---- Dunning: failed-payment recovery with escalation ----

export const DUNNING_CONFIG = {
  maxAttempts: 5,
  retryDelaysMs: [0, 3600000, 86400000, 172800000, 604800000], // immediate, 1hr, 1d, 2d, 7d
  notificationDays: [0, 1, 3, 7], // days to send dunning notifications
};

export interface DunningStatus {
  subscriptionId: number;
  attempts: number;
  lastAttemptAt: Date | null;
  nextRetryAt: Date | null;
  status: 'ACTIVE' | 'PAST_DUE' | 'CANCELLED';
}

export async function getDunningStatus(subscriptionId: number): Promise<DunningStatus> {
  return withTenantContext(recurringPlatformContext(), async (dbtx) => {
    const sub = await dbtx.userSubscription.findUnique({
      where: { id: subscriptionId },
      select: { id: true, status: true, next_billing_date: true },
    });
    if (!sub) throw createError(404, 'SUBSCRIPTION_NOT_FOUND', 'Subscription not found');

    // Count recent failed payment attempts
    const failedInvoices = await dbtx.subscriptionInvoice.count({
      where: { user_subscription_id: subscriptionId, status: 'FAILED' },
    });

    return {
      subscriptionId: sub.id,
      attempts: failedInvoices,
      lastAttemptAt: sub.next_billing_date,
      nextRetryAt: sub.next_billing_date,
      status: sub.status as 'ACTIVE' | 'PAST_DUE' | 'CANCELLED',
    };
  });
}

export async function processDunning(now = new Date()) {
  return withTenantContext(getServiceContext('recurringCommerce.service'), async (dbtx) => {
    // Find subscriptions with failed invoices past their billing date
    const pastDue = await dbtx.userSubscription.findMany({
      where: {
        status: 'ACTIVE',
        next_billing_date: { lt: now },
        invoices: { some: { status: 'FAILED', created_at: { lte: now } } },
      },
      include: {
        plan: true,
        user: { select: { id: true, email: true, first_name: true, last_name: true } },
        invoices: { where: { status: 'FAILED' }, orderBy: { created_at: 'desc' }, take: 5 },
      },
      take: 100,
    });

    const results: Array<{ subscriptionId: number; action: string }> = [];

    for (const sub of pastDue) {
      const failedCount = sub.invoices.length;

      // Attempt retry
      const retryMs = DUNNING_CONFIG.retryDelaysMs[Math.min(failedCount - 1, DUNNING_CONFIG.retryDelaysMs.length - 1)];
      const nextRetry = new Date(now.getTime() + retryMs);

      if (failedCount >= DUNNING_CONFIG.maxAttempts) {
        // Max attempts reached — cancel the subscription
        await dbtx.userSubscription.update({
          where: { id: sub.id },
          data: { status: 'CANCELLED', cancel_at_period_end: false },
        });
        results.push({ subscriptionId: sub.id, action: 'cancelled_max_attempts' });
      } else {
        // Schedule next retry
        await dbtx.userSubscription.update({
          where: { id: sub.id },
          data: { next_billing_date: nextRetry, status: 'PAST_DUE' },
        });
        results.push({ subscriptionId: sub.id, action: `scheduled_retry_${failedCount + 1}` });
      }
    }

    return { processed: pastDue.length, results };
  });
}

// ---- Payment method expiry detection ----

export async function detectExpiredPaymentMethods(now = new Date()) {
  return withTenantContext(recurringPlatformContext(), async (dbtx) => {
    // Find active subscriptions with no payment method or expired reference
    const subscriptions = await dbtx.userSubscription.findMany({
      where: {
        status: 'ACTIVE',
        auto_renew: true,
        OR: [
          { payment_method: null },
          { payment_reference: null },
        ],
      },
      select: { id: true, user_id: true, plan: { select: { name: true } } },
      take: 100,
    });

    return {
      expired: subscriptions.length,
      subscriptions: subscriptions.map((s) => ({
        id: s.id,
        userId: s.user_id,
        planName: s.plan.name,
      })),
    };
  });
}

// ---- Subscription refunds ----

export async function refundSubscription(
  subscriptionId: number,
  input: { amount?: number; reason: string; processedBy: number }
) {
  return withTenantContext(getServiceContext('recurringCommerce.service'), async (dbtx) => {
    const sub = await dbtx.userSubscription.findUnique({
      where: { id: subscriptionId },
      include: { invoices: { where: { status: 'PAID' }, orderBy: { created_at: 'desc' }, take: 1 } },
    });
    if (!sub) throw createError(404, 'NOT_FOUND', 'Subscription not found');

    const lastInvoice = sub.invoices[0];
    if (!lastInvoice) throw createError(400, 'NO_PAID_INVOICE', 'No paid invoices to refund');

    const refundAmount = input.amount ?? Number(lastInvoice.amount);

    // Cancel the subscription
    await dbtx.userSubscription.update({
      where: { id: subscriptionId },
      data: { status: 'CANCELLED', cancel_at_period_end: false },
    });

    // Mark invoice as refunded
    await dbtx.subscriptionInvoice.update({
      where: { id: lastInvoice.id },
      data: { status: 'REFUNDED' },
    });

    return { refundedAmount: refundAmount, invoiceId: lastInvoice.id };
  });
}

// ---- Subscription analytics ----

export async function getSubscriptionAnalytics(period?: string) {
  const p = period ?? new Date().toISOString().slice(0, 7);
  const start = new Date(`${p}-01T00:00:00Z`);
  const end = new Date(start);
  end.setMonth(end.getMonth() + 1);

  return withTenantContext(recurringPlatformContext(), async (dbtx) => {
    const [activePlans, invoices, cancellations, upgrades, newSubs] = await Promise.all([
      dbtx.userSubscription.groupBy({
        by: ['plan_id'],
        where: { status: 'ACTIVE' },
        _count: true,
        _sum: { plan: { price: true } },
      }),
      dbtx.subscriptionInvoice.findMany({
        where: { created_at: { gte: start, lt: end } },
        include: { subscription: { select: { plan: { select: { price: true } } } } },
      }),
      dbtx.userSubscription.count({
        where: { status: 'CANCELLED', updated_at: { gte: start, lt: end } },
      }),
      dbtx.userSubscription.count({
        where: { updated_at: { gte: start, lt: end } },
      }),
      dbtx.userSubscription.count({
        where: { created_at: { gte: start, lt: end } },
      }),
    ]);

    const totalRevenue = invoices
      .filter((i) => i.status === 'PAID')
      .reduce((sum, i) => sum + Number(i.amount), 0);
    const failedRevenue = invoices
      .filter((i) => i.status === 'FAILED')
      .reduce((sum, i) => sum + Number(i.amount), 0);

    // MRR: monthly recurring revenue from active subscriptions
    const allActive = await dbtx.userSubscription.findMany({
      where: { status: 'ACTIVE' },
      include: { plan: true },
    });
    const mrr = allActive.reduce((sum, s) => {
      const price = Number(s.plan.price);
      switch (s.plan.billing_cycle) {
        case 'MONTHLY': return sum + price;
        case 'QUARTERLY': return sum + price / 3;
        case 'ANNUAL': return sum + price / 12;
        default: return sum + price;
      }
    }, 0);

    const previousSubs = allActive.length + cancellations;
    const churnRate = previousSubs > 0 ? Math.round((cancellations / previousSubs) * 10000) / 100 : 0;

    return {
      period: p,
      mrr: Math.round(mrr * 100) / 100,
      arr: Math.round(mrr * 12 * 100) / 100,
      activeSubscriptions: allActive.length,
      newSubscriptions: newSubs,
      cancellations,
      churnRate,
      totalRevenue,
      failedRevenue,
      revenueBreakdown: allActive.reduce((acc: Record<string, number>, s) => {
        acc[s.plan.billing_cycle] = (acc[s.plan.billing_cycle] ?? 0) + Number(s.plan.price);
        return acc;
      }, {}),
    };
  });
}

// ---- Customer subscription dashboard ----

export async function getCustomerSubscriptionDashboard(userId: number) {
  return withTenantContext(recurringPlatformContext(), async (dbtx) => {
    const subscription = await dbtx.userSubscription.findFirst({
      where: { user_id: userId },
      orderBy: { created_at: 'desc' },
      include: {
        plan: true,
        invoices: { orderBy: { created_at: 'desc' }, take: 12 },
      },
    });

    if (!subscription) {
      // No active subscription — show available plans
      const plans = await dbtx.subscriptionPlan.findMany({
        where: { is_active: true },
        orderBy: { price: 'asc' },
      });
      return { hasSubscription: false, plans };
    }

    return {
      hasSubscription: true,
      subscription: {
        id: subscription.id,
        status: subscription.status,
        plan: subscription.plan,
        currentPeriodStart: subscription.current_period_start,
        currentPeriodEnd: subscription.current_period_end,
        autoRenew: subscription.auto_renew,
        cancelAtPeriodEnd: subscription.cancel_at_period_end,
        pausedAt: subscription.paused_at,
        nextBillingDate: subscription.next_billing_date,
        paymentMethod: subscription.payment_method,
      },
      invoices: subscription.invoices.map((inv) => ({
        id: inv.id,
        amount: Number(inv.amount),
        status: inv.status,
        periodStart: inv.period_start,
        periodEnd: inv.period_end,
        paidAt: inv.paid_at,
        createdAt: inv.created_at,
      })),
      dunning: await getDunningStatus(subscription.id).catch(() => null),
    };
  });
}

// ---- Vendor subscription products ----

export async function getVendorSubscriptionAnalytics(vendorId: number) {
  return withTenantContext(recurringPlatformContext(), async (dbtx) => {
    const products = await dbtx.product.findMany({
      where: { vendor_id: vendorId, product_type: 'SUBSCRIPTION' },
      select: { id: true, name: true, sales_count: true, price: true, status: true },
    });

    const productIds = products.map((p) => p.id);
    const orders = await dbtx.orderItem.findMany({
      where: { product_id: { in: productIds } },
      include: { order: { select: { id: true, customer_id: true, created_at: true, total_amount: true } } },
      take: 500,
    });

    const uniqueCustomers = new Set(orders.map((o) => o.order.customer_id));

    return {
      totalSubscriptionProducts: products.length,
      totalSales: orders.length,
      uniqueCustomers: uniqueCustomers.size,
      revenue: orders.reduce((sum, o) => sum + Number(o.order.total_amount), 0),
      products: products.map((p) => ({
        id: p.id,
        name: p.name,
        price: Number(p.price),
        sales: p.sales_count,
        status: p.status,
      })),
    };
  });
}

// ---- List all subscriptions (admin) with invoice stats ----

export async function adminListAllSubscriptions(query: { page?: number; limit?: number; status?: string }) {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const skip = (page - 1) * limit;

  return withTenantContext(recurringPlatformContext(), async (dbtx) => {
    const where: any = {};
    if (query.status) where.status = query.status;

    const [items, total] = await Promise.all([
      dbtx.userSubscription.findMany({
        where,
        include: {
          user: { select: { id: true, email: true, first_name: true, last_name: true } },
          plan: { select: { id: true, name: true, price: true, billing_cycle: true } },
          invoices: { orderBy: { created_at: 'desc' }, take: 1, select: { status: true, created_at: true } },
        },
        orderBy: { updated_at: 'desc' },
        skip,
        take: limit,
      }),
      dbtx.userSubscription.count({ where }),
    ]);

    return { items, total, page, limit };
  });
}