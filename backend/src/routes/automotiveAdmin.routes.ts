import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import * as listings from '../services/automotive/listings.service.js';
import * as orders from '../services/automotive/orders.service.js';
import * as engagement from '../services/automotive/engagement.service.js';
import { configSchema } from '../services/automotive/validation.js';
import { actorOf, idParam, parse, run } from './automotive.routes.js';

const router = Router();
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'));

router.get('/overview', run(async (req) => engagement.overview(await actorOf(req))));
router.get('/config', run(async (req) => engagement.getConfig(await actorOf(req))));
// Money rules (commission, fees, deposit) are Super Admin only.
router.patch('/config', requireRoles('SUPER_ADMIN'), run(async (req) => engagement.updateConfig(await actorOf(req), parse(configSchema, req.body))));
router.get('/orders', run(async (req) => orders.listOrders(await actorOf(req), 'all')));

router.post('/sellers/:id/review', run(async (req) => {
  const body = parse(z.object({ status: z.enum(['VERIFIED', 'REJECTED', 'REVOKED']), note: z.string().max(1000).optional() }).strict(), req.body);
  return listings.reviewSeller(await actorOf(req), idParam(req), body.status, body.note);
}));
router.post('/vehicles/:id/moderate', run(async (req) => {
  const body = parse(z.object({ action: z.enum(['approve', 'reject', 'suspend', 'feature', 'unfeature']), note: z.string().max(1000).optional() }).strict(), req.body);
  return listings.moderateVehicle(await actorOf(req), idParam(req), body.action, body.note);
}));
router.post('/documents/:id/review', run(async (req) => {
  const body = parse(z.object({ status: z.enum(['APPROVED', 'REJECTED']) }).strict(), req.body);
  return listings.reviewDocument(await actorOf(req), parse(z.string().uuid(), req.params.id), body.status);
}));
// Releasing or refunding buyer money is Super Admin only.
router.post('/orders/:id/resolve', requireRoles('SUPER_ADMIN'), run(async (req) => {
  const body = parse(z.object({ decision: z.enum(['release', 'refund']), note: z.string().trim().min(3).max(1000) }).strict(), req.body);
  return orders.resolveOrder(await actorOf(req), idParam(req), body.decision, body.note);
}));
router.post('/reports/:id/resolve', run(async (req) => engagement.moderate(await actorOf(req), 'report', idParam(req), false)));
router.post('/reviews/:id/moderate', run(async (req) => {
  const body = parse(z.object({ hidden: z.boolean() }).strict(), req.body);
  return engagement.moderate(await actorOf(req), 'review', idParam(req), body.hidden);
}));

export { router as automotiveAdminRoutes };
