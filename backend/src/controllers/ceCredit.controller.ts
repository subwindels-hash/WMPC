import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/ceCredit.service.js';
import { successResponse } from '../utils/response.js';

export async function createCeCredit(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      userId: z.number(),
      programId: z.number(),
      credits: z.number().int().min(1),
      issuedAt: z.date().optional(),
      expiresAt: z.date().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createCeCredit(data), 201);
  } catch (e) { next(e); }
}

export async function listCeCredits(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = typeof req.query.userId === 'string' ? Number(req.query.userId) : undefined;
    const programId = typeof req.query.programId === 'string' ? Number(req.query.programId) : undefined;
    const expired = req.query.expired === 'true' ? true : req.query.expired === 'false' ? false : undefined;
    successResponse(res, await svc.listCeCredits(userId, programId, expired));
  } catch (e) { next(e); }
}

export async function getCeCredit(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getCeCredit(id));
  } catch (e) { next(e); }
}

export async function getCeCreditsByUserProgram(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = z.number().parse(Number(req.params.userId));
    const programId = z.number().parse(Number(req.params.programId));
    successResponse(res, await svc.getCeCreditsByUserProgram(userId, programId));
  } catch (e) { next(e); }
}

export async function getTotalCreditsByUser(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = z.number().parse(Number(req.params.userId));
    successResponse(res, await svc.getTotalCreditsByUser(userId));
  } catch (e) { next(e); }
}

export async function getTotalCreditsByProgram(req: Request, res: Response, next: NextFunction) {
  try {
    const programId = z.number().parse(Number(req.params.programId));
    successResponse(res, await svc.getTotalCreditsByProgram(programId));
  } catch (e) { next(e); }
}

export async function getExpiringCredits(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.getExpiringCredits());
  } catch (e) { next(e); }
}

export async function getExpiredCredits(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.getExpiredCredits());
  } catch (e) { next(e); }
}

export async function extendCreditExpiration(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const newExpiration = z.date().parse(req.body.newExpiration);
    successResponse(res, await svc.extendCreditExpiration(id, newExpiration));
  } catch (e) { next(e); }
}

export async function updateCeCredit(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      userId: z.number().optional(),
      programId: z.number().optional(),
      credits: z.number().int().optional(),
      issuedAt: z.date().optional(),
      expiresAt: z.date().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateCeCredit(id, data));
  } catch (e) { next(e); }
}

export async function deleteCeCredit(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteCeCredit(id));
  } catch (e) { next(e); }
}
