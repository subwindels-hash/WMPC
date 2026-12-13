
import { technicalCase } from './licensing.routes.js';
import { Router, type RequestHandler } from 'express';
import * as c from '../controllers/customer360.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
const router = Router();
router.use(authenticate);
router.get('/profiles/:userId', c.getProfile);
router.get('/profiles/:userId/timeline', c.timeline);
const licensedSupport: RequestHandler = (req,res,next) => {
  if (req.body?.category === 'PRODUCT_TECHNICAL' || req.body?.licenseId !== undefined) return technicalCase(req,res,next);
  next();
};
router.post('/support-tickets', licensedSupport, c.createTicket);
router.get('/support-tickets/mine', c.myTickets);
router.get('/support-tickets/queue', requireRoles('ADMIN', 'SUPER_ADMIN'), c.supportQueue);
router.patch('/support-tickets/:id', requireRoles('ADMIN', 'SUPER_ADMIN'), c.updateTicket);
router.post('/support-tickets/:id/escalate', requireRoles('ADMIN', 'SUPER_ADMIN'), c.escalateTicket);
router.post('/churn/:userId', c.churn);
export { router as customer360Routes };
