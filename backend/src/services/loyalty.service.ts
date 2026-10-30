import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext, requestTenantForUser } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { authIdentityContext } from './auth.service.js';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient(prismaClientOptions());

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

// ------------------------------------------------------------------
// Module 24 (2026-08-12) — Loyalty read posture.
// Loyalty accounts/transactions are the USER's OWN data served to
// header-less clients (mobile, API): reads resolve the caller's OWN
// tenant (record-derived via authIdentityContext, module-12 doctrine)
// — a NULL GUC would return zero rows post-FORCE.
// ------------------------------------------------------------------
export function loyaltyUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'loyalty.user',
    requestId: undefined,
  };
}

export async function resolveLoyaltyUserTenant(userId: number): Promise<number | null> {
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
  // Module 24 — the user's OWN account under the user's OWN tenant.
  return withTenantContext(loyaltyUserContext(await resolveLoyaltyUserTenant(userId)), async (dbtx) => {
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
  // Module 24 — the user's OWN transactions under the user's OWN tenant.
  return withTenantContext(loyaltyUserContext(await resolveLoyaltyUserTenant(userId)), async (dbtx) => {
    const prisma = dbtx;
    return prisma.loyaltyTransaction.findMany({
      where: { user_id: userId },
      orderBy: { created_at: 'desc' },
      take: Math.min(100, Math.max(1, limit)),
    });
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
