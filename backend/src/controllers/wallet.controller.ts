import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import crypto from 'crypto';
import * as walletService from '../services/wallet.service.js';
import { paymentUserContext, resolvePaymentUserTenant } from '../services/paymentGateway.service.js';
import { withTenantContext } from '../config/database.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

// ---- Get Own Wallet ----

export async function getMyWallet(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const wallet = await walletService.getWallet(req.user.userId);
    successResponse(res, wallet);
  } catch (error) {
    next(error);
  }
}

// ---- Fund Own Wallet ----
// Deep Batch 2 (Session 5) — this endpoint NEVER mints unbacked money.
// Funding a wallet requires proof of payment: a gateway reference for an
// order-less PaymentTransaction owned by the caller that is already settled
// SUCCESS (Session 3 chain). Unproven amounts are rejected 400; re-posting a
// proven reference replays idempotently via the Session-2 reference contract.
// New top-ups start at POST /payments/initialize (gateway redirect).

const fundSchema = z.object({
  amount: z.number().positive().optional(),
  reference: z.string().min(6),
  description: z.string().optional(),
});

const redeemGiftCardSchema = z.object({
  code: z.string().min(4).max(80).optional(),
  card_id: z.number().int().positive().optional(),
  pin: z.string().min(4).max(8).optional(),
  amount: z.number().positive().optional(),
  country: z.string().length(2).optional(),
  idempotency_key: z.string().min(8).max(128).optional(),
});

/**
 * Credit the signed-in account wallet from a WMPC Gift Card.
 * The caller presents either the redemption code (bearer / owned card) or an
 * owned card id. Value moves through the existing gift-card and wallet ledgers.
 */
export async function redeemGiftCard(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = redeemGiftCardSchema.parse(req.body ?? {});
    const hasCode = Boolean(data.code?.trim());
    const hasCardId = data.card_id != null;
    if (hasCode === hasCardId) {
      throw createError(400, 'GIFT_CARD_REDEEM_TARGET', 'Provide either a gift card code or a card_id');
    }
    const key = String(
      (typeof req.headers['idempotency-key'] === 'string' ? req.headers['idempotency-key'] : undefined)
      ?? data.idempotency_key
      ?? `gc-wallet-${crypto.randomBytes(8).toString('hex')}`,
    ).trim();
    const store = await import('../services/giftCardStore.service.js');
    const result = hasCode
      ? await store.redeemGiftCardCodeToWallet({
          code: data.code!.trim(),
          userId: req.user.userId,
          role: req.user.roleName,
          pin: data.pin,
          amount: data.amount,
          country: data.country,
          idempotencyKey: key,
        })
      : await store.redeemGiftCardToWalletSecure({
          cardId: data.card_id!,
          userId: req.user.userId,
          role: req.user.roleName,
          pin: data.pin,
          amount: data.amount,
          country: data.country,
          idempotencyKey: key,
        });
    successResponse(res, result, 201);
  } catch (error) {
    next(error);
  }
}

export async function fundMyWallet(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = fundSchema.parse(req.body);

    // Proof of payment: the caller must own a SUCCESSFUL order-less
    // transaction under this reference (top-up), verified with the gateway.
    const userId = req.user.userId;
    const tenantId = await resolvePaymentUserTenant(userId);
    const proof = await withTenantContext(paymentUserContext(tenantId), (tx) =>
      tx.paymentTransaction.findFirst({
        where: {
          gateway_reference: data.reference,
          user_id: userId,
          order_id: null,
          status: 'SUCCESS',
        },
      }),
    );
    if (!proof) {
      throw createError(
        400,
        'TOPUP_REFERENCE_REQUIRED',
        'Wallet funding requires a completed payment reference. Start a top-up via Payments (POST /payments/initialize) and return here after the gateway confirms.'
      );
    }
    if (data.amount !== undefined && Math.abs(Number(data.amount) - Number(proof.amount)) > 0.005) {
      throw createError(400, 'TOPUP_AMOUNT_MISMATCH', 'Amount does not match the verified payment');
    }

    // Idempotent credit: same reference replays the original ledger row.
    const result = await walletService.fundWallet(
      req.user.userId,
      Number(proof.amount),
      data.reference,
      data.description ?? `Wallet top-up (verified reference ${data.reference})`
    );
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

const withdrawSchema = z.object({
  amount: z.number().positive(),
  destination: z.string().min(1),
  reference: z.string().optional(),
});

// ---- Withdraw ----

export async function withdraw(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    // Session 39 — this legacy endpoint debited the wallet immediately and
    // marked the request COMPLETED without any provider transfer, i.e. it could
    // record a payout that never happened. Customer withdrawals now go through
    // the verified instant-withdrawal flow
    // (`POST /api/v1/gift-card-trading/payouts/withdrawals`), which reserves
    // funds, dispatches a real transfer and only completes on provider
    // confirmation. The endpoint stays only as an explicit, off-by-default
    // escape hatch for a deployment that still relies on an out-of-band process.
    if (process.env.WMPC_LEGACY_WALLET_WITHDRAW_ENABLED !== 'true') {
      throw createError(
        410,
        'LEGACY_WALLET_WITHDRAW_RETIRED',
        'Direct wallet withdrawal was retired. Use the verified instant withdrawal flow at POST /api/v1/gift-card-trading/payouts/withdrawals with a verified bank account.',
      );
    }
    const data = withdrawSchema.parse(req.body);
    const result = await walletService.withdrawFromWallet(
      req.user.userId,
      data.amount,
      data.destination,
      data.reference
    );
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

// ---- Transaction History ----

export async function getTransactions(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const page = parseInt(String(req.query.page)) || 1;
    const limit = parseInt(String(req.query.limit)) || 20;
    const category = req.query.category as string | undefined;
    const result = await walletService.getTransactionHistory(
      req.user.userId,
      page,
      limit,
      category
    );
    successResponse(res, result.transactions, 200, { pagination: result.pagination });
  } catch (error) {
    next(error);
  }
}

// ---- Admin: Get Any User's Wallet ----

export async function getUserWallet(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = parseInt(req.params.userId);
    if (isNaN(userId)) throw createError(400, 'INVALID_INPUT', 'Invalid user ID');
    const wallet = await walletService.getWallet(userId);
    successResponse(res, wallet);
  } catch (error) {
    next(error);
  }
}

// ---- Admin: Freeze Wallet ----

export async function freezeWallet(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const userId = parseInt(req.params.userId);
    if (isNaN(userId)) throw createError(400, 'INVALID_INPUT', 'Invalid user ID');
    const { reason } = req.body;
    if (!reason) throw createError(400, 'MISSING_REASON', 'A reason is required');
    const result = await walletService.freezeWallet(req.user.userId, userId, reason);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

// ---- Admin: Unfreeze Wallet ----

export async function unfreezeWallet(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const userId = parseInt(req.params.userId);
    if (isNaN(userId)) throw createError(400, 'INVALID_INPUT', 'Invalid user ID');
    const { reason } = req.body;
    const result = await walletService.unfreezeWallet(req.user.userId, userId, reason);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

// ---- Admin: Wallet Stats ----

export async function getWalletStats(req: Request, res: Response, next: NextFunction) {
  try {
    const stats = await walletService.getWalletStats();
    successResponse(res, stats);
  } catch (error) {
    next(error);
  }
}

// ---- Admin: Reconcile a user's wallet against the immutable ledger (drift report) ----

export async function reconcileUserWallet(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = parseInt(req.params.userId);
    if (isNaN(userId)) throw createError(400, 'INVALID_INPUT', 'Invalid user ID');
    const report = await walletService.reconcileWallet(userId);
    successResponse(res, { userId, ...report });
  } catch (error) {
    next(error);
  }
}
