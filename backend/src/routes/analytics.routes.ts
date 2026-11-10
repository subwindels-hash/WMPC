import { Router } from 'express';
import * as analyticsController from '../controllers/analytics.controller.js';
import * as googleAdsController from '../controllers/googleAds.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';
import { requirePermission } from '../middleware/rbac.middleware.js';

const router = Router();

// Public tracking endpoint (anonymous sessions allowed)
router.post('/track', optionalAuthenticate, analyticsController.trackEvent);

// Meta Pixel — public, read-only configuration ({ enabled: false } unless an
// admin has switched it on), and the signed-in user's own unreported
// conversions. The server decides what a conversion is; the client cannot
// submit one. See services/metaPixel.service.ts.
router.get('/meta-pixel/config', analyticsController.metaPixelConfig);
router.post('/meta-pixel/conversions/claim', authenticate, analyticsController.claimMetaPixelConversions);
router.get('/google-ads/config', googleAdsController.googleAdsConfig);
router.post('/google-ads/conversions/claim', authenticate, googleAdsController.claimGoogleAdsConversions);

// Vendor analytics
router.get('/vendor/dashboard', authenticate, requirePermission('products', 'read'), analyticsController.vendorDashboard);
router.get('/vendor/products/:productId', authenticate, requirePermission('products', 'read'), analyticsController.productPerformance);

// Admin platform stats
router.get('/admin/stats', authenticate, requirePermission('admin', 'manage'), analyticsController.adminPlatformStats);
router.get('/admin/events', authenticate, requirePermission('admin', 'manage'), analyticsController.listEvents);

export { router as analyticsRoutes };
