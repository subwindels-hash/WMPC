import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { successResponse } from '../utils/response.js';
import {
  createMarketplaceRfq,
  listMyRfqs,
  getMarketplaceRfq,
  closeMarketplaceRfq,
  submitMarketplaceRfqQuote,
  listVendorRfqQuotes,
  acceptMarketplaceRfqQuote,
  listAllMarketplaceRfqs,
} from '../services/marketplaceRfq.service.js';

const createRfqSchema = z.object({
  productName: z.string().min(1).max(200),
  description: z.string().max(4000).optional(),
  quantity: z.string().max(100).optional(),
  targetPrice: z.string().max(100).optional(),
  location: z.string().max(200).optional(),
  specs: z.string().max(2000).optional(),
  deadline: z.string().optional(),
});

const submitQuoteSchema = z.object({
  unitPrice: z.number().positive().optional(),
  totalPrice: z.number().positive().optional(),
  moq: z.number().int().positive().optional(),
  leadTime: z.string().max(100).optional(),
  notes: z.string().max(2000).optional(),
});

export async function createRfq(req: Request, res: Response, next: NextFunction) {
  try {
    const body = createRfqSchema.parse(req.body ?? {});
    successResponse(res, await createMarketplaceRfq(req.user!.userId, body), 201);
  } catch (error) {
    next(error);
  }
}

export async function myRfqs(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await listMyRfqs(req.user!.userId));
  } catch (error) {
    next(error);
  }
}

export async function getRfq(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ success: false, error: { code: 'INVALID_REQUEST', message: 'Invalid rfq id' } });
    successResponse(res, await getMarketplaceRfq(req.user!.userId, id));
  } catch (error) {
    next(error);
  }
}

export async function closeRfq(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ success: false, error: { code: 'INVALID_REQUEST', message: 'Invalid rfq id' } });
    successResponse(res, await closeMarketplaceRfq(req.user!.userId, id));
  } catch (error) {
    next(error);
  }
}

export async function submitQuote(req: Request, res: Response, next: NextFunction) {
  try {
    const id = Number(req.params.id);
    if (!id) return res.status(400).json({ success: false, error: { code: 'INVALID_REQUEST', message: 'Invalid rfq id' } });
    const body = submitQuoteSchema.parse(req.body ?? {});
    successResponse(res, await submitMarketplaceRfqQuote(req.user!.userId, id, body), 201);
  } catch (error) {
    next(error);
  }
}

export async function myQuotes(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await listVendorRfqQuotes(req.user!.userId));
  } catch (error) {
    next(error);
  }
}

export async function acceptQuote(req: Request, res: Response, next: NextFunction) {
  try {
    const quoteId = Number(req.params.quoteId);
    if (!quoteId) return res.status(400).json({ success: false, error: { code: 'INVALID_REQUEST', message: 'Invalid quote id' } });
    successResponse(res, await acceptMarketplaceRfqQuote(req.user!.userId, quoteId));
  } catch (error) {
    next(error);
  }
}

export async function adminListRfqs(req: Request, res: Response, next: NextFunction) {
  try {
    const page = Number(req.query.page ?? 1);
    const limit = Math.min(Number(req.query.limit ?? 50), 100);
    successResponse(res, await listAllMarketplaceRfqs(page, limit));
  } catch (error) {
    next(error);
  }
}
