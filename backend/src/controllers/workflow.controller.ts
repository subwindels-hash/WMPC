import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/workflow.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

// Triggers mirror the Prisma WorkflowTrigger enum. An unknown trigger used to reach
// the database and surface as a 500; it is now a 400 validation error.
const WORKFLOW_TRIGGERS = ['ORDER_CREATED', 'ORDER_PAID', 'ORDER_DELIVERED', 'PRODUCT_CREATED', 'USER_REGISTERED', 'FRAUD_DETECTED', 'MANUAL', 'SCHEDULED'] as const;
const wfSchema = z.object({
  name: z.string().trim().min(1).max(200),
  trigger: z.enum(WORKFLOW_TRIGGERS),
  nodes: z.array(z.record(z.string(), z.unknown())).optional(),
});

export async function create(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth required');
    const input = wfSchema.parse(req.body);
    // A workflow must describe at least one step and every step must be a known node type.
    // Previously these were never checked on create, so empty or unknown graphs were stored.
    const graph = svc.validateWorkflowNodes(input.nodes ?? []);
    if (!graph.ok) throw createError(400, 'VALIDATION_ERROR', graph.error ?? 'Invalid workflow nodes');
    successResponse(res, await svc.createWorkflow(req.user.userId, input), 201);
  } catch (e) { next(e); }
}
export async function list(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listWorkflows({ activeOnly: req.query.active === 'true' })); } catch (e) { next(e); } }
export async function runs(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listRuns(req.query.wfId ? Number(req.query.wfId) : undefined)); } catch (e) { next(e); } }
