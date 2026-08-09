import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/contentIntelligence.service.js';
import { successResponse } from '../utils/response.js';

export async function registerAsset(req: Request, res: Response, next: NextFunction) {
  try {
    const { fileUrl, assetType, hash, brand, copyrightOwner, license } = z.object({ fileUrl: z.string(), assetType: z.string().optional(), hash: z.string().optional(), brand: z.string().optional(), copyrightOwner: z.string().optional(), license: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.registerContentAsset(fileUrl, assetType, { hash, brand, copyrightOwner, license }), 201);
  } catch (e) { next(e); }
}
export async function listAssets(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listContentAssets(typeof req.query.assetType === 'string' ? req.query.assetType : undefined, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function tagAsset(req: Request, res: Response, next: NextFunction) {
  try {
    const { assetId, tag, confidence, tagger } = z.object({ assetId: z.number(), tag: z.string(), confidence: z.number().optional(), tagger: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.tagAsset(assetId, tag, confidence, tagger), 201);
  } catch (e) { next(e); }
}
export async function listTags(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listTags(Number(req.params.assetId))); } catch (e) { next(e); }
}
export async function classifyAsset(req: Request, res: Response, next: NextFunction) {
  try {
    const { assetId, classification, confidence, method } = z.object({ assetId: z.number(), classification: z.string(), confidence: z.number().optional(), method: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.classifyAsset(assetId, classification, confidence, method), 201);
  } catch (e) { next(e); }
}
export async function createTranscode(req: Request, res: Response, next: NextFunction) {
  try {
    const { assetId, format, resolution } = z.object({ assetId: z.number(), format: z.string(), resolution: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createTranscodeJob(assetId, format, resolution), 201);
  } catch (e) { next(e); }
}
export async function listTranscodes(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listTranscodeJobs(req.query.assetId ? Number(req.query.assetId) : undefined, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
