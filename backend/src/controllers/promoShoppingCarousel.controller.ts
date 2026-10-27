import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as promoCardsService from '../services/promoShoppingCarousel.service.js';
import { PROMO_IMAGE_MIME_TYPES } from '../middleware/upload.middleware.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

// ============================================================
// Promotional shopping carousel endpoints (web homepage only).
//
// The card fields are validated here with Zod (shape/type) and in the service
// with the link/colour/contrast rules (safety). Both layers are required: Zod
// answers "is this the right shape", the service answers "is this safe to
// render on the homepage and click".
// ============================================================

const isoDate = z.string().trim().min(1).refine(
  (value) => !Number.isNaN(new Date(value).getTime()),
  { message: 'Enter a valid date and time' },
);

const cardSchema = z.object({
  title: z.string().trim().min(1, 'A headline is required').max(120),
  eyebrow: z.string().trim().max(60).nullish(),
  body: z.string().trim().max(180).nullish(),
  offer: z.string().trim().max(40).nullish(),
  imageUrl: z.string().trim().min(1, 'Promotional artwork is required').max(2048),
  imageAlt: z.string().trim().max(200).nullish(),
  backgroundColor: z.string().trim().max(7).nullish(),
  ink: z.enum(['DARK', 'LIGHT', 'AUTO']).nullish(),
  targetUrl: z.string().trim().min(1, 'A destination is required').max(2048),
  startAt: isoDate.nullish(),
  endAt: isoDate.nullish(),
  isActive: z.boolean().optional(),
  displayOrder: z.number().int().min(0).max(9999).optional(),
});

const reorderSchema = z.object({ order: z.array(z.number().int().positive()).min(1).max(200) });
const idSchema = z.coerce.number().int().positive();

function limitFrom(query: unknown, fallback = promoCardsService.PROMO_CAROUSEL_MAX_CARDS): number {
  const raw = Number((query as { limit?: unknown })?.limit);
  if (!Number.isFinite(raw) || raw < 1) return fallback;
  return Math.min(Math.trunc(raw), promoCardsService.PROMO_CAROUSEL_MAX_CARDS);
}

/** Public: live cards in display order (fail soft — an empty list is valid). */
export async function listCards(req: Request, res: Response, next: NextFunction) {
  try {
    const cards = await promoCardsService.listLivePromoCards(limitFrom(req.query));
    successResponse(res, cards);
  } catch (e) { next(e); }
}

/** Admin: every card for this placement, including inactive and scheduled. */
export async function adminListCards(req: Request, res: Response, next: NextFunction) {
  try {
    const includeArchived = req.query.includeArchived === 'true';
    successResponse(res, await promoCardsService.listPromoCards({ includeArchived }));
  } catch (e) { next(e); }
}

/**
 * Admin: server-evaluated preview of exactly what the homepage would render
 * now. This is what makes scheduling verifiable before publishing rather than
 * something an operator has to reason about from timestamps.
 */
export async function previewCards(req: Request, res: Response, next: NextFunction) {
  try {
    const cards = await promoCardsService.previewPromoCards(limitFrom(req.query));
    successResponse(res, { generatedAt: new Date().toISOString(), cards });
  } catch (e) { next(e); }
}

export async function createCard(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const data = cardSchema.parse(req.body);
    const card = await promoCardsService.createPromoCard(req.user.userId, {
      ...data,
      ink: data.ink ?? undefined,
    });
    successResponse(res, card, 201);
  } catch (e) { next(e); }
}

export async function updateCard(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const id = idSchema.parse(req.params.id);
    const data = cardSchema.partial().parse(req.body);
    const card = await promoCardsService.updatePromoCard(req.user.userId, id, {
      ...data,
      ink: data.ink ?? undefined,
    });
    successResponse(res, card);
  } catch (e) { next(e); }
}

export async function removeCard(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const id = idSchema.parse(req.params.id);
    successResponse(res, await promoCardsService.archivePromoCard(req.user.userId, id));
  } catch (e) { next(e); }
}

export async function reorderCards(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const { order } = reorderSchema.parse(req.body);
    successResponse(res, await promoCardsService.reorderPromoCards(req.user.userId, order));
  } catch (e) { next(e); }
}

/**
 * Admin: upload promotional artwork.
 *
 * multer has already written the file by the time this runs, so the type is
 * re-checked against the narrow image allow-list and the response URL is built
 * from the generated filename — never from the client's.
 */
export async function uploadCardImage(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const file = (req as { file?: Express.Multer.File }).file;
    if (!file?.filename) throw createError(400, 'NO_FILE', 'Choose a promotional image to upload');
    if (!(PROMO_IMAGE_MIME_TYPES as readonly string[]).includes(file.mimetype)) {
      throw createError(400, 'UNSUPPORTED_MEDIA', 'Promotional artwork must be a JPEG, PNG, WebP or AVIF image');
    }
    successResponse(res, {
      url: `/uploads/${file.filename}`,
      kind: 'image',
      contentType: file.mimetype,
      bytes: file.size,
    }, 201);
  } catch (e) { next(e); }
}
