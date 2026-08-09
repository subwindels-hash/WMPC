import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as walletService from '../services/wallet.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const fundSchema = z.object({
  amount: z.number().positive(),
  reference: z.string().optional(),
  description: z.string().optional(),
});

const withdrawSchema = z.object({
  amount: z.number().positive(),
  destination: z.string().min(1),
  reference: z.string().optional(),
});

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

export async function fundMyWallet(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = fundSchema.parse(req.body);
    const result = await walletService.fundWallet(
      req.user.userId,
      data.amount,
      data.reference,
      data.description
    );
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

// ---- Withdraw ----

export async function withdraw(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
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
