import { Router } from 'express';
import * as ctrl from '../controllers/loyaltyRewards.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { rbac } from '../middleware/rbac.middleware.js';

const router = Router();
router.use(authenticate);

// ---- Customer loyalty ----
router.get('/account', ctrl.getAccount);
router.get('/dashboard', ctrl.getCustomerDashboard);
router.get('/transactions', ctrl.listTransactions);
router.post('/redeem', ctrl.redeemPoints);

// ---- Rewards catalog ----
router.get('/rewards', ctrl.listRewards);
router.post('/rewards', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.createReward);
router.patch('/rewards/:id', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.updateReward);
router.post('/rewards/redeem', ctrl.redeemReward);
router.get('/my-rewards', ctrl.listMyRewards);
router.patch('/my-rewards/:id/use', ctrl.useReward);

// ---- Expiration (admin) ----
router.post('/expiration-rules', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.createExpirationRule);
router.post('/expire', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.runExpiration);

// ---- Analytics ----
router.get('/analytics', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.getAnalytics);
router.get('/vendor-analytics', ctrl.getVendorAnalytics);

export { router as loyaltyRewardsRoutes };