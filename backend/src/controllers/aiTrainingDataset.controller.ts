import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/aiTrainingDataset.service.js';
import { successResponse } from '../utils/response.js';

export async function createAiTrainingDataset(req: Request, res: Response, next: NextFunction) {
  try {
    // matches the authoritative ai_training_datasets model: format carries
    // the former dataType semantics; recordCount/qualityScore have no columns
    const schema = z.object({
      name: z.string(),
      description: z.string().optional(),
      format: z.string().optional(),
      sizeBytes: z.number().int().positive().optional(),
      source: z.string(),
      isActive: z.boolean().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createAiTrainingDataset(data), 201);
  } catch (e) { next(e); }
}

export async function listAiTrainingDatasets(req: Request, res: Response, next: NextFunction) {
  try {
    const format = typeof req.query.format === 'string' ? req.query.format : undefined;
    const isActive = typeof req.query.isActive === 'string' ? req.query.isActive === 'true' : undefined;
    successResponse(res, await svc.listAiTrainingDatasets(format, isActive));
  } catch (e) { next(e); }
}

export async function getAiTrainingDataset(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getAiTrainingDataset(id));
  } catch (e) { next(e); }
}

export async function updateAiTrainingDataset(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      name: z.string().optional(),
      description: z.string().optional(),
      dataType: z.string().optional(),
      sizeBytes: z.number().int().positive().optional(),
      recordCount: z.number().int().nonnegative().optional(),
      source: z.string().optional(),
      qualityScore: z.number().min(0).max(100).optional(),
      isActive: z.boolean().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateAiTrainingDataset(id, data));
  } catch (e) { next(e); }
}

export async function deleteAiTrainingDataset(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteAiTrainingDataset(id));
  } catch (e) { next(e); }
}

export async function getDatasetsBySize(req: Request, res: Response, next: NextFunction) {
  try {
    const minBytes = typeof req.query.minBytes === 'string' ? Number(req.query.minBytes) : undefined;
    const maxBytes = typeof req.query.maxBytes === 'string' ? Number(req.query.maxBytes) : undefined;
    successResponse(res, await svc.getDatasetsBySize(minBytes, maxBytes));
  } catch (e) { next(e); }
}

export async function getDatasetStatistics(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.getDatasetStatistics());
  } catch (e) { next(e); }
}
