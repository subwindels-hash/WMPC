
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/businessRule.service.js';
import { successResponse } from '../utils/response.js';

const createSchema = z.object({ name:z.string().min(1), domain:z.string().optional(), condition:z.record(z.string(), z.unknown()), action:z.record(z.string(), z.unknown()), priority:z.number().optional() });
export async function createRule(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.createRule(createSchema.parse(req.body)),201); } catch (e) { next(e); } }
export async function listRules(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listRules(req.query.domain as string)); } catch (e) { next(e); } }
const execSchema = z.object({ entityType:z.string().optional(), entityId:z.number().optional(), input:z.record(z.string(), z.unknown()).optional() });
export async function executeRule(req: Request, res: Response, next: NextFunction) { try { const d=execSchema.parse(req.body); successResponse(res, await svc.executeRule(Number(req.params.id), d.entityType, d.entityId, d.input)); } catch (e) { next(e); } }
