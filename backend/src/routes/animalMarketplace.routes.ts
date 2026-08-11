import { Router } from 'express';
import * as c from '../controllers/animalMarketplace.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Public catalog/search — same WMPC product catalog, animal filter.
router.get('/listings', c.listAnimalListings);
router.get('/listings/:productId', c.getAnimalListing);
router.post('/assistant/search', c.searchAssistant);
router.get('/policy', c.getPolicy);

// Vendor eligibility and listing management.
router.use(authenticate);
router.get('/sellers/me', c.getMyEligibility);
router.post('/sellers/apply', c.applySeller);
router.post('/products/:productId/listing', c.createAnimalListing);
router.post('/orders/:orderId/fulfillment', c.updateFulfillment);

// Admin / Super Admin governance.
router.get('/analytics', requireRoles('ADMIN', 'SUPER_ADMIN'), c.getAnalytics);
router.post('/sellers/:vendorId/review', requireRoles('ADMIN', 'SUPER_ADMIN'), c.reviewSeller);
router.post('/listings/:productId/review', requireRoles('ADMIN', 'SUPER_ADMIN'), c.reviewListing);
router.put('/policy', requireRoles('ADMIN', 'SUPER_ADMIN'), c.upsertPolicy);

export { router as animalMarketplaceRoutes };
