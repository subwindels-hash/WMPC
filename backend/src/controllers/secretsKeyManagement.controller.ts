import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/secretsKeyManagement.service.js';
import { successResponse } from '../utils/response.js';

export async function storeSecret(req: Request, res: Response, next: NextFunction) {
  try {
    // 2026-10-19: this read `SECRET_MASTER_KEY` (no S) with a hardcoded dev
    // fallback, while every consumer of the vault resolves SECRETS_MASTER_KEY —
    // so a key stored here could not be decrypted by the code that needed it.
    const masterKey = svc.secretsMasterKey();
    const { key, value, description, category, rotationDays } = z.object({ key: z.string().min(1), value: z.string().min(1), description: z.string().optional(), category: z.string().optional(), rotationDays: z.number().int().optional() }).parse(req.body);
    successResponse(res, await svc.storeSecret(key, value, masterKey, { description, category, rotationDays }), 201);
  } catch (e) { next(e); }
}
export async function listSecrets(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listSecrets()); } catch (e) { next(e); }
}
export async function createKey(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, algorithm, keyType } = z.object({ name: z.string(), algorithm: z.string().optional(), keyType: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.createEncryptionKey(name, algorithm, keyType), 201);
  } catch (e) { next(e); }
}
export async function listKeys(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listEncryptionKeys()); } catch (e) { next(e); }
}
export async function createCertificate(req: Request, res: Response, next: NextFunction) {
  try {
    const { name, issuer, subject, fingerprint, expiresAt, keyId } = z.object({ name: z.string(), issuer: z.string().optional(), subject: z.string().optional(), fingerprint: z.string().optional(), expiresAt: z.string().optional(), keyId: z.number().optional() }).parse(req.body);
    successResponse(res, await svc.createCertificate(name, { issuer, subject, fingerprint, expiresAt: expiresAt ? new Date(expiresAt) : undefined, keyId }), 201);
  } catch (e) { next(e); }
}
export async function listCertificates(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listCertificates()); } catch (e) { next(e); }
}
export async function createRotationPolicy(req: Request, res: Response, next: NextFunction) {
  try {
    const { target, rotationDays } = z.object({ target: z.string(), rotationDays: z.number().int().min(1) }).parse(req.body);
    successResponse(res, await svc.createRotationPolicy(target, rotationDays), 201);
  } catch (e) { next(e); }
}
export async function listRotationPolicies(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listRotationPolicies()); } catch (e) { next(e); }
}
