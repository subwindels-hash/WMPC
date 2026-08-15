import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import crypto from 'crypto';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Step 195 — Affiliate & Referral Commerce (Part XVI)
// Extends the existing Step 14 affiliate system with:
//  - Affiliate registration/approval workflow (dedicated profiles)
//  - Marketplace-wide affiliate programs
//  - Referral lifecycle tracking (view → cart → purchase → verified)
//  - Flexible commission rules (percent/fixed/tiered)
//  - Fraud detection (self-referral, same-IP, velocity)
//  - Affiliate dashboard analytics
// ============================================================

export function affiliateGrowthPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'affiliateGrowth.service',
    requestId: undefined,
  };
}

// ---- Registration & Approval ----

export async function registerAffiliate(userId: number, input: {
  referralCode?: string;
  payoutPreference?: string;
  bankDetails?: Record<string, unknown>;
}) {
  return withTenantContext(getServiceContext('affiliate.service'), async (dbtx) => {
    const existing = await dbtx.affiliateProfile.findUnique({ where: { user_id: userId } });
    if (existing) throw createError(409, 'ALREADY_REGISTERED', 'You are already registered as an affiliate');

    // Generate a unique personal referral code
    const code = input.referralCode?.toUpperCase() ?? `WIND-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

    return dbtx.affiliateProfile.create({
      data: withTenantId({
        user_id: userId,
        status: 'PENDING',
        referral_code: code,
        payout_preference: input.payoutPreference,
        bank_details: (input.bankDetails ?? {}) as any,
      }),
    });
  });
}

export async function getMyAffiliateProfile(userId: number) {
  return withTenantContext(affiliateGrowthPlatformContext(), async (dbtx) => {
    const profile = await dbtx.affiliateProfile.findUnique({ where: { user_id: userId } });
    return profile ?? null;
  });
}

export async function adminListAffiliates(query: { page?: number; limit?: number; status?: string }) {
  const page = query.page || 1;
  const limit = query.limit || 20;
  const skip = (page - 1) * limit;

  return withTenantContext(affiliateGrowthPlatformContext(), async (dbtx) => {
    const where: any = {};
    if (query.status) where.status = query.status;

    const [items, total] = await Promise.all([
      dbtx.affiliateProfile.findMany({
        where,
        include: { user: { select: { id: true, email: true, first_name: true, last_name: true } } },
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
      }),
      dbtx.affiliateProfile.count({ where }),
    ]);
    return { items, total, page, limit };
  });
}

export async function adminApproveAffiliate(affiliateProfileId: number, approverId: number) {
  return withTenantContext(getServiceContext('affiliate.service'), async (dbtx) => {
    const profile = await dbtx.affiliateProfile.findUnique({ where: { id: affiliateProfileId } });
    if (!profile) throw createError(404, 'NOT_FOUND', 'Affiliate profile not found');

    return dbtx.affiliateProfile.update({
      where: { id: affiliateProfileId },
      data: { status: 'ACTIVE', approved_by: approverId, approved_at: new Date() },
    });
  });
}

export async function adminRejectAffiliate(affiliateProfileId: number, reason: string) {
  return withTenantContext(getServiceContext('affiliate.service'), async (dbtx) => {
    return dbtx.affiliateProfile.update({
      where: { id: affiliateProfileId },
      data: { status: 'REJECTED', rejection_reason: reason },
    });
  });
}

// ---- Marketplace-wide programs ----

export async function createMarketplaceProgram(input: {
  name: string;
  description?: string;
  commissionRate: number;
  commissionType?: string;
  minPayout?: number;
  validationDays?: number;
}) {
  return withTenantContext(getServiceContext('affiliate.service'), async (dbtx) => {
    return dbtx.marketplaceAffiliateProgram.create({
      data: {
        name: input.name,
        description: input.description,
        commission_rate: input.commissionRate,
        commission_type: input.commissionType ?? 'PERCENT',
        min_payout: input.minPayout ?? 1000,
        validation_days: input.validationDays ?? 7,
      },
    });
  });
}

export async function listMarketplacePrograms(activeOnly = true) {
  return withTenantContext(affiliateGrowthPlatformContext(), async (dbtx) => {
    return dbtx.marketplaceAffiliateProgram.findMany({
      where: activeOnly ? { is_active: true } : {},
      orderBy: { created_at: 'desc' },
    });
  });
}

// ---- Commission rules ----

export async function createCommissionRule(input: {
  name: string;
  commissionType: string;
  rate: number;
  minOrderAmount?: number;
  maxOrderAmount?: number;
  tierMinSales?: number;
  productId?: number;
  categoryId?: number;
  vendorId?: number;
  priority?: number;
}) {
  return withTenantContext(getServiceContext('affiliate.service'), async (dbtx) => {
    return dbtx.affiliateCommissionRule.create({
      data: {
        name: input.name,
        commission_type: input.commissionType,
        rate: input.rate,
        min_order_amount: input.minOrderAmount,
        max_order_amount: input.maxOrderAmount,
        tier_min_sales: input.tierMinSales,
        product_id: input.productId,
        category_id: input.categoryId,
        vendor_id: input.vendorId,
        priority: input.priority ?? 100,
      },
    });
  });
}

export async function listCommissionRules() {
  return withTenantContext(affiliateGrowthPlatformContext(), async (dbtx) => {
    return dbtx.affiliateCommissionRule.findMany({
      where: { is_active: true },
      orderBy: { priority: 'asc' },
    });
  });
}

/** Resolve the applicable commission rate for an order (most specific rule wins). */
export async function resolveCommissionRate(input: {
  orderAmount: number;
  productId?: number;
  categoryId?: number;
  vendorId?: number;
  affiliateTotalSales?: number;
}): Promise<{ rate: number; type: string; ruleId: number | null }> {
  return withTenantContext(affiliateGrowthPlatformContext(), async (dbtx) => {
    const rules = await dbtx.affiliateCommissionRule.findMany({
      where: { is_active: true },
      orderBy: { priority: 'asc' },
    });

    // Find best matching rule: product-specific > category > vendor > global
    for (const rule of rules) {
      if (rule.min_order_amount && input.orderAmount < Number(rule.min_order_amount)) continue;
      if (rule.max_order_amount && input.orderAmount > Number(rule.max_order_amount)) continue;
      if (rule.tier_min_sales && (input.affiliateTotalSales ?? 0) < rule.tier_min_sales) continue;
      if (rule.product_id && rule.product_id !== input.productId) continue;
      if (rule.category_id && rule.category_id !== input.categoryId) continue;
      if (rule.vendor_id && rule.vendor_id !== input.vendorId) continue;

      return { rate: Number(rule.rate), type: rule.commission_type, ruleId: rule.id };
    }

    // Fall back to marketplace program default
    const program = await dbtx.marketplaceAffiliateProgram.findFirst({
      where: { is_active: true },
      orderBy: { created_at: 'desc' },
    });
    if (program) {
      return { rate: Number(program.commission_rate), type: program.commission_type, ruleId: null };
    }

    return { rate: 5, type: 'PERCENT', ruleId: null }; // 5% default
  });
}

// ---- Referral lifecycle tracking ----

export async function trackConversionStage(input: {
  referralId: number;
  stage: 'PRODUCT_VIEW' | 'ADD_TO_CART' | 'PURCHASE' | 'VERIFIED_CONVERSION';
  productId?: number;
  orderId?: number;
  amount?: number;
  metadata?: Record<string, unknown>;
}) {
  return withTenantContext(getServiceContext('affiliate.service'), async (dbtx) => {
    // Dedupe: same referral + stage + product only tracked once
    const existing = await dbtx.affiliateConversionStage.findFirst({
      where: {
        referral_id: input.referralId,
        stage: input.stage,
        ...(input.productId ? { product_id: input.productId } : {}),
      },
    });
    if (existing) return existing;

    return dbtx.affiliateConversionStage.create({
      data: withTenantId({
        referral_id: input.referralId,
        stage: input.stage,
        product_id: input.productId,
        order_id: input.orderId,
        amount: input.amount,
        metadata: (input.metadata ?? {}) as any,
      }),
    });
  });
}

export async function getReferralLifecycle(referralId: number) {
  return withTenantContext(affiliateGrowthPlatformContext(), async (dbtx) => {
    const referral = await dbtx.affiliateReferral.findUnique({
      where: { id: referralId },
      include: {
        link: { include: { program: true, affiliate: { select: { id: true, email: true } } } },
        conversion_stages: { orderBy: { created_at: 'asc' } },
      },
    });
    if (!referral) throw createError(404, 'NOT_FOUND', 'Referral not found');
    return referral;
  });
}

// ---- Fraud detection ----

export async function detectReferralFraud(input: {
  referralId: number;
  affiliateUserId: number;
  referredUserId: number | null;
  ipAddress?: string;
  deviceFingerprint?: string;
}): Promise<{ flagged: boolean; flags: string[]; riskScore: number }> {
  const flags: string[] = [];
  let riskScore = 0;

  // 1. Self-referral: affiliate referred themselves
  if (input.referredUserId && input.referredUserId === input.affiliateUserId) {
    flags.push('SELF_REFERRAL');
    riskScore += 80;
  }

  return withTenantContext(affiliateGrowthPlatformContext(), async (dbtx) => {
    // 2. Same IP as affiliate
    if (input.ipAddress) {
      const affiliateLogins = await dbtx.loginActivity.findMany({
        where: { user_id: input.affiliateUserId, ip_address: input.ipAddress, success: true },
        take: 1,
      });
      if (affiliateLogins.length > 0) {
        flags.push('SAME_IP');
        riskScore += 50;
      }
    }

    // 3. Velocity: affiliate has many referrals in a short window
    const recentReferrals = await dbtx.affiliateReferral.count({
      where: {
        link: { affiliate_id: input.affiliateUserId },
        created_at: { gte: new Date(Date.now() - 3600000) }, // last hour
      },
    });
    if (recentReferrals > 10) {
      flags.push('VELOCITY');
      riskScore += 40;
    }

    // 4. Referred user has no other activity (fresh account)
    if (input.referredUserId) {
      const referredOrders = await dbtx.order.count({ where: { customer_id: input.referredUserId } });
      const referredViews = await dbtx.productView.count({ where: { user_id: input.referredUserId } });
      if (referredOrders === 0 && referredViews === 0) {
        flags.push('UNUSUAL_PATTERN');
        riskScore += 30;
      }
    }

    // Record the flag if any detected
    if (flags.length > 0) {
      await dbtx.affiliateFraudFlag.create({
        data: withTenantId({
          referral_id: input.referralId,
          affiliate_id: input.affiliateUserId,
          flag_type: flags[0],
          detail: flags.join(', '),
          risk_score: Math.min(riskScore, 100),
        }),
      });
    }

    return { flagged: flags.length > 0, flags, riskScore: Math.min(riskScore, 100) };
  });
}

// ---- Affiliate dashboard analytics ----

export async function getAffiliateDashboard(userId: number) {
  return withTenantContext(affiliateGrowthPlatformContext(), async (dbtx) => {
    const profile = await dbtx.affiliateProfile.findUnique({ where: { user_id: userId } });
    if (!profile) throw createError(404, 'NOT_REGISTERED', 'Register as an affiliate first');

    const [links, referrals, payouts, clicks, conversions] = await Promise.all([
      dbtx.affiliateLink.findMany({ where: { affiliate_id: userId }, include: { program: true }, take: 50 }),
      dbtx.affiliateReferral.findMany({
        where: { link: { affiliate_id: userId } },
        include: { link: { include: { program: true } }, conversion_stages: true },
        orderBy: { created_at: 'desc' },
        take: 100,
      }),
      dbtx.affiliatePayout.findMany({ where: { affiliate_id: userId }, orderBy: { created_at: 'desc' }, take: 50 }),
      dbtx.affiliateLink.aggregate({ where: { affiliate_id: userId }, _sum: { click_count: true } }),
      dbtx.affiliateReferral.count({ where: { link: { affiliate_id: userId }, status: 'APPROVED' } }),
    ]);

    const totalClicks = Number(clicks._sum.click_count ?? 0);
    const pendingEarnings = referrals
      .filter((r) => r.status === 'PENDING')
      .reduce((sum, r) => sum + Number(r.commission_amount), 0);
    const approvedEarnings = referrals
      .filter((r) => r.status === 'APPROVED')
      .reduce((sum, r) => sum + Number(r.commission_amount), 0);
    const conversionRate = totalClicks > 0 ? Math.round((conversions / totalClicks) * 10000) / 100 : 0;

    // Stage breakdown
    const stageCounts: Record<string, number> = {};
    for (const ref of referrals) {
      for (const stage of ref.conversion_stages) {
        stageCounts[stage.stage] = (stageCounts[stage.stage] ?? 0) + 1;
      }
    }

    return {
      profile,
      stats: {
        totalClicks,
        totalConversions: conversions,
        conversionRate,
        pendingEarnings,
        approvedEarnings,
        totalEarnings: Number(profile.total_earnings),
        payoutCount: payouts.length,
      },
      links,
      referrals,
      payouts,
      funnel: stageCounts,
    };
  });
}

// ---- Approve commission after validation period ----

export async function processCommissionApprovals(now = new Date()) {
  return withTenantContext(getServiceContext('affiliate.service'), async (dbtx) => {
    const programs = await dbtx.marketplaceAffiliateProgram.findMany({ where: { is_active: true } });
    const validationDays = programs[0]?.validation_days ?? 7;

    const cutoff = new Date(now.getTime() - validationDays * 86400000);
    const pending = await dbtx.affiliateReferral.findMany({
      where: { status: 'PENDING', created_at: { lt: cutoff } },
      include: { link: { include: { affiliate: true } } },
    });

    let approved = 0;
    for (const referral of pending) {
      // Check for fraud flags before approving
      const fraudFlags = await dbtx.affiliateFraudFlag.count({
        where: { referral_id: referral.id, status: { in: ['OPEN', 'INVESTIGATING', 'CONFIRMED'] } },
      });
      if (fraudFlags > 0) continue; // hold if flagged

      await dbtx.affiliateReferral.update({
        where: { id: referral.id },
        data: { status: 'APPROVED', approved_at: now },
      });

      // Update affiliate earnings
      const affiliateId = referral.link.affiliate_id;
      await dbtx.affiliateProfile.update({
        where: { user_id: affiliateId },
        data: {
          pending_earnings: { decrement: referral.commission_amount },
          total_earnings: { increment: referral.commission_amount },
          lifetime_conversions: { increment: 1 },
        },
      }).catch(() => null); // profile may not exist (legacy affiliates)

      approved += 1;
    }
    return { approved, held: pending.length - approved };
  });
}