import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/edgeOffline.service.js';
import { successResponse } from '../utils/response.js';

export async function registerDevice(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, deviceType, location, syncMode } = z.object({ name: z.string(), deviceType: z.string(), location: z.string().optional(), syncMode: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.registerDevice(name, deviceType, location, syncMode), 201);
  } catch (e) { next(e); }
}
export async function listDevices(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listDevices(typeof req.query.deviceType === 'string' ? req.query.deviceType : undefined, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function upsertCache(req: Request, res: Response, next: NextFunction) {
  try {
    const { deviceId, entityType, entityId, data, version, expiresAt } = z.object({ deviceId: z.number(), entityType: z.string(), entityId: z.number(), data: z.record(z.string(), z.unknown()), version: z.number().optional(), expiresAt: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.upsertCache(deviceId, entityType, entityId, data, version, expiresAt ? new Date(expiresAt) : undefined), 201);
  } catch (e) { next(e); }
}
export async function enqueue(req: Request, res: Response, next: NextFunction) {
  try {
    const { deviceId, operation, payload } = z.object({ deviceId: z.number(), operation: z.string(), payload: z.record(z.string(), z.unknown()) }).parse(req.body);
    successResponse(res, await svc.enqueueOperation(deviceId, operation, payload), 201);
  } catch (e) { next(e); }
}
export async function listQueue(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listQueue(req.query.deviceId ? Number(req.query.deviceId) : undefined, typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); }
}
export async function markSynced(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.markSynced(Number(req.params.id))); } catch (e) { next(e); }
}
export async function openConflict(req: Request, res: Response, next: NextFunction) {
  try {
    const { queueId, entityType, entityId, localPayload, remotePayload } = z.object({ queueId: z.number(), entityType: z.string(), entityId: z.number(), localPayload: z.record(z.string(), z.unknown()), remotePayload: z.record(z.string(), z.unknown()) }).parse(req.body);
    successResponse(res, await svc.openConflict(queueId, entityType, entityId, localPayload, remotePayload), 201);
  } catch (e) { next(e); }
}
export async function resolveConflict(req: Request, res: Response, next: NextFunction) {
  try {
    const { resolution, payload } = z.object({ resolution: z.string(), payload: z.record(z.string(), z.unknown()).optional() }).parse(req.body);
    successResponse(res, await svc.resolveConflict(Number(req.params.id), resolution, payload));
  } catch (e) { next(e); }
}
