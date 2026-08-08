
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/governmentEdition.service.js';
import { successResponse } from '../utils/response.js';
export async function createProcurement(req: Request, res: Response, next: NextFunction) { try { const { title, agency, procurementType, value }=z.object({ title:z.string(), agency:z.string(), procurementType:z.string(), value:z.number().optional() }).parse(req.body); successResponse(res, await svc.createGovernmentProcurement(title,agency,procurementType,value),201); } catch (e) { next(e); } }
export async function createPublicTender(req: Request, res: Response, next: NextFunction) { try { const { tenderNumber, title, agency, description, value, deadline }=z.object({ tenderNumber:z.string(), title:z.string(), agency:z.string(), description:z.string().optional(), value:z.number().optional(), deadline:z.string().optional() }).parse(req.body); successResponse(res, await svc.createPublicTender(tenderNumber,title,agency,description,value,deadline?new Date(deadline):undefined),201); } catch (e) { next(e); } }
