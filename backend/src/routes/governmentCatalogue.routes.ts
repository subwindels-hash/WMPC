import { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { publicCatalogLimiter } from '../middleware/rateLimit.middleware.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import * as catalogue from '../services/governmentCatalogue.service.js';

/**
 * Government Services & Payments — public catalogue (issue #225, Slice 1).
 *
 * Read-only discovery: categories, agencies, services, and service detail
 * with provider-defined fields. Public like the rest of Other Services and
 * rate-limited with the shared public-catalogue limiter. No payment action
 * exists in this slice — writes and payments arrive in Slices 3–5 behind
 * authentication, RBAC, and server-side verification.
 */
const router = Router();
router.use(publicCatalogLimiter);

const listQuerySchema = z
  .object({
    level: z.enum(['FEDERAL', 'STATE', 'FCT', 'LOCAL']).optional(),
    state: z.string().trim().min(1).max(80).optional(),
    lga: z.string().trim().min(1).max(120).optional(),
    agencyId: z.coerce.number().int().positive().optional(),
    q: z.string().max(100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(24),
  })
  .strict();

const agencyQuerySchema = listQuerySchema
  .pick({ level: true, state: true, lga: true, q: true })
  .strict();

function wrap(fn: (req: Request, res: Response) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };
}

router.get(
  '/categories',
  wrap(async (_req, res) => {
    successResponse(res, await catalogue.listGovernmentCategories());
  }),
);

router.get(
  '/agencies',
  wrap(async (req, res) => {
    const q = agencyQuerySchema.parse(req.query);
    successResponse(
      res,
      await catalogue.listGovernmentAgencies({
        level: q.level ?? null,
        state: q.state ?? null,
        lga: q.lga ?? null,
        query: q.q ?? null,
      }),
    );
  }),
);

router.get(
  '/services',
  wrap(async (req, res) => {
    const q = listQuerySchema.parse(req.query);
    successResponse(
      res,
      await catalogue.listGovernmentServices({
        level: q.level ?? null,
        state: q.state ?? null,
        lga: q.lga ?? null,
        agencyId: q.agencyId ?? null,
        query: q.q ?? null,
        page: q.page,
        limit: q.limit,
      }),
    );
  }),
);

router.get(
  '/services/:id',
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      throw createError(404, 'GOVERNMENT_SERVICE_NOT_FOUND', 'Government service not found');
    }
    const detail = await catalogue.getGovernmentService(id);
    if (!detail) {
      throw createError(404, 'GOVERNMENT_SERVICE_NOT_FOUND', 'Government service not found');
    }
    successResponse(res, detail);
  }),
);

export { router as governmentCatalogueRoutes };
