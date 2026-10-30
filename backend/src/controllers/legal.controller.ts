import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { LegalDocumentType } from '@prisma/client';
import * as legalService from '../services/legal.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

// Public: list/read active documents
export async function listPublicDocuments(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await legalService.listDocuments({ activeOnly: true }));
  } catch (e) { next(e); }
}

export async function getActiveDocument(req: Request, res: Response, next: NextFunction) {
  try {
    // `type` is a Prisma enum column. Passing an unknown value straight
    // through (e.g. /legal/documents/terms, a stale lowercase link, or any
    // typo) made Prisma reject the query and the public legal page answered
    // 500 INTERNAL_ERROR. An unknown document type is simply not found.
    const type = req.params.type;
    if (!(Object.values(LegalDocumentType) as string[]).includes(type)) {
      throw createError(404, 'NOT_FOUND', 'Unknown legal document type');
    }
    successResponse(res, await legalService.getActiveDocument(type));
  } catch (e) { next(e); }
}

// Acceptance (authenticated)
export async function getAcceptanceStatus(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await legalService.getAcceptanceStatus(req.user.userId));
  } catch (e) { next(e); }
}

export async function acceptDocument(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const documentId = Number(req.params.documentId);
    if (!Number.isFinite(documentId)) throw createError(400, 'INVALID_INPUT', 'Invalid document id');
    const acc = await legalService.acceptDocument(req.user.userId, documentId, req.ip);
    successResponse(res, acc, 201);
  } catch (e) { next(e); }
}

// Data requests (authenticated user)
const dataReqSchema = z.object({ type: z.enum(['ACCESS', 'ERASE', 'PORTABLE']), note: z.string().max(1000).optional() });

export async function createDataRequest(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = dataReqSchema.parse(req.body);
    const dr = await legalService.createDataRequest(req.user.userId, data.type, data.note);
    successResponse(res, dr, 201);
  } catch (e) { next(e); }
}

export async function listMyDataRequests(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await legalService.listMyDataRequests(req.user.userId));
  } catch (e) { next(e); }
}

// GDPR export (authenticated user downloads their own data)
export async function exportMyData(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = await legalService.exportUserData(req.user.userId);
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="wmpc-my-data.json"`);
    res.json({ success: true, data });
  } catch (e) { next(e); }
}

// Admin: publish documents + view/fulfil data requests
const publishSchema = z.object({
  type: z.enum(['TERMS_OF_SERVICE', 'PRIVACY_POLICY', 'COOKIE_POLICY', 'VENDOR_AGREEMENT']),
  version: z.string().min(1),
  title: z.string().min(1),
  body: z.string().min(1),
  effectiveAt: z.string().datetime().optional(),
});

export async function publishDocument(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = publishSchema.parse(req.body);
    const doc = await legalService.publishDocument(req.user.userId, { ...data, effectiveAt: data.effectiveAt ? new Date(data.effectiveAt) : undefined });
    successResponse(res, doc, 201);
  } catch (e) { next(e); }
}

export async function listAllDocuments(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await legalService.listDocuments({}));
  } catch (e) { next(e); }
}

export async function listAllDataRequests(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await legalService.listAllDataRequests());
  } catch (e) { next(e); }
}

export async function fulfillDataRequest(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) throw createError(400, 'INVALID_INPUT', 'Invalid id');
    successResponse(res, await legalService.fulfillDataRequest(id, req.user.userId));
  } catch (e) { next(e); }
}
