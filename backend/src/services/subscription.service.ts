import { PrismaClient, Prisma, BillingCycle, SubscriptionStatus } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { authIdentityContext } from './auth.service.js';
import { createError } from '../middleware/errorHandler.js';
import { ensureWallet } from './wallet.service.js';
import { notify } from './notification.service.js';
import { getSubscriptionQueue } from '../queue/queue.js';
import { getPagination, paginationMeta } from '../utils/pagination.js';
import { recordAdminAudit } from './adminAudit.service.js';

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

export async function createPlan(input: {
  name: string;
  slug: string;
  description?: string;
  price: number;
  billingCycle: BillingCycle;
  features?: string[];
  trialDays?: number;
}) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('subscription.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.subscriptionPlan.create({
    data: withTenantId({
      name: input.name,
      slug: input.slug,
      description: input.description,
      price: input.price,
      billing_cycle: input.billingCycle,
      features: input.features ? { features: input.features } : undefined,
      trial_days: input.trialDays ?? 0,
    }),
  });
  });}

export async function updatePlan(planId: number, data: {
  name?: string;
  description?: string;
  price?: number;
  isActive?: boolean;
  features?: string[];
}) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('subscription.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.subscriptionPlan.update({
    where: { id: planId },
    data: {
      ...(data.name ? { name: data.name } : {}),
      ...(data.description !== undefined ? { description: data.description } : {}),
      ...(data.price !== undefined ? { price: data.price } : {}),
      ...(data.isActive !== undefined ? { is_active: data.isActive } : {}),
      ...(data.features !== undefined ? { features: { features: data.features } } : {}),
    },
  });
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
        status: opts.skipCharge ? 'PAID' : 'PENDING',
        period_start: now,
        period_end: periodEnd,
      }),
    });

    // Trial periods don't charge
    if (plan.trial_days === 0 && !opts.skipCharge) {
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

    await tx.subscriptionInvoice.create({
      data: withTenantId({
        user_subscription_id: current.id,
        amount: newPlan.price,
        status: 'PENDING',
        period_start: now,
        period_end: periodEnd,
        metadata: { type: 'plan_change', from_plan: current.plan_id, refunded: refund },
      }),
    });

    await chargeFromWallet(tx, userId, current.id, Number(newPlan.price), `Plan change: ${current.plan.name} → ${newPlan.name}`);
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

export async function adminListSubscriptions(query: { page?: number; limit?: number; status?: SubscriptionStatus }) {
  // Module 22 — platform-wide admin subscription console.
  return withTenantContext(subscriptionPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const { page, limit, skip } = getPagination(query);
    const where = query.status ? { status: query.status } : {};
    const [items, total] = await Promise.all([
      prisma.userSubscription.findMany({
        where,
        include: { user: { select: { id: true, email: true, first_name: true, last_name: true } }, plan: true },
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
      }),
      prisma.userSubscription.count({ where }),
    ]);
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
