import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/unifiedCommerceEngine.service.js';
import { successResponse } from '../utils/response.js';

export async function seedCapabilities(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.seedCapabilities(), 201); } catch (e) { next(e); }
}
export async function listCapabilities(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listCapabilities()); } catch (e) { next(e); }
}
export async function capabilityForType(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, svc.capabilityMatrix(String(req.params.type).toUpperCase())); } catch (e) { next(e); }
}
export async function upsertVendorConfig(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ vendorId: z.number(), productType: z.string(), isEnabled: z.boolean().optional(), affiliateEnabled: z.boolean().optional(), commissionPct: z.number().optional(), fixedCommission: z.number().optional().nullable() }).parse(req.body);
    successResponse(res, await svc.upsertVendorConfig(d), 201);
  } catch (e) { next(e); }
}
export async function listVendorConfigs(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listVendorConfigs(req.query.vendorId ? Number(req.query.vendorId) : undefined)); } catch (e) { next(e); }
}
export async function recordInsight(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ period: z.string(), productType: z.string(), productCount: z.number().optional(), orders: z.number().optional(), gmv: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.recordInsight(d), 201);
  } catch (e) { next(e); }
}
export async function listInsights(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listInsights(typeof req.query.period === 'string' ? req.query.period : undefined)); } catch (e) { next(e); }
}
