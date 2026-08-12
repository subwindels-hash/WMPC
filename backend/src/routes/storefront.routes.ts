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
router.get('/recently-viewed', authenticate, storefrontController.getRecentlyViewed);
router.get('/products/:id/frequently-bought', storefrontController.getFrequentlyBought);
router.get('/products/:id/also-viewed', storefrontController.getAlsoViewed);
router.post('/products/:id/view', storefrontController.recordView); // best-effort view tracking

// Authenticated recommendation endpoints
router.get('/recommendations/personalized', authenticate, storefrontController.getPersonalized);
router.post('/recommendations/feedback', authenticate, storefrontController.recordFeedback);

// Admin-only template switching (multi-homepage system)
router.put(
  '/homepages/:id/activate',
  authenticate,
  requireRoles('ADMIN', 'SUPER_ADMIN'),
  storefrontController.activateHomepage
);
router.put(
  '/homepages/:id/config',
  authenticate,
  requireRoles('ADMIN', 'SUPER_ADMIN'),
  storefrontController.updateHomepageConfig
);

export { router as storefrontRoutes };
