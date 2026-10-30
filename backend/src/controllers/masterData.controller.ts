import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/masterData.service.js';
import { successResponse } from '../utils/response.js';

export async function createRecord(req: Request, res: Response, next: NextFunction) {
  try {
    const { masterEntity, goldenFields, source } = z.object({ masterEntity: z.string(), goldenFields: z.record(z.string(), z.unknown()), source: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createMdmRecord(masterEntity, goldenFields, source), 201);
  } catch (e) { next(e); }
}
export async function listRecords(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listMdmRecords(typeof req.query.masterEntity === 'string' ? req.query.masterEntity : undefined, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function recordDuplicate(req: Request, res: Response, next: NextFunction) {
  try {
    const { recordAId, recordBId, similarity, matchedFields } = z.object({ recordAId: z.number(), recordBId: z.number(), similarity: z.number(), matchedFields: z.array(z.string()) }).parse(req.body);
    successResponse(res, await svc.recordDuplicate(recordAId, recordBId, similarity, matchedFields), 201);
  } catch (e) { next(e); }
}
export async function listDuplicates(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listDuplicates(typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function createMerge(req: Request, res: Response, next: NextFunction) {
  try {
    const { primaryId, secondaryId, mergedFields } = z.object({ primaryId: z.number(), secondaryId: z.number(), mergedFields: z.record(z.string(), z.unknown()) }).parse(req.body);
    successResponse(res, await svc.createMergeRequest(primaryId, secondaryId, mergedFields, (req as any).user?.userId), 201);
  } catch (e) { next(e); }
}
export async function approveMerge(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.approveMerge(Number(req.params.id))); } catch (e) { next(e); }
}
export async function updateQuality(req: Request, res: Response, next: NextFunction) {
  try {
    const { recordId, completeness, accuracy, consistency, timeliness } = z.object({ recordId: z.number(), completeness: z.number().optional(), accuracy: z.number().optional(), consistency: z.number().optional(), timeliness: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.updateQuality(recordId, { completeness, accuracy, consistency, timeliness }), 201);
  } catch (e) { next(e); }
}
