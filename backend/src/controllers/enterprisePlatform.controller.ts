import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as aiModel from '../services/aiModel.service.js';
import * as docMgmt from '../services/documentManagement.service.js';
import * as iam from '../services/enterpriseIAM.service.js';
import * as crm from '../services/crm360.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

// AI Models
const modelSchema = z.object({ name: z.string().min(1), modelType: z.string(), provider: z.string().optional(), version: z.string().optional(), config: z.record(z.string(), z.unknown()).optional(), guardrails: z.record(z.string(), z.unknown()).optional() });
const promptSchema = z.object({ name: z.string().min(1), template: z.string().min(1), variables: z.array(z.string()).optional() });
export async function createModel(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await aiModel.createModel(req.user.userId, modelSchema.parse(req.body)), 201); } catch (e) { next(e); } }
export async function listModels(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await aiModel.listModels(typeof req.query.status === 'string' ? req.query.status : undefined)); } catch (e) { next(e); } }
export async function deployModel(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await aiModel.deployModel(Number(req.params.id))); } catch (e) { next(e); } }
export async function retireModel(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await aiModel.retireModel(Number(req.params.id))); } catch (e) { next(e); } }
export async function createPrompt(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await aiModel.createPrompt(Number(req.params.modelId), promptSchema.parse(req.body)), 201); } catch (e) { next(e); } }
export async function listPrompts(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await aiModel.listPrompts(Number(req.params.modelId))); } catch (e) { next(e); } }

// Documents
const docSchema = z.object({ name: z.string().min(1), docType: z.string().optional(), fileUrl: z.string().min(1), fileSize: z.number().int().optional(), mimeType: z.string().optional(), tags: z.array(z.string()).optional(), accessLevel: z.string().optional(), metadata: z.record(z.string(), z.unknown()).optional() });
export async function uploadDoc(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await docMgmt.uploadDocument(req.user.userId, docSchema.parse(req.body)), 201); } catch (e) { next(e); } }
export async function listDocs(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await docMgmt.listDocuments({ docType: typeof req.query.docType === 'string' ? req.query.docType : undefined, accessLevel: typeof req.query.accessLevel === 'string' ? req.query.accessLevel : undefined })); } catch (e) { next(e); } }
export async function getDoc(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await docMgmt.getDocument(Number(req.params.id))); } catch (e) { next(e); } }

// SSO
const ssoSchema = z.object({ provider: z.string().min(1), displayName: z.string().min(1), clientId: z.string().min(1), clientSecret: z.string().min(1), scopes: z.array(z.string()).optional(), redirectUrl: z.string().min(1), isEnabled: z.boolean().optional() });
export async function upsertSso(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await iam.upsertSsoConfig(ssoSchema.parse(req.body)), 201); } catch (e) { next(e); } }
export async function listSso(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await iam.listSsoConfigs()); } catch (e) { next(e); } }
export async function toggleSso(req: Request, res: Response, next: NextFunction) { try { const { enabled } = z.object({ enabled: z.boolean() }).parse(req.body); successResponse(res, await iam.toggleSso(req.params.provider, enabled)); } catch (e) { next(e); } }

// ---- Attribute-based access-control policy catalog (admin) ----
export async function listAbacPolicies(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({
      resource: z.string().trim().min(1).max(100).optional(),
      action: z.string().trim().min(1).max(100).optional(),
    }).parse(req.query);
    successResponse(res, await iam.listAbacPolicies(query));
  } catch (e) { next(e); }
}

// ---- Session 16 Deep Batch 2 — Temporary privilege elevation (Step 146) ----

export async function requestElevation(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth');
    const data = z.object({ userId: z.number().int(), requestedRole: z.string().min(1), reason: z.string().min(1), expiresAt: z.string().datetime().optional() }).parse(req.body);
    successResponse(res, await iam.requestElevation({ ...data, requestedBy: req.user.userId, expiresAt: data.expiresAt ? new Date(data.expiresAt) : undefined }), 201);
  } catch (e) { next(e); }
}
export async function decideElevation(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Auth');
    const { to } = z.object({ to: z.enum(['APPROVED', 'REJECTED']) }).parse(req.body);
    successResponse(res, await iam.decideElevation(Number(req.params.id), req.user.userId, to));
  } catch (e) { next(e); }
}
export async function listElevations(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await iam.listElevations({ userId: req.query.userId ? Number(req.query.userId) : undefined, status: typeof req.query.status === 'string' ? req.query.status : undefined }));
  } catch (e) { next(e); }
}

// CRM
const segmentSchema = z.object({ name: z.string().min(1), description: z.string().optional(), rules: z.record(z.string(), z.unknown()).optional() });
export async function createSegment(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); successResponse(res, await crm.createSegment(segmentSchema.parse(req.body)), 201); } catch (e) { next(e); } }
export async function listSegments(req: Request, res: Response, next: NextFunction) { try { successResponse(res, await crm.listSegments()); } catch (e) { next(e); } }
export async function customer360(req: Request, res: Response, next: NextFunction) { try { if (!req.user) throw createError(401,'UNAUTHORIZED','Auth'); const isAdmin = req.user.roleName === 'ADMIN' || req.user.roleName === 'SUPER_ADMIN'; const userId = isAdmin && req.params.userId ? Number(req.params.userId) : req.user.userId; successResponse(res, await crm.customer360(userId)); } catch (e) { next(e); } }
