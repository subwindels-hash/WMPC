import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/featureManagement.service.js';
import { resolveAdminReadContext } from '../services/admin.service.js';
import { withTenantContext } from '../config/database.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const rolloutSchema = z.object({ flagId:z.number(), strategy:z.string(), config:z.record(z.string(), z.unknown()) });
export async function createRollout(req: Request, res: Response, next: NextFunction) { try { const d=rolloutSchema.parse(req.body); successResponse(res, await svc.createRollout(d.flagId,d.strategy,d.config),201); } catch (e) { next(e); } }
export async function startRollout(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.startRollout(Number(req.params.id))); } catch (e) { next(e); } }
export async function completeRollout(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.completeRollout(Number(req.params.id))); } catch (e) { next(e); } }
export async function killSwitch(req: Request, res: Response, next: NextFunction) { try { if(!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); const { flagId, reason }=z.object({ flagId:z.number(), reason:z.string() }).parse(req.body); successResponse(res, await svc.triggerKillSwitch(flagId,reason,req.user.userId),201); } catch (e) { next(e); } }
export async function listKillSwitches(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listKillSwitches(req.query.flagId?Number(req.query.flagId):undefined)); } catch (e) { next(e); } }
const auditSchema = z.object({ url:z.string(), wcagVersion:z.string().optional(), level:z.string().optional(), issues:z.array(z.object({ rule:z.string(), impact:z.string(), description:z.string() })).optional() });
export async function createAccessibilityAudit(req: Request, res: Response, next: NextFunction) { try { const d=auditSchema.parse(req.body); successResponse(res, await svc.createAccessibilityAudit(d.url,d.wcagVersion,d.level,d.issues),201); } catch (e) { next(e); } }
export async function sustainabilityMetrics(_req: Request, res: Response, next: NextFunction) {
  try {
    const rows = await withTenantContext(resolveAdminReadContext(), (tx) =>
      tx.sustainabilityMetric.findMany({ orderBy: { created_at: 'desc' }, take: 50 }),
    );
    successResponse(res, rows);
  } catch (e) { next(e); }
}
export async function carbonFootprint(req: Request, res: Response, next: NextFunction) { try { const { scope, source, co2eKg, period }=z.object({ scope:z.string(), source:z.string(), co2eKg:z.number(), period:z.string() }).parse(req.body); successResponse(res, await svc.recordCarbonFootprint(scope,source,co2eKg,period),201); } catch (e) { next(e); } }
