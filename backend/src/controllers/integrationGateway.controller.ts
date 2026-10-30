
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/integrationGateway.service.js';
import { successResponse } from '../utils/response.js';
export async function createGateway(req: Request, res: Response, next: NextFunction) { try { const { name, endpoint, targetService, config }=z.object({ name:z.string(), endpoint:z.string(), targetService:z.string(), config:z.record(z.string(), z.unknown()).optional() }).parse(req.body); successResponse(res, await svc.createApiGateway(name,endpoint,targetService,config),201); } catch (e) { next(e); } }
export async function createAdr(req: Request, res: Response, next: NextFunction) { try { const { title, context, decision, consequences, status, tags }=z.object({ title:z.string(), context:z.string(), decision:z.string(), consequences:z.string().optional(), status:z.string().optional(), tags:z.array(z.string()).optional() }).parse(req.body); successResponse(res, await svc.createAdr(title,context,decision,consequences,status,tags,(req as any).user?.userId),201); } catch (e) { next(e); } }
