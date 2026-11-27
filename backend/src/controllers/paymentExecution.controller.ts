import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as exec from '../services/paymentExecution.service.js';
import { successResponse } from '../utils/response.js';

// Session 32.1 — provider execution endpoints (Session 30 engine extension)

export async function executeIntent(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({
      email: z.string().email().optional(),
      sandboxForce: z.enum(['success', 'failure']).optional(),
      needsSettlement: z.boolean().optional(),
    }).parse(req.body ?? {});
    successResponse(res, await exec.executePaymentIntent(Number(req.params.id), d));
  } catch (e) { next(e); }
}

export async function confirmIntent(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({
      sandboxForce: z.enum(['success', 'failure']).optional(),
    }).parse(req.body ?? {});
    successResponse(res, await exec.confirmPaymentIntent(Number(req.params.id), d));
  } catch (e) { next(e); }
}

export async function syncProviders(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ tenantId: z.number().optional() }).parse(req.body ?? {});
    successResponse(res, await exec.syncProviderAccounts(d.tenantId ?? 0), 201);
  } catch (e) { next(e); }
}

export async function executionModes(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, exec.executionModeMatrix()); } catch (e) { next(e); }
}

/** Public engine webhook gateway — signature verified inside the service (raw body required). */
export async function engineWebhook(req: Request, res: Response, next: NextFunction) {
  try {
    const provider = String(req.params.provider ?? '').toUpperCase();
    const rawBody = req.method === 'GET' ? JSON.stringify(req.query ?? {}) : req.rawBody ?? (typeof req.body === 'object' ? JSON.stringify(req.body ?? {}) : String(req.body ?? ''));
    const headers = { ...req.headers, ...(req.method === 'GET' ? { 'x-callback-url': req.originalUrl } : {}) } as Record<string, string | undefined>;
    successResponse(res, await exec.processEngineWebhook(provider, headers, rawBody));
  } catch (e) { next(e); }
}
