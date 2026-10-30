import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/b2bQuote.service.js';
import { successResponse } from '../utils/response.js';

export async function createB2BQuote(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      quoteNumber: z.string(),
      accountId: z.number(),
      vendorId: z.number(),
      items: z.array(z.record(z.string(), z.unknown())).optional(),
      status: z.string().optional(),
      quotedPrice: z.number().optional(),
      validUntil: z.date().optional(),
      notes: z.string().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createB2BQuote(data), 201);
  } catch (e) { next(e); }
}

export async function listB2BQuotes(req: Request, res: Response, next: NextFunction) {
  try {
    const accountId = typeof req.query.accountId === 'string' ? Number(req.query.accountId) : undefined;
    const vendorId = typeof req.query.vendorId === 'string' ? Number(req.query.vendorId) : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    successResponse(res, await svc.listB2BQuotes(accountId, vendorId, status));
  } catch (e) { next(e); }
}

export async function getB2BQuote(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getB2BQuote(id));
  } catch (e) { next(e); }
}

export async function getB2BQuoteByNumber(req: Request, res: Response, next: NextFunction) {
  try {
    const quoteNumber = z.string().parse(req.params.quoteNumber);
    successResponse(res, await svc.getB2BQuoteByNumber(quoteNumber));
  } catch (e) { next(e); }
}

export async function getB2BQuotesByAccount(req: Request, res: Response, next: NextFunction) {
  try {
    const accountId = z.number().parse(Number(req.params.accountId));
    successResponse(res, await svc.getB2BQuotesByAccount(accountId));
  } catch (e) { next(e); }
}

export async function getB2BQuotesByVendor(req: Request, res: Response, next: NextFunction) {
  try {
    const vendorId = z.number().parse(Number(req.params.vendorId));
    successResponse(res, await svc.getB2BQuotesByVendor(vendorId));
  } catch (e) { next(e); }
}

export async function sendB2BQuote(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.sendB2BQuote(id));
  } catch (e) { next(e); }
}

export async function acceptB2BQuote(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.acceptB2BQuote(id));
  } catch (e) { next(e); }
}

export async function rejectB2BQuote(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.rejectB2BQuote(id));
  } catch (e) { next(e); }
}

export async function getQuotesNeedingFollowUp(req: Request, res: Response, next: NextFunction) {
  try {
    const accountId = typeof req.query.accountId === 'string' ? Number(req.query.accountId) : undefined;
    successResponse(res, await svc.getQuotesNeedingFollowUp(accountId));
  } catch (e) { next(e); }
}

export async function getExpiredQuotes(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.getExpiredQuotes());
  } catch (e) { next(e); }
}

export async function updateB2BQuote(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      quoteNumber: z.string().optional(),
      accountId: z.number().optional(),
      vendorId: z.number().optional(),
      items: z.array(z.record(z.string(), z.unknown())).optional(),
      status: z.string().optional(),
      quotedPrice: z.number().optional(),
      validUntil: z.date().optional(),
      notes: z.string().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateB2BQuote(id, data));
  } catch (e) { next(e); }
}

export async function deleteB2BQuote(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteB2BQuote(id));
  } catch (e) { next(e); }
}
