import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import * as svc from '../services/aiRecommendation.service.js';
import * as analyticsService from '../services/analytics.service.js';
import { successResponse } from '../utils/response.js';

export async function forYou(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = Number(req.params.userId);
    const isAdmin = ['ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'].includes(req.user?.roleName ?? '');
    if (!req.user || (req.user.userId !== userId && !isAdmin)) {
      return res.status(403).json({ success: false, error: { code: 'FORBIDDEN', message: 'You can only view your own recommendations' } });
    }
    successResponse(res, await svc.getForYou(userId, Number(req.query.limit) || 20));
  } catch (e) { next(e); }
}
export async function frequentlyBought(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.getFrequentlyBoughtTogether(Number(req.params.productId), Number(req.query.limit) || 10)); } catch (e) { next(e); }
}
export async function similar(req: Request, res: Response, next: NextFunction) {
  try { successResponse(res, await svc.getSimilar(Number(req.params.productId), Number(req.query.limit) || 10)); } catch (e) { next(e); }
}

// ---- Session 36 Module 3 — AI product assistant (§18) ----
// Natural-language query → REAL products (same search pipeline as /search).
const assistantSchema = z.object({
  query: z.string().min(1).max(500),
  limit: z.coerce.number().int().min(1).max(20).optional(),
});

export async function assistant(req: Request, res: Response, next: NextFunction) {
  try {
    const data = assistantSchema.parse(req.body);
    const result = await svc.assistantSearch(data.query, { limit: data.limit });

    // Analytics: same SEARCH event family as voice/text search, tagged with
    // the assistant mode (best-effort — never breaks the response).
    await analyticsService.trackEvent({
      userId: req.user?.userId ?? null,
      eventType: 'SEARCH',
      metadata: { q: data.query, mode: 'assistant', matches: result.total },
      ipAddress: req.ip,
    }).catch(() => null);

    successResponse(res, result);
  } catch (e) { next(e); }
}
