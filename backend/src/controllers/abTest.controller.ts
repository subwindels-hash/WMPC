import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/abTest.service.js';
import { successResponse } from '../utils/response.js';

export async function createAbTest(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      name: z.string(),
      pageId: z.number().optional(),
      variants: z.array(z.object({
        name: z.string(),
        blocks: z.record(z.string(), z.unknown()),
        weight: z.number(),
      })),
      trafficSplit: z.record(z.string(), z.number()).optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createAbTest(data), 201);
  } catch (e) { next(e); }
}

export async function listAbTests(req: Request, res: Response, next: NextFunction) {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    successResponse(res, await svc.listAbTests(status));
  } catch (e) { next(e); }
}

export async function getAbTest(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getAbTest(id));
  } catch (e) { next(e); }
}

export async function updateAbTest(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      name: z.string().optional(),
      pageId: z.number().optional(),
      variants: z.array(z.object({
        name: z.string(),
        blocks: z.record(z.string(), z.unknown()),
        weight: z.number(),
      })).optional(),
      trafficSplit: z.record(z.string(), z.number()).optional(),
      status: z.string().optional(),
      winnerVariant: z.string().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateAbTest(id, data));
  } catch (e) { next(e); }
}

export async function deleteAbTest(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteAbTest(id));
  } catch (e) { next(e); }
}
