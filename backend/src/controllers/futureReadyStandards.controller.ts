import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/futureReadyStandards.service.js';
import { successResponse } from '../utils/response.js';

export async function seedStandards(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.seedReservedStandards(), 201); } catch (e) { next(e); }
}
export async function listStandards(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listStandards(typeof req.query.domain === 'string' ? req.query.domain : undefined, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function updateStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ status: z.string(), owner: z.string().optional(), gatesMet: z.boolean().optional() }).parse(req.body);
    successResponse(res, await svc.updateStandardStatus(Number(req.params.id), d.status, d.owner, d.gatesMet ?? true));
  } catch (e) { next(e); }
}
export async function updateNotes(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ notes: z.string() }).parse(req.body);
    successResponse(res, await svc.updateNotes(Number(req.params.id), d.notes));
  } catch (e) { next(e); }
}
