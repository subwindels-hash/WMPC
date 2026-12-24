import { Router } from 'express';
import * as storefrontController from '../controllers/storefront.controller.js';
import * as browsingHistoryController from '../controllers/browsingHistoryRecommendation.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';
import { requirePermission, requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Public storefront reads (no auth)
router.get('/homepage', storefrontController.getActiveHomepage);
router.get('/homepages', storefrontController.listHomepages);
router.get('/feed', optionalAuthenticate, storefrontController.getStorefrontFeed);
// Top-selling products ranked by units sold across paid/fulfilled orders
// (homepage section + /products/top-selling listing page).
router.get('/top-selling', optionalAuthenticate, storefrontController.getTopSellingProducts);
router.get('/products/:id/recommendations', optionalAuthenticate, storefrontController.getRecommendations);
router.get('/recently-viewed', authenticate, storefrontController.getRecentlyViewed);
router.get('/products/:id/frequently-bought', optionalAuthenticate, storefrontController.getFrequentlyBought);
router.get('/products/:id/also-viewed', optionalAuthenticate, storefrontController.getAlsoViewed);
// Optional auth attributes account history when a valid token is present.
// Guests remain device-local unless they explicitly consent to a session id.
router.post('/products/:id/view', optionalAuthenticate, storefrontController.recordView); // best-effort view tracking

// Authenticated recommendation endpoints
router.get('/recommendations/personalized', authenticate, storefrontController.getPersonalized);
router.post('/recommendations/feedback', authenticate, storefrontController.recordFeedback);
// Homepage history rail: account history for authenticated shoppers, explicitly
// consented bounded device ids for guests, popular catalog fallback otherwise.
router.post('/recommendations/browsing-history', optionalAuthenticate, browsingHistoryController.getBrowsingHistoryRail);
router.delete('/browsing-history', authenticate, browsingHistoryController.clearBrowsingHistory);

// Template switching changes the live homepage: Super Admin, or an Admin the
// Super Admin has granted `homepage:publish`.
router.put(
  '/homepages/:id/activate',
  authenticate,
  requireRoles('ADMIN', 'SUPER_ADMIN'),
  requirePermission('homepage', 'publish'),
  storefrontController.activateHomepage
);
router.put(
  '/homepages/:id/config',
  authenticate,
  requireRoles('ADMIN', 'SUPER_ADMIN'),
  requirePermission('homepage', 'publish'),
  storefrontController.updateHomepageConfig
);

export { router as storefrontRoutes };
