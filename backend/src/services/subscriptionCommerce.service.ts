import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Session 15 Step 134 — Subscription Commerce Engine (enhanced)
// Weekly/monthly/quarterly/annual/custom billing, trials, subscription boxes, membership products; pause/resume/upgrade/downgrade, auto-renewal, billing retry, failed-payment recovery, usage-based billing, analytics.
// Reuses subscription.service.ts billing engine.
// ============================================================

export const BILLING_CYCLES = ['WEEKLY', 'MONTHLY', 'QUARTERLY', 'ANNUAL', 'CUSTOM'] as const;

export function nextBillingDate(current: Date, cycle: string, customDays?: number): Date {
  const next = new Date(current);
  switch (cycle) {
    case 'WEEKLY': next.setDate(next.getDate() + 7); break;
    case 'MONTHLY': next.setMonth(next.getMonth() + 1); break;
    case 'QUARTERLY': next.setMonth(next.getMonth() + 3); break;
    case 'ANNUAL': next.setFullYear(next.getFullYear() + 1); break;
    case 'CUSTOM': next.setDate(next.getDate() + (customDays ?? 30)); break;
    default: next.setMonth(next.getMonth() + 1);
  }
  return next;
}

export function calculateProrated(oldPrice: number, newPrice: number, daysRemaining: number, totalDays: number): number {
  if (totalDays === 0) return newPrice - oldPrice;
  const unused = (oldPrice / totalDays) * daysRemaining;
  const newCost = (newPrice / totalDays) * daysRemaining;
  return Math.round((newCost - unused) * 100) / 100;
}

export async function createBox(planId: number, input: { name: string; description?: string; items: Array<{ productId: number; quantity: number }>; price: number; billingCycle?: string }) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('subscriptionCommerce.service'), async (dbtx) => {
  const prisma = dbtx;

  const plan = await prisma.subscriptionPlan.findUnique({ where: { id: planId } });
  if (!plan) throw createError(404, 'NOT_FOUND', 'Plan not found');
  return prisma.subscriptionBox.create({
    data: withTenantId({
      plan_id: planId,
      name: input.name,
      description: input.description,
      items: input.items as any,
      price: input.price,
      billing_cycle: input.billingCycle ?? 'MONTHLY',
    }),
  });
  });}

export async function listBoxes(planId?: number) {
  const { catalogPlatformContext } = await import('./storefront.service.js');
  return withTenantContext(catalogPlatformContext(), (tx) =>
    tx.subscriptionBox.findMany({ where: planId ? { plan_id: planId } : {}, orderBy: { created_at: 'desc' } }),
  );
}

export async function recordUsage(subscriptionId: number, metric: string, quantity: number) {
  // Module 8/phase 2 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('subscriptionCommerce.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.subscriptionUsageRecord.create({ data: withTenantId({ subscription_id: subscriptionId, metric, quantity }) });
  });}

export async function usageSummary(subscriptionId: number) {
  const { resolveAdminReadContext } = await import('./admin.service.js');
  const records = await withTenantContext(resolveAdminReadContext(), (tx) =>
    tx.subscriptionUsageRecord.findMany({ where: { subscription_id: subscriptionId } }),
  );
  const map = new Map<string, number>();
  for (const r of records) {
    map.set(r.metric, (map.get(r.metric) ?? 0) + r.quantity);
  }
  return Array.from(map.entries()).map(([metric, total]) => ({ metric, total }));
}
