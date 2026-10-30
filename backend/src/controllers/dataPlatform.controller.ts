
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/dataPlatform.service.js';
import { successResponse } from '../utils/response.js';
export async function createLake(req: Request, res: Response, next: NextFunction) { try { const { name, type, location, config }=z.object({ name:z.string(), type:z.string(), location:z.string(), config:z.record(z.string(), z.unknown()).optional() }).parse(req.body); successResponse(res, await svc.createDataLake(name,type,location,config),201); } catch (e) { next(e); } }
export async function createEtl(req: Request, res: Response, next: NextFunction) { try { const { name, type, source, destination, schedule }=z.object({ name:z.string(), type:z.string(), source:z.string(), destination:z.string(), schedule:z.string().optional() }).parse(req.body); successResponse(res, await svc.createEtlJob(name,type,source,destination,schedule),201); } catch (e) { next(e); } }
