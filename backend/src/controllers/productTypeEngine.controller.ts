import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { createError } from '../middleware/errorHandler.js';
import * as svc from '../services/productTypeEngine.service.js';
import { successResponse } from '../utils/response.js';

// ---- Discovery / schema (spec §1, §26) ----

export async function listTypes(req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.listProductTypes({
      includeInactive: req.query.includeInactive === 'true',
      countryId: req.query.countryId ? Number(req.query.countryId) : null,
      vendorCategoryId: req.query.vendorCategoryId ? Number(req.query.vendorCategoryId) : null,
    }));
  } catch (e) { next(e); }
}

export async function typeSchema(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.getProductTypeSchema(String(req.params.type).toUpperCase())); } catch (e) { next(e); }
}

// ---- Backend validation gate (spec §27) ----

export async function validateType(req: Request, res: Response, next: NextFunction) {
  try {
    const result = svc.validateTypedProduct(String(req.params.type).toUpperCase(), req.body ?? {});
    successResponse(res, result, result.ok ? 200 : 400);
  } catch (e) { next(e); }
}

// ---- Unified typed-create (spec §1/§27/§28) ----

const typedCreateBody = z.object({
  name: z.string().min(2).optional(),
  description: z.string().optional(),
  price: z.number().positive().optional(),
  serviceCategory: z.string().optional(),
  images: z.array(z.string()).optional(),
  videos: z.array(z.string()).max(5).optional(),
  stock: z.number().int().optional(),
  /** Catalogue category id (department, subcategory or child). */
  categoryId: z.number().int().positive().optional(),
  assets: z.array(z.object({
    name: z.string().min(1),
    fileUrl: z.string().min(1),
    fileSizeBytes: z.number().int().positive().optional(),
    contentType: z.string().optional(),
  })).optional(),
  licenseEnabled: z.boolean().optional(),
  licenseInfo: z.string().optional(),
  maxDownloads: z.number().int().positive().optional(),
  expiryDays: z.number().int().positive().optional(),
  eventId: z.number().int().positive().optional(),
  ticketTypeId: z.number().int().positive().optional(),
  billingCycle: z.string().optional(),
  trialDays: z.number().int().nonnegative().optional(),
  features: z.array(z.string()).optional(),
  durationMinutes: z.number().int().positive().optional(),
  intakeForm: z.unknown().optional(),
  milestones: z.unknown().optional(),
  lessons: z.array(z.object({
    title: z.string().min(1),
    videoUrl: z.string().optional(),
    durationMin: z.number().optional(),
  })).optional(),
  certificateEnabled: z.boolean().optional(),
  workingDays: z.array(z.number().int()).optional(),
  slots: z.array(z.string()).optional(),
  slotDurationMinutes: z.number().int().optional(),
  bufferMinutes: z.number().int().optional(),
  timezone: z.string().optional(),
  bundlePrice: z.number().positive().optional(),
  items: z.array(z.object({ productId: z.number().int().positive(), quantity: z.number().int().positive().optional() })).optional(),
  tierName: z.string().optional(),
  benefits: z.array(z.string()).optional(),
  streamType: z.string().optional(),
  mediaUrl: z.string().optional(),
  streamId: z.number().int().positive().optional(),
  drmEnabled: z.boolean().optional(),
  replayDays: z.number().int().positive().optional(),
  totalPrice: z.number().positive().optional(),
  depositAmount: z.number().nonnegative().optional(),
  installments: z.number().int().positive().optional(),
  intervalDays: z.number().int().positive().optional(),
  accessType: z.string().optional(),
  animalCategory: z.string().optional(),
  species: z.string().optional(),
  breed: z.string().optional(),
  sex: z.string().optional(),
  quantity: z.number().int().positive().optional(),
  healthDocs: z.unknown().optional(),
  confirmedCompliance: z.boolean().optional(),
  publish: z.boolean().optional(),
});

export async function createTypedProduct(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const d = typedCreateBody.parse(req.body);
    const result = await svc.createTypedProduct(req.user.userId, String(req.params.type).toUpperCase(), d);
    successResponse(res, result, 201);
  } catch (e) { next(e); }
}

export async function getTypedProduct(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.getTypedProduct(Number(req.params.productId))); } catch (e) { next(e); }
}

// ---- SuperAdmin availability control (spec §22) ----

const availabilityPatch = z.object({
  isActive: z.boolean().optional(),
  availabilityScope: z.object({
    enabledCountries: z.union([z.array(z.number().int()), z.literal('ALL')]).optional(),
    disabledCountries: z.array(z.number().int()).optional(),
    enabledVendorCategories: z.array(z.number().int()).optional(),
    note: z.string().optional(),
  }).optional(),
});

export async function setAvailability(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const d = availabilityPatch.parse(req.body);
    successResponse(res, await svc.setProductTypeAvailability(req.user.userId, String(req.params.type).toUpperCase(), d));
  } catch (e) { next(e); }
}
