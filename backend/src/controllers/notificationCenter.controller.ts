
import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/notificationCenter.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

export async function inbox(req: Request, res: Response, next: NextFunction) { try { if(!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); successResponse(res, await svc.listInbox(req.user.userId, req.query.unreadOnly==='true')); } catch (e) { next(e); } }
export async function markRead(req: Request, res: Response, next: NextFunction) { try { if(!req.user) throw createError(401,'UNAUTHORIZED','Auth required'); successResponse(res, await svc.markRead(req.user.userId, Number(req.params.notificationId))); } catch (e) { next(e); } }
const templateSchema = z.object({ name:z.string(), channel:z.string(), subject:z.string().optional(), body:z.string(), variables:z.array(z.string()).optional() });
export async function createTemplate(req: Request, res: Response, next: NextFunction) { try { const d=templateSchema.parse(req.body); successResponse(res, await svc.createTemplate(d.name,d.channel,d.subject,d.body,d.variables),201); } catch (e) { next(e); } }
export async function listTemplates(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.listTemplates(req.query.channel as string)); } catch (e) { next(e); } }
export async function timeline(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.getCommunicationTimeline(req.params.entityType as string, Number(req.params.entityId))); } catch (e) { next(e); } }
const timelineAppendSchema = z.object({ channel:z.string(), sender:z.string(), receiver:z.string(), message:z.string(), status:z.string().optional() });
export async function appendTimeline(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await svc.appendTimeline(req.params.entityType as string, Number(req.params.entityId), timelineAppendSchema.parse(req.body)),201); } catch (e) { next(e); } }
