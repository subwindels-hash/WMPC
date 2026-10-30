import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/decisionManagement.service.js';
import { successResponse } from '../utils/response.js';

export async function createTable(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ name: z.string(), domain: z.string(), columns: z.array(z.record(z.string(), z.unknown())).optional(), rows: z.array(z.record(z.string(), z.unknown())).optional() }).parse(req.body);
    successResponse(res, await svc.createDecisionTable(d.name, d.domain, d.columns, d.rows), 201);
  } catch (e) { next(e); }
}
export async function listTables(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listDecisionTables(typeof req.query.domain === 'string' ? req.query.domain : undefined)); } catch (e) { next(e); }
}
export async function createTree(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ name: z.string(), domain: z.string(), nodes: z.array(z.record(z.string(), z.unknown())).optional() }).parse(req.body);
    successResponse(res, await svc.createDecisionTree(d.name, d.domain, d.nodes), 201);
  } catch (e) { next(e); }
}
export async function listTrees(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listDecisionTrees(typeof req.query.domain === 'string' ? req.query.domain : undefined)); } catch (e) { next(e); }
}
