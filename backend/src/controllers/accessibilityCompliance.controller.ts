import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/accessibilityCompliance.service.js';
import { successResponse } from '../utils/response.js';

export async function createAccessibilityCompliance(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      entityType: z.string(),
      entityId: z.number(),
      wcagVersion: z.string().optional(),
      level: z.string().optional(),
      status: z.string().optional(),
      issues: z.array(z.record(z.string(), z.unknown())).optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createAccessibilityCompliance(data), 201);
  } catch (e) { next(e); }
}

export async function listAccessibilityCompliance(req: Request, res: Response, next: NextFunction) {
  try {
    const entityType = typeof req.query.entityType === 'string' ? req.query.entityType : undefined;
    const entityId = typeof req.query.entityId === 'string' ? Number(req.query.entityId) : undefined;
    successResponse(res, await svc.listAccessibilityCompliance(entityType, entityId));
  } catch (e) { next(e); }
}

export async function getAccessibilityCompliance(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getAccessibilityCompliance(id));
  } catch (e) { next(e); }
}

export async function updateAccessibilityCompliance(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      entityType: z.string().optional(),
      entityId: z.number().optional(),
      wcagVersion: z.string().optional(),
      level: z.string().optional(),
      status: z.string().optional(),
      issues: z.array(z.record(z.string(), z.unknown())).optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateAccessibilityCompliance(id, data));
  } catch (e) { next(e); }
}

export async function deleteAccessibilityCompliance(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteAccessibilityCompliance(id));
  } catch (e) { next(e); }
}
