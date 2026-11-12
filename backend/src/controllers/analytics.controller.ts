import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as analyticsService from '../services/analytics.service.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

const daysSchema = z.coerce.number().int().min(1).max(365).optional();

export async function vendorDashboard(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const days = daysSchema.parse(req.query.days);
    const result = await analyticsService.vendorDashboard(req.user.userId, { days });
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function productPerformance(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const days = daysSchema.parse(req.query.days);
    const result = await analyticsService.vendorProductPerformance(req.user.userId, Number(req.params.productId), { days });
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function adminPlatformStats(req: Request, res: Response, next: NextFunction) {
  try {
    const days = daysSchema.parse(req.query.days);
    const result = await analyticsService.adminPlatformStats({ days });
    successResponse(res, result);
  } catch (error) {
    next(error);
  }
}

export async function trackEvent(req: Request, res: Response, next: NextFunction) {
  try {
    const data = z.object({
      eventType: z.enum(['VIEW', 'CLICK', 'ADD_TO_CART', 'PURCHASE', 'SEARCH', 'WISHLIST_ADD', 'STREAM_VIEW']),
      entityType: z.string().max(200).optional(),
      entityId: z.number().int().positive().optional(),
      sessionId: z.string().max(200).optional(),
      metadata: z.record(z.string(), z.unknown()).optional(),
    }).parse(req.body);

    const event = await analyticsService.trackEvent({
      userId: req.user?.userId ?? null,
      eventType: data.eventType,
      entityType: data.entityType,
      entityId: data.entityId,
      sessionId: data.sessionId,
      metadata: data.metadata,
      ipAddress: req.ip,
    });
    successResponse(res, event, 201);
  } catch (error) {
    next(error);
  }
}

export async function listEvents(req: Request, res: Response, next: NextFunction) {
  try {
    const query = z.object({
      page: z.coerce.number().int().min(1).optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
      vendorId: z.coerce.number().int().optional(),
      eventType: z.enum(['VIEW', 'CLICK', 'ADD_TO_CART', 'PURCHASE', 'SEARCH', 'WISHLIST_ADD', 'STREAM_VIEW']).optional(),
    }).parse(req.query);
    const result = await analyticsService.listAnalyticsEvents(query);
    successResponse(res, result.items, 200, result.meta);
  } catch (error) {
    next(error);
  }
}

// ---- Meta Pixel ----
// The browser side of the Meta Pixel integration. Neither handler accepts an
// event from the client: the configuration is read-only, and conversions are
// derived on the server from the caller's own stored records.

export async function metaPixelConfig(_req: Request, res: Response, next: NextFunction) {
  try {
    const { getPublicMetaPixelConfig } = await import('../services/metaPixel.service.js');
    res.set('Cache-Control', 'public, max-age=30');
    successResponse(res, await getPublicMetaPixelConfig());
  } catch (error) {
    next(error);
  }
}

// The caller supplies two things only: which Pixel the browser initialised,
// and the opt-in that browser holds for itself. No event, value, currency or
// order reference is accepted — those come from stored records.
const metaPixelClaimSchema = z.object({
  pixelId: z.string().regex(/^\d{10,20}$/),
  deviceConsent: z.object({
    userId: z.number().int().positive(),
    grantedAt: z.string().datetime(),
    policyVersion: z.number().int().min(1).max(100_000),
  }).strict(),
}).strict();

export async function claimMetaPixelConversions(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const { pixelId, deviceConsent } = metaPixelClaimSchema.parse(req.body);
    const { claimMetaPixelConversions: claim } = await import('../services/metaPixel.service.js');
    res.set('Cache-Control', 'no-store');
    successResponse(res, await claim(req.user.userId, { pixelId, deviceConsent }));
  } catch (error) {
    next(error);
  }
}

// ---- TikTok Pixel ----
// The browser side of the TikTok Pixel integration. Neither handler accepts an
// event from the client: the configuration is read-only, conversions are
// derived on the server from the caller's own stored records, and the
// diagnostics report carries counters only — never personal data.

export async function tiktokPixelConfig(_req: Request, res: Response, next: NextFunction) {
  try {
    const { getPublicTikTokPixelConfig } = await import('../services/tiktokPixel.service.js');
    res.set('Cache-Control', 'public, max-age=30');
    successResponse(res, await getPublicTikTokPixelConfig());
  } catch (error) {
    next(error);
  }
}

// The caller supplies two things only: which Pixel the browser initialised,
// and the opt-in that browser holds for itself. No event, value, currency or
// order reference is accepted — those come from stored records.
const tiktokPixelClaimSchema = z.object({
  pixelId: z.string().regex(/^[A-Za-z0-9]{8,32}$/),
  deviceConsent: z.object({
    userId: z.number().int().positive(),
    grantedAt: z.string().datetime(),
    policyVersion: z.number().int().min(1).max(100_000),
  }).strict(),
}).strict();

export async function claimTikTokPixelConversions(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const { pixelId, deviceConsent } = tiktokPixelClaimSchema.parse(req.body);
    const { claimTikTokPixelConversions: claim } = await import('../services/tiktokPixel.service.js');
    res.set('Cache-Control', 'no-store');
    successResponse(res, await claim(req.user.userId, { pixelId, deviceConsent }));
  } catch (error) {
    next(error);
  }
}

// Anonymous, counter-only. The browser reports what IT attempted — never
// anything about the person using it. Heavily shape-restricted; merged
// best-effort; failures are invisible to the caller.
const tiktokPixelDiagnosticsSchema = z.object({
  attempted: z.object({
    page_view: z.number().int().min(0).max(10_000).optional(),
    view_content: z.number().int().min(0).max(10_000).optional(),
    search: z.number().int().min(0).max(10_000).optional(),
    add_to_cart: z.number().int().min(0).max(10_000).optional(),
    remove_from_cart: z.number().int().min(0).max(10_000).optional(),
    initiate_checkout: z.number().int().min(0).max(10_000).optional(),
    add_payment_info: z.number().int().min(0).max(10_000).optional(),
    contact: z.number().int().min(0).max(10_000).optional(),
    submit_form: z.number().int().min(0).max(10_000).optional(),
  }).strict().optional(),
  failed: z.number().int().min(0).max(10_000).optional(),
  blockedByConsent: z.number().int().min(0).max(10_000).optional(),
  duplicatesPrevented: z.number().int().min(0).max(10_000).optional(),
  lastError: z.string().max(200).optional(),
}).strict();

export async function reportTikTokPixelDiagnostics(req: Request, res: Response, next: NextFunction) {
  try {
    const report = tiktokPixelDiagnosticsSchema.parse(req.body);
    const { reportTikTokPixelDiagnostics: reportFn } = await import('../services/tiktokPixel.service.js');
    await reportFn(report);
    res.status(204).end();
  } catch (error) {
    next(error);
  }
}

// ---- Google Analytics 4 ----
// The browser side of the Google Analytics integration. As with the Meta
// Pixel, no handler accepts an event from the client: the configuration is
// read-only, purchase / refund events are derived on the server from the
// caller's own stored orders and refunds, and the product screen only answers
// which catalogue ids must not be reported.

export async function googleAnalyticsConfig(_req: Request, res: Response, next: NextFunction) {
  try {
    const { getPublicGoogleAnalyticsConfig } = await import('../services/googleAnalytics.service.js');
    res.set('Cache-Control', 'public, max-age=30');
    successResponse(res, await getPublicGoogleAnalyticsConfig());
  } catch (error) {
    next(error);
  }
}

// The caller supplies two things only: which Measurement ID the browser
// loaded, and the opt-in that browser holds for itself. No event, value,
// currency, item or order reference is accepted — those come from stored records.
const googleAnalyticsClaimSchema = z.object({
  measurementId: z.string().regex(/^G-[A-Z0-9]{6,20}$/),
  deviceConsent: z.object({
    userId: z.number().int().positive(),
    grantedAt: z.string().datetime(),
    policyVersion: z.number().int().min(1).max(100_000),
  }).strict(),
}).strict();

export async function claimGoogleAnalyticsEvents(req: Request, res: Response, next: NextFunction) {
  try {
    if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
    const { measurementId, deviceConsent } = googleAnalyticsClaimSchema.parse(req.body);
    const { claimGoogleAnalyticsEvents: claim } = await import('../services/googleAnalytics.service.js');
    res.set('Cache-Control', 'no-store');
    successResponse(res, await claim(req.user.userId, { measurementId, deviceConsent }));
  } catch (error) {
    next(error);
  }
}

// Which of these products must the browser never name to Google Analytics
// (pharmacy and healthcare products). Ids only, in and out. A browser that
// gets no usable answer reports none of the products it asked about.
const googleAnalyticsScreenSchema = z.object({
  ids: z.string().regex(/^[1-9]\d{0,11}(,[1-9]\d{0,11}){0,99}$/),
}).strict();

export async function screenGoogleAnalyticsProducts(req: Request, res: Response, next: NextFunction) {
  try {
    const { ids } = googleAnalyticsScreenSchema.parse(req.query);
    const { screenGoogleAnalyticsProducts: screen } = await import('../services/googleAnalytics.service.js');
    res.set('Cache-Control', 'public, max-age=120');
    successResponse(res, await screen(ids.split(',').map(Number)));
  } catch (error) {
    next(error);
  }
}
