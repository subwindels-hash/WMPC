import { PrismaClient } from '@prisma/client';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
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
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('loyalty.service'), async (dbtx) => {
  const prisma = dbtx;

  // Deep Batch 2 (Session 6): upsert — two first-time writers can no longer
  // race-create (the old find-then-create threw P2002 on the loser).
  return prisma.loyaltyAccount.upsert({
    where: { user_id: userId },
    update: {},
    create: withTenantId({ user_id: userId }),
  });
  });}

export async function getAccount(userId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('loyalty.service'), async (dbtx) => {
  const prisma = dbtx;

  const account = await ensureAccount(userId);
  const expectedTier = tierForLifetime(account.lifetime_points);
  if (account.tier !== expectedTier) {
    await prisma.loyaltyAccount.update({ where: { user_id: userId }, data: { tier: expectedTier } });
    account.tier = expectedTier;
  }
  return account;
  });}

function isUniqueViolation(err: unknown): boolean {
  return (err as { code?: string }).code === 'P2002';
}

/**
 * Accrue points for a paid order. Deep Batch 2 (Session 6): the idempotency
 * contract is enforced by the DB, not a racy read — loyalty_idem_key makes
 * the second concurrent credit roll back and replay as "already accrued".
 * Called from wallet checkout AND the gateway settle chain (winner-only via
 * the conditional PENDING→PAID transition), so each paid order accrues once.
 */
export async function accrueForOrder(userId: number, orderId: number, amount: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('loyalty.service'), async (dbtx) => {
  const prisma = dbtx;

  const existing = await prisma.loyaltyTransaction.findFirst({ where: { user_id: userId, order_id: orderId, reason: 'PURCHASE' } });
  if (existing) return existing; // fast-path replay

  const points = pointsForSpend(amount);
  if (points <= 0) return null;

  try {
    return await (async (tx) => {
      await tx.loyaltyAccount.upsert({
        where: { user_id: userId },
        update: {},
        create: withTenantId({ user_id: userId }),
      });
      // Atomic increment — no stale-read math; tier chains from post-state.
      const updated = await tx.loyaltyAccount.update({
        where: { user_id: userId },
        data: { points_balance: { increment: points }, lifetime_points: { increment: points } },
      });
      const newBalance = updated.points_balance;
      const newLifetime = updated.lifetime_points;
      const newTier = tierForLifetime(newLifetime);
      if (newTier !== updated.tier) {
        await tx.loyaltyAccount.update({ where: { user_id: userId }, data: { tier: newTier } });
      }
      await tx.loyaltyTransaction.create({
        data: withTenantId({ user_id: userId, points, reason: 'PURCHASE', order_id: orderId, balance_after: newBalance }),
      });
      return { points, balanceAfter: newBalance, tier: newTier };
    })(dbtx);
  } catch (err) {
    if (isUniqueViolation(err)) {
      // Exactly-once: a concurrent accrual for this order already landed.
      return prisma.loyaltyTransaction.findFirst({ where: { user_id: userId, order_id: orderId, reason: 'PURCHASE' } });
    }
    throw err;
  }
  });}

export async function listTransactions(userId: number, limit = 20) {
  return prisma.loyaltyTransaction.findMany({
    where: { user_id: userId },
    orderBy: { created_at: 'desc' },
    take: Math.min(100, Math.max(1, limit)),
  });
}

/**
 * Redeem points (debit). Deep Batch 2 (Session 6): S2-pattern guarded
 * conditional debit — the balance invariant lives in the WHERE clause, so
 * two concurrent redeems cannot both pass (no more double-spend). A lost
 * race is a documented 409 retry signal.
 */
export async function redeem(userId: number, points: number, reason = 'REDEMPTION') {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('loyalty.service'), async (dbtx) => {
  const prisma = dbtx;

  const account = await ensureAccount(userId);
  if (points <= 0) throw createError(400, 'INVALID_POINTS', 'Points must be positive');
  if (account.points_balance < points) throw createError(400, 'INSUFFICIENT_POINTS', 'Not enough loyalty points');

  return (async (tx) => {
    const guard = await tx.loyaltyAccount.updateMany({
      where: { user_id: userId, points_balance: { gte: points } },
      data: { points_balance: { decrement: points } },
    });
    if (guard.count === 0) {
      throw createError(409, 'LOYALTY_BALANCE_RACE', 'Loyalty balance changed concurrently — retry the redemption');
    }
    const refreshed = await tx.loyaltyAccount.findUniqueOrThrow({ where: { user_id: userId } });
    await tx.loyaltyTransaction.create({
      data: withTenantId({ user_id: userId, points: -points, reason, balance_after: refreshed.points_balance }),
    });
    return { balanceAfter: refreshed.points_balance };
  })(dbtx);
  });}
