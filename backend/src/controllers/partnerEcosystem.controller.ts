import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/partnerEcosystem.service.js';
import { successResponse } from '../utils/response.js';

export async function createPartner(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ name: z.string(), partnerType: z.string(), contactEmail: z.string().optional(), revenueShare: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.createPartner(d.name, d.partnerType, d.contactEmail, d.revenueShare), 201);
  } catch (e) { next(e); }
}
export async function listPartners(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listPartners(typeof req.query.partnerType === 'string' ? req.query.partnerType : undefined, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function certifyPartner(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ partnerId: z.number(), certification: z.string(), level: z.string().optional(), expiresAt: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.certifyPartner(d.partnerId, d.certification, d.level, d.expiresAt ? new Date(d.expiresAt) : undefined), 201);
  } catch (e) { next(e); }
}
export async function listCertifications(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listCertifications(req.query.partnerId ? Number(req.query.partnerId) : undefined)); } catch (e) { next(e); }
}
