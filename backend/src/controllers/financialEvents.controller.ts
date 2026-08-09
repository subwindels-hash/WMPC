import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/financialEvents.service.js';
import { successResponse } from '../utils/response.js';

// Session 32.2 — financial event bus read/replay endpoints (audit + ops)

export async function listEvents(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.listFinancialEvents({
      type: typeof req.query.type === 'string' ? req.query.type : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      tenantId: req.query.tenantId ? Number(req.query.tenantId) : undefined,
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    }));
  } catch (e) { next(e); }
}

export async function dashboard(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.financialEventDashboard(req.query.tenantId ? Number(req.query.tenantId) : undefined)); } catch (e) { next(e); }
}

export async function consumers(_req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, svc.financialConsumerRegistry()); } catch (e) { next(e); }
}

export async function getEvent(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.getFinancialEvent(Number(req.params.id))); } catch (e) { next(e); }
}

export async function replay(req: Request, res: Response, next: NextFunction) {
  try {
    z.object({}).passthrough().parse(req.body ?? {});
    successResponse(res, await svc.replayFinancialEvent(Number(req.params.id)));
  } catch (e) { next(e); }
}
