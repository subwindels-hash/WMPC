import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as planService from '../services/checkoutPaymentPlan.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const quoteSchema = z.object({
  orderTotal: z.number().positive(),
  giftCardCode: z.string().min(1).max(64).optional(),
  giftCardPin: z.string().min(1).max(16).optional(),
  useWallet: z.boolean().optional(),
});

export async function quote(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = quoteSchema.parse(req.body);
    // The quote NEVER moves money — it plans the split so the UI can show
    // gift card + wallet + remaining due before the customer commits.
    successResponse(res, await planService.quoteCheckout(req.user.userId, data));
  } catch (e) { next(e); }
}
