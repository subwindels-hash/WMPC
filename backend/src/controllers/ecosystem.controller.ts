import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/ecosystem.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const appSchema = z.object({ name: z.string().min(1), appType: z.string().optional(), developer: z.string().min(1), description: z.string().optional(), permissions: z.array(z.string()).optional() });
const themeSchema = z.object({ name: z.string().min(1), config: z.record(z.string(), z.unknown()).optional() });
const tenantSchema = z.object({ name: z.string().min(1), plan: z.string().optional(), domain: z.string().optional() });
const ruleSchema = z.object({ name: z.string().min(1), domain: z.string().optional(), condition: z.record(z.string(), z.unknown()).optional(), action: z.record(z.string(), z.unknown()).optional(), priority: z.number().int().optional() });

export async function createApp(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.createApp(appSchema.parse(req.body)), 201); } catch (e) { next(e); } }
export async function listApps(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listApps({ appType: typeof req.query.type === 'string' ? req.query.type : undefined, verifiedOnly: req.query.verified === 'true' })); } catch (e) { next(e); } }
export async function installApp(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.installApp(Number(req.params.id), req.user.userId)); } catch (e) { next(e); } }
export async function createTheme(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.createTheme(themeSchema.parse(req.body)), 201); } catch (e) { next(e); } }
export async function listThemes(_req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listThemes()); } catch (e) { next(e); } }
export async function activateTheme(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.activateTheme(Number(req.params.id))); } catch (e) { next(e); } }
export async function createTenant(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.createTenant(tenantSchema.parse(req.body)), 201); } catch (e) { next(e); } }
export async function listTenants(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listTenants(typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); } }
export async function updateTenantPlan(req: Request, res: Response, next: NextFunction) { try { const { plan } = z.object({ plan: z.string() }).parse(req.body); successResponse(res, await svc.updateTenantPlan(Number(req.params.id), plan)); } catch (e) { next(e); } }
export async function createRule(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.createRule(ruleSchema.parse(req.body)), 201); } catch (e) { next(e); } }
export async function listRules(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listRules(typeof req.query.domain === 'string' ? req.query.domain : undefined)); } catch (e) { next(e); } }
