import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/dataMesh.service.js';
import { successResponse } from '../utils/response.js';

export async function createProduct(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ name: z.string(), domain: z.string(), schema: z.record(z.string(), z.unknown()).optional(), ownerId: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.createDataProduct(d.name, d.domain, d.schema, d.ownerId), 201);
  } catch (e) { next(e); }
}
export async function listProducts(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listDataProducts(typeof req.query.domain === 'string' ? req.query.domain : undefined, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function createContract(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ productId: z.number(), consumer: z.string(), schemaVersion: z.string(), guarantees: z.record(z.string(), z.unknown()).optional() }).parse(req.body);
    successResponse(res, await svc.createDataContract(d.productId, d.consumer, d.schemaVersion, d.guarantees), 201);
  } catch (e) { next(e); }
}
export async function listContracts(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listDataContracts(req.query.productId ? Number(req.query.productId) : undefined)); } catch (e) { next(e); }
}
