
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/dataGovernance.service.js';
import { successResponse } from '../utils/response.js';

export async function listCatalog(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listCatalog()); } catch (e) { next(e); } }
const catalogSchema = z.object({ name: z.string().min(1), type: z.string().min(1), location: z.string().min(1), owner: z.string().optional(), classification: z.string().optional(), piiFields: z.array(z.string()).optional() });
export async function createCatalog(req: Request, res: Response, next: NextFunction) { try { const d=catalogSchema.parse(req.body); successResponse(res, await svc.createCatalogEntry(d.name,d.type,d.location,d.owner,d.classification,d.piiFields),201); } catch (e) { next(e); } }
export async function qualityReports(req: Request, res: Response, next: NextFunction) { try { const { PrismaClient } = await import('@prisma/client'); const prisma=new PrismaClient(); successResponse(res, await prisma.dataQualityReport.findMany({ orderBy:{generated_at:'desc'}, take:50 })); } catch (e) { next(e); } }
export async function complianceReports(req: Request, res: Response, next: NextFunction) { try { const { PrismaClient } = await import('@prisma/client'); const prisma=new PrismaClient(); successResponse(res, await prisma.complianceReport.findMany({ orderBy:{generated_at:'desc'}, take:50 })); } catch (e) { next(e); } }
