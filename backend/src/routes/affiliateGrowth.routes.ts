import { Router } from 'express';
import * as ctrl from '../controllers/affiliateGrowth.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';
import { rbac } from '../middleware/rbac.middleware.js';

const router = Router();

// Public marketplace program listing
router.get('/programs', optionalAuthenticate, ctrl.listMarketplacePrograms);

// Authenticated
router.use(authenticate);

// Registration & profile
router.post('/register', ctrl.registerAffiliate);
router.get('/me', ctrl.getMyProfile);
router.get('/dashboard', ctrl.getMyDashboard);

// Referral lifecycle
router.get('/referrals/:id/lifecycle', ctrl.getReferralLifecycle);

// Marketplace programs (admin)
router.post('/programs', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.createMarketplaceProgram);

// Commission rules (admin)
router.post('/commission-rules', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.createCommissionRule);
router.get('/commission-rules', ctrl.listCommissionRules);

// Admin management
router.get('/admin/affiliates', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.adminListAffiliates);
router.patch('/admin/affiliates/:id/approve', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.adminApproveAffiliate);
router.patch('/admin/affiliates/:id/reject', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.adminRejectAffiliate);
router.post('/admin/process-approvals', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.processCommissionApprovals);

// Fraud detection
router.post('/fraud/check', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.runFraudCheck);

export { router as affiliateGrowthRoutes };