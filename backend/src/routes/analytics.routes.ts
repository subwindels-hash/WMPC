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

// TikTok Pixel — same contract as the Meta Pixel routes: public read-only
// configuration, and the signed-in user's own unreported conversions. The
// diagnostics report accepts counters only (never personal data) and is
// merged best-effort. See services/tiktokPixel.service.ts.
router.get('/tiktok-pixel/config', analyticsController.tiktokPixelConfig);
router.post('/tiktok-pixel/conversions/claim', authenticate, analyticsController.claimTikTokPixelConversions);
router.post('/tiktok-pixel/diagnostics', analyticsController.reportTikTokPixelDiagnostics);

// Google Analytics 4 — public, read-only configuration ({ enabled: false }
// unless an admin has switched it on); the signed-in user's own unreported
// purchase / refund events (the server decides what a purchase is; the client
// cannot submit one); and a public lookup of which product ids are pharmacy
// or healthcare products and so must never be reported.
// See services/googleAnalytics.service.ts.
router.get('/google-analytics/config', analyticsController.googleAnalyticsConfig);
router.get('/google-analytics/products/screen', analyticsController.screenGoogleAnalyticsProducts);
router.post('/google-analytics/events/claim', authenticate, analyticsController.claimGoogleAnalyticsEvents);

// Vendor analytics
router.get('/vendor/dashboard', authenticate, requirePermission('products', 'read'), analyticsController.vendorDashboard);
router.get('/vendor/products/:productId', authenticate, requirePermission('products', 'read'), analyticsController.productPerformance);

// Admin platform stats
router.get('/admin/stats', authenticate, requirePermission('admin', 'manage'), analyticsController.adminPlatformStats);
router.get('/admin/events', authenticate, requirePermission('admin', 'manage'), analyticsController.listEvents);

export { router as analyticsRoutes };
