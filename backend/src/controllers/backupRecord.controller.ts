import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/backupRecord.service.js';
import { successResponse } from '../utils/response.js';

export async function createBackupRecord(req: Request, res: Response, next: NextFunction) {
  try {
    const schema = z.object({
      type: z.string(),
      entityType: z.string(),
      location: z.string(),
      sizeBytes: z.number().int().optional(),
      encryption: z.string().optional(),
      checksum: z.string().optional(),
      status: z.string().optional(),
      verifiedAt: z.date().optional(),
      expiresAt: z.date().optional(),
      rpoTarget: z.number().int().optional(),
      rtoTarget: z.number().int().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.createBackupRecord(data), 201);
  } catch (e) { next(e); }
}

export async function listBackupRecords(req: Request, res: Response, next: NextFunction) {
  try {
    const type = typeof req.query.type === 'string' ? req.query.type : undefined;
    const entityType = typeof req.query.entityType === 'string' ? req.query.entityType : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const location = typeof req.query.location === 'string' ? req.query.location : undefined;
    successResponse(res, await svc.listBackupRecords(type, entityType, status, location));
  } catch (e) { next(e); }
}

export async function getBackupRecord(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.getBackupRecord(id));
  } catch (e) { next(e); }
}

export async function getLatestBackups(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.getLatestBackups());
  } catch (e) { next(e); }
}

export async function getBackupsNeedingVerification(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.getBackupsNeedingVerification());
  } catch (e) { next(e); }
}

export async function getExpiredBackups(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.getExpiredBackups());
  } catch (e) { next(e); }
}

export async function verifyBackup(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.verifyBackup(id));
  } catch (e) { next(e); }
}

export async function getBackupStatistics(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.getBackupStatistics());
  } catch (e) { next(e); }
}

export async function updateBackupRecord(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    const schema = z.object({
      type: z.string().optional(),
      entityType: z.string().optional(),
      location: z.string().optional(),
      sizeBytes: z.number().int().optional(),
      encryption: z.string().optional(),
      checksum: z.string().optional(),
      status: z.string().optional(),
      verifiedAt: z.date().optional(),
      expiresAt: z.date().optional(),
      rpoTarget: z.number().int().optional(),
      rtoTarget: z.number().int().optional(),
    });
    const data = schema.parse(req.body);
    successResponse(res, await svc.updateBackupRecord(id, data));
  } catch (e) { next(e); }
}

export async function deleteBackupRecord(req: Request, res: Response, next: NextFunction) {
  try {
    const id = z.number().parse(Number(req.params.id));
    successResponse(res, await svc.deleteBackupRecord(id));
  } catch (e) { next(e); }
}
