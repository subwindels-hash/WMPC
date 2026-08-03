import { Router } from 'express';
import * as affiliateController from '../controllers/affiliate.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requirePermission } from '../middleware/rbac.middleware.js';

const router = Router();

// Public
router.get('/programs', affiliateController.listPrograms);
router.get('/programs/:id', affiliateController.getProgram);
router.get('/r/:code', affiliateController.resolveLink);

// Vendor (own program)
router.get('/my-program', authenticate, requirePermission('affiliate', 'manage'), affiliateController.getMyProgram);
router.post('/programs', authenticate, requirePermission('affiliate', 'manage'), affiliateController.createOrUpdateProgram);

// Affiliates (any user)
router.post('/links', authenticate, affiliateController.generateLink);
router.get('/my-links', authenticate, affiliateController.myLinks);
router.get('/my-referrals', authenticate, affiliateController.myReferrals);
router.post('/payouts', authenticate, affiliateController.requestPayout);
router.get('/my-payouts', authenticate, affiliateController.myPayouts);

// Admin
router.get('/admin/referrals', authenticate, requirePermission('admin', 'manage'), affiliateController.adminListReferrals);
router.post('/admin/referrals/:id/approve', authenticate, requirePermission('admin', 'manage'), affiliateController.adminApproveReferral);
router.post('/admin/referrals/:id/reject', authenticate, requirePermission('admin', 'manage'), affiliateController.adminRejectReferral);

export { router as affiliateRoutes };
