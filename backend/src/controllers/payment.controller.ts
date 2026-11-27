import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as paymentService from '../services/paymentGateway.service.js';
import { authIdentityContext } from '../services/authContext.js';
import { withTenantContext } from '../config/database.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const initializeSchema = z.object({
  gateway: z.enum(['PAYSTACK', 'FLUTTERWAVE', 'STRIPE', 'PAYPAL', 'BLOCKONOMICS']),
  amount: z.number().positive(),
  currency: z.string().length(3).optional(),
  orderId: z.number().int().optional(),
  reference: z.string().optional(),
});

export async function initializePayment(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = initializeSchema.parse(req.body);
    const userId = req.user.userId;
    const user = await withTenantContext(authIdentityContext(), (tx) =>
      tx.user.findUnique({ where: { id: userId }, select: { email: true } }),
    );
    if (!user) throw createError(404, 'USER_NOT_FOUND', 'User not found');
    const result = await paymentService.initializePayment({
      userId,
      gateway: data.gateway,
      amount: data.amount,
      currency: data.currency,
      email: user.email,
      orderId: data.orderId,
      reference: data.reference,
    });
    successResponse(res, result, 201);
  } catch (error) {
    next(error);
  }
}

export async function verifyPayment(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = z.object({
      gateway: z.enum(['PAYSTACK', 'FLUTTERWAVE', 'STRIPE', 'PAYPAL', 'BLOCKONOMICS']),
      reference: z.string().min(4),
    }).parse(req.query);
    const result = await paymentService.verifyPayment(req.user.userId, data.gateway, data.reference);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function webhook(req: Request, res: Response, next: NextFunction) {
  try {
    const gateway = req.params.gateway as 'PAYSTACK' | 'FLUTTERWAVE' | 'STRIPE' | 'PAYPAL' | 'BLOCKONOMICS';
    const rawBody = req.method === 'GET' ? JSON.stringify(req.query ?? {}) : req.rawBody ?? JSON.stringify(req.body ?? {});
    const headers = { ...req.headers, ...(req.method === 'GET' ? { 'x-callback-url': req.originalUrl } : {}) } as Record<string, string | undefined>;
    const result = await paymentService.handleWebhook(gateway, headers, rawBody);
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function myTransactions(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const result = await paymentService.myPaymentTransactions(req.user.userId, req.query as never);
    successResponse(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}

export async function listConfiguredGateways(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, paymentService.listConfiguredGateways());
  } catch (error) {
    next(error);
  }
}
