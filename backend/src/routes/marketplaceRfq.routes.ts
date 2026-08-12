import { Router } from 'express';
import * as c from '../controllers/marketplaceRfq.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Buyer + vendor flows (authenticated).
router.post('/rfq', authenticate, c.createRfq);
router.get('/rfq/mine', authenticate, c.myRfqs);
router.get('/rfq/:id', authenticate, c.getRfq);
router.post('/rfq/:id/close', authenticate, c.closeRfq);
router.post('/rfq/:id/quotes', authenticate, c.submitQuote);
router.get('/rfq/quotes/mine', authenticate, c.myQuotes);
router.post('/rfq/quotes/:quoteId/accept', authenticate, c.acceptQuote);

// Admin console.
router.get('/rfq', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), c.adminListRfqs);

export { router as marketplaceRfqRoutes };
