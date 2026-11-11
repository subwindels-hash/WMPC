import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';

function actor(req: Request): number {
  if (!req.user) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  return req.user.userId;
}
export async function googleAdsConfig(_req: Request, res: Response, next: NextFunction) {
  try {
    const { getPublicGoogleAdsConfig } = await import('../services/googleAds/googleAds.settings.js');
    res.set('Cache-Control', 'public, max-age=30');
    successResponse(res, await getPublicGoogleAdsConfig());
  } catch (error) { next(error); }
}
export async function getGoogleAdsSettings(_req: Request, res: Response, next: NextFunction) {
  try {
    const settings = await import('../services/googleAds/googleAds.settings.js');
    const oauth = await import('../services/googleAds/googleAds.oauth.js');
    successResponse(res, { ...(await settings.getGoogleAdsAdminView()), connection: await oauth.getGoogleAdsConnectionStatus() });
  } catch (error) { next(error); }
}
export async function updateGoogleAdsSettings(req: Request, res: Response, next: NextFunction) {
  try {
    const service = await import('../services/googleAds/googleAds.settings.js');
    const input = service.googleAdsSettingsInputSchema.parse(req.body);
    successResponse(res, await service.updateGoogleAdsSettings(actor(req), input));
  } catch (error) { next(error); }
}
const claimSchema = z.object({
  conversionId: z.string().regex(/^AW-\d{5,15}$/),
  deviceConsent: z.object({ userId: z.number().int().positive(), grantedAt: z.string().datetime(), policyVersion: z.number().int().min(1).max(100_000) }).strict(),
  attribution: z.object({
    gclid: z.string().regex(/^[A-Za-z0-9._~-]{5,255}$/).optional(),
    gbraid: z.string().regex(/^[A-Za-z0-9._~-]{5,255}$/).optional(),
    wbraid: z.string().regex(/^[A-Za-z0-9._~-]{5,255}$/).optional(),
  }).strict().optional(),
}).strict();
export async function claimGoogleAdsConversions(req: Request, res: Response, next: NextFunction) {
  try {
    const input = claimSchema.parse(req.body);
    const service = await import('../services/googleAds/googleAds.conversions.js');
    res.set('Cache-Control', 'no-store');
    successResponse(res, await service.claimGoogleAdsConversions(actor(req), input));
  } catch (error) { next(error); }
}
export async function startGoogleAdsOAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const service = await import('../services/googleAds/googleAds.oauth.js');
    res.set('Cache-Control', 'no-store');
    successResponse(res, await service.createGoogleAdsAuthorizationUrl(actor(req)));
  } catch (error) { next(error); }
}
export async function googleAdsOAuthCallback(req: Request, res: Response, next: NextFunction) {
  const frontend = process.env.FRONTEND_URL || 'http://localhost:3000';
  const destination = new URL('/dashboard/admin/marketing/google-ads', frontend);
  try {
    const input = z.object({ code: z.string().min(1).max(4096), state: z.string().min(20).max(8192) }).strict().parse(req.query);
    const service = await import('../services/googleAds/googleAds.oauth.js');
    await service.completeGoogleAdsOAuth(input.code, input.state);
    destination.searchParams.set('oauth', 'connected');
  } catch (error) {
    destination.searchParams.set('oauth', 'failed');
    // Do not put provider errors, codes, state or credentials in the URL/logs.
  }
  res.redirect(302, destination.toString());
}
export async function disconnectGoogleAds(req: Request, res: Response, next: NextFunction) {
  try {
    const service = await import('../services/googleAds/googleAds.oauth.js');
    successResponse(res, await service.disconnectGoogleAds(actor(req)));
  } catch (error) { next(error); }
}
export async function verifyGoogleAds(_req: Request, res: Response, next: NextFunction) {
  try {
    const service = await import('../services/googleAds/googleAds.oauth.js');
    successResponse(res, await service.verifyGoogleAdsConnection());
  } catch (error) { next(error); }
}
const reportQuery = z.object({ from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).strict();
export async function googleAdsReport(req: Request, res: Response, next: NextFunction) {
  try {
    const query = reportQuery.parse(req.query);
    const from = new Date(`${query.from}T00:00:00.000Z`); const to = new Date(`${query.to}T00:00:00.000Z`);
    if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) || from > to || to.getTime() - from.getTime() > 92 * 86_400_000) {
      throw createError(400, 'INVALID_REPORT_RANGE', 'Choose a valid date range of at most 93 days.');
    }
    const service = await import('../services/googleAds/googleAds.oauth.js');
    successResponse(res, await service.getGoogleAdsReport(query));
  } catch (error) { next(error); }
}
export async function googleAdsEventBreakdown(_req: Request, res: Response, next: NextFunction) {
  try {
    const service = await import('../services/googleAds/googleAds.conversions.js');
    successResponse(res, await service.googleAdsEventBreakdown());
  } catch (error) { next(error); }
}
