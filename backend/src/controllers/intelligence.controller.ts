import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/intelligence.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const eventSchema = z.object({ title: z.string().min(1), description: z.string().optional(), eventType: z.string().optional(), startTime: z.string().datetime(), endTime: z.string().datetime(), timezone: z.string().optional(), attendees: z.array(z.record(z.unknown())).optional() });
const formSchema = z.object({ name: z.string().min(1), slug: z.string().optional(), description: z.string().optional(), fields: z.array(z.record(z.unknown())).optional() });
const submitSchema = z.object({ data: z.record(z.unknown()) });
const secretSchema = z.object({ key: z.string().min(1), value: z.string().min(1), description: z.string().optional(), category: z.string().optional(), rotationDays: z.number().int().optional() });
const adrSchema = z.object({ title: z.string().min(1), context: z.string().min(1), decision: z.string().min(1), consequences: z.string().optional(), tags: z.array(z.string()).optional() });

export async function createEvent(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.createEvent(req.user.userId, eventSchema.parse(req.body)), 201); } catch (e) { next(e); } }
export async function listEvents(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.listEvents(req.user.userId, req.query.from ? new Date(String(req.query.from)) : undefined, req.query.to ? new Date(String(req.query.to)) : undefined)); } catch (e) { next(e); } }
export async function createForm(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.createForm(formSchema.parse(req.body)), 201); } catch (e) { next(e); } }
export async function listForms(_req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listForms()); } catch (e) { next(e); } }
export async function submitForm(req: Request, res: Response, next: NextFunction) { try { const data = submitSchema.parse(req.body); successResponse(res, await svc.submitForm(Number(req.params.formId), req.user?.userId ?? null, data.data), 201); } catch (e) { next(e); } }
export async function storeSecret(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); const masterKey = process.env.SECRET_MASTER_KEY || 'default-dev-key-CHANGE-IN-PROD'; const data = secretSchema.parse(req.body); successResponse(res, await svc.storeSecret(data.key, data.value, masterKey, { description: data.description, category: data.category, rotationDays: data.rotationDays }), 201); } catch (e) { next(e); } }
export async function listSecrets(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.listSecrets()); } catch (e) { next(e); } }
export async function createAdr(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await svc.createAdr(req.user.userId, adrSchema.parse(req.body)), 201); } catch (e) { next(e); } }
export async function listAdrs(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listAdrs(typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); } }
