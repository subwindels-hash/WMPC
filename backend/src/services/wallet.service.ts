import { PrismaClient } from '@prisma/client';
import crypto from 'crypto';
import { createError } from '../middleware/errorHandler.js';

const prisma = new PrismaClient();

// ---- Ensure Wallet Exists ----

export async function ensureWallet(userId: number) {
  let wallet = await prisma.wallet.findUnique({ where: { user_id: userId } });
  if (!wallet) {
    wallet = await prisma.wallet.create({
      data: { user_id: userId },
    });
  }
  return wallet;
}

// ---- Get Wallet ----

export async function getWallet(userId: number) {
  const wallet = await ensureWallet(userId);
  return {
    id: wallet.id,
    userId: wallet.user_id,
    balance: wallet.balance,
    pendingBalance: wallet.pending_balance,
    frozenBalance: wallet.frozen_balance,
    availableBalance: Number(wallet.balance) - Number(wallet.frozen_balance),
    currency: wallet.currency,
    isFrozen: wallet.is_frozen,
    createdAt: wallet.created_at,
  };
}

// ---- Fund Wallet (deposit) ----

export async function fundWallet(
  userId: number,
  amount: number,
  reference?: string,
  description?: string
) {
  const wallet = await ensureWallet(userId);

  if (amount <= 0) {
    throw createError(400, 'INVALID_AMOUNT', 'Amount must be positive');
  }

  const balanceBefore = wallet.balance;
  const balanceAfter = Number(balanceBefore) + amount;
  const txReference = reference || `FUND-${crypto.randomUUID().slice(0, 12)}`;

  const transaction = await prisma.walletLedger.create({
    data: {
      wallet_id: wallet.id,
      type: 'CREDIT',
      category: 'DEPOSIT',
      amount,
      balance_before: balanceBefore,
      balance_after: balanceAfter,
      reference: txReference,
      description: description || 'Wallet funding',
      status: 'COMPLETED',
    },
  });

  await prisma.wallet.update({
    where: { id: wallet.id },
    data: { balance: balanceAfter },
  });

  // Audit log
  await prisma.auditLog.create({
    data: {
      user_id: userId,
      action_type: 'wallet_fund',
      entity_type: 'wallet',
      entity_id: wallet.id,
      metadata: { amount: amount.toString(), reference: txReference },
    },
  });

  return { wallet: { ...wallet, balance: balanceAfter }, transaction };
}

// ---- Withdraw from Wallet ----

export async function withdrawFromWallet(
  userId: number,
  amount: number,
  destination: string,
  reference?: string
) {
  const wallet = await ensureWallet(userId);

  if (wallet.is_frozen) {
    throw createError(400, 'WALLET_FROZEN', 'Wallet is frozen, withdrawals not allowed');
  }

  const availableBalance = Number(wallet.balance) - Number(wallet.frozen_balance);
  if (amount > availableBalance) {
    throw createError(400, 'INSUFFICIENT_BALANCE', `Insufficient balance. Available: ₦${availableBalance}`);
  }

  if (amount <= 0) {
    throw createError(400, 'INVALID_AMOUNT', 'Amount must be positive');
  }

  const balanceBefore = wallet.balance;
  const balanceAfter = Number(balanceBefore) - amount;
  const txReference = reference || `WDR-${crypto.randomUUID().slice(0, 12)}`;

  const transaction = await prisma.walletLedger.create({
    data: {
      wallet_id: wallet.id,
      type: 'DEBIT',
      category: 'WITHDRAWAL',
      amount,
      balance_before: balanceBefore,
      balance_after: balanceAfter,
      reference: txReference,
      description: `Withdrawal to ${destination}`,
      status: 'COMPLETED',
      metadata: { destination },
    },
  });

  await prisma.wallet.update({
    where: { id: wallet.id },
    data: { balance: balanceAfter },
  });

  return { wallet: { ...wallet, balance: balanceAfter }, transaction };
}

// ---- Pay from Wallet (for order) ----

export async function payFromWallet(
  customerId: number,
  vendorId: number,
  orderId: number,
  amount: number
) {
  const wallet = await ensureWallet(customerId);

  if (wallet.is_frozen) {
    throw createError(400, 'WALLET_FROZEN', 'Wallet is frozen');
  }

  const availableBalance = Number(wallet.balance) - Number(wallet.frozen_balance);
  if (amount > availableBalance) {
    throw createError(400, 'INSUFFICIENT_BALANCE', `Insufficient balance. Available: ₦${availableBalance}`);
  }

  // Debit customer wallet
  const customerBalanceBefore = wallet.balance;
  const customerBalanceAfter = Number(wallet.balance) - amount;

        await prisma.$transaction(async (tx: any) => {
    // Debit customer
    await tx.wallet.update({
      where: { id: wallet.id },
      data: {
        balance: customerBalanceAfter,
        pending_balance: Number(wallet.pending_balance) + amount, // In escrow
      },
    });

    await tx.walletLedger.create({
      data: {
        wallet_id: wallet.id,
        type: 'DEBIT',
        category: 'PURCHASE',
        amount,
        balance_before: customerBalanceBefore,
        balance_after: customerBalanceAfter,
        reference: `PAY-${orderId}-${Date.now()}`,
        description: `Payment for order #${orderId}`,
        related_user_id: vendorId,
        related_entity: 'order',
        related_entity_id: orderId,
        status: 'COMPLETED',
      },
    });
  });

  return { success: true, newBalance: customerBalanceAfter };
}

// ---- Get Transaction History ----

export async function getTransactionHistory(
  userId: number,
  page = 1,
  limit = 20,
  category?: string
) {
  const wallet = await ensureWallet(userId);
  const skip = (page - 1) * limit;

  const where: any = { wallet_id: wallet.id };
  if (category) where.category = category;

  const [transactions, total] = await Promise.all([
    prisma.walletLedger.findMany({
      where,
      skip,
      take: limit,
      orderBy: { created_at: 'desc' },
    }),
    prisma.walletLedger.count({ where }),
  ]);

  return {
    transactions,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

// ---- Freeze/Unfreeze Wallet (admin) ----

export async function freezeWallet(
  adminId: number,
  userId: number,
  reason: string
) {
  const wallet = await ensureWallet(userId);

  const updated = await prisma.wallet.update({
    where: { id: wallet.id },
    data: {
      is_frozen: true,
      frozen_reason: reason,
      frozen_by: adminId,
      frozen_at: new Date(),
    },
  });

  await prisma.auditLog.create({
    data: {
      user_id: adminId,
      action_type: 'wallet_freeze',
      entity_type: 'wallet',
      entity_id: wallet.id,
      metadata: { targetUserId: userId, reason },
    },
  });

  return updated;
}

export async function unfreezeWallet(
  adminId: number,
  userId: number,
  reason: string
) {
  const wallet = await ensureWallet(userId);

  const updated = await prisma.wallet.update({
    where: { id: wallet.id },
    data: {
      is_frozen: false,
      frozen_reason: null,
      frozen_by: null,
      frozen_at: null,
    },
  });

  await prisma.auditLog.create({
    data: {
      user_id: adminId,
      action_type: 'wallet_unfreeze',
      entity_type: 'wallet',
      entity_id: wallet.id,
      metadata: { targetUserId: userId, reason },
    },
  });

  return updated;
}

// ---- Get Wallet Stats (admin) ----

export async function getWalletStats() {
  const [totalBalance, totalPending, totalFrozen, walletCount] = await Promise.all([
    prisma.wallet.aggregate({ _sum: { balance: true } }),
    prisma.wallet.aggregate({ _sum: { pending_balance: true } }),
    prisma.wallet.aggregate({
      where: { is_frozen: true },
      _sum: { frozen_balance: true },
    }),
    prisma.wallet.count(),
  ]);

  return {
    totalBalance: totalBalance._sum.balance || 0,
    totalPending: totalPending._sum.pending_balance || 0,
    totalFrozen: totalFrozen._sum.frozen_balance || 0,
    walletCount,
  };
}
