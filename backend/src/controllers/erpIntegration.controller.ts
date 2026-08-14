import { prismaClientOptions } from '../config/prismaAdapter.js';
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/erpIntegration.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const createSchema = z.object({ name: z.string().min(1), type: z.string().min(1), connectionType: z.string().optional(), config: z.record(z.unknown()) });

export async function createIntegration(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    successResponse(res, await svc.createIntegration(createSchema.parse(req.body)), 201);
  } catch (e) { next(e); }
}

export async function listIntegrations(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listIntegrations()); } catch (e) { next(e); }
}

export async function listSyncLogs(req: Request, res: Response, next: NextFunction) {
  try { const { PrismaClient } = await import('@prisma/client'); const prisma = new PrismaClient(prismaClientOptions()); successResponse(res, await prisma.erpSyncLog.findMany({ where: { integration_id: Number(req.params.id) }, orderBy: { created_at: 'desc' }, take: 50 })); } catch (e) { next(e); }
}

const mappingSchema = z.object({ sourceField: z.string(), targetField: z.string(), transformation: z.record(z.unknown()).optional(), validation: z.record(z.unknown()).optional() });
export async function createMapping(req: Request, res: Response, next: NextFunction) {
  try { const data = mappingSchema.parse(req.body); successResponse(res, await svc.createMappingRule(Number(req.params.id), data.sourceField, data.targetField, data.transformation, data.validation), 201); } catch (e) { next(e); }
}

export async function listConflicts(req: Request, res: Response, next: NextFunction) {
  try { const { PrismaClient } = await import('@prisma/client'); const prisma = new PrismaClient(prismaClientOptions()); successResponse(res, await prisma.erpConflict.findMany({ where: { integration_id: Number(req.params.id) }, orderBy: { created_at: 'desc' } })); } catch (e) { next(e); }
}

const resolveSchema = z.object({ strategy: z.string(), resolvedData: z.record(z.unknown()).optional() });
export async function resolveConflict(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    const { strategy, resolvedData } = resolveSchema.parse(req.body);
    successResponse(res, await svc.resolveConflictRecord(Number(req.params.conflictId), req.user.userId, strategy, resolvedData));
  } catch (e) { next(e); }
}
