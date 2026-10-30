
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/appStore.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const createSchema = z.object({ name: z.string().min(1), slug: z.string().min(1), appType: z.string().optional(), developer: z.string().min(1), description: z.string().optional(), permissions: z.array(z.string()).optional() });
export async function createApp(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.createApp(createSchema.parse(req.body)), 201); } catch (e) { next(e); } }
export async function listApps(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listApps(req.query.appType as string, req.query.verifiedOnly==='true')); } catch (e) { next(e); } }
export async function createVersion(req: Request, res: Response, next: NextFunction) { try { const { version, changelog, fileUrl }=z.object({ version:z.string(), changelog:z.string().optional(), fileUrl:z.string().optional() }).parse(req.body); successResponse(res, await svc.createVersion(Number(req.params.id), version, changelog, fileUrl),201); } catch (e) { next(e); } }
export async function installApp(req: Request, res: Response, next: NextFunction) { try { if(!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); const { tenantId, config }=z.object({ tenantId:z.number().optional(), config:z.record(z.string(), z.unknown()).optional() }).parse(req.body); successResponse(res, await svc.installApp(Number(req.params.id), req.user.userId, tenantId, config),201); } catch (e) { next(e); } }
export async function addReview(req: Request, res: Response, next: NextFunction) { try { if(!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); const { rating, review }=z.object({ rating:z.number().min(1).max(5), review:z.string().optional() }).parse(req.body); successResponse(res, await svc.addReview(Number(req.params.id), req.user.userId, rating, review),201); } catch (e) { next(e); } }
