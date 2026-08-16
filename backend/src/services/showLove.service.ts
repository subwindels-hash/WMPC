import { PrismaClient } from '@prisma/client';
import { prismaClientOptions } from '../config/prismaAdapter.js';
import { withTenantId, withTenantContext, getServiceContext } from '../config/database.js';
import type { RequestContext } from '../config/database.js';
import { createError } from '../middleware/errorHandler.js';
import { debitWalletInTx, creditWalletInTx } from './wallet.service.js';
import { authIdentityContext } from './auth.service.js';

const prisma = new PrismaClient(prismaClientOptions());

// ------------------------------------------------------------------
// Module 36 (2026-08-12) — Show Love read posture.
// productLikeCount / vendorFollowerCount are PUBLIC by-id mall
// counts (any tenant's likes/follows must show on the product /
// vendor page). listLoveReceived is the USER's OWN gift inbox
// served to header-less clients (record-derived tenant,
// module-12 doctrine).
// ------------------------------------------------------------------
export function showLovePlatformContext(): RequestContext {
  return {
    tenantId: null,
    userId: null,
    platformRole: 'SUPER_ADMIN',
    tenantRole: null,
    serviceIdentity: 'showLove.public',
    requestId: undefined,
  };
}

export function showLoveUserContext(tenantId: number | null): RequestContext {
  return {
    tenantId,
    userId: null,
    platformRole: tenantId === null ? 'SUPER_ADMIN' : null,
    tenantRole: null,
    serviceIdentity: 'showLove.user',
    requestId: undefined,
  };
}

export async function resolveShowLoveUserTenant(userId: number): Promise<number | null> {
  const u = await withTenantContext(authIdentityContext(), async (dbtx) =>
    dbtx.user.findUnique({ where: { id: userId }, select: { tenant_id: true } }),
  );
  return u?.tenant_id ?? null;
}

// ============================================================
// Session 8 — Show Love (Step 92)
// Like/follow products & vendors + monetary gifting via wallet (reuses the
// existing SHOW_LOVE wallet category — double-entry in a transaction).
// ============================================================

// ---- Likes ----

export async function likeProduct(userId: number, productId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('showLove.service'), async (dbtx) => {
  const prisma = dbtx;

  return prisma.productLike.upsert({
    where: { user_id_product_id: { user_id: userId, product_id: productId } },
    update: {},
    create: withTenantId({ user_id: userId, product_id: productId }),
  });
  });}

export async function unlikeProduct(userId: number, productId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('showLove.service'), async (dbtx) => {
  const prisma = dbtx;

  await prisma.productLike.deleteMany({ where: { user_id: userId, product_id: productId } });
  return { unliked: true };
  });}

export async function productLikeCount(productId: number) {
  // Module 36 — public by-product-id mall count.
  return withTenantContext(showLovePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.productLike.count({ where: { product_id: productId } });
  });
}

// ---- Follows ----

export async function followVendor(userId: number, vendorId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('showLove.service'), async (dbtx) => {
  const prisma = dbtx;

  if (userId === vendorId) throw createError(400, 'INVALID_INPUT', 'You cannot follow yourself');
  return prisma.vendorFollow.upsert({
    where: { user_id_vendor_id: { user_id: userId, vendor_id: vendorId } },
    update: {},
    create: withTenantId({ user_id: userId, vendor_id: vendorId }),
  });
  });}

export async function unfollowVendor(userId: number, vendorId: number) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('showLove.service'), async (dbtx) => {
  const prisma = dbtx;

  await prisma.vendorFollow.deleteMany({ where: { user_id: userId, vendor_id: vendorId } });
  return { unfollowed: true };
  });}

export async function vendorFollowerCount(vendorId: number) {
  // Module 36 — public by-vendor-id mall count.
  return withTenantContext(showLovePlatformContext(), async (dbtx) => {
    const prisma = dbtx;
    return prisma.vendorFollow.count({ where: { vendor_id: vendorId } });
  });
}

// ---- Monetary gifting ----

/**
 * Deterministic ledger/show-love reference. Idempotent when the caller
 * supplies a stable `idempotencyKey` (client retry → exact replay); otherwise
 * a unique per-send reference (epoch-ms) is used. Pure (unit-tested).
 */
export function loveReference(fromUserId: number, toUserId: number, idempotencyKey?: string, now = Date.now()): string {
  return idempotencyKey ? `LOVE-${fromUserId}-${idempotencyKey}` : `LOVE-${fromUserId}-${toUserId}-${now}`;
}

/**
 * Send "Show Love" money from one user's wallet to another. Double-entry via a
 * single transaction: guarded conditional debit of the sender (409 BALANCE_RACE
 * on a lost race), atomic credit of the recipient, immutable SHOW_LOVE ledger
 * legs on both wallets, a ShowLovePayment record, and a best-effort notify.
 * Deep Batch 2 (Session 8): the previous implementation wrote absolute stale
 * balances unconditionally — concurrent sends could lose money. Idempotent on
 * `idempotencyKey` via the unique ShowLovePayment.wallet_ref (replay returns
 * the original payment, never a second transfer).
 */
export async function sendLove(input: {
  fromUserId: number;
  toUserId: number;
  productId?: number;
  amount: number;
  message?: string;
  idempotencyKey?: string;
}) {
  // Module 8/phase 4 (FORCE-RLS adoption): run inside a GUC-scoped
  // tenant transaction. `prisma` below is shadowed onto the scoped tx.
  return withTenantContext(getServiceContext('showLove.service'), async (dbtx) => {
  const prisma = dbtx;

  if (input.fromUserId === input.toUserId) throw createError(400, 'INVALID_INPUT', 'You cannot send love to yourself');
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw createError(400, 'INVALID_AMOUNT', 'Amount must be positive');
  }
  if (input.toUserId === undefined) throw createError(400, 'INVALID_RECIPIENT', 'A registered recipient is required');

  const reference = loveReference(input.fromUserId, input.toUserId, input.idempotencyKey);

  // Idempotent replay: same sender + idempotency key → original payment, no second charge.
  if (input.idempotencyKey) {
    const existing = await prisma.showLovePayment.findUnique({ where: { wallet_ref: reference } });
    if (existing) return { sent: false, replayed: true, reference, paymentId: existing.id };
  }

  const senderWallet = await prisma.wallet.findUnique({ where: { user_id: input.fromUserId } });
  if (!senderWallet) throw createError(404, 'WALLET_NOT_FOUND', 'Sender wallet not found');
  const recipientWallet = await prisma.wallet.upsert({
    where: { user_id: input.toUserId },
    update: {},
    create: { user_id: input.toUserId },
  });

  const { payment } = await (async (tx) => {
    // Guarded conditional debit — exactly one winner across concurrent sends.
    await debitWalletInTx(tx, senderWallet.id, input.amount, reference, {
      category: 'SHOW_LOVE',
      description: input.message ? `Show Love: ${input.message.slice(0, 80)}` : 'Show Love',
      relatedUserId: input.toUserId,
      metadata: { contra: 'show_love_payable' },
    });
    await creditWalletInTx(tx, recipientWallet.id, input.amount, `${reference}-in`, {
      category: 'SHOW_LOVE',
      description: 'You received Show Love',
      relatedUserId: input.fromUserId,
      metadata: { contra: 'show_love_receivable' },
    });
    const created = await tx.showLovePayment.create({
      data: withTenantId({
        from_user_id: input.fromUserId,
        to_user_id: input.toUserId,
        product_id: input.productId,
        amount: input.amount,
        message: input.message,
        wallet_ref: reference,
      }),
    });
    return { payment: created };
  })(dbtx);

  // Best-effort notify
  try {
    const { notify } = await import('./notification.service.js');
    await notify(input.toUserId, { type: 'PROMOTION', title: 'You received Show Love! 💝', body: input.message || undefined });
  } catch { /* non-fatal */ }

  return { sent: true, replayed: false, reference, paymentId: payment.id };
  });}

export async function listLoveReceived(userId: number) {
  // Module 36 — the user's OWN received gifts under the user's OWN tenant.
  return withTenantContext(showLoveUserContext(await resolveShowLoveUserTenant(userId)), async (dbtx) => {
    const prisma = dbtx;
    return prisma.showLovePayment.findMany({
      where: { to_user_id: userId },
      orderBy: { created_at: 'desc' },
      take: 50,
    });
  });
}
