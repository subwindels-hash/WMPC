import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/digitalTwinPlatform.service.js';
import { successResponse } from '../utils/response.js';

export async function createNetwork(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ name: z.string(), networkType: z.string(), nodes: z.array(z.record(z.string(), z.unknown())).optional(), edges: z.array(z.record(z.string(), z.unknown())).optional() }).parse(req.body);
    successResponse(res, await svc.createNetwork(d.name, d.networkType, d.nodes, d.edges), 201);
  } catch (e) { next(e); }
}
export async function listNetworks(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listNetworks(typeof req.query.networkType === 'string' ? req.query.networkType : undefined)); } catch (e) { next(e); }
}
export async function updateHealth(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ healthScore: z.number() }).parse(req.body);
    successResponse(res, await svc.updateNetworkHealth(Number(req.params.id), d.healthScore));
  } catch (e) { next(e); }
}
export async function createReplay(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ networkId: z.number().optional(), replayType: z.string(), fromTime: z.string(), toTime: z.string(), events: z.array(z.record(z.string(), z.unknown())).optional() }).parse(req.body);
    successResponse(res, await svc.createReplay(d.networkId, d.replayType, new Date(d.fromTime), new Date(d.toTime), d.events), 201);
  } catch (e) { next(e); }
}
export async function listReplays(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listReplays(req.query.networkId ? Number(req.query.networkId) : undefined)); } catch (e) { next(e); }
}
