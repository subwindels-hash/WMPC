import { Router } from 'express';
import * as ctrl from '../controllers/omnichannelExtended.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { rbac } from '../middleware/rbac.middleware.js';

const router = Router();

// Public channel listing
router.get('/channels', ctrl.listChannels);
router.get('/health', ctrl.getChannelHealth);

// Authenticated
router.use(authenticate);

// Cross-channel cart
router.post('/cart/cross-channel', ctrl.createCrossChannelSession);
router.post('/cart/resume', ctrl.resumeCrossChannelCart);

// Channel config (admin)
router.get('/config/:channel', ctrl.getChannelConfig);
router.patch('/config/:channel', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.updateChannelConfig);

// Order lookup across channels
router.get('/orders/:orderRef', ctrl.lookupOrder);

// Unified customer profile
router.get('/profile', ctrl.getUnifiedProfile);

// Analytics (admin)
router.get('/analytics', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.getChannelAnalytics);

export { router as omnichannelExtendedRoutes };