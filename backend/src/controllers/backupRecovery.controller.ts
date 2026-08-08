
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/backupRecovery.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const backupSchema = z.object({ type: z.string(), entityType: z.string(), location: z.string(), sizeBytes: z.number().optional(), encryption: z.string().optional(), checksum: z.string().optional(), rpoTarget: z.number().optional(), rtoTarget: z.number().optional() });
export async function createBackup(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.createBackupRecord(backupSchema.parse(req.body) as any),201); } catch (e) { next(e); } }
export async function listBackups(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listBackups(req.query.entityType as string)); } catch (e) { next(e); } }
export async function testRestore(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.testRestore(Number(req.params.id))); } catch (e) { next(e); } }
export async function createDrPlan(req: Request, res: Response, next: NextFunction) { try { const data=z.object({ name:z.string(), description:z.string().optional(), rpoMinutes:z.number(), rtoMinutes:z.number(), steps:z.array(z.object({ order:z.number(), action:z.string(), responsible:z.string(), timeout:z.number() })) }).parse(req.body); successResponse(res, await svc.createDrPlan(data),201); } catch (e) { next(e); } }
export async function listHa(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listHaStatus()); } catch (e) { next(e); } }
export async function failover(req: Request, res: Response, next: NextFunction) { try { if(!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); const { fromRegion, toRegion, reason }=z.object({ fromRegion:z.string(), toRegion:z.string(), reason:z.string() }).parse(req.body); successResponse(res, await svc.recordFailover(fromRegion,toRegion,reason,req.user.userId),201); } catch (e) { next(e); } }
