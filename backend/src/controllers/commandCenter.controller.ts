import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/commandCenter.service.js';
import { successResponse } from '../utils/response.js';

export async function addWidget(req: Request, res: Response, next: NextFunction) {
  try {
    const { dashboardId, widgetType, config, position } = z.object({ dashboardId: z.number(), widgetType: z.string(), config: z.record(z.string(), z.unknown()).optional(), position: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.addWidget(dashboardId, widgetType, config, position), 201);
  } catch (e) { next(e); }
}
export async function listWidgets(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listWidgets(Number(req.params.dashboardId))); } catch (e) { next(e); }
}
export async function executeCommand(req: Request, res: Response, next: NextFunction) {
  try {
    const { commandText } = z.object({ commandText: z.string() }).parse(req.body);
    successResponse(res, await svc.executeCommand((req as any).user?.userId ?? 0, commandText), 201);
  } catch (e) { next(e); }
}
export async function listExecutions(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listExecutions(typeof req.query.userId === 'string' ? Number(req.query.userId) : undefined, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
