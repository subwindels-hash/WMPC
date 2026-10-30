import { PrismaClient, Prisma, BillingCycle, SubscriptionStatus } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext, requestTenantForUser } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { authIdentityContext } from './auth.service.js';
import { createError } from '../middleware/errorHandler.js';
import { ensureWallet } from './wallet.service.js';
import { notify } from './notification.service.js';
import { getSubscriptionQueue } from '../queue/queue.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';
import { recordAdminAudit } from './adminAudit.service.js';
import { appendWalletInvalidation } from './wallet.service.js';
import { recordListingPrice, normalizeCurrency, getPricingConfig } from './listingPricing.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ---- Step 11 — Prime-style recurring billing ----
// Plans (monthly/quarterly/annual) → UserSubscription with billing periods →
// SubscriptionInvoice per period → auto-renewal job charges the wallet and
// extends the period; failed charges move the subscription to PAST_DUE and
// retry, then cancel after the grace period (see jobs/subscriptionRenewal.job.ts).

export function cycleMonths(cycle: BillingCycle): number {
  switch (cycle) {
    case 'MONTHLY': return 1;
    case 'QUARTERLY': return 3;
    case 'ANNUAL': return 12;
    default: return 1;
  }
}

/** Deterministic renewal reference — one per subscription+period, so job
 * retries/replays are idempotent (Deep Batch 2). Pure (unit-tested). */
export function renewalReferenceFor(subscriptionId: number, periodStart: Date): string {
  return `SUB-${subscriptionId}-${periodStart.toISOString().slice(0, 10)}`;
}

// ---- Plans ----

// ------------------------------------------------------------------
// Module 22 (2026-08-12) — Subscription/billing read posture.
// Plan LISTING is a PUBLIC cross-tenant surface (any tenant's active
// plans must show on the pricing page) — platform scope. User-owned
// reads (my subscription, my invoices) resolve the caller's OWN tenant
// (record-derived via authIdentityContext, module-12 doctrine). Admin
// listing is a platform-wide console.
// ------------------------------------------------------------------
export function subscriptionPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'subscription.public',
    requestId: undefined,
  };
}

export function subscriptionUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'subscription.user',
    requestId: undefined,
  };
}

export async function resolveSubscriptionUserTenant(userId: number): Promise<number | null> {
  // Reuse the tenant already resolved for this user by the auth middleware in
  // this request (same row, same request); only fall back to a second identity
  // transaction when there is no authenticated request context.
  const requestTenant = requestTenantForUser(userId);
  if (requestTenant !== null) return requestTenant;
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

export async function listPlans(includeInactive = false) {
  // Module 22 — public cross-tenant plan listing (pricing page).
  return withTenantContext(subscriptionPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.subscriptionPlan.findMany({
      where: includeInactive ? {} : { is_active: true },
      orderBy: { price: 'asc' },
    });
  });
}

/**
 * Admin plan catalogue: every plan (active AND archived) with how many
 * subscriptions each one carries. The public listPlans() deliberately hides
 * archived plans, so the admin console needs its own platform-scoped read —
 * otherwise an archived plan could never be found (or restored) again.
 */
export async function adminListPlans() {
  return withTenantContext(subscriptionPlatformContext(), async (dbtx) => {
    const plans = await dbtx.subscriptionPlan.findMany({
      orderBy: [{ is_active: 'desc' }, { price: 'asc' }],
    });

    // groupBy keeps this O(1) queries instead of one count per plan. Runs
    // sequentially: a Prisma interactive transaction is one connection, so
    // concurrent queries inside it can deadlock.
    const counts = await dbtx.userSubscription.groupBy({
      by: ['plan_id', 'status'],
      _count: { _all: true },
    });

    const byPlan = new Map<number, { total: number; active: number }>();
    for (const row of counts) {
      const entry = byPlan.get(row.plan_id) ?? { total: 0, active: 0 };
      entry.total += row._count._all;
      if (row.status === 'ACTIVE') entry.active += row._count._all;
      byPlan.set(row.plan_id, entry);
    }

    return plans.map((plan) => ({
      ...plan,
      subscriber_count: byPlan.get(plan.id)?.total ?? 0,
      active_subscriber_count: byPlan.get(plan.id)?.active ?? 0,
    }));
  });
}

/**
 * Admin subscription console headline numbers.
 *
 * MRR is normalised to a monthly figure: monthly plans count at face value,
 * quarterly at price/3 and annual at price/12. Only ACTIVE subscriptions are
 * counted as recurring revenue; PAST_DUE is reported separately because the
 * charge has not succeeded.
 */
export async function adminSubscriptionStats() {
  return withTenantContext(subscriptionPlatformContext(), async (dbtx) => {
    const statusRows = await dbtx.userSubscription.groupBy({
      by: ['status'],
      _count: { _all: true },
    });
    const byStatus = new Map(statusRows.map((row) => [row.status, row._count._all]));

    const plans = await dbtx.subscriptionPlan.findMany({
      select: { id: true, price: true, billing_cycle: true, is_active: true },
    });
    const planById = new Map(plans.map((plan) => [plan.id, plan]));

    // Count per plan instead of loading every subscription row: the console
    // stays one grouped query as the subscriber base grows.
    const activeByPlan = await dbtx.userSubscription.groupBy({
      by: ['plan_id'],
      where: { status: 'ACTIVE' },
      _count: { _all: true },
    });
    let mrr = 0;
    for (const row of activeByPlan) {
      const plan = planById.get(row.plan_id);
      if (!plan) continue;
      mrr += (row._count._all * Number(plan.price)) / cycleMonths(plan.billing_cycle);
    }

    const now = new Date();
    const inSevenDays = new Date(now);
    inSevenDays.setDate(inSevenDays.getDate() + 7);
    const thirtyDaysAgo = new Date(now);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const upcomingRenewals = await dbtx.userSubscription.count({
      where: {
        status: 'ACTIVE',
        auto_renew: true,
        cancel_at_period_end: false,
        next_billing_date: { gte: now, lte: inSevenDays },
      },
    });

    const paidInvoices = await dbtx.subscriptionInvoice.aggregate({
      where: { status: 'PAID', paid_at: { gte: thirtyDaysAgo } },
      _sum: { amount: true },
      _count: { _all: true },
    });

    const newSubscriptions = await dbtx.userSubscription.count({
      where: { created_at: { gte: thirtyDaysAgo } },
    });

    const total = statusRows.reduce((sum, row) => sum + row._count._all, 0);

    return {
      total_subscriptions: total,
      active_subscriptions: byStatus.get('ACTIVE') ?? 0,
      paused_subscriptions: byStatus.get('PAUSED') ?? 0,
      past_due_subscriptions: byStatus.get('PAST_DUE') ?? 0,
      cancelled_subscriptions: byStatus.get('CANCELLED') ?? 0,
      expired_subscriptions: byStatus.get('EXPIRED') ?? 0,
      new_subscriptions_last_30_days: newSubscriptions,
      upcoming_renewals_7_days: upcomingRenewals,
      paid_revenue_last_30_days: Number(paidInvoices._sum.amount ?? 0),
      paid_invoices_last_30_days: paidInvoices._count._all,
      mrr: Math.round(mrr * 100) / 100,
      active_plans: plans.filter((plan) => plan.is_active).length,
    };
  });
}

export async function createPlan(input: {
  name: string;
  slug: string;
  description?: string;
  price: number;
  /** Plan currency (ISO 4217); converted to the platform default. */
  currency?: string;
  billingCycle: BillingCycle;
  features?: string[];
  trialDays?: number;
}) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('subscription.service'), async (dbtx) => {
  const prisma = dbtx;

  // A duplicate slug used to surface as a generic 500 from the unique index.
  // Check first so the admin console can explain exactly what is wrong.
  const existing = await prisma.subscriptionPlan.findUnique({ where: { slug: input.slug } });
  if (existing) {
    throw createError(409, 'PLAN_SLUG_TAKEN', `A plan with the slug “${input.slug}” already exists`);
  }

  return prisma.subscriptionPlan.create({
    data: withTenantId({
      name: input.name,
      slug: input.slug,
      description: input.description,
      price: input.price,
      currency: input.currency ? normalizeCurrency(input.currency) : (await getPricingConfig()).defaultCurrency,
      billing_cycle: input.billingCycle,
      features: input.features ? { features: input.features } : undefined,
      trial_days: input.trialDays ?? 0,
    }),
  }).then(async (plan) => {
    await recordListingPrice(prisma, {
      entityType: 'SUBSCRIPTION_PLAN',
      entityId: plan.id,
      amount: plan.price,
      currency: plan.currency,
      reason: 'plan.created',
    });
    return plan;
  });
  });}

export async function updatePlan(planId: number, data: {
  name?: string;
  description?: string;
  price?: number;
  currency?: string;
  isActive?: boolean;
  features?: string[];
  trialDays?: number;
}) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('subscription.service'), async (dbtx) => {
  const prisma = dbtx;

  const updated = await prisma.subscriptionPlan.update({
    where: { id: planId },
    data: {
      ...(data.name ? { name: data.name } : {}),
      ...(data.description !== undefined ? { description: data.description } : {}),
      ...(data.price !== undefined ? { price: data.price } : {}),
      ...(data.currency !== undefined ? { currency: normalizeCurrency(data.currency) } : {}),
      ...(data.isActive !== undefined ? { is_active: data.isActive } : {}),
      ...(data.features !== undefined ? { features: { features: data.features } } : {}),
      ...(data.trialDays !== undefined ? { trial_days: data.trialDays } : {}),
    },
  });
  if (data.price !== undefined || data.currency !== undefined) {
    await recordListingPrice(prisma, {
      entityType: 'SUBSCRIPTION_PLAN',
      entityId: planId,
      amount: updated.price,
      currency: updated.currency,
      reason: 'plan.updated',
    });
  }
  return updated;
  });}

// ---- Subscribe ----

export async function subscribe(userId: number, planId: number, opts: { paymentMethod?: string; skipCharge?: boolean; reference?: string } = {}) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('subscription.service'), async (dbtx) => {
  const prisma = dbtx;

  const plan = await prisma.subscriptionPlan.findFirst({
    where: { id: planId, is_active: true },
  });
  if (!plan) throw createError(404, 'PLAN_NOT_FOUND', 'Subscription plan not found');

  const existing = await prisma.userSubscription.findFirst({
    where: { user_id: userId, status: { in: ['ACTIVE', 'PAST_DUE', 'PAUSED'] } },
    include: { plan: true },
  });
  if (existing) {
    throw createError(409, 'ALREADY_SUBSCRIBED', `You already have an active ${existing.plan.name} subscription`);
  }

  const now = new Date();
  const periodEnd = new Date(now);
  periodEnd.setMonth(periodEnd.getMonth() + cycleMonths(plan.billing_cycle));
  if (plan.trial_days > 0) {
    periodEnd.setDate(periodEnd.getDate() + plan.trial_days);
  }

  // A free plan has nothing to debit — requiring a wallet for a ₦0 plan
  // blocked sign-ups for users who had never funded one.
  const chargedNow = !opts.skipCharge && plan.trial_days === 0 && Number(plan.price) > 0;
  const coveredNow = opts.skipCharge || (plan.trial_days === 0 && Number(plan.price) === 0);

  const subscription = await (async (tx) => {
    const sub = await tx.userSubscription.create({
      data: withTenantId({
        user_id: userId,
        plan_id: planId,
        status: 'ACTIVE',
        current_period_start: now,
        current_period_end: periodEnd,
        next_billing_date: periodEnd,
        payment_method: (opts.paymentMethod as never) ?? 'WALLET',
        payment_reference: opts.reference ?? null,
      }),
    });

    // Session 36 Module 2 — skipCharge is the unified-checkout activation path:
    // the order payment already covered the first period, so the invoice is
    // recorded PAID instead of re-charging the wallet.
    await tx.subscriptionInvoice.create({
      data: withTenantId({
        user_subscription_id: sub.id,
        amount: plan.price,
        // The first period is collected from the wallet in this same
        // transaction, so the invoice is PAID (not left PENDING forever).
        // Trial periods stay PENDING until the first renewal bills them.
        status: chargedNow || coveredNow ? 'PAID' : 'PENDING',
        paid_at: chargedNow || coveredNow ? now : null,
        period_start: now,
        period_end: periodEnd,
      }),
    });

    // Trial periods don't charge. Free plans have nothing to debit from the wallet.
    if (chargedNow) {
      await chargeFromWallet(tx as never, userId, sub.id, Number(plan.price), `Subscription: ${plan.name}`);
    }

    return sub;
  })(dbtx);

  await notify(userId, {
    type: 'SUBSCRIPTION',
    title: 'Subscription activated',
    body: `You are now subscribed to ${plan.name} (${plan.billing_cycle.toLowerCase()}).`,
    data: { planId, userSubscriptionId: subscription.id },
    channels: ['IN_APP', 'EMAIL'],
  });

  await recordAdminAudit(userId, 'subscription_subscribe', 'user_subscription', subscription.id, { plan_id: planId});

  return subscription;
  });}

// ---- Internal: charge wallet inside an existing transaction ----
// Guarded conditional debit: available ≥ amount is enforced in the WHERE
// clause, so concurrent renewals / plan changes can never double-spend; the
// loser throws INSUFFICIENT_FUNDS and its whole $transaction rolls back.

async function chargeFromWallet(
  tx: Prisma.TransactionClient,
  userId: number,
  subscriptionId: number,
  amount: number,
  description: string,
  reference?: string
) {
  const wallet = await tx.wallet.findUnique({ where: { user_id: userId } });
  if (!wallet) {
    throw createError(404, 'WALLET_NOT_FOUND', 'Wallet not found — fund your wallet before subscribing');
  }
  const guard = await tx.wallet.updateMany({
    where: { id: wallet.id, is_frozen: false, balance: { gte: amount } },
    data: { balance: { decrement: amount } },
  });
  if (guard.count === 0) {
    throw createError(422, 'INSUFFICIENT_FUNDS', 'Wallet balance is insufficient for this subscription charge');
  }
  const refreshed = await tx.wallet.findUniqueOrThrow({ where: { id: wallet.id } });
  const balanceAfter = Number(refreshed.balance);
  await tx.walletLedger.create({
    data: withTenantId({
      wallet_id: wallet.id,
      type: 'DEBIT',
      category: 'SUBSCRIPTION_RENEWAL',
      amount,
      balance_before: Math.round((balanceAfter + amount) * 100) / 100,
      balance_after: balanceAfter,
      reference: reference ?? `SUB-${subscriptionId}-${Date.now()}`,
      description,
      related_entity: 'subscription',
      related_entity_id: subscriptionId,
      status: 'COMPLETED',
    }),
  });
  await appendWalletInvalidation(tx, wallet.id);
}

// ---- Manage ----

export async function getMySubscription(userId: number) {
  // Module 22 — the user's OWN subscription under the user's OWN tenant.
  return withTenantContext(subscriptionUserContext(await resolveSubscriptionUserTenant(userId)), async (dbtx) => {
    const prisma = dbtx;
    const subscription = await prisma.userSubscription.findFirst({
      where: { user_id: userId, status: { in: ['ACTIVE', 'PAST_DUE', 'PAUSED'] } },
      include: { plan: true, invoices: { orderBy: { created_at: 'desc' }, take: 12 } },
      orderBy: { created_at: 'desc' },
    });
    if (!subscription) return null;
    return subscription;
  });
}

export async function cancelSubscription(userId: number, opts: { atPeriodEnd?: boolean } = {}) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('subscription.service'), async (dbtx) => {
  const prisma = dbtx;

  const subscription = await prisma.userSubscription.findFirst({
    where: { user_id: userId, status: { in: ['ACTIVE', 'PAST_DUE', 'PAUSED'] } },
    include: { plan: true },
  });
  if (!subscription) throw createError(404, 'NO_SUBSCRIPTION', 'You have no active subscription');

  if (opts.atPeriodEnd !== false) {
    // Prime-style: keep access until the paid period ends, then cancel
    await prisma.userSubscription.update({
      where: { id: subscription.id },
      data: { cancel_at_period_end: true, auto_renew: false },
    });
    await notify(userId, {
      type: 'SUBSCRIPTION',
      title: 'Subscription will end',
      body: `${subscription.plan.name} will expire on ${subscription.current_period_end.toLocaleDateString()}.`,
    });
    return prisma.userSubscription.findUniqueOrThrow({
      where: { id: subscription.id },
      include: { plan: true },
    });
  }

  await prisma.userSubscription.update({
    where: { id: subscription.id },
    data: { status: 'CANCELLED', auto_renew: false, cancel_at_period_end: true },
  });
  await notify(userId, {
    type: 'SUBSCRIPTION',
    title: 'Subscription cancelled',
    body: `Your ${subscription.plan.name} subscription has been cancelled.`,
  });
  return prisma.userSubscription.findUniqueOrThrow({
    where: { id: subscription.id },
    include: { plan: true },
  });
  });}

export async function pauseSubscription(userId: number) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('subscription.service'), async (dbtx) => {
  const prisma = dbtx;

  const subscription = await prisma.userSubscription.findFirst({
    where: { user_id: userId, status: 'ACTIVE' },
  });
  if (!subscription) throw createError(404, 'NO_SUBSCRIPTION', 'You have no active subscription');
  const updated = await prisma.userSubscription.update({
    where: { id: subscription.id },
    data: { status: 'PAUSED', paused_at: new Date() },
  });
  await notify(userId, {
    type: 'SUBSCRIPTION',
    title: 'Subscription paused',
    body: 'Your subscription is paused. Renewals are suspended until you resume.',
  });
  return updated;
  });}

export async function resumeSubscription(userId: number) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('subscription.service'), async (dbtx) => {
  const prisma = dbtx;

  const subscription = await prisma.userSubscription.findFirst({
    where: { user_id: userId, status: 'PAUSED' },
  });
  if (!subscription) throw createError(404, 'NO_SUBSCRIPTION', 'You have no paused subscription');
  const updated = await prisma.userSubscription.update({
    where: { id: subscription.id },
    data: { status: 'ACTIVE', paused_at: null },
  });
  await notify(userId, {
    type: 'SUBSCRIPTION',
    title: 'Subscription resumed',
    body: 'Your subscription is active again.',
  });
  return updated;
  });}

export async function upgradeDowngrade(userId: number, newPlanId: number) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('subscription.service'), async (dbtx) => {
  const prisma = dbtx;

  const current = await prisma.userSubscription.findFirst({
    where: { user_id: userId, status: 'ACTIVE' },
    include: { plan: true },
  });
  if (!current) throw createError(404, 'NO_SUBSCRIPTION', 'You have no active subscription');
  if (current.plan_id === newPlanId) {
    throw createError(400, 'SAME_PLAN', 'You are already on this plan');
  }

  const newPlan = await prisma.subscriptionPlan.findFirst({ where: { id: newPlanId, is_active: true } });
  if (!newPlan) throw createError(404, 'PLAN_NOT_FOUND', 'Subscription plan not found');

  const now = new Date();
  const periodEnd = new Date(now);
  periodEnd.setMonth(periodEnd.getMonth() + cycleMonths(newPlan.billing_cycle));

  // Pro-rate: refund unused portion of the current period, charge full new period
  const msPerDay = 24 * 60 * 60 * 1000;
  const periodTotal = current.current_period_end.getTime() - current.current_period_start.getTime();
  const remainingMs = Math.max(0, current.current_period_end.getTime() - now.getTime());
  const refund = Math.round(Number(current.plan.price) * (remainingMs / periodTotal) * 100) / 100;

  await (async (tx) => {
    if (refund > 0) {
      const wallet = await ensureWallet(userId);
      await tx.wallet.update({ where: { id: wallet.id }, data: { balance: { increment: refund } } });
      await tx.walletLedger.create({
        data: withTenantId({
          wallet_id: wallet.id,
          type: 'CREDIT',
          category: 'REFUND',
          amount: refund,
          balance_before: wallet.balance,
          balance_after: Number(wallet.balance) + refund,
          reference: `SUB-REFUND-${current.id}-${Date.now()}`,
          description: `Prorated refund for plan change (${current.plan.name} → ${newPlan.name})`,
          related_entity: 'subscription',
          related_entity_id: current.id,
          status: 'COMPLETED',
        }),
      });
      await appendWalletInvalidation(tx, wallet.id);
    }

    await tx.userSubscription.update({
      where: { id: current.id },
      data: {
        plan_id: newPlanId,
        status: 'ACTIVE',
        current_period_start: now,
        current_period_end: periodEnd,
        next_billing_date: periodEnd,
        cancel_at_period_end: false,
        auto_renew: true,
      },
    });

    const changedAmount = Number(newPlan.price);
    await tx.subscriptionInvoice.create({
      data: withTenantId({
        user_subscription_id: current.id,
        amount: newPlan.price,
        // The new period is charged in this transaction; the invoice records
        // that success instead of sitting PENDING after the wallet debit.
        status: 'PAID',
        paid_at: now,
        period_start: now,
        period_end: periodEnd,
        metadata: { type: 'plan_change', from_plan: current.plan_id, refunded: refund },
      }),
    });

    if (changedAmount > 0) {
      await chargeFromWallet(tx, userId, current.id, changedAmount, `Plan change: ${current.plan.name} → ${newPlan.name}`);
    }
  })(dbtx);

  await notify(userId, {
    type: 'SUBSCRIPTION',
    title: 'Plan updated',
    body: `Your subscription is now ${newPlan.name}.`,
  });

  return getMySubscription(userId);
  });}

// ---- Invoices ----

export async function listMyInvoices(userId: number, query: { page?: number; limit?: number }) {
  // Module 22 — the user's OWN invoices under the user's OWN tenant.
  return withTenantContext(subscriptionUserContext(await resolveSubscriptionUserTenant(userId)), async (dbtx) => {
    const prisma = dbtx;
    const subscription = await prisma.userSubscription.findFirst({ where: { user_id: userId } });
    if (!subscription) return { items: [], meta: paginationMeta(1, 20, 0) };

    const { page, limit, skip } = getPagination(query);
    const where = { user_subscription_id: subscription.id };
    const [items, total] = await Promise.all([
      prisma.subscriptionInvoice.findMany({ where, orderBy: { created_at: 'desc' }, skip, take: limit }),
      prisma.subscriptionInvoice.count({ where }),
    ]);
    return { items, meta: paginationMeta(page, limit, total) };
  });
}

// ---- Admin ----

export async function adminListSubscriptions(query: {
  page?: number;
  limit?: number;
  status?: SubscriptionStatus;
  planId?: number;
  search?: string;
}) {
  // Module 22 — platform-wide admin subscription console.
  return withTenantContext(subscriptionPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const { page, limit, skip } = getPagination(query);
    const search = query.search?.trim();
    const where: Prisma.UserSubscriptionWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.planId ? { plan_id: query.planId } : {}),
      ...(search
        ? {
            OR: [
              { user: { email: { contains: search, mode: 'insensitive' } } },
              { user: { first_name: { contains: search, mode: 'insensitive' } } },
              { user: { last_name: { contains: search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };
    // Sequential, not Promise.all: a Prisma interactive transaction holds a
    // single connection, so concurrent queries inside it can fail.
    const items = await prisma.userSubscription.findMany({
      where,
      include: { user: { select: { id: true, email: true, first_name: true, last_name: true } }, plan: true },
      orderBy: { created_at: 'desc' },
      skip,
      take: limit,
    });
    const total = await prisma.userSubscription.count({ where });
    return { items, meta: paginationMeta(page, limit, total) };
  });
}

// ---- Renewal (used by the scheduled job and tests) ----

export async function renewSubscription(userSubscriptionId: number): Promise<{ renewed: boolean; reason?: string }> {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('subscription.service'), async (dbtx) => {
  const prisma = dbtx;

  const sub = await prisma.userSubscription.findUnique({
    where: { id: userSubscriptionId },
    include: { plan: true },
  });
  if (!sub) return { renewed: false, reason: 'not_found' };
  if (sub.status !== 'ACTIVE') return { renewed: false, reason: `status_${sub.status}` };
  if (sub.cancel_at_period_end || !sub.auto_renew) {
    await prisma.userSubscription.update({
      where: { id: sub.id },
      data: { status: 'CANCELLED' },
    });
    await notify(sub.user_id, {
      type: 'SUBSCRIPTION',
      title: 'Subscription ended',
      body: `Your ${sub.plan.name} subscription has ended.`,
    });
    return { renewed: false, reason: 'cancelled_at_period_end' };
  }

  const now = new Date();
  const nextPeriodStart = sub.current_period_end;
  const nextPeriodEnd = new Date(nextPeriodStart);
  nextPeriodEnd.setMonth(nextPeriodEnd.getMonth() + cycleMonths(sub.plan.billing_cycle));

  try {
    const renewalRef = renewalReferenceFor(sub.id, nextPeriodStart);
    await (async (tx) => {
      // Deep Batch 2 — conditional period claim: a duplicate/retried renewal
      // (e.g. from a re-added job) loses this guard before any invoice or
      // wallet movement is created.
      const claim = await tx.userSubscription.updateMany({
        where: { id: sub.id, status: 'ACTIVE', current_period_end: sub.current_period_end },
        data: {
          current_period_start: nextPeriodStart,
          current_period_end: nextPeriodEnd,
          next_billing_date: nextPeriodEnd,
        },
      });
      if (claim.count === 0) throw createError(409, 'RENEWAL_ALREADY_PROCESSED', 'Renewal already processed for this period');
      const invoice = await tx.subscriptionInvoice.create({
        data: withTenantId({
          user_subscription_id: sub.id,
          amount: sub.plan.price,
          status: 'PENDING',
          period_start: nextPeriodStart,
          period_end: nextPeriodEnd,
        }),
      });
      await chargeFromWallet(tx, sub.user_id, sub.id, Number(sub.plan.price), `Renewal: ${sub.plan.name}`, renewalRef);
      await tx.subscriptionInvoice.update({
        where: { id: invoice.id },
        data: {
          status: 'PAID',
          paid_at: now,
          payment_reference: renewalRef,
        },
      });
    })(dbtx);

    await notify(sub.user_id, {
      type: 'SUBSCRIPTION',
      title: 'Subscription renewed',
      body: `${sub.plan.name} renewed for another period (${sub.plan.billing_cycle.toLowerCase()}).`,
      data: { userSubscriptionId: sub.id },
    });
    return { renewed: true };
  } catch (error: any) {
    if (error?.code === 'RENEWAL_ALREADY_PROCESSED') {
      return { renewed: false, reason: 'already_processed' };
    }
    // Mark PAST_DUE — the job reschedules with backoff; after grace period it cancels.
    await prisma.userSubscription.update({
      where: { id: sub.id },
      data: { status: 'PAST_DUE' },
    });
    await notify(sub.user_id, {
      type: 'SUBSCRIPTION',
      title: 'Payment failed',
      body: `We could not renew your ${sub.plan.name} subscription. Please top up your wallet to keep benefits.`,
    });
    return { renewed: false, reason: error?.code === 'INSUFFICIENT_BALANCE' ? 'insufficient_balance' : 'charge_failed' };
  }
  });}

export async function scheduleRenewal(userSubscriptionId: number, delayMs: number) {
  // Session 36 — best-effort scheduling (queue outage must never fail renewal
  // registration); guarded around construction + async enqueue.
  try {
    void getSubscriptionQueue()
      .add(
        `renew-${userSubscriptionId}-${Date.now()}`,
        { userSubscriptionId },
        { delay: delayMs }
      )
      .catch(() => undefined);
  } catch {
    /* Redis absent — the renewal sweep job remains the durable fallback */
  }
}
