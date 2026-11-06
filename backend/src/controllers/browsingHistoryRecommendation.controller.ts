import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { createError } from '../middleware/errorHandler.js';
import {
  clearAccountBrowsingHistory,
  getBrowsingHistoryRecommendations,
} from '../services/browsingHistoryRecommendation.service.js';
import { successResponse } from '../utils/response.js';
import { enrichProductReactions } from '../services/productReaction.service.js';
import { localizePricedItems, markPerVisitor } from '../localization/displayPayload.js';

const idList = z.array(z.number().int().positive()).max(24);
const locationSchema = z.object({
  countryId: z.number().int().positive().nullish(),
  stateId: z.number().int().positive().nullish(),
  cityId: z.number().int().positive().nullish(),
}).strict();

const recommendationSchema = z.object({
  viewedProductIds: idList.optional(),
  excludeProductId: z.number().int().positive().nullish(),
  limit: z.number().int().min(1).max(24).optional(),
  consent: z.boolean().optional(),
  personalize: z.boolean().optional(),
  preferences: z.object({
    categoryIds: z.array(z.number().int().positive()).max(12).optional(),
    minPrice: z.number().nonnegative().optional(),
    maxPrice: z.number().nonnegative().optional(),
  }).strict().optional(),
  customerLocation: locationSchema.nullish(),
  department: z.enum(['marketplace', 'food', 'services', 'all']).optional(),
}).strict().superRefine((body, context) => {
  if (
    body.preferences?.minPrice !== undefined &&
    body.preferences?.maxPrice !== undefined &&
    body.preferences.minPrice > body.preferences.maxPrice
  ) {
    context.addIssue({ code: z.ZodIssueCode.custom, message: 'minPrice cannot exceed maxPrice' });
  }
});

/** Public cold-start + optional-auth personalized recommendations. */
export async function getBrowsingHistoryRail(req: Request, res: Response, next: NextFunction) {
  try {
    const body = recommendationSchema.parse(req.body ?? {});
    if (!req.user && body.viewedProductIds?.length && body.consent !== true) {
      throw createError(400, 'HISTORY_CONSENT_REQUIRED', 'Explicit consent is required to use device browsing history.');
    }
    const result = await getBrowsingHistoryRecommendations({
      ...body,
      userId: req.user?.userId ?? null,
      // Account history is resolved server-side. Device ids are used only when
      // their explicit consent flag is present (for both guests and accounts).
      viewedProductIds: body.consent === true ? body.viewedProductIds : [],
    });
    const enriched = await enrichProductReactions(result.items, req.user?.userId ?? null);
    const localized = await localizePricedItems(req, enriched as never);
    if (localized.perVisitor) markPerVisitor(res);
    else res.setHeader('Cache-Control', 'private, no-store');
    successResponse(res, localized.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}

/** DELETE is owner-scoped by authenticate; guests clear their own local store. */
export async function clearBrowsingHistory(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    successResponse(res, await clearAccountBrowsingHistory(req.user.userId));
  } catch (error) {
    next(error);
  }
}
