import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import * as smm from '../services/smmPanel.service.js';

// ============================================================
// SMM panel HTTP surface. Mounted at /api/v1/smm — see smmPanel.routes.ts.
// Public: service catalog + authoritative quote (no money, no PII).
// Authenticated: place/track/cancel/refill the caller's OWN orders.
// Admin: providers, credentials, catalog sync, order oversight.
// ============================================================

function actorId(req: Request): number {
  if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  return req.user.userId;
}

const idParam = z.coerce.number().int().positive();

const placeOrderSchema = z.object({
  serviceId: z.coerce.number().int().positive(),
  link: z.string().min(1).max(2048),
  quantity: z.coerce.number().int().positive().optional(),
  comments: z.string().max(20_000).optional(),
  dripfeed: z.boolean().optional(),
  runs: z.coerce.number().int().positive().optional(),
  interval: z.coerce.number().int().positive().optional(),
  idempotencyKey: z.string().min(8).max(128),
});

const quoteSchema = placeOrderSchema.omit({ idempotencyKey: true });

const providerSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  code: z.string().min(2).max(40).optional(),
  name: z.string().min(2).max(120),
  apiUrl: z.string().url().max(500).optional(),
  apiKey: z.string().min(8).max(500).optional(),
  isActive: z.boolean().optional(),
  isSandbox: z.boolean().optional(),
  defaultMarkupPct: z.coerce.number().min(0).max(1000).optional(),
  timeoutMs: z.coerce.number().int().min(1000).max(60_000).optional(),
  description: z.string().max(1000).optional(),
});

const serviceUpdateSchema = z.object({
  markupPct: z.coerce.number().min(0).max(1000).optional(),
  rate: z.coerce.number().positive().optional(),
  minQuantity: z.coerce.number().int().positive().optional(),
  maxQuantity: z.coerce.number().int().positive().optional(),
  isEnabled: z.boolean().optional(),
  denyDuplicates: z.boolean().optional(),
  description: z.string().max(2000).optional(),
  sortOrder: z.coerce.number().int().optional(),
});

// ---- Public ----

export async function listServices(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await smm.listServices({
      enabledOnly: true,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      category: typeof req.query.category === 'string' ? req.query.category : undefined,
    }));
  } catch (error) { next(error); }
}

export async function quote(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await smm.quoteOrder(quoteSchema.parse(req.body)));
  } catch (error) { next(error); }
}

// ---- Customer ----

export async function placeOrder(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await smm.placeOrder(actorId(req), placeOrderSchema.parse(req.body)), 201);
  } catch (error) { next(error); }
}

export async function listMyOrders(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await smm.listMyOrders(actorId(req), {
      status: typeof req.query.status === 'string' ? req.query.status.toUpperCase() : undefined,
      take: req.query.take ? Number(req.query.take) : undefined,
    }));
  } catch (error) { next(error); }
}

export async function syncMyOrder(req: Request, res: Response, next: NextFunction) {
  try {
    // Ownership is enforced inside the service before any provider call.
    successResponse(res, await smm.syncOwnedOrderStatus(actorId(req), idParam.parse(req.params.id)));
  } catch (error) { next(error); }
}

export async function cancelOrder(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await smm.requestCancel(actorId(req), idParam.parse(req.params.id)));
  } catch (error) { next(error); }
}

export async function refillOrder(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await smm.requestRefill(actorId(req), idParam.parse(req.params.id)));
  } catch (error) { next(error); }
}

// ---- Admin ----

export async function adminListProviders(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await smm.listProviders()); } catch (error) { next(error); }
}

export async function adminUpsertProvider(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await smm.upsertProvider(actorId(req), providerSchema.parse(req.body)));
  } catch (error) { next(error); }
}

export async function adminSyncProviderServices(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await smm.syncProviderServices(actorId(req), idParam.parse(req.params.id)));
  } catch (error) { next(error); }
}

export async function adminSyncProviderBalance(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await smm.syncProviderBalance(actorId(req), idParam.parse(req.params.id)));
  } catch (error) { next(error); }
}

export async function adminListServices(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await smm.listServices({
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
    }));
  } catch (error) { next(error); }
}

export async function adminUpdateService(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await smm.updateService(actorId(req), idParam.parse(req.params.id), serviceUpdateSchema.parse(req.body)));
  } catch (error) { next(error); }
}

// ---- Admin: destructive catalog management (delete provider / all services)
//
// Both actions are confirmation-carrying DELETEs. The phrase is accepted in the
// body (normal) or as a query parameter, because some HTTP clients and proxies
// drop DELETE bodies — dropping the confirmation must never silently downgrade
// the safety check, so a request that carries neither fails with 400.

const deleteProviderSchema = z.object({
  confirmation: z.string().min(1).max(80),
  mode: z.enum(['archive', 'hard']).optional(),
  reason: z.string().max(300).optional(),
});

const deleteServicesSchema = deleteProviderSchema.extend({
  providerId: z.coerce.number().int().positive().optional(),
});

/** Body first, then `?confirm=`; the admin must have said it one way or the other. */
function deletionInput<T extends z.ZodTypeAny>(req: Request, schema: T): z.infer<T> {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const query = typeof req.query.confirm === 'string' ? { confirmation: req.query.confirm } : {};
  return schema.parse({ ...body, ...query }) as z.infer<T>;
}

export async function adminProviderDeletionImpact(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await smm.smmDeletionPreview('provider', idParam.parse(req.params.id)));
  } catch (error) { next(error); }
}

export async function adminCatalogDeletionImpact(req: Request, res: Response, next: NextFunction) {
  try {
    const providerId = req.query.providerId ? idParam.parse(req.query.providerId) : null;
    successResponse(res, await smm.smmDeletionPreview('catalog', providerId));
  } catch (error) { next(error); }
}

export async function adminDeleteProvider(req: Request, res: Response, next: NextFunction) {
  try {
    const input = deletionInput(req, deleteProviderSchema);
    successResponse(res, await smm.deleteProvider(actorId(req), idParam.parse(req.params.id), input));
  } catch (error) { next(error); }
}

export async function adminDeleteAllServices(req: Request, res: Response, next: NextFunction) {
  try {
    const input = deletionInput(req, deleteServicesSchema);
    successResponse(res, await smm.deleteAllServices(actorId(req), input));
  } catch (error) { next(error); }
}

export async function adminListOrders(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await smm.adminListOrders({
      status: typeof req.query.status === 'string' ? req.query.status.toUpperCase() : undefined,
      take: req.query.take ? Number(req.query.take) : undefined,
    }));
  } catch (error) { next(error); }
}

export async function adminStats(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await smm.adminStats()); } catch (error) { next(error); }
}

export async function adminRunSweep(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await smm.runSmmStatusSweep({ limit: req.body?.limit ? Number(req.body.limit) : undefined }));
  } catch (error) { next(error); }
}

// ---- Phase 2 surfaces: favourites, mass order, subscriptions, pricing ----

const massOrderSchema = z.object({
  text: z.string().min(3).max(50_000),
  batchKey: z.string().min(8).max(128),
});

const subscriptionSchema = z.object({
  serviceId: z.coerce.number().int().positive(),
  username: z.string().max(200).optional(),
  link: z.string().min(1).max(2048),
  quantity: z.coerce.number().int().positive(),
  posts: z.coerce.number().int().positive(),
  delayMinutes: z.coerce.number().int().positive(),
  expiresAt: z.string().max(40).nullable().optional(),
});

const userPriceSchema = z.object({
  userId: z.coerce.number().int().positive(),
  serviceId: z.coerce.number().int().positive(),
  rate: z.coerce.number().positive().nullable(),
  note: z.string().max(300).optional(),
});

export async function listFavorites(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await smm.listFavorites(actorId(req))); } catch (error) { next(error); }
}

export async function toggleFavorite(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await smm.toggleFavorite(actorId(req), idParam.parse(req.params.id))); } catch (error) { next(error); }
}

export async function massOrder(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await smm.placeMassOrder(actorId(req), massOrderSchema.parse(req.body)), 201);
  } catch (error) { next(error); }
}

export async function createSubscription(req: Request, res: Response, next: NextFunction) {
  try {
    const input = subscriptionSchema.parse(req.body);
    successResponse(res, await smm.createSubscription(actorId(req), { ...input, username: input.username ?? input.link }), 201);
  } catch (error) { next(error); }
}

export async function listSubscriptions(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await smm.listSubscriptions(actorId(req))); } catch (error) { next(error); }
}

export async function updateSubscription(req: Request, res: Response, next: NextFunction) {
  try {
    const action = String(req.body?.action ?? '').toUpperCase();
    if (!['PAUSE', 'RESUME', 'CANCEL'].includes(action)) {
      throw createError(400, 'INVALID_ACTION', 'Action must be PAUSE, RESUME or CANCEL');
    }
    successResponse(res, await smm.updateSubscriptionStatus(actorId(req), idParam.parse(req.params.id), action as 'PAUSE'));
  } catch (error) { next(error); }
}

export async function adminListUserPrices(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await smm.listUserPrices(actorId(req), idParam.parse(req.params.userId)));
  } catch (error) { next(error); }
}

export async function adminSetUserPrice(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await smm.setUserPrice(actorId(req), userPriceSchema.parse(req.body)));
  } catch (error) { next(error); }
}

export async function adminRunSubscriptionSweep(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await smm.runSmmSubscriptionSweep({ limit: req.body?.limit ? Number(req.body.limit) : undefined }));
  } catch (error) { next(error); }
}

export async function adminRunAvgTimeSweep(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await smm.runSmmAvgTimeSweep()); } catch (error) { next(error); }
}
