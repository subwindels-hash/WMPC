import { Router } from 'express';
import * as ctrl from '../controllers/recurringCommerce.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { rbac } from '../middleware/rbac.middleware.js';

const router = Router();
router.use(authenticate);

// ---- Customer subscription dashboard ----
router.get('/my-subscription', ctrl.getMySubscriptionDashboard);

// ---- Dunning ----
router.get('/dunning/:subscriptionId', ctrl.getDunningStatus);
router.post('/dunning/run', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.runDunning);

// ---- Payment methods ----
router.get('/expired-methods', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.detectExpiredMethods);

// ---- Refunds ----
router.post('/:id/refund', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.refundSubscription);

// ---- Analytics ----
router.get('/analytics', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.getAnalytics);
router.get('/vendor-analytics', ctrl.getVendorAnalytics);

// ---- Admin ----
router.get('/admin/subscriptions', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.adminListSubscriptions);

export { router as recurringCommerceRoutes };