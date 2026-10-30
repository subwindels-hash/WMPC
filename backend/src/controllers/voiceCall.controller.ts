import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/webrtcCall.service.js';
import { successResponse } from '../utils/response.js';

export async function initiateCall(req: Request, res: Response, next: NextFunction) {
  try {
    const d = z.object({ calleeUserId: z.number().int().positive() }).parse(req.body);
    successResponse(res, await svc.initiateCall((req as any).user?.userId, d.calleeUserId), 201);
  } catch (e) { next(e); }
}
export async function acceptCall(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.acceptCall((req as any).user?.userId, Number(req.params.id))); } catch (e) { next(e); }
}
export async function rejectCall(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.rejectCall((req as any).user?.userId, Number(req.params.id))); } catch (e) { next(e); }
}
export async function endCall(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.endCall((req as any).user?.userId, Number(req.params.id))); } catch (e) { next(e); }
}
export async function relaySignal(req: Request, res: Response, next: NextFunction) {
  try {
    const kind = req.path.includes('/offer') ? 'offer' : req.path.includes('/answer') ? 'answer' : 'ice';
    const d = z.object({ description: z.record(z.string(), z.unknown()).optional(), candidate: z.record(z.string(), z.unknown()).optional() }).parse(req.body ?? {});
    const relayed = await svc.relayCallSignal(Number(req.params.id), (req as any).user?.userId, kind, d.description ?? d.candidate ?? null);
    const { emitToUser } = await import('../socket/index.js');
    emitToUser(relayed.targetUserId, `call:${kind}`, { callId: relayed.callId, description: d.description, candidate: d.candidate, from: relayed.from });
    successResponse(res, { relayed: true, target: relayed.targetUserId });
  } catch (e) { next(e); }
}

export async function listMyCalls(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listMyCallLogs((req as any).user?.userId)); } catch (e) { next(e); }
}
export async function getCall(req: Request, res: Response, next: NextFunction) {
  try {
    const user = (req as any).user;
    successResponse(res, await svc.getCall(Number(req.params.id), user?.userId, user?.role ?? user?.roleName));
  } catch (e) { next(e); }
}
