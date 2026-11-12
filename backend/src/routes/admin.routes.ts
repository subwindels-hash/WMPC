import { Router } from 'express';
import * as adminController from '../controllers/admin.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
import * as googleAdsController from '../controllers/googleAds.controller.js';
import rateLimit from 'express-rate-limit';

const router = Router();
const googleAdsLimiter = rateLimit({
  windowMs: 15 * 60_000, max: 90, standardHeaders: true, legacyHeaders: false,
  message: { success: false, error: { code: 'GOOGLE_ADS_RATE_LIMIT', message: 'Too many Google Ads administration requests.' } },
});
// Google's signed OAuth return cannot carry a WMPC bearer token. The callback
// is protected by a short-lived HMAC state and a single-use Google auth code.
router.get('/google-ads/oauth/callback', googleAdsLimiter, googleAdsController.googleAdsOAuthCallback);

// All other admin routes require authentication + role check
router.use(authenticate);

// Admin management (Super Admin only)
router.post(
  '/accounts',
  requireRoles('SUPER_ADMIN'),
  adminController.createAdmin
);
router.get(
  '/accounts',
  requireRoles('ADMIN', 'SUPER_ADMIN'),
  adminController.listAdmins
);

// Platform stats (Admin & Super Admin; CONTROL_ADMIN is the read-only
// operational role and needs the same counts for its overview)
router.get(
  '/stats',
  requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'),
  adminController.getPlatformStats
);

// Financial overview (Session 4 — admin/super-admin dashboard widget)
router.get(
  '/financial-overview',
  requireRoles('ADMIN', 'SUPER_ADMIN'),
  adminController.getFinancialOverview
);

export { router as adminRoutes };

// Session 6 — admin extensions
router.get('/settings', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.getSettings);
router.put('/settings/:key', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.upsertSetting);

// Meta Pixel — admin-only, validated configuration of the four supported
// conversions (Sign Up, Lead, Purchase, Booking). Disabled until configured.
router.get('/meta-pixel', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.getMetaPixelSettings);
router.put('/meta-pixel', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.updateMetaPixelSettings);

// Google Ads — configuration and OAuth credentials are Super Admin only.
// Administrators may read configuration and real API-backed reporting.
router.get('/google-ads', googleAdsLimiter, requireRoles('ADMIN', 'SUPER_ADMIN'), googleAdsController.getGoogleAdsSettings);
router.put('/google-ads', googleAdsLimiter, requireRoles('SUPER_ADMIN'), googleAdsController.updateGoogleAdsSettings);
router.post('/google-ads/oauth/start', googleAdsLimiter, requireRoles('SUPER_ADMIN'), googleAdsController.startGoogleAdsOAuth);
router.delete('/google-ads/oauth', googleAdsLimiter, requireRoles('SUPER_ADMIN'), googleAdsController.disconnectGoogleAds);
router.post('/google-ads/verify', googleAdsLimiter, requireRoles('SUPER_ADMIN'), googleAdsController.verifyGoogleAds);
router.get('/google-ads/report', googleAdsLimiter, requireRoles('ADMIN', 'SUPER_ADMIN'), googleAdsController.googleAdsReport);
router.get('/google-ads/events', googleAdsLimiter, requireRoles('ADMIN', 'SUPER_ADMIN'), googleAdsController.googleAdsEventBreakdown);

// TikTok Pixel — admin-only, validated configuration of the eleven supported
// events plus a read-only diagnostics view. Disabled until configured.
router.get('/tiktok-pixel', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.getTikTokPixelSettings);
router.put('/tiktok-pixel', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.updateTikTokPixelSettings);
router.get('/tiktok-pixel/diagnostics', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.getTikTokPixelDiagnostics);
// Google Analytics 4 — settings, the write-only service-account key for the
// reporting dashboard, "Test connection" and the reports. A dedicated,
// validated endpoint: the generic settings route refuses this key.
router.get('/google-analytics', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.getGoogleAnalyticsSettings);
router.put('/google-analytics', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.updateGoogleAnalyticsSettings);
router.put('/google-analytics/credentials', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.saveGoogleAnalyticsCredentials);
router.delete('/google-analytics/credentials', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.removeGoogleAnalyticsCredentials);
router.post('/google-analytics/test', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.testGoogleAnalyticsConnection);
router.get('/google-analytics/report', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.getGoogleAnalyticsReport);
router.get('/email-templates', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.getEmailTemplates);
router.put('/email-templates/:name', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.upsertEmailTemplate);
router.get('/reports/revenue', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.getRevenueSeries);
router.get('/reports/payouts', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.getPayoutSummary);
router.get('/reports/tax', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.getTaxSummary);
router.get('/audit-log', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.getAuditLog);
router.get('/audit-log/export.csv', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.exportAuditLogCsv);
router.get('/system-health', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.getSystemHealth);

// Session 6 follow-up — queue status + DR/launch-readiness audit
router.get('/operations-overview', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.getOperationsOverview);
router.get('/queue-status', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.getQueueStatus);
router.get('/queues/:queue/dead-letter', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.getDeadLetterJobs);
router.post('/queues/:queue/dead-letter/:jobId/replay', requireRoles('SUPER_ADMIN'), adminController.replayDeadLetterJob);
router.get('/launch-readiness', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.getLaunchReadiness);

// Session 7 — content moderation + financial CSV
router.get('/moderation', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.moderationQueueHandler);
router.put('/moderation/reviews/:reviewId', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.adminModerateReview);
router.put('/moderation/messages/:messageId', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.adminModerateMessage);
router.get('/reports/financial-summary.csv', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.exportFinancialSummaryCsv);

// Session 7 follow-up — permissions, retention, API usage
router.get('/permissions', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.getPermissionMatrix);
router.get('/reports/retention', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.getRetentionCohorts);
router.get('/api-usage', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.getApiUsage);

// Session 8 — sweeps + auto-delete setting
router.get('/auto-delete', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.getAutoDeleteSetting);
router.put('/auto-delete', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.setAutoDeleteSetting);
router.post('/sweep/out-of-stock', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.sweepOutOfStock);
router.post('/sweep/abandoned-carts', requireRoles('ADMIN', 'SUPER_ADMIN'), adminController.sweepAbandonedCarts);
