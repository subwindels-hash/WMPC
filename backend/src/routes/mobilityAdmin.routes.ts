/** Staff side of parts, accessories and bicycles: review queue, featuring, brands and commissions. */
import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import * as mobility from '../services/mobility.service.js';
import { id, run } from './mobility.routes.js';

const router = Router();
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'));
router.get('/listings', run((req) => mobility.listings({ status: z.enum(['PENDING_REVIEW', 'ACTIVE', 'REJECTED']).optional().parse(req.query.status) })));
router.post('/listings/:id/review', run((req) => {
  const body = z.object({ approve: z.boolean(), note: z.string().max(1000).optional() }).strict().parse(req.body);
  return mobility.reviewListing(req.user!.userId, id(req), body.approve, body.note);
}));
router.post('/listings/:id/feature', run((req) => mobility.setFeatured(id(req), z.object({ featured: z.boolean() }).strict().parse(req.body).featured)));
router.get('/catalog', run(() => mobility.catalog(undefined, true)));
router.post('/catalog', requireRoles('SUPER_ADMIN'), run((req) => mobility.addCatalog(req.body)));
router.patch('/catalog/:id', requireRoles('SUPER_ADMIN'), run((req) => mobility.setCatalogActive(id(req), z.object({ isActive: z.boolean() }).strict().parse(req.body).isActive)));
router.get('/commissions', run(() => mobility.commissions()));
router.post('/commissions', requireRoles('SUPER_ADMIN'), run((req) => {
  const body = z.object({ categoryId: z.number().int().positive(), rate: z.number().min(0).max(50) }).strict().parse(req.body);
  return mobility.setCommission(body.categoryId, body.rate);
}));

export { router as mobilityAdminRoutes };
