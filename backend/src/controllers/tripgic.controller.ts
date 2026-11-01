import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as admin from '../services/tripgic/admin.service.js';
import { TRIPGIC_SERVICES, isTripGicServiceKey, type TripGicEnvironment, type TripGicServiceKey } from '../services/tripgic/registry.js';
import { readTripGicState, credentialsComplete, readEnvironmentCredentials } from '../services/tripgic/store.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

function actor(req: Request): number {
  const id = req.user?.userId;
  if (!id) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  return id;
}
function service(req: Request): TripGicServiceKey {
  const key = String(req.params.service).toUpperCase();
  if (!isTripGicServiceKey(key)) throw createError(404, 'UNKNOWN_SERVICE', 'Unknown TripGic service');
  return key;
}
const switchSchema = z.object({ enabled: z.boolean() }).strict();
const credentialsSchema = z.object({
  baseUrl: z.string().min(1).max(2048).optional(), partnerId: z.string().min(1).max(128).optional(),
  apikey: z.string().min(1).max(4096).optional(), secretecode: z.string().min(1).max(4096).optional(),
}).strict();
const environmentSchema = z.object({ environment: z.enum(['sandbox', 'live']), acknowledgeProduction: z.boolean().optional() }).strict();
const logQuery = z.object({ service: z.string().max(40).optional(), status: z.enum(['PENDING', 'SUCCESS', 'FAILED']).optional(), limit: z.coerce.number().int().min(1).max(200).optional() });

export async function overview(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await admin.tripgicOverview(actor(req))); } catch (e) { next(e); }
}
export async function changeService(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await admin.changeTripGicService(actor(req), service(req), switchSchema.parse(req.body).enabled)); } catch (e) { next(e); }
}
export async function saveCredentials(req: Request, res: Response, next: NextFunction) {
  try {
    const environment = String(req.params.environment);
    if (environment !== 'sandbox' && environment !== 'live') throw createError(400, 'INVALID_ENVIRONMENT', 'Unknown environment');
    successResponse(res, await admin.saveTripGicCredentials(actor(req), environment, credentialsSchema.parse(req.body)));
  } catch (e) { next(e); }
}
export async function selectEnvironment(req: Request, res: Response, next: NextFunction) {
  try {
    const body = environmentSchema.parse(req.body);
    successResponse(res, await admin.selectTripGicEnvironment(actor(req), body.environment, body.acknowledgeProduction));
  } catch (e) { next(e); }
}
export async function testConnection(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await admin.testTripGicConnection(actor(req), service(req))); } catch (e) { next(e); }
}
export async function logs(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await admin.listTripGicLogs(actor(req), logQuery.parse(req.query))); } catch (e) { next(e); }
}
export async function retry(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.coerce.number().int().positive().parse(req.params.logId);
    successResponse(res, await admin.retryTripGicConnection(actor(req), id));
  } catch (e) { next(e); }
}
export async function monitoring(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await admin.tripgicMonitoring(actor(req))); } catch (e) { next(e); }
}

/** Public, secret-free availability. Disabled and contract-blocked products are not sellable. */
export async function publicServices(_req: Request, res: Response, next: NextFunction) {
  try {
    const { supplier, configs } = await readTripGicState();
    const configured = credentialsComplete(readEnvironmentCredentials(supplier.secret, supplier.environment as TripGicEnvironment));
    const services = TRIPGIC_SERVICES.map((definition) => {
      const enabled = definition.key === 'FLIGHTS' ? supplier.is_enabled : configs.find((c) => c.service_key === definition.key)?.is_enabled === true;
      // There is no certified transaction workflow yet. Never advertise an
      // optional product merely because its desired-state switch is on.
      const state = !enabled ? 'DISABLED' : !configured ? 'NOT_CONFIGURED' : 'CONTRACT_BLOCKED';
      return { key: definition.key, label: definition.label, primary: definition.key === 'FLIGHTS', enabled, available: false, state, reason: state };
    });
    successResponse(res, { bookingCertified: false, services });
  } catch (e) { next(e); }
}
