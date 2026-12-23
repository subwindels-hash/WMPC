import { Router } from 'express';
import type { NextFunction, Request, Response } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { successResponse } from '../utils/response.js';
import { createError } from '../middleware/errorHandler.js';
import * as syncService from '../services/government/catalogueSync.js';

/**
 * Government Services & Payments — provider administration (issue #225, Slice 2).
 *
 * Two Super-Admin-only operations:
 *   • GET  /readiness — can a sandbox provider adapter be built from the
 *     environment right now? (Booleans only; never secrets or profiles.)
 *   • POST /sync      — pull the configured provider's catalogue into the
 *     platform catalogue. 503 when no provider is configured.
 *
 * Payment actions themselves arrive in Slice 3; nothing here can move money.
 */
const router = Router();
router.use(authenticate);

function actor(req: Request): number {
  const id = req.user?.userId;
  if (!id) throw createError(401, 'UNAUTHORIZED', 'Authentication required');
  return id;
}

function wrap(fn: (req: Request, res: Response) => Promise<void>) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };
}

router.get(
  '/readiness',
  wrap(async (req, res) => {
    successResponse(res, await syncService.getGovProviderReadiness(actor(req)));
  }),
);

router.post(
  '/sync',
  wrap(async (req, res) => {
    successResponse(res, await syncService.syncGovernmentCatalogue(actor(req)));
  }),
);

export { router as governmentProviderRoutes };
