import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, withFreshTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { authIdentityContext } from './auth.service.js';
import { createError } from '../middleware/errorHandler.js';
import { scheduleWebsiteContentSync } from './websiteContentIndex.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 33 (2026-08-12) — Coupons / Flash Sales / Promotions read posture.
// GET /promotions is PUBLIC (active incentives across the mall).
// validateAndApply is a by-id checkout seam (promotion id is the
// credential). promotionAnalytics is a platform-wide admin console.
// Slug uniqueness spans the mall; nested uniqueSlug from createPromotion
// reuses the outer tenant tx.
// ------------------------------------------------------------------
export function promotionPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'promotion.public',
    requestId: undefined,
  };
}

async function resolvePromotionCreator(actorId: number, requestedScope?: string, requestedScopeId?: number) {
  const actor = await withFreshTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: actorId }, select: { tenant_id: true, role: { select: { name: true } } } }),
  );
  if (!actor) throw createError(403, 'PROMOTION_CREATOR_NOT_FOUND', 'Promotion creator was not found');

  const role = actor.role.name;
  if (role === 'VENDOR') {
    if (actor.tenant_id == null) {
      throw createError(403, 'VENDOR_TENANT_REQUIRED', 'Vendor account is not associated with a tenant');
    }
    if (requestedScope && requestedScope !== 'VENDOR') {
      throw createError(403, 'PROMOTION_SCOPE_FORBIDDEN', 'Vendors can only create promotions for their own vendor catalog');
    }
    if (requestedScopeId !== undefined && requestedScopeId !== actorId) {
      throw createError(403, 'PROMOTION_SCOPE_FORBIDDEN', 'Vendors can only target their own vendor catalog');
    }
    return {
      context: {
        tenantId: actor.tenant_id,
        userId: actorId,
        platformRole: null,
        tenantRole: 'VENDOR',
        serviceIdentity: 'promotion.vendor',
        requestId: undefined,
      } satisfies RequestContext,
      scope: 'VENDOR',
      scopeId: actorId,
    };
  }

  if (role === 'SUPER_ADMIN') {
    return {
      context: {
        ...promotionPlatformContext(),
        userId: actorId,
        serviceIdentity: 'promotion.admin',
      },
      scope: requestedScope ?? 'GLOBAL',
      scopeId: requestedScopeId,
    };
  }

  if (role === 'ADMIN') {
    if (actor.tenant_id == null) {
      throw createError(403, 'ADMIN_TENANT_REQUIRED', 'Tenant administrator is not associated with a tenant');
    }
    return {
      context: {
        tenantId: actor.tenant_id,
        userId: actorId,
        platformRole: null,
        tenantRole: 'ADMIN',
        serviceIdentity: 'promotion.admin',
        requestId: undefined,
      } satisfies RequestContext,
      scope: requestedScope ?? 'GLOBAL',
      scopeId: requestedScopeId,
    };
  }

  throw createError(403, 'PROMOTION_CREATOR_FORBIDDEN', 'This role cannot create promotions');
}

// ============================================================
// Session 15 Step 130 — Promotion & Marketing Engine
// % / fixed / BOGO / mix-match / bundle / volume / tiered / category / brand / vendor / customer-group / happy_hour / holiday / birthday / anniversary / first-purchase / referral / cashback / free-shipping / free-gift
// AI recommends promos, predicts performance, suggests discount %, detects coupon abuse, calculates ROI.
// Reuses Coupon/FlashSale math from Session 6.
// ============================================================

export const PROMOTION_TYPES = [
  'PERCENTAGE', 'FIXED', 'BOGO', 'MIX_MATCH', 'BUNDLE', 'VOLUME', 'TIERED',
  'CATEGORY', 'BRAND', 'VENDOR', 'CUSTOMER_GROUP', 'HAPPY_HOUR', 'HOLIDAY',
  'BIRTHDAY', 'ANNIVERSARY', 'FIRST_PURCHASE', 'REFERRAL', 'CASHBACK', 'FREE_SHIPPING', 'FREE_GIFT'
] as const;

export function slugifyPromo(name: string): string {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 80);
}

export function calculateDiscount(base: number, promotion: { discount_type: string; discount_value: number; type?: string }, quantity = 1): number {
  const val = Number(promotion.discount_value);
  switch (promotion.discount_type) {
    case 'PERCENTAGE':
      return Math.round((base * (val / 100)) * 100) / 100;
    case 'FIXED':
      return Math.min(base, val);
    case 'BOGO':
      // Buy X get Y free logic simplified: every 2nd item free for BOGO
      if (quantity >= 2) return Math.round((base / quantity) * Math.floor(quantity / 2) * 100) / 100;
      return 0;
    case 'FREE_SHIPPING':
      return 0; // shipping handled separately
    case 'FREE_GIFT':
      return 0;
    default:
      return Math.min(base, val);
  }
}

export function validatePromotion(promo: { is_active: boolean; starts_at?: Date | null; ends_at?: Date | null; usage_limit?: number | null; used_count: number; conditions?: any }, now = new Date(), userUsage = 0): { valid: boolean; reason?: string } {
  if (!promo.is_active) return { valid: false, reason: 'Promotion inactive' };
  if (promo.starts_at && new Date(promo.starts_at) > now) return { valid: false, reason: 'Not started' };
  if (promo.ends_at && new Date(promo.ends_at) < now) return { valid: false, reason: 'Expired' };
  if (promo.usage_limit !== null && promo.usage_limit !== undefined && promo.used_count >= promo.usage_limit) return { valid: false, reason: 'Usage limit reached' };
  // conditions check (min_spend, min_qty, etc.) handled separately
  return { valid: true };
}

export function detectAbuse(usages: Array<{ user_id: number; created_at: Date }>, windowMinutes = 60, threshold = 5): { abused: boolean; count: number } {
  const now = Date.now();
  const recent = usages.filter(u => now - new Date(u.created_at).getTime() < windowMinutes * 60_000);
  return { abused: recent.length >= threshold, count: recent.length };
}

/**
 * Cold-start heuristic used when a promotion type has no usage history yet.
 * Kept as the documented fallback for `predictPerformanceFromHistory`.
 */
export function predictPerformance(promo: { type: string; discount_value: number; scope: string }): { predicted_performance: number; suggested_discount: number } {
  // Prior (no history): BOGO/FREE_SHIPPING convert well; large discounts lift
  // short-term performance but hurt ROI.
  let base = 50;
  if (['BOGO', 'FREE_SHIPPING', 'FREE_GIFT'].includes(promo.type)) base += 20;
  if (['CATEGORY', 'BRAND'].includes(promo.scope)) base += 10;
  if (Number(promo.discount_value) > 50) base += 5; // high discount drives short-term performance but hurts ROI
  const predicted = Math.min(95, base);
  const suggested = Math.min(90, Math.max(5, Number(promo.discount_value) * 0.8));
  return { predicted_performance: predicted, suggested_discount: Math.round(suggested * 100) / 100 };
}

/**
 * History-weighted performance prediction.
 *
 * `predictPerformance` is a fixed prior — it returns the same number for a
 * promotion type forever, regardless of how that type has actually performed
 * on this marketplace. This blends the prior with observed outcomes for
 * comparable past promotions, so the estimate improves as evidence arrives.
 *
 * Pure and unit-tested: the caller supplies the observations, so this function
 * has no database dependency and its behaviour is fully determined.
 *
 * Blending: confidence in the observed mean grows with sample size
 * (`n / (n + K)`, K = 5). With no observations it returns the prior exactly,
 * preserving existing behaviour for cold-start promotions.
 */
export const HISTORY_CONFIDENCE_K = 5;

export function predictPerformanceFromHistory(
  promo: { type: string; discount_value: number; scope: string },
  history: Array<{ revenue: number; discountCost: number; marketingCost?: number; redemptions: number }> = [],
): { predicted_performance: number; suggested_discount: number; basis: 'prior' | 'blended'; sampleSize: number } {
  const prior = predictPerformance(promo);
  const usable = history.filter((h) => h.redemptions > 0 && h.revenue >= 0);
  if (usable.length === 0) {
    return { ...prior, basis: 'prior', sampleSize: 0 };
  }

  // Score each past promotion 0..100 from its realised ROI.
  const scores = usable.map((h) => {
    const roi = calculateROI(h.revenue, h.discountCost, h.marketingCost ?? 0);
    // ROI of 0% -> 50, +100% -> 75, -100% -> 25 (bounded, monotonic).
    return Math.max(0, Math.min(100, 50 + roi / 4));
  });
  const observedMean = scores.reduce((a, b) => a + b, 0) / scores.length;

  const weight = usable.length / (usable.length + HISTORY_CONFIDENCE_K);
  const blended = prior.predicted_performance * (1 - weight) + observedMean * weight;

  // Steer the suggested discount toward what actually produced returns.
  const avgRoi = usable.reduce((sum, h) => sum + calculateROI(h.revenue, h.discountCost, h.marketingCost ?? 0), 0) / usable.length;
  let suggested = prior.suggested_discount;
  if (avgRoi < 0) suggested = Math.max(5, suggested * 0.75);       // losing money — discount less
  else if (avgRoi > 100) suggested = Math.min(90, suggested * 1.1); // strong returns — room to push

  return {
    predicted_performance: Math.round(blended * 100) / 100,
    suggested_discount: Math.round(suggested * 100) / 100,
    basis: 'blended',
    sampleSize: usable.length,
  };
}

export function calculateROI(revenue: number, discountCost: number, marketingCost: number): number {
  if (discountCost + marketingCost === 0) return 0;
  return Math.round(((revenue - discountCost - marketingCost) / (discountCost + marketingCost)) * 100 * 100) / 100;
}

export async function createPromotion(input: { name: string; type?: string; discountType?: string; discountValue: number; scope?: string; scopeId?: number; conditions?: Record<string, unknown>; startsAt?: string; endsAt?: string; usageLimit?: number; createdBy?: number }) {
  if (!Number.isInteger(input.createdBy) || !input.createdBy || input.createdBy <= 0) {
    throw createError(401, 'UNAUTHORIZED', 'Authenticated promotion creator is required');
  }
  const creator = await resolvePromotionCreator(input.createdBy, input.scope, input.scopeId);
  return withTenantContext(creator.context, async (dbtx) => {
    const slugBase = slugifyPromo(input.name) || 'promotion';
    let slug = slugBase;
    let i = 1;
    // Slugs are globally unique across the marketplace. A fresh platform
    // transaction is required; a nested withTenantContext would reuse the
    // creator's tenant GUC and miss rows from other tenants.
    while (await withFreshTenantContext(promotionPlatformContext(), async (platformTx) =>
      platformTx.promotion.findUnique({ where: { slug }, select: { id: true } }),
    )) {
      slug = `${slugBase}-${i++}`;
    }

    const perf = predictPerformance({
      type: input.type ?? 'PERCENTAGE',
      discount_value: input.discountValue,
      scope: creator.scope,
    });
    const promo = await dbtx.promotion.create({
      data: withTenantId({
        name: input.name,
        slug,
        type: input.type ?? 'PERCENTAGE',
        discount_type: input.discountType ?? 'PERCENTAGE',
        discount_value: input.discountValue,
        scope: creator.scope,
        scope_id: creator.scopeId,
        conditions: (input.conditions ?? {}) as any,
        starts_at: input.startsAt ? new Date(input.startsAt) : undefined,
        ends_at: input.endsAt ? new Date(input.endsAt) : undefined,
        usage_limit: input.usageLimit,
        created_by: input.createdBy,
        predicted_performance: perf.predicted_performance,
        roi: 0,
      }),
    });
    // Requirements #3/#7: a promotion becomes customer-visible the moment it is
    // created, so index it now instead of waiting up to 2 minutes for a sweep.
    // An inactive promotion is staged as UNPUBLISH, never as live content.
    scheduleWebsiteContentSync({ entityType: 'PROMOTION', entityId: promo.id, action: promo.is_active ? 'UPSERT' : 'UNPUBLISH', tenantId: promo.tenant_id ?? null });
    return promo;
  });
}

export async function listPromotions(activeOnly = false) {
  // Module 33 — public promotion listing spans the mall.
  return withTenantContext(promotionPlatformContext(), async (dbtx) => {
    return dbtx.promotion.findMany({ where: activeOnly ? { is_active: true } : {}, orderBy: { created_at: 'desc' }, take: 100 });
  });
}

export async function listMyPromotions(actorId: number) {
  const creator = await resolvePromotionCreator(actorId);
  return withTenantContext(creator.context, async (dbtx) =>
    dbtx.promotion.findMany({ where: { created_by: actorId }, orderBy: { created_at: 'desc' }, take: 100 }),
  );
}

/**
 * Session 15 Deep Batch 2 — decide whether a promotion applies at checkout.
 * Pure (unit-tested): an in-window, active promotion whose scope matches the
 * order is applied ONCE — deterministic promotion codes are preferred, and a
 * promotion that is exhausted/inactive/out-of-window is skipped (never fails
 * the order — promotions are incentives, not constraints; coupons remain the
 * hard-fail discount surface).
 */
export function promotionApplies(
  promo: { is_active: boolean; starts_at?: Date | null; ends_at?: Date | null; usage_limit?: number | null; used_count: number },
  now = new Date()
): { applies: boolean; reason?: string } {
  if (!promo.is_active) return { applies: false, reason: 'inactive' };
  if (promo.starts_at && new Date(promo.starts_at) > now) return { applies: false, reason: 'not_started' };
  if (promo.ends_at && new Date(promo.ends_at) < now) return { applies: false, reason: 'expired' };
  if (promo.usage_limit != null && promo.used_count >= promo.usage_limit) return { applies: false, reason: 'exhausted' };
  return { applies: true };
}

export async function validateAndApply(promotionId: number, userId: number, baseAmount: number, quantity = 1) {
  // Module 33 — by-id checkout seam (promotion id is the credential).
  return withTenantContext(promotionPlatformContext(), async (dbtx) => {
  const prisma = dbtx;
  const promo = await prisma.promotion.findUnique({ where: { id: promotionId } });
  if (!promo) throw createError(404, 'NOT_FOUND', 'Promotion not found');
  const validation = validatePromotion(promo);
  if (!validation.valid) throw createError(400, 'INVALID_PROMOTION', validation.reason!);
  const discount = calculateDiscount(baseAmount, { discount_type: promo.discount_type, discount_value: Number(promo.discount_value), type: promo.type }, quantity);
  // Abuse check
  const usages = await prisma.promotionUsage.findMany({ where: { promotion_id: promotionId, user_id: userId }, orderBy: { created_at: 'desc' }, take: 20 });
  const abuse = detectAbuse(usages as any);
  if (abuse.abused) throw createError(429, 'ABUSE_DETECTED', `Too many redemptions (${abuse.count}) in short window`);
  return { promotion: promo, discount, finalAmount: Math.max(0, Math.round((baseAmount - discount) * 100) / 100) };
  });
}

// ---- Full Marketing Engine extensions ----
// Campaign readiness: audience resolution, notification dispatch, analytics
// and scheduled lifecycle. Reuses Campaign/Notification/Analytics tables.

export interface PromotionCampaignInput {
  name: string;
  promotionId?: number;
  segment?: 'ALL_CUSTOMERS' | 'ALL_VENDORS' | 'ALL' | string;
  channel?: 'IN_APP' | 'EMAIL' | 'SMS' | 'PUSH';
  subject: string;
  body?: string;
  scheduledAt?: Date;
}

export async function createPromotionCampaign(actorId: number, input: PromotionCampaignInput) {
  const { createCampaign } = await import('./campaign.service.js');
  return createCampaign(actorId, {
    name: input.name,
    segment: input.segment ?? 'ALL_CUSTOMERS',
    channel: (input.channel ?? 'IN_APP') as any,
    notificationType: 'PROMOTION' as any,
    subject: input.subject,
    body: input.body,
    scheduledAt: input.scheduledAt,
    promotionId: input.promotionId as any,
  });
}

export async function activateScheduledPromotions(now = new Date()) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('promotion.service'), async (dbtx) => {
  const prisma = dbtx;

  const activated = await prisma.promotion.findMany({
    where: { starts_at: { lte: now }, is_active: true },
    select: { id: true },
  });
  await prisma.promotion.updateMany({
    where: { id: { in: activated.map((p) => p.id) } },
    data: { is_active: true },
  });
  const expired = await prisma.promotion.findMany({
    where: { ends_at: { lt: now }, is_active: true },
    select: { id: true },
  });
  await prisma.promotion.updateMany({
    where: { id: { in: expired.map((p) => p.id) } },
    data: { is_active: false },
  });
  // Expiry is the mirror image of publishing: an ended promotion must leave
  // customer retrieval at once, not at the next sweep.
  for (const row of activated) scheduleWebsiteContentSync({ entityType: 'PROMOTION', entityId: row.id, action: 'UPSERT', tenantId: null });
  for (const row of expired) scheduleWebsiteContentSync({ entityType: 'PROMOTION', entityId: row.id, action: 'UNPUBLISH', tenantId: null });
  return { activated: activated.length, expired: expired.length };
  });}

export async function promotionAnalytics(promotionId: number) {
  // Module 33 — admin analytics console is platform-wide.
  return withTenantContext(promotionPlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    const [promotion, usages, orders, revenueRows] = await Promise.all([
    prisma.promotion.findUnique({ where: { id: promotionId } }),
    prisma.promotionUsage.findMany({ where: { promotion_id: promotionId } }),
    prisma.order.count({ where: { promotion_id: promotionId } }),
    prisma.order.aggregate({
      where: { promotion_id: promotionId, status: { in: ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'COMPLETED'] } },
      _sum: { total_amount: true },
      _count: true,
    }),
  ]);
  if (!promotion) throw createError(404, 'NOT_FOUND', 'Promotion not found');
  const discountCost = usages.reduce((sum, u) => sum + Number(u.discount_applied), 0);
  const revenue = Number(revenueRows._sum?.total_amount ?? 0);
  return {
    promotionId,
    name: promotion.name,
    usageCount: usages.length,
    orderCount: orders,
    paidOrderCount: revenueRows._count,
    discountCost,
    revenue,
    roi: calculateROI(revenue, discountCost, 0),
    abuseScore: promotion.abuse_score,
  };
  });
}
