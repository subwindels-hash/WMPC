import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/securityComm.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const reportSchema = z.object({ conversationId: z.number().int().positive(), reason: z.string(), description: z.string().max(5000).optional() });
const actionSchema = z.object({ conversationId: z.number().int().positive(), actionType: z.string(), targetUserId: z.number().int().optional(), note: z.string().optional() });

export async function report(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = reportSchema.parse(req.body);
    successResponse(res, await svc.reportConversation({ ...data, reporterId: req.user.userId }), 201);
  } catch (e) { next(e); }
}
export async function listReports(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listReports(typeof req.query.status === 'string' ? req.query.status : undefined)); }
  catch (e) { next(e); }
}
export async function resolveReport(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const { status, note } = z.object({ status: z.string(), note: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.resolveReport(Number(req.params.id), req.user.userId, status, note));
  } catch (e) { next(e); }
}
export async function moderatorAction(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = actionSchema.parse(req.body);
    successResponse(res, await svc.moderatorAction({ ...data, adminId: req.user.userId }), 201);
  } catch (e) { next(e); }
}
export async function createInvestigation(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const { reportId, priority } = z.object({ reportId: z.number().int().optional(), priority: z.number().int().min(1).max(10).optional() }).parse(req.body);
    successResponse(res, await svc.createInvestigationCase(reportId, priority), 201);
  } catch (e) { next(e); }
}
// AI conversation scanner (public utility — for the client or socket layer)
export async function scanContent(req: Request, res: Response, next: NextFunction) {
  try {
    const { content } = z.object({ content: z.string() }).parse(req.body);
    successResponse(res, svc.scanMessageContent(content));
  } catch (e) { next(e); }
}

// ---- Session 13 Deep Batch 2 — voice/video calls + attachments ----

const startCallSchema = z.object({ conversationId: z.number().int().positive(), callerId: z.number().int().positive(), calleeId: z.number().int().positive(), groupCall: z.boolean().optional() });
const attachmentSchema = z.object({ conversationId: z.number().int().positive(), kind: z.string(), url: z.string().min(1), mimeType: z.string().optional(), sizeBytes: z.number().int().optional(), messageId: z.number().int().optional() });

export async function startVoice(req: Request, res: Response, next: NextFunction) {
  try {
    const data = startCallSchema.parse(req.body);
    successResponse(res, await svc.startVoiceCall(data.conversationId, data.callerId, data.calleeId), 201);
  } catch (e) { next(e); }
}
export async function startVideo(req: Request, res: Response, next: NextFunction) {
  try {
    const data = startCallSchema.parse(req.body);
    successResponse(res, await svc.startVideoCall(data.conversationId, data.callerId, data.calleeId, data.groupCall ?? false), 201);
  } catch (e) { next(e); }
}
export async function endVoice(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await svc.endCall('VOICE', Number(req.params.id), req.user.userId));
  } catch (e) { next(e); }
}
export async function endVideo(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await svc.endCall('VIDEO', Number(req.params.id), req.user.userId));
  } catch (e) { next(e); }
}
export async function addRecording(req: Request, res: Response, next: NextFunction) {
  try {
    const data = z.object({ callKind: z.enum(['VOICE', 'VIDEO']), url: z.string().min(1), durationSeconds: z.number().int().optional() }).parse(req.body);
    successResponse(res, await svc.recordCall(Number(req.params.id), data.callKind, data.url, data.durationSeconds), 201);
  } catch (e) { next(e); }
}
export async function addAttachment(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = attachmentSchema.parse(req.body);
    successResponse(res, await svc.recordAttachment({ ...data, uploaderId: req.user.userId }), 201);
  } catch (e) { next(e); }
}
