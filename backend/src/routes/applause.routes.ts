import { Router } from 'express';
import * as c from '../controllers/applause.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';
import { requirePermission, requireRoles } from '../middleware/rbac.middleware.js';
import { applauseLimiter } from '../middleware/rateLimit.middleware.js';

const router = Router();

// ------------------------------------------------------------
// Marketplace Applause — Live Clap-to-Engage
//
// Feature toggles are enforced on BOTH sides of this surface: the routes
// below are the transport, and every service entry point calls
// assertFeatureEnabled(FEATURE_KEYS.STREAMING_APPLAUSE), so turning the
// capability off in the platform feature registry rejects writes even for a
// client that has cached the old UI.
// ------------------------------------------------------------

// Vendor console must be matched before the polymorphic /:targetType/:targetId.
router.get('/vendor/stats', authenticate, requirePermission('products', 'read'), c.vendorApplauseStats);

// Admin console — suspicious engagement review.
router.get(
  '/admin/suspicious',
  authenticate,
  requireRoles('SUPER_ADMIN', 'ADMIN', 'CONTROL_ADMIN'),
  c.listSuspiciousApplause,
);

// Public: the authoritative total + limits a viewer needs before the first
// tap. Optional auth so a signed-in viewer also gets their own clap total.
router.get('/:targetType/:targetId', optionalAuthenticate, c.getApplauseState);

// Applaud. Transport-level limiter first (requests/min), then the service's
// persisted per-(content, user) clap budget.
router.post('/:targetType/:targetId', authenticate, applauseLimiter, c.applyApplause);

// Vendor (own content) or platform moderator: enable/disable applause.
router.put(
  '/:targetType/:targetId/enabled',
  authenticate,
  requirePermission('products', 'update'),
  c.setApplauseEnabled,
);

export { router as applauseRoutes };
