import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/developerPlatform.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const keySchema = z.object({ name: z.string().min(1), scopes: z.array(z.string()).optional() });
const hookSchema = z.object({ url: z.string().url(), events: z.array(z.string()).optional() });

export async function createKey(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); const result = await svc.createApiKey(req.user.userId, keySchema.parse(req.body)); successResponse(res, result, 201); } catch (e) { next(e); } }
export async function listKeys(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); successResponse(res, await svc.listApiKeys(req.user.userId)); } catch (e) { next(e); } }
export async function revokeKey(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); successResponse(res, await svc.revokeApiKey(req.user.userId, Number(req.params.id))); } catch (e) { next(e); } }
export async function createHook(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); successResponse(res, await svc.createWebhook(req.user.userId, hookSchema.parse(req.body)), 201); } catch (e) { next(e); } }
export async function listHooks(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); successResponse(res, await svc.listWebhooks(req.user.userId)); } catch (e) { next(e); } }
