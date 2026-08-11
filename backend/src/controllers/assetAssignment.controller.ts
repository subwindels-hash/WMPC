import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/assetAssignment.service.js';
import { successResponse } from '../utils/response.js';

export async function createAssetAssignment(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      assetId: z.number(),
      assigneeId: z.number(),
      assignedBy: z.number().int().optional(),
      assignedAt: z.date().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createAssetAssignment(data), 201);
  } catch (e) { next(e); }
}

export async function listAssetAssignments(req: Request, res: Response, next: NextFunction) {
  try {
    const assetId = typeof req.query.assetId === 'string' ? Number(req.query.assetId) : undefined;
    const assigneeId = typeof req.query.assigneeId === 'string' ? Number(req.query.assigneeId) : undefined;
    const returned = req.query.returned === 'true' ? true : req.query.returned === 'false' ? false : undefined;
    successResponse(res, await svc.listAssetAssignments(assetId, assigneeId, returned));
  } catch (e) { next(e); }
}

export async function getAssetAssignment(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getAssetAssignment(id));
  } catch (e) { next(e); }
}

export async function getCurrentAssignment(req: Request, res: Response, next: NextFunction) {
  try {
    const assetId = z.number().parse(Number(req.params.assetId));
    successResponse(res, await svc.getCurrentAssignment(assetId));
  } catch (e) { next(e); }
}

export async function returnAssetAssignment(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.returnAssetAssignment(id));
  } catch (e) { next(e); }
}

export async function updateAssetAssignment(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      assetId: z.number().optional(),
      assigneeId: z.number().optional(),
      assignedBy: z.number().int().optional(),
      assignedAt: z.date().optional(),
      returnedAt: z.date().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateAssetAssignment(id, data));
  } catch (e) { next(e); }
}

export async function deleteAssetAssignment(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteAssetAssignment(id));
  } catch (e) { next(e); }
}
