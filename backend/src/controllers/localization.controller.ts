import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/localization.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

export async function listLanguages(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listLanguages()); } catch (e) { next(e); }
}

const langSchema = z.object({ code: z.string().min(2), name: z.string().min(1), nativeName: z.string().optional(), isRtl: z.boolean().optional() });
export async function createLanguage(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.createLanguage(langSchema.parse(req.body)), 201); } catch (e) { next(e); }
}

export async function listCurrencies(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listCurrencies()); } catch (e) { next(e); }
}

const fxSchema = z.object({ from: z.string().min(3), to: z.string().min(3), rate: z.number(), source: z.string().optional() });
export async function upsertFx(req: Request, res: Response, next: NextFunction) {
  try {
    const { from, to, rate, source } = fxSchema.parse(req.body);
    successResponse(res, await svc.upsertFxRate(from, to, rate, source));
  } catch (e) { next(e); }
}

export const conversionQuerySchema = z.object({
  amount: z.coerce.number().finite(),
  from: z.string().min(3).max(3),
  to: z.string().min(3).max(3),
});

export async function convert(req: Request, res: Response, next: NextFunction) {
  try {
    const { amount, from, to } = conversionQuerySchema.parse(req.query);
    const converted = await svc.convertWithFx(Number(amount), from as string, to as string);
    successResponse(res, { from, to, amount: Number(amount), converted, rate: await svc.getFxRate(from as string, to as string) });
  } catch (e) { next(e); }
}

export async function holidays(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listHolidays(req.query.country as string)); } catch (e) { next(e); }
}

export async function checkRestriction(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.checkRestriction(req.params.country as string, req.params.type as string)); } catch (e) { next(e); }
}
