import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/governanceCharter.service.js';
import { successResponse } from '../utils/response.js';

export async function createBody(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ name: z.string(), bodyType: z.string(), mandate: z.string().optional(), members: z.array(z.record(z.string(), z.unknown())).optional() }).parse(req.body);
    successResponse(res, await svc.createBody(d.name, d.bodyType, d.mandate, d.members), 201);
  } catch (e) { next(e); }
}
export async function listBodies(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listBodies(typeof req.query.bodyType === 'string' ? req.query.bodyType : undefined)); } catch (e) { next(e); }
}
export async function addMember(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ bodyId: z.number(), userId: z.number(), role: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.addCharterMember(d.bodyId, d.userId, d.role), 201);
  } catch (e) { next(e); }
}
export async function listMembers(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listCharterMembers(Number(req.params.bodyId))); } catch (e) { next(e); }
}
