import { Router } from 'express';
import * as storefrontController from '../controllers/storefront.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Public storefront reads (no auth)
router.get('/homepage', storefrontController.getActiveHomepage);
router.get('/homepages', storefrontController.listHomepages);
router.get('/feed', storefrontController.getStorefrontFeed);
router.get('/products/:id/recommendations', storefrontController.getRecommendations);

// Admin-only template switching (multi-homepage system)
router.put(
  '/homepages/:id/activate',
  authenticate,
  requireRoles('ADMIN', 'SUPER_ADMIN'),
  storefrontController.activateHomepage
);

export { router as storefrontRoutes };
