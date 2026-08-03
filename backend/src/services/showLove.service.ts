import { PrismaClient } from '@prisma/client';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient();

// ============================================================
// Session 8 — Show Love (Step 92)
// Like/follow products & vendors + monetary gifting via wallet (reuses the
// existing SHOW_LOVE wallet category — double-entry in a transaction).
// ============================================================

// ---- Likes ----

export async function likeProduct(userId: number, productId: number) {
  return prisma.productLike.upsert({
    where: { user_id_product_id: { user_id: userId, product_id: productId } },
    update: {},
    create: { user_id: userId, product_id: productId },
  });
}

export async function unlikeProduct(userId: number, productId: number) {
  await prisma.productLike.deleteMany({ where: { user_id: userId, product_id: productId } });
  return { unliked: true };
}

export async function productLikeCount(productId: number) {
  return prisma.productLike.count({ where: { product_id: productId } });
}

// ---- Follows ----

export async function followVendor(userId: number, vendorId: number) {
  if (userId === vendorId) throw createError(400, 'INVALID_INPUT', 'You cannot follow yourself');
  return prisma.vendorFollow.upsert({
    where: { user_id_vendor_id: { user_id: userId, vendor_id: vendorId } },
    update: {},
    create: { user_id: userId, vendor_id: vendorId },
  });
}

export async function unfollowVendor(userId: number, vendorId: number) {
  await prisma.vendorFollow.deleteMany({ where: { user_id: userId, vendor_id: vendorId } });
  return { unfollowed: true };
}

export async function vendorFollowerCount(vendorId: number) {
  return prisma.vendorFollow.count({ where: { vendor_id: vendorId } });
}

// ---- Monetary gifting ----

/**
 * Send "Show Love" money from one user's wallet to another. Double-entry via a
 * single transaction: debit sender (SHOW_LOVE), credit recipient (SHOW_LOVE),
 * record a ShowLovePayment, and best-effort notify the recipient.
 */
export async function sendLove(input: {
  fromUserId: number;
  toUserId: number;
  productId?: number;
  amount: number;
  message?: string;
}) {
  if (input.fromUserId === input.toUserId) throw createError(400, 'INVALID_INPUT', 'You cannot send love to yourself');
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw createError(400, 'INVALID_AMOUNT', 'Amount must be positive');
  }
  if (input.toUserId === undefined) throw createError(400, 'INVALID_RECIPIENT', 'A registered recipient is required');

  const senderWallet = await prisma.wallet.findUnique({ where: { user_id: input.fromUserId } });
  if (!senderWallet) throw createError(404, 'WALLET_NOT_FOUND', 'Sender wallet not found');
  if (senderWallet.is_frozen) throw createError(400, 'WALLET_FROZEN', 'Sender wallet is frozen');
  const available = Number(senderWallet.balance) - Number(senderWallet.frozen_balance);
  if (input.amount > available) throw createError(400, 'INSUFFICIENT_BALANCE', `Insufficient balance. Available: ₦${available}`);

  const recipientWallet = await prisma.wallet.upsert({
    where: { user_id: input.toUserId },
    update: {},
    create: { user_id: input.toUserId },
  });

  const senderBefore = Number(senderWallet.balance);
  const senderAfter = senderBefore - input.amount;
  const recipientBefore = Number(recipientWallet.balance);
  const recipientAfter = recipientBefore + input.amount;
  const ref = `LOVE-${input.fromUserId}-${Date.now()}`;

  await prisma.$transaction([
    prisma.wallet.update({ where: { id: senderWallet.id }, data: { balance: senderAfter } }),
    prisma.wallet.update({ where: { id: recipientWallet.id }, data: { balance: recipientAfter } }),
    prisma.walletLedger.create({
      data: {
        wallet_id: senderWallet.id, type: 'DEBIT', category: 'SHOW_LOVE', amount: input.amount,
        balance_before: senderBefore, balance_after: senderAfter, reference: ref,
        description: input.message ? `Show Love: ${input.message.slice(0, 80)}` : 'Show Love', related_user_id: input.toUserId,
      },
    }),
    prisma.walletLedger.create({
      data: {
        wallet_id: recipientWallet.id, type: 'CREDIT', category: 'SHOW_LOVE', amount: input.amount,
        balance_before: recipientBefore, balance_after: recipientAfter, reference: `${ref}-in`,
        description: 'You received Show Love', related_user_id: input.fromUserId,
      },
    }),
    prisma.showLovePayment.create({
      data: {
        from_user_id: input.fromUserId, to_user_id: input.toUserId, product_id: input.productId,
        amount: input.amount, message: input.message, wallet_ref: ref,
      },
    }),
  ]);

  // Best-effort notify
  try {
    const { notify } = await import('./notification.service.js');
    await notify(input.toUserId, { type: 'PROMOTION', title: 'You received Show Love! 💝', body: input.message || undefined });
  } catch { /* non-fatal */ }

  return { sent: true, reference: ref, senderBalanceAfter: senderAfter };
}

export async function listLoveReceived(userId: number) {
  return prisma.showLovePayment.findMany({
    where: { to_user_id: userId },
    orderBy: { created_at: 'desc' },
    take: 50,
  });
}
