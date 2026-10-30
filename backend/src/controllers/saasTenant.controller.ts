
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/saasTenant.service.js';
import { successResponse } from '../utils/response.js';

const createSchema = z.object({ name:z.string().min(1), slug:z.string().min(1), domain:z.string().optional(), plan:z.string().optional(), settings:z.record(z.string(), z.unknown()).optional() });
export async function createTenant(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.provisionTenant(createSchema.parse(req.body)),201); } catch (e) { next(e); } }
export async function listTenants(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listTenants(req.query.status as string)); } catch (e) { next(e); } }
export async function createSubscription(req: Request, res: Response, next: NextFunction) { try { const { plan, billingCycle }=z.object({ plan:z.string(), billingCycle:z.string().optional() }).parse(req.body); successResponse(res, await svc.createSubscription(Number(req.params.id), plan, billingCycle),201); } catch (e) { next(e); } }
export async function recordUsage(req: Request, res: Response, next: NextFunction) { try { const { metric, quantity, period }=z.object({ metric:z.string(), quantity:z.number(), period:z.string().optional() }).parse(req.body); successResponse(res, await svc.recordUsage(Number(req.params.id), metric, quantity, period),201); } catch (e) { next(e); } }
