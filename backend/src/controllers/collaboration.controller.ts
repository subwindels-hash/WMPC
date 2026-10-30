import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/collaboration.service.js';
import { successResponse } from '../utils/response.js';

export async function createWorkspace(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, workspaceType } = z.object({ name: z.string(), workspaceType: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createWorkspace(name, workspaceType, (req as any).user?.userId ?? 0), 201);
  } catch (e) { next(e); }
}
export async function listWorkspaces(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listWorkspaces((req as any).user?.userId ?? 0)); } catch (e) { next(e); }
}
export async function addMember(req: Request, res: Response, next: NextFunction) {
  try {
    const { workspaceId, userId, role } = z.object({ workspaceId: z.number(), userId: z.number(), role: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.addWorkspaceMember(workspaceId, userId, role), 201);
  } catch (e) { next(e); }
}
export async function listMembers(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listWorkspaceMembers(Number(req.params.workspaceId))); } catch (e) { next(e); }
}
export async function openSession(req: Request, res: Response, next: NextFunction) {
  try {
    const { workspaceId, sessionType, recordingUrl } = z.object({ workspaceId: z.number(), sessionType: z.string(), recordingUrl: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.openSession(workspaceId, sessionType, recordingUrl), 201);
  } catch (e) { next(e); }
}
export async function sendMessage(req: Request, res: Response, next: NextFunction) {
  try {
    const { sessionId, content, messageType, metadata } = z.object({ sessionId: z.number(), content: z.string(), messageType: z.string().optional(), metadata: z.record(z.string(), z.unknown()).optional() }).parse(req.body);
    successResponse(res, await svc.sendMessage(sessionId, (req as any).user?.userId ?? 0, content, messageType, metadata), 201);
  } catch (e) { next(e); }
}
export async function listMessages(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listMessages(Number(req.params.sessionId))); } catch (e) { next(e); }
}
export async function createWhiteboard(req: Request, res: Response, next: NextFunction) {
  try {
    const { sessionId, name, boardData } = z.object({ sessionId: z.number(), name: z.string(), boardData: z.record(z.string(), z.unknown()).optional() }).parse(req.body);
    successResponse(res, await svc.createWhiteboard(sessionId, name, (req as any).user?.userId, boardData), 201);
  } catch (e) { next(e); }
}
export async function addNote(req: Request, res: Response, next: NextFunction) {
  try {
    const { sessionId, noteType, content } = z.object({ sessionId: z.number(), noteType: z.string(), content: z.string() }).parse(req.body);
    successResponse(res, await svc.addMeetingNote(sessionId, noteType, content, (req as any).user?.userId), 201);
  } catch (e) { next(e); }
}
