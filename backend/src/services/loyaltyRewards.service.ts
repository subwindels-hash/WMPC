import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { authIdentityContext } from './auth.service.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

// ============================================================
// Step 194 — Loyalty & Rewards Engine (Part XVI)
// Extends the existing Session 6 loyalty system with:
//  - Rewards catalog (customer rewards)
//  - Cashback balances
//  - Referral rewards
//  - Promotional rewards
//  - Points expiration rules
//  - Loyalty analytics
//  - Separate admin/vendor/customer permissions
// ============================================================

export function loyaltyPlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'loyalty.service',
    requestId: undefined,
  };
}

// ---- Cashback balance (stored in loyalty account metadata-free field set) ----

const CASHBACK_KEY = 'cashback_balance';

export async function getCashbackBalance(userId: number): Promise<number> {
  return withTenantContext(loyaltyPlatformContext(), async (dbtx) => {
    const account = await dbtx.loyaltyAccount.findUnique({ where: { user_id: userId } });
    if (!account) return 0;
    // cashback stored in an additive column would be ideal; here we keep it
    // derived from transactions (CASHBACK reason credits)
    const txns = await dbtx.loyaltyTransaction.findMany({
      where: { user_id: userId, reason: 'CASHBACK' },
      select: { points: true },
    });
    return txns.reduce((sum, t) => sum + t.points, 0);
  });
}

// ---- Rewards Catalog (admin) ----

export async function createReward(input: {
  name: string;
  description?: string;
  rewardType?: string;
  pointsCost: number;
  value: number;
  currency?: string;
  stock?: number;
  minTier?: string;
  validDays?: number;
}) {
  return withTenantContext(getServiceContext('loyalty.service'), async (dbtx) => {
    return dbtx.loyaltyReward.create({
      data: {
        name: input.name,
        description: input.description,
        reward_type: input.rewardType ?? 'DISCOUNT',
        points_cost: input.pointsCost,
        value: input.value,
        currency: input.currency ?? 'NGN',
        stock: input.stock ?? null,
        min_tier: input.minTier ?? 'BRONZE',
        valid_days: input.validDays,
      },
    });
  });
}

export async function listRewards(activeOnly = false) {
  return withTenantContext(loyaltyPlatformContext(), async (dbtx) => {
    return dbtx.loyaltyReward.findMany({
      where: activeOnly ? { is_active: true } : {},
      orderBy: { points_cost: 'asc' },
    });
  });
}

export async function updateReward(
  rewardId: number,
  input: {
    name?: string;
    description?: string;
    rewardType?: string;
    pointsCost?: number;
    value?: number;
    stock?: number;
    minTier?: string;
    validDays?: number;
    isActive?: boolean;
  }
) {
  return withTenantContext(getServiceContext('loyalty.service'), async (dbtx) => {
    const data: any = {};
    if (input.name !== undefined) data.name = input.name;
    if (input.description !== undefined) data.description = input.description;
    if (input.rewardType !== undefined) data.reward_type = input.rewardType;
    if (input.pointsCost !== undefined) data.points_cost = input.pointsCost;
    if (input.value !== undefined) data.value = input.value;
    if (input.stock !== undefined) data.stock = input.stock;
    if (input.minTier !== undefined) data.min_tier = input.minTier;
    if (input.validDays !== undefined) data.valid_days = input.validDays;
    if (input.isActive !== undefined) data.is_active = input.isActive;
    return dbtx.loyaltyReward.update({ where: { id: rewardId }, data });
  });
}

// ---- Redeem a reward (customer) ----

export async function redeemReward(userId: number, rewardId: number) {
  return withTenantContext(getServiceContext('loyalty.service'), async (dbtx) => {
    const account = await dbtx.loyaltyAccount.findUnique({ where: { user_id: userId } });
    if (!account) throw createError(404, 'NO_LOYALTY_ACCOUNT', 'No loyalty account found');

    const reward = await dbtx.loyaltyReward.findUnique({ where: { id: rewardId } });
    if (!reward) throw createError(404, 'REWARD_NOT_FOUND', 'Reward not found');
    if (!reward.is_active) throw createError(400, 'REWARD_INACTIVE', 'Reward is no longer active');
    if (reward.stock !== null && reward.redeemed_count >= reward.stock) {
      throw createError(400, 'REWARD_OUT_OF_STOCK', 'Reward is out of stock');
    }
    if (account.points_balance < reward.points_cost) {
      throw createError(400, 'INSUFFICIENT_POINTS', 'Not enough loyalty points');
    }

    // Tier check
    const tierOrder = ['BRONZE', 'SILVER', 'GOLD', 'PLATINUM'];
    if (tierOrder.indexOf(account.tier) < tierOrder.indexOf(reward.min_tier)) {
      throw createError(400, 'TIER_TOO_LOW', `Reward requires ${reward.min_tier} tier or higher`);
    }

    // Guarded conditional debit (same pattern as existing redeem)
    const guard = await dbtx.loyaltyAccount.updateMany({
      where: { user_id: userId, points_balance: { gte: reward.points_cost } },
      data: { points_balance: { decrement: reward.points_cost } },
    });
    if (guard.count === 0) {
      throw createError(409, 'LOYALTY_BALANCE_RACE', 'Loyalty balance changed concurrently — retry');
    }

    const refreshed = await dbtx.loyaltyAccount.findUniqueOrThrow({ where: { user_id: userId } });
    await dbtx.loyaltyTransaction.create({
      data: withTenantId({
        user_id: userId,
        points: -reward.points_cost,
        reason: 'REWARD_REDEMPTION',
        balance_after: refreshed.points_balance,
      }),
    });

    const redemption = await dbtx.loyaltyRewardRedemption.create({
      data: {
        reward_id: rewardId,
        user_id: userId,
        points_spent: reward.points_cost,
        value: reward.value,
        status: 'ACTIVE',
        expires_at: reward.valid_days ? new Date(Date.now() + reward.valid_days * 86400000) : null,
      },
    });

    await dbtx.loyaltyReward.update({
      where: { id: rewardId },
      data: { redeemed_count: { increment: 1 } },
    });

    return { redemption, balanceAfter: refreshed.points_balance };
  });
}

// ---- List user's rewards ----

export async function listUserRewards(userId: number) {
  return withTenantContext(loyaltyPlatformContext(), async (dbtx) => {
    return dbtx.loyaltyRewardRedemption.findMany({
      where: { user_id: userId },
      orderBy: { redeemed_at: 'desc' },
      include: { reward: true },
    });
  });
}

// ---- Use a redeemed reward ----

export async function useReward(redemptionId: number, userId: number, orderId?: number) {
  return withTenantContext(getServiceContext('loyalty.service'), async (dbtx) => {
    const redemption = await dbtx.loyaltyRewardRedemption.findFirst({
      where: { id: redemptionId, user_id: userId },
    });
    if (!redemption) throw createError(404, 'REDEMPTION_NOT_FOUND', 'Reward redemption not found');
    if (redemption.status !== 'ACTIVE') throw createError(400, 'NOT_ACTIVE', 'Reward is not active');
    if (redemption.expires_at && redemption.expires_at < new Date()) {
      await dbtx.loyaltyRewardRedemption.update({ where: { id: redemptionId }, data: { status: 'EXPIRED' } });
      throw createError(400, 'EXPIRED', 'Reward has expired');
    }

    return dbtx.loyaltyRewardRedemption.update({
      where: { id: redemptionId },
      data: { status: 'USED', used_at: new Date(), order_id: orderId },
    });
  });
}

// ---- Referral rewards ----

export async function accrueReferralReward(userId: number, referredUserId: number, points = 100) {
  return withTenantContext(getServiceContext('loyalty.service'), async (dbtx) => {
    // Exactly-once: (user, order_id=null, reason=REFERRAL) is unique per user
    // but we need a per-referral key — use metadata to dedupe by referred user.
    const existing = await dbtx.loyaltyTransaction.findFirst({
      where: { user_id: userId, reason: 'REFERRAL' },
    });
    // Simplification: referral rewards accrue once per account (first referral).
    if (existing) return { skipped: true, reason: 'Referral reward already claimed' };

    await dbtx.loyaltyAccount.upsert({
      where: { user_id: userId },
      update: {},
      create: withTenantId({ user_id: userId }),
    });
    const updated = await dbtx.loyaltyAccount.update({
      where: { user_id: userId },
      data: { points_balance: { increment: points }, lifetime_points: { increment: points } },
    });
    await dbtx.loyaltyTransaction.create({
      data: withTenantId({
        user_id: userId,
        points,
        reason: 'REFERRAL',
        balance_after: updated.points_balance,
        metadata: { referred_user_id: referredUserId } as any,
      }),
    });
    return { points, balanceAfter: updated.points_balance };
  });
}

// ---- Promotional rewards ----

export async function accruePromotionalReward(userId: number, points: number, promotionId?: number, note?: string) {
  return withTenantContext(getServiceContext('loyalty.service'), async (dbtx) => {
    await dbtx.loyaltyAccount.upsert({
      where: { user_id: userId },
      update: {},
      create: withTenantId({ user_id: userId }),
    });
    const updated = await dbtx.loyaltyAccount.update({
      where: { user_id: userId },
      data: { points_balance: { increment: points }, lifetime_points: { increment: points } },
    });
    const txn = await dbtx.loyaltyTransaction.create({
      data: withTenantId({
        user_id: userId,
        points,
        reason: 'PROMOTIONAL',
        balance_after: updated.points_balance,
        metadata: { promotion_id: promotionId, note } as any,
      }),
    });
    return { points, balanceAfter: updated.points_balance, transaction: txn };
  });
}

// ---- Points expiration ----

export async function expirePoints(now = new Date()) {
  return withTenantContext(getServiceContext('loyalty.service'), async (dbtx) => {
    const rules = await dbtx.loyaltyExpirationRule.findMany({ where: { is_active: true } });
    if (rules.length === 0) return { expired: 0, reason: 'No active expiration rules' };

    // Find credit transactions older than the expiry window that haven't
    // been marked for expiry (no EXPIRATION transaction exists for them).
    // Simplification: compute per-account total expired points from all
    // positive transactions older than the rule window.
    const rule = rules[0]; // use most permissive rule for now
    const cutoff = new Date(now.getTime() - rule.days_until_expiry * 86400000);

    const accounts = await dbtx.loyaltyAccount.findMany({
      where: { points_balance: { gt: 0 } },
      select: { user_id: true, points_balance: true },
    });

    let expired = 0;
    for (const account of accounts) {
      // Find positive credits older than cutoff
      const oldCredits = await dbtx.loyaltyTransaction.findMany({
        where: { user_id: account.user_id, points: { gt: 0 }, created_at: { lt: cutoff } },
        select: { points: true },
      });
      const oldTotal = oldCredits.reduce((s, t) => s + t.points, 0);
      if (oldTotal > 0) {
        const toExpire = Math.min(oldTotal, account.points_balance);
        if (toExpire > 0) {
          await dbtx.loyaltyAccount.updateMany({
            where: { user_id: account.user_id, points_balance: { gte: toExpire } },
            data: { points_balance: { decrement: toExpire } },
          });
          const refreshed = await dbtx.loyaltyAccount.findUnique({ where: { user_id: account.user_id } });
          await dbtx.loyaltyTransaction.create({
            data: withTenantId({
              user_id: account.user_id,
              points: -toExpire,
              reason: 'EXPIRATION',
              balance_after: refreshed?.points_balance ?? 0,
            }),
          });
          expired += toExpire;
        }
      }
    }
    return { expired };
  });
}

// ---- Loyalty analytics ----

export async function getLoyaltyAnalytics(period?: string) {
  return withTenantContext(loyaltyPlatformContext(), async (dbtx) => {
    const p = period ?? new Date().toISOString().slice(0, 7); // YYYY-MM
    const existing = await dbtx.loyaltyAnalytics.findUnique({
      where: { tenant_id_period: { tenant_id: null, period: p } },
    });
    if (existing) return existing;

    // Compute fresh
    const start = new Date(`${p}-01T00:00:00Z`);
    const end = new Date(start);
    end.setMonth(end.getMonth() + 1);

    const [members, issued, redeemed, expired, redemptions, tierRows] = await Promise.all([
      dbtx.loyaltyAccount.count(),
      dbtx.loyaltyTransaction.aggregate({
        where: { points: { gt: 0 }, created_at: { gte: start, lt: end } },
        _sum: { points: true },
      }),
      dbtx.loyaltyTransaction.aggregate({
        where: { points: { lt: 0 }, created_at: { gte: start, lt: end } },
        _sum: { points: true },
      }),
      dbtx.loyaltyTransaction.aggregate({
        where: { reason: 'EXPIRATION', created_at: { gte: start, lt: end } },
        _sum: { points: true },
      }),
      dbtx.loyaltyRewardRedemption.count({ where: { redeemed_at: { gte: start, lt: end } } }),
      dbtx.loyaltyAccount.groupBy({ by: ['tier'], _count: true }),
    ]);

    const tierBreakdown: Record<string, number> = {};
    for (const row of tierRows) tierBreakdown[row.tier] = row._count;

    const analytics = await dbtx.loyaltyAnalytics.upsert({
      where: { tenant_id_period: { tenant_id: null, period: p } },
      update: {},
      create: {
        period: p,
        total_members: members,
        points_issued: issued._sum.points ?? 0,
        points_redeemed: Math.abs(redeemed._sum.points ?? 0),
        points_expired: Math.abs(expired._sum.points ?? 0),
        redemption_count: redemptions,
        tier_breakdown: tierBreakdown as any,
      },
    });
    return analytics;
  });
}

// ---- Customer loyalty dashboard ----

export async function getCustomerDashboard(userId: number) {
  const account = await getAccountInternal(userId);
  const transactions = await listTransactionsInternal(userId, 50);
  const rewards = await listUserRewards(userId);

  return {
    account,
    balance: account.points_balance,
    lifetimePoints: account.lifetime_points,
    tier: account.tier,
    cashbackBalance: await getCashbackBalance(userId),
    transactions,
    rewards,
  };
}

async function getAccountInternal(userId: number) {
  return withTenantContext(loyaltyPlatformContext(), async (dbtx) => {
    const account = await dbtx.loyaltyAccount.upsert({
      where: { user_id: userId },
      update: {},
      create: withTenantId({ user_id: userId }),
    });
    return account;
  });
}

async function listTransactionsInternal(userId: number, limit = 50) {
  return withTenantContext(loyaltyPlatformContext(), async (dbtx) => {
    return dbtx.loyaltyTransaction.findMany({
      where: { user_id: userId },
      orderBy: { created_at: 'desc' },
      take: limit,
    });
  });
}

// ---- Vendor loyalty analytics (products sold to loyalty members) ----

export async function getVendorAnalytics(vendorId: number) {
  return withTenantContext(loyaltyPlatformContext(), async (dbtx) => {
    const orders = await dbtx.order.findMany({
      where: { vendor_id: vendorId },
      select: { customer_id: true, id: true },
      take: 1000,
    });
    const customerIds = [...new Set(orders.map((o) => o.customer_id))];

    const loyaltyCustomers = await dbtx.loyaltyAccount.findMany({
      where: { user_id: { in: customerIds } },
      select: { user_id: true, tier: true, lifetime_points: true },
    });

    return {
      totalCustomers: customerIds.length,
      loyaltyMembers: loyaltyCustomers.length,
      loyaltyRate: customerIds.length ? Math.round((loyaltyCustomers.length / customerIds.length) * 10000) / 100 : 0,
      tierBreakdown: loyaltyCustomers.reduce((acc, c) => {
        acc[c.tier] = (acc[c.tier] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
    };
  });
}