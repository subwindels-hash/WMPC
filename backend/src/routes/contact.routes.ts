import { Router } from 'express';
import * as contactController from '../controllers/contact.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import { contactFormLimiter } from '../middleware/rateLimit.middleware.js';

const router = Router();

// §36 — public contact form. optionalAuthenticate so a signed-in customer's
// message is attached to their account (and opens a real support ticket)
// while guests can still reach WMPC.
router.post('/', contactFormLimiter, optionalAuthenticate, contactController.submit);
router.get('/mine', authenticate, contactController.listMine);

// Admin queue
router.get('/admin', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), contactController.adminList);
router.put('/admin/:id/status', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), contactController.adminUpdateStatus);

export { router as contactRoutes };
