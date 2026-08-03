import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/workflow.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const wfSchema = z.object({ name: z.string().min(1), trigger: z.string(), nodes: z.array(z.record(z.unknown())).optional() });

export async function create(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); successResponse(res, await svc.createWorkflow(req.user.userId, wfSchema.parse(req.body)), 201); } catch (e) { next(e); } }
export async function list(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listWorkflows({ activeOnly: req.query.active === 'true' })); } catch (e) { next(e); } }
export async function runs(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listRuns(req.query.wfId ? Number(req.query.wfId) : undefined)); } catch (e) { next(e); } }
