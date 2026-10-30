import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/integrationMarketplace.service.js';
import { successResponse } from '../utils/response.js';

export async function registerConnector(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ name: z.string(), provider: z.string(), configSchema: z.record(z.string(), z.unknown()).optional() }).parse(req.body);
    successResponse(res, await svc.registerConnector(d.name, d.provider, d.configSchema), 201);
  } catch (e) { next(e); }
}
export async function listConnectors(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listConnectors(typeof req.query.provider === 'string' ? req.query.provider : undefined)); } catch (e) { next(e); }
}
export async function installConnector(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ connectorId: z.number(), tenantId: z.number().optional(), config: z.record(z.string(), z.unknown()) }).parse(req.body);
    successResponse(res, await svc.installConnector(d.connectorId, d.tenantId, d.config), 201);
  } catch (e) { next(e); }
}
export async function listInstallations(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listInstallations(typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
