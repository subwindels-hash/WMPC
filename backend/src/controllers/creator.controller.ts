import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as digital from '../services/digitalProduct.service.js';
import * as onboarding from '../services/creatorOnboarding.service.js';
import * as progress from '../services/courseProgress.service.js';
import * as analytics from '../services/creatorAnalytics.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const createDigitalSchema = z.object({
  productId: z.number().int().positive(), fileUrl: z.string().min(1), fileSizeBytes: z.number().int().optional(),
  contentType: z.string().max(60).optional(), version: z.string().max(40).optional(),
  licenseEnabled: z.boolean().optional(), expiryDays: z.number().int().positive().optional(), maxDownloads: z.number().int().positive().optional(),
});

// ---- Vendor digital product management ----
export async function createDigital(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = createDigitalSchema.parse(req.body);
    successResponse(res, await digital.createDigitalProduct(req.user.userId, data), 201);
  } catch (e) { next(e); }
}
export async function createPrivateDigital(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    if (!req.file?.buffer) throw createError(400, 'FILE_REQUIRED', 'Upload a file in the file field');
    const input = z.object({
      productId: z.coerce.number().int().positive(),
      licenseEnabled: z.enum(['true', 'false']).optional().transform((value) => value === 'true'),
      expiryDays: z.coerce.number().int().positive().optional(),
      maxDownloads: z.coerce.number().int().positive().optional(),
    }).parse(req.body);
    successResponse(res, await digital.createPrivateDigitalProduct(req.user.userId, { ...input, buffer: req.file.buffer }), 201);
  } catch (e) { next(e); }
}
export async function uploadDigitalArtifact(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    if (!req.file?.buffer) throw createError(400, 'FILE_REQUIRED', 'Upload a file in the file field');
    // Treat the multipart MIME type as untrusted; private artifacts are downloads, not inline content.
    const contentType = 'application/octet-stream';
    successResponse(res, await digital.storeDigitalArtifact(req.user.userId, Number(req.params.productId), req.file.buffer, contentType), 200);
  } catch (e) { next(e); }
}
export async function listMyDigital(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await digital.listMyDigitalProducts(req.user.userId));
  } catch (e) { next(e); }
}
const mintSchema = z.object({ productId: z.number().int().positive(), count: z.number().int().positive() });
export async function mintLicenses(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = mintSchema.parse(req.body);
    successResponse(res, await digital.mintLicenseKeys(req.user.userId, data.productId, data.count), 201);
  } catch (e) { next(e); }
}

// ---- Customer library + download + license verify ----
export async function myLibrary(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await digital.myLibrary(req.user.userId));
  } catch (e) { next(e); }
}
export async function download(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const result = await digital.resolveDownload(req.user.userId, Number(req.params.digitalProductId));
    if (result.fileUrl.startsWith('wmpc-private-digital://')) {
      return successResponse(res, { ...result, fileUrl: `/creator/library/${Number(req.params.digitalProductId)}/content` });
    }
    successResponse(res, result);
  } catch (e) { next(e); }
}
const verifySchema = z.object({ key: z.string().min(1) });
export async function downloadPrivateContent(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const result = await digital.readAuthorizedDigitalArtifact(req.user.userId, Number(req.params.digitalProductId));
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Content-Length', String(result.bytes.length));
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    res.status(200).send(result.bytes);
  } catch (e) { next(e); }
}
export async function verifyLicense(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const { key } = verifySchema.parse(req.body);
    successResponse(res, await digital.verifyLicense(req.user.userId, key));
  } catch (e) { next(e); }
}

// ---- Course progress ----
const progressSchema = z.object({ digitalProductId: z.number().int().positive(), pct: z.number().min(0).max(100), lastPosition: z.string().optional() });
export async function upsertProgress(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = progressSchema.parse(req.body);
    successResponse(res, await progress.upsertProgress(req.user.userId, data.digitalProductId, data.pct, data.lastPosition));
  } catch (e) { next(e); }
}
export async function getProgress(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await progress.getProgress(req.user.userId, Number(req.params.digitalProductId)));
  } catch (e) { next(e); }
}

// ---- Onboarding ----
export async function getOnboarding(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await onboarding.getOnboarding(req.user.userId));
  } catch (e) { next(e); }
}
const stepSchema = z.object({ step: z.string() });
export async function completeStep(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const { step } = stepSchema.parse(req.body);
    successResponse(res, await onboarding.completeStep(req.user.userId, step));
  } catch (e) { next(e); }
}

const settlementAccountSchema = z.object({
  legalBusinessName: z.string().trim().min(2).max(200),
  bankName: z.string().trim().min(2).max(120),
  bankAccountIdentifier: z.string().trim().min(6).max(64),
  accountHolderName: z.string().trim().min(2).max(200),
  bankCode: z.string().trim().min(1).max(30).optional(),
  gateway: z.enum(['PAYSTACK', 'FLUTTERWAVE']).optional(),
  previousAccountNumber: z.string().min(1).max(128).optional(),
  previousAccountVerificationToken: z.string().min(1).max(2048).optional(),
  stepUpToken: z.string().min(1).max(2048).optional(),
  ipAddress: z.string().max(128).optional(),
  userAgent: z.string().max(1000).optional(),
});
export async function saveOnboardingPayment(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = settlementAccountSchema.parse({
      ...req.body,
      ipAddress: req.ip ?? undefined,
      userAgent: req.get('user-agent') ?? undefined,
    });
    await onboarding.saveSettlementAccount(req.user.userId, data);
    successResponse(res, await onboarding.getOnboarding(req.user.userId));
  } catch (e) { next(e); }
}

// ---- Creator analytics + leaderboard ----
export async function myCreatorStats(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await analytics.creatorStats(req.user.userId));
  } catch (e) { next(e); }
}
export async function leaderboard(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await analytics.creatorLeaderboard(req.query.limit ? Number(req.query.limit) : 10));
  } catch (e) { next(e); }
}
