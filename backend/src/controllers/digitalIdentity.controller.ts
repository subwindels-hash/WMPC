import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/digitalIdentity.service.js';
import { successResponse } from '../utils/response.js';

export async function createCredential(req: Request, res: Response, next: NextFunction) {
  try {
    const { identityId, credentialType, issuer, subject, expiresAt, metadata } = z.object({ identityId: z.number(), credentialType: z.string(), issuer: z.string(), subject: z.string(), expiresAt: z.string().optional(), metadata: z.record(z.string(), z.unknown()).optional() }).parse(req.body);
    successResponse(res, await svc.createCredential(identityId, credentialType, issuer, subject, expiresAt ? new Date(expiresAt) : undefined, metadata), 201);
  } catch (e) { next(e); }
}
export async function listCredentials(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listCredentials(Number(req.params.identityId))); } catch (e) { next(e); }
}
export async function issueVc(req: Request, res: Response, next: NextFunction) {
  try {
    const { holderUserId, type, issuer, proof, expiresAt } = z.object({ holderUserId: z.number(), type: z.string(), issuer: z.string(), proof: z.record(z.string(), z.unknown()).optional(), expiresAt: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.issueVerifiableCredential(holderUserId, type, issuer, proof, expiresAt ? new Date(expiresAt) : undefined), 201);
  } catch (e) { next(e); }
}
export async function listVcs(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.listVerifiableCredentials(Number(req.params.userId))); } catch (e) { next(e); }
}
export async function revokeVc(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.revokeCredential(Number(req.params.id))); } catch (e) { next(e); }
}
export async function upsertWallet(req: Request, res: Response, next: NextFunction) {
  try {
    const { userId, walletType } = z.object({ userId: z.number(), walletType: z.string().optional() }).parse(req.body);
    successResponse(res, await svc.upsertWallet(userId, walletType), 201);
  } catch (e) { next(e); }
}
export async function addTrustChain(req: Request, res: Response, next: NextFunction) {
  try {
    const { root, issuer, subject, depth, trustScore } = z.object({ root: z.string(), issuer: z.string(), subject: z.string(), depth: z.number(), trustScore: z.number() }).parse(req.body);
    successResponse(res, await svc.addTrustChainEntry(root, issuer, subject, depth, trustScore), 201);
  } catch (e) { next(e); }
}
