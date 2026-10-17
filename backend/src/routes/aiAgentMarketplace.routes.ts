import { Router } from 'express';
import * as c from '../controllers/aiAgentMarketplace.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();
router.use(authenticate);

router.post('/listings', c.createListing);
router.get('/listings', c.listListings);
// Publishing is a platform decision. Without this guard any authenticated
// customer could approve their own listing (self-published agent), which is
// how an unreviewed agent would become installable.
router.post('/listings/:id/approve', requireRoles('ADMIN', 'SUPER_ADMIN'), c.approveListing);
router.post('/installations', c.installListing);
router.get('/installations', c.listInstallations);

export { router as aiAgentMarketplaceRoutes };
