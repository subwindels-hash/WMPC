import { PrismaClient } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient();

// ============================================================
// Session 6 follow-up — Customer loyalty (Step 66)
// Points accrue on paid orders; tiered. Pure accrual/tier math is exported
// (unit-tested). Account is lazily created on first read.
// ============================================================

/** Points per currency unit spent (configurable later via platform settings). */
export const POINTS_PER_UNIT = 0.01; // 1 point per ₦100

/**
 * Compute points earned for a spend amount. Pure (unit-tested).
 * Floor at integer points; no fractional balances.
 */
export function pointsForSpend(amount: number): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.floor(amount * POINTS_PER_UNIT);
}

/**
 * Tier from lifetime points. Pure (unit-tested).
 * BRONZE < 1k, SILVER < 5k, GOLD < 20k, PLATINUM otherwise.
 */
export function tierForLifetime(lifetimePoints: number): string {
  if (lifetimePoints >= 20000) return 'PLATINUM';
  if (lifetimePoints >= 5000) return 'GOLD';
  if (lifetimePoints >= 1000) return 'SILVER';
  return 'BRONZE';
}

async function ensureAccount(userId: number) {
  let account = await prisma.loyaltyAccount.findUnique({ where: { user_id: userId } });
  if (!account) {
    account = await prisma.loyaltyAccount.create({ data: { user_id: userId } });
  }
  return account;
}

export async function getAccount(userId: number) {
  const account = await ensureAccount(userId);
  const expectedTier = tierForLifetime(account.lifetime_points);
  if (account.tier !== expectedTier) {
    await prisma.loyaltyAccount.update({ where: { user_id: userId }, data: { tier: expectedTier } });
    account.tier = expectedTier;
  }
  return account;
}

/** Accrue points for a paid order. Idempotent: skips if a PURCHASE tx for the order already exists. */
export async function accrueForOrder(userId: number, orderId: number, amount: number) {
  const existing = await prisma.loyaltyTransaction.findFirst({ where: { user_id: userId, order_id: orderId, reason: 'PURCHASE' } });
  if (existing) return existing; // idempotent

  const points = pointsForSpend(amount);
  if (points <= 0) return null;

  const account = await ensureAccount(userId);
  const newBalance = account.points_balance + points;
  const newLifetime = account.lifetime_points + points;
  const newTier = tierForLifetime(newLifetime);

  await prisma.$transaction([
    prisma.loyaltyAccount.update({
      where: { user_id: userId },
      data: { points_balance: newBalance, lifetime_points: newLifetime, tier: newTier },
    }),
    prisma.loyaltyTransaction.create({
      data: { user_id: userId, points, reason: 'PURCHASE', order_id: orderId, balance_after: newBalance },
    }),
  ]);

  return { points, balanceAfter: newBalance, tier: newTier };
}

export async function listTransactions(userId: number, limit = 20) {
  return prisma.loyaltyTransaction.findMany({
    where: { user_id: userId },
    orderBy: { created_at: 'desc' },
    take: Math.min(100, Math.max(1, limit)),
  });
}

/** Redeem points (debit). Throws if insufficient balance. */
export async function redeem(userId: number, points: number, reason = 'REDEMPTION') {
  const account = await ensureAccount(userId);
  if (points <= 0) throw createError(400, 'INVALID_POINTS', 'Points must be positive');
  if (account.points_balance < points) throw createError(400, 'INSUFFICIENT_POINTS', 'Not enough loyalty points');
  const newBalance = account.points_balance - points;
  await prisma.$transaction([
    prisma.loyaltyAccount.update({ where: { user_id: userId }, data: { points_balance: newBalance } }),
    prisma.loyaltyTransaction.create({ data: { user_id: userId, points: -points, reason, balance_after: newBalance } }),
  ]);
  return { balanceAfter: newBalance };
}
