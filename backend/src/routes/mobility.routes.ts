import { Router, type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.middleware.js';
import { requirePermission } from '../middleware/rbac.middleware.js';
import { createError } from '../middleware/errorHandler.js';
import * as mobility from '../services/mobility.service.js';

export const run = (fn: (req: Request) => Promise<unknown>) => async (req: Request, res: Response, next: NextFunction) => {
  try { res.json({ success: true, data: await fn(req) }); } catch (err) {
    next(err instanceof z.ZodError ? createError(400, 'VALIDATION_ERROR', err.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; ')) : err);
  }
};
export const id = (req: Request) => z.coerce.number().int().positive().parse(req.params.id);

const router = Router();
router.get('/categories', run(() => mobility.categories()));
router.get('/catalog', run((req) => mobility.catalog(z.enum(mobility.KINDS).optional().parse(req.query.kind))));
router.get('/search', run((req) => mobility.search(req.query)));
router.get('/products/:id', run((req) => mobility.compatibility(id(req))));
router.get('/listings', authenticate, requirePermission('products', 'read'), run((req) => mobility.listings({ vendorId: req.user!.userId })));
router.post('/listings', authenticate, requirePermission('products', 'create'), run((req) => mobility.saveListing(req.user!.userId, req.body)));

export { router as mobilityRoutes };
