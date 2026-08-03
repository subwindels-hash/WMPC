import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as ng from '../services/nigerianService.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

export async function listCatalog(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await ng.listCatalog({ enabledOnly: true })); } catch (e) { next(e); }
}

const purchaseSchema = z.object({
  serviceType: z.string().min(1), destination: z.string().min(1),
  productCode: z.string().optional(), amount: z.number().positive(), units: z.string().optional(),
});

export async function purchase(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = purchaseSchema.parse(req.body);
    successResponse(res, await ng.purchaseService(req.user.userId, data), 201);
  } catch (e) { next(e); }
}

export async function listMyOrders(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await ng.listMyOrders(req.user.userId));
  } catch (e) { next(e); }
}

export async function pollStatus(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await ng.pollOrderStatus(Number(req.params.id), req.user.userId));
  } catch (e) { next(e); }
}

export async function orderLogs(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await ng.getOrderLogs(Number(req.params.id), req.user.userId));
  } catch (e) { next(e); }
}

// ---- Super-admin ----
export async function adminListCatalog(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await ng.listCatalog({})); } catch (e) { next(e); }
}
const catalogSchema = z.object({
  serviceType: z.string().min(1), provider: z.string().optional(), label: z.string().min(1),
  category: z.string().optional(), isEnabled: z.boolean().optional(), priceMarkup: z.number().min(0).max(100).optional(),
  config: z.record(z.unknown()).optional(),
});
export async function adminUpsertCatalog(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = catalogSchema.parse(req.body);
    successResponse(res, await ng.upsertCatalogEntry(req.user.userId, data), 201);
  } catch (e) { next(e); }
}
export async function adminUsage(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await ng.usageDashboard()); } catch (e) { next(e); }
}
