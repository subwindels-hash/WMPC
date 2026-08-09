import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/certificationFramework.service.js';
import { successResponse } from '../utils/response.js';

export async function createCertification(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ name: z.string(), releaseVersion: z.string() }).parse(req.body);
    successResponse(res, await svc.createCertification(d.name, d.releaseVersion), 201);
  } catch (e) { next(e); }
}
export async function listCertifications(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listCertifications(typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function addChecklistItem(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ certificationId: z.number(), item: z.string(), evidenceUrl: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.addChecklistItem(d.certificationId, d.item, d.evidenceUrl), 201);
  } catch (e) { next(e); }
}
export async function certify(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.certify(Number(req.params.id))); } catch (e) { next(e); }
}
export async function listChecklist(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listChecklist(Number(req.params.id))); } catch (e) { next(e); }
}
