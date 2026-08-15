import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/commerceAutomation.service.js';
import { successResponse } from '../utils/response.js';

export async function createRule(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      name: z.string().min(1).max(200),
      trigger: z.string(),
      conditions: z.array(z.object({
        field: z.string(),
        operator: z.enum(['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'contains', 'in']),
        value: z.unknown(),
      })).optional(),
      actions: z.array(z.object({
        type: z.string(),
        params: z.record(z.unknown()),
        delayMinutes: z.number().int().min(0).optional(),
        retryCount: z.number().int().min(0).optional(),
        retryDelayMs: z.number().int().min(0).optional(),
      })),
      isActive: z.boolean().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createAutomationRule({ ...data, createdBy: req.user!.userId }), 201);
  } catch (e) { next(e); }
}

export async function listRules(req: Request, res: Response, next: NextFunction) {
  try {
    const activeOnly = req.query.active === 'true';
    successResponse(res, await svc.listAutomationRules(activeOnly));
  } catch (e) { next(e); }
}

export async function listRuns(req: Request, res: Response, next: NextFunction) {
  try {
    const workflowId = typeof req.query.workflowId === 'string' ? Number(req.query.workflowId) : undefined;
    const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 20;
    successResponse(res, await svc.listAutomationRuns(workflowId, limit));
  } catch (e) { next(e); }
}

export async function retryRun(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.retryAutomationRun(id));
  } catch (e) { next(e); }
}

export async function getLogs(req: Request, res: Response, next: NextFunction) {
  try {
    const workflowId = z.number().parse(Number(req.params.workflowId));
    successResponse(res, await svc.getAutomationLogs(workflowId));
  } catch (e) { next(e); }
}

export async function getTriggers(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, svc.getAvailableTriggers());
  } catch (e) { next(e); }
}

export async function getActions(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, svc.getAvailableActions());
  } catch (e) { next(e); }
}

export async function getTemplates(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, svc.AUTOMATION_TEMPLATES);
  } catch (e) { next(e); }
}

export async function createFromTemplate(req: Request, res: Response, next: NextFunction) {
  try {
    const { templateIndex } = z.object({ templateIndex: z.number().int().min(0) }).parse(req.body);
    const templates = svc.AUTOMATION_TEMPLATES;
    if (templateIndex >= templates.length) throw new Error('Template not found');
    const tmpl = templates[templateIndex];
    const result = await svc.createAutomationRule({ ...tmpl, createdBy: req.user!.userId });
    successResponse(res, result, 201);
  } catch (e) { next(e); }
}

export async function toggleRule(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body);
    const { PrismaClient } = await import('@prisma/client');
    const { prismaClientOptions } = await import('../config/prismaAdapter.js');
    const p = new (PrismaClient as any)(prismaClientOptions());
    const updated = await p.workflow.update({ where: { id }, data: { is_active: isActive } });
    successResponse(res, updated);
  } catch (e) { next(e); }
}