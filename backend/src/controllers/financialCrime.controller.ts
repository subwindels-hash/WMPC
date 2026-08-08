
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/financialCrime.service.js';
import { successResponse } from '../utils/response.js';
const checkSchema = z.object({ userId:z.number(), checkType:z.string(), provider:z.string().optional() });
export async function createCheck(req: Request, res: Response, next: NextFunction) { try { const d=checkSchema.parse(req.body); successResponse(res, await svc.createComplianceCheck(d.userId,d.checkType,d.provider),201); } catch (e) { next(e); } }
export async function listChecks(req: Request, res: Response, next: NextFunction) { try { const { PrismaClient } = await import('@prisma/client'); const prisma=new PrismaClient(); successResponse(res, await prisma.complianceCheck.findMany({ orderBy:{created_at:'desc'}, take:50 })); } catch (e) { next(e); } }
const monitorSchema = z.object({ userId:z.number(), amount:z.number(), currency:z.string().optional() });
export async function monitor(req: Request, res: Response, next: NextFunction) { try { const d=monitorSchema.parse(req.body); successResponse(res, await svc.monitorTransaction(d.userId,d.amount,d.currency),201); } catch (e) { next(e); } }
