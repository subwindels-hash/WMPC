import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as ng from '../services/nigerianService.service.js';
import { NIGERIAN_PROVIDER_NAMES } from '../services/nigeria-providers/index.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const quoteSchema = z.object({
  catalogId: z.number().int().positive().optional(),
  serviceType: z.enum(ng.NIGERIAN_SERVICE_TYPES),
  productCode: z.string().trim().min(1).max(100).optional(),
  amount: z.number().positive().max(20_000_000).optional(),
});

export async function listCatalog(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await ng.listCatalog({ enabledOnly: true })); } catch (error) { next(error); }
}

export async function quote(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await ng.getPurchaseQuote(quoteSchema.parse(req.body))); } catch (error) { next(error); }
}

const purchaseSchema = quoteSchema.extend({
  destination: z.string().trim().min(1).max(255),
  units: z.string().trim().min(1).max(100).optional(),
  paymentMethod: z.enum(['WALLET']).default('WALLET'),
  idempotencyKey: z.string().optional(),
  metadata: z.record(z.unknown()).optional(),
});

export async function purchase(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = purchaseSchema.parse(req.body);
    const idempotencyKey = data.idempotencyKey ?? req.get('Idempotency-Key');
    if (!idempotencyKey) {
      throw createError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'Send an Idempotency-Key header for every service purchase');
    }
    successResponse(res, await ng.purchaseService(req.user.userId, { ...data, idempotencyKey }), 201);
  } catch (error) { next(error); }
}

export async function listMyOrders(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await ng.listMyOrders(req.user.userId));
  } catch (error) { next(error); }
}

export async function pollStatus(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await ng.pollOrderStatus(Number(req.params.id), req.user.userId));
  } catch (error) { next(error); }
}

export async function orderLogs(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await ng.getOrderLogs(Number(req.params.id), req.user.userId));
  } catch (error) { next(error); }
}

export async function adminListCatalog(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await ng.listCatalog({})); } catch (error) { next(error); }
}

const catalogSchema = z.object({
  serviceType: z.enum(ng.NIGERIAN_SERVICE_TYPES),
  provider: z.enum(NIGERIAN_PROVIDER_NAMES).optional(),
  label: z.string().trim().min(1).max(120),
  category: z.string().trim().min(1).max(60).optional(),
  isEnabled: z.boolean().optional(),
  priceMarkup: z.number().min(0).max(100).optional(),
  config: z.record(z.unknown()).optional(),
});

export async function adminUpsertCatalog(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await ng.upsertCatalogEntry(req.user.userId, catalogSchema.parse(req.body)), 201);
  } catch (error) { next(error); }
}

export async function adminUsage(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await ng.usageDashboard()); } catch (error) { next(error); }
}
