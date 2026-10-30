import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/animalMarketplace.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const categoryEnum = z.enum(['LIVESTOCK', 'POULTRY', 'BIRDS', 'FISH_AQUACULTURE', 'RABBITS', 'GOATS', 'SHEEP', 'CATTLE', 'OTHER']);

/**
 * Route ids arrive as strings. `Number()` turns junk into `NaN`, which Prisma
 * rejects as an internal error — so a mistyped id surfaced as HTTP 500. Parse
 * strictly and answer 400 for anything that is not a positive integer.
 */
function positiveIntParam(value: unknown, param: string, code: string): number {
  const parsed = z.coerce.number().int().positive().safeParse(value);
  if (!parsed.success) throw createError(400, code, `${param} must be a positive integer`);
  return parsed.data;
}
const documentSchema = z.object({ type: z.string().min(1), url: z.string().url(), label: z.string().optional(), verified: z.boolean().optional() });

const animalExtensionSchema = z.object({
  animalCategory: categoryEnum,
  species: z.string().max(120).optional(),
  breed: z.string().max(160).optional(),
  sex: z.enum(['MALE', 'FEMALE', 'UNKNOWN']).optional(),
  ageValue: z.number().nonnegative().optional(),
  ageUnit: z.enum(['DAYS', 'WEEKS', 'MONTHS', 'YEARS']).optional(),
  dateOfBirth: z.string().datetime().optional(),
  weightValue: z.number().nonnegative().optional(),
  weightUnit: z.enum(['KG', 'LB', 'HEAD']).optional(),
  quantity: z.number().int().positive().optional(),
  healthInfo: z.record(z.string(), z.any()).optional(),
  location: z.record(z.string(), z.any()).optional(),
  askingPrice: z.number().positive().optional(),
  pricingUnit: z.enum(['HEAD', 'KG', 'LOT', 'UNIT']).optional(),
  availability: z.string().optional(),
  sellerInfo: z.record(z.string(), z.any()).optional(),
  fulfillmentOptions: z.array(z.enum(['VENDOR_PICKUP', 'CUSTOMER_PICKUP', 'APPROVED_ANIMAL_TRANSPORT', 'SPECIALIZED_DELIVERY', 'FARM_COLLECTION'])).optional(),
  requiredDocuments: z.array(z.string()).optional(),
  permitsCertifications: z.record(z.string(), z.any()).optional(),
  termsConditions: z.string().optional(),
  animalId: z.string().optional(),
  tagNumber: z.string().optional(),
  batchId: z.string().optional(),
  farmId: z.string().optional(),
  breedRegistration: z.string().optional(),
  certificationNumber: z.string().optional(),
  documentsProvided: z.array(documentSchema).optional(),
  metadata: z.record(z.string(), z.any()).optional(),
  publish: z.boolean().optional(),
});

export async function createAnimalListing(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const productId = positiveIntParam(req.params.productId, 'productId', 'INVALID_PRODUCT_ID');
    const data = animalExtensionSchema.parse(req.body);
    const result = await svc.createAnimalListing({ ...data, vendorId: req.user.userId, productId });
    successResponse(res, result, 201);
  } catch (error) { next(error); }
}

export async function listAnimalListings(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({
      page: z.coerce.number().int().min(1).optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
      category: z.string().optional(),
      species: z.string().optional(),
      breed: z.string().optional(),
      sex: z.string().optional(),
      minAgeMonths: z.coerce.number().optional(),
      maxAgeMonths: z.coerce.number().optional(),
      minWeight: z.coerce.number().optional(),
      maxWeight: z.coerce.number().optional(),
      minPrice: z.coerce.number().optional(),
      maxPrice: z.coerce.number().optional(),
      country: z.string().optional(),
      state: z.string().optional(),
      city: z.string().optional(),
      distanceKm: z.coerce.number().optional(),
      verifiedSeller: z.coerce.boolean().optional(),
      documentsAvailable: z.coerce.boolean().optional(),
      deliveryAvailable: z.coerce.boolean().optional(),
      pickupAvailable: z.coerce.boolean().optional(),
      available: z.coerce.boolean().optional(),
      q: z.string().optional(),
    }).parse(req.query);
    const result = await svc.listAnimalListings(query);
    successResponse(res, result.items, 200, result.meta);
  } catch (error) { next(error); }
}

export async function getAnimalListing(req: Request, res: Response, next: NextFunction) {
  try {
    const productId = positiveIntParam(req.params.productId, 'productId', 'INVALID_PRODUCT_ID');
    const result = await svc.getAnimalListing(productId);
    successResponse(res, result);
  } catch (error) { next(error); }
}

export async function searchAssistant(req: Request, res: Response, next: NextFunction) {
  try {
    const input = z.object({
      message: z.string().min(2),
      category: z.string().optional(),
      breed: z.string().optional(),
      minPrice: z.number().optional(),
      maxPrice: z.number().optional(),
      country: z.string().optional(),
      state: z.string().optional(),
      city: z.string().optional(),
      deliveryAvailable: z.boolean().optional(),
      pickupAvailable: z.boolean().optional(),
      verifiedSeller: z.boolean().optional(),
      limit: z.number().int().min(1).max(20).optional(),
    }).parse(req.body);
    successResponse(res, await svc.searchAnimalAssistant(input));
  } catch (error) { next(error); }
}

export async function applySeller(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const input = z.object({ categories: z.array(z.string()).optional(), applicationData: z.record(z.string(), z.any()).optional() }).parse(req.body);
    successResponse(res, await svc.applyForAnimalSelling(req.user.userId, input), 201);
  } catch (error) { next(error); }
}

export async function getMyEligibility(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await svc.getAnimalSellerEligibility(req.user.userId));
  } catch (error) { next(error); }
}

export async function reviewSeller(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const input = z.object({ status: z.string(), note: z.string().optional(), allowedCategories: z.array(z.string()).optional() }).parse(req.body);
    const vendorId = positiveIntParam(req.params.vendorId, 'vendorId', 'INVALID_VENDOR_ID');
    successResponse(res, await svc.reviewAnimalSeller(req.user.userId, vendorId, input.status, input.note, input.allowedCategories));
  } catch (error) { next(error); }
}

export async function reviewListing(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const input = z.object({ status: z.enum(['APPROVED', 'PUBLISHED', 'SUSPENDED', 'REJECTED', 'DRAFT', 'SOLD', 'EXPIRED']), note: z.string().optional() }).parse(req.body);
    const productId = positiveIntParam(req.params.productId, 'productId', 'INVALID_PRODUCT_ID');
    successResponse(res, await svc.reviewAnimalListing(req.user.userId, productId, input.status, input.note));
  } catch (error) { next(error); }
}

export async function getPolicy(_req: Request, res: Response, next: NextFunction) {
  try {
    successResponse(res, await svc.getActiveAnimalPolicy());
  } catch (error) { next(error); }
}

export async function upsertPolicy(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await svc.upsertAnimalPolicy(req.user.userId, req.body));
  } catch (error) { next(error); }
}

export async function getAnalytics(req: Request, res: Response, next: NextFunction) {
  try {
    const days = z.coerce.number().int().min(1).max(365).default(30).parse(req.query.days);
    successResponse(res, await svc.animalAnalytics(days));
  } catch (error) { next(error); }
}

export async function updateFulfillment(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const orderId = positiveIntParam(req.params.orderId, 'orderId', 'INVALID_ORDER_ID');
    const input = z.object({
      status: z.enum(['ARRANGED', 'VENDOR_CONFIRMED', 'TRANSPORT_ARRANGED', 'HANDED_OVER', 'CUSTOMER_CONFIRMED', 'COMPLETED', 'CANCELLED']),
      method: z.string().optional(),
      transportProvider: z.string().optional(),
      scheduledAt: z.string().optional(),
      notes: z.string().optional(),
    }).parse(req.body);
    successResponse(res, await svc.updateAnimalFulfillment(req.user.userId, orderId, input.status, input));
  } catch (error) { next(error); }
}
