import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/consentPrivacy.service.js';
import { successResponse } from '../utils/response.js';

export async function setConsent(req: Request, res: Response, next: NextFunction) {
  try {
    const { consentType, status, source, version } = z.object({ consentType: z.string(), status: z.enum(['GRANTED','REVOKED']), source: z.string().optional(), version: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.upsertConsent((req as any).user?.userId ?? 0, consentType, status, source, version), 201);
  } catch (e) { next(e); }
}
export async function listConsents(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listConsents((req as any).user?.userId ?? 0)); } catch (e) { next(e); }
}
export async function createVersion(req: Request, res: Response, next: NextFunction) {
  try {
    const { consentType, version, text, effectiveFrom, locale } = z.object({ consentType: z.string(), version: z.number(), text: z.string(), effectiveFrom: z.string(), locale: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createConsentVersion(consentType, version, text, new Date(effectiveFrom), locale), 201);
  } catch (e) { next(e); }
}
export async function createRequest(req: Request, res: Response, next: NextFunction) {
  try {
    const { requestType } = z.object({ requestType: z.enum(['EXPORT','DELETION','CORRECTION','RESTRICT']) }).parse(req.body);
    successResponse(res, await svc.createPrivacyRequest((req as any).user?.userId ?? 0, requestType), 201);
  } catch (e) { next(e); }
}
export async function listRequests(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listPrivacyRequests((req as any).user?.userId ?? 0)); } catch (e) { next(e); }
}
