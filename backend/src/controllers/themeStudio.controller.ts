
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/themeStudio.service.js';
import { successResponse } from '../utils/response.js';

const packageSchema = z.object({ name:z.string().min(1), slug:z.string().min(1), description:z.string().optional(), config:z.record(z.string(), z.unknown()).optional(), themeId:z.number().optional() });
export async function createPackage(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.createPackage({ ...packageSchema.parse(req.body), createdBy: (req as any).user?.userId }),201); } catch (e) { next(e); } }
export async function listPackages(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listPackages()); } catch (e) { next(e); } }
export async function brandingFooter(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.getBrandingFooterConfig()); } catch (e) { next(e); } }
const brandingUpdateSchema = z.object({ left:z.string().optional(), rightTemplate:z.string().optional(), layout:z.string().optional(), themes:z.array(z.string()).optional() });
export async function upsertBrandingFooter(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.upsertBrandingFooterConfig(brandingUpdateSchema.parse(req.body))); } catch (e) { next(e); } }
