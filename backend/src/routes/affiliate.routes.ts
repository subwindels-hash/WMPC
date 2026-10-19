import { Router } from 'express';
import * as affiliateController from '../controllers/affiliate.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requirePermission, requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Public
router.get('/eligible-products', affiliateController.eligibleProducts);
router.get('/programs', affiliateController.listPrograms);
router.get('/programs/:id', affiliateController.getProgram);
router.get('/r/:code', affiliateController.resolveLink);

// Vendor (own program)
router.get('/my-program', authenticate, requirePermission('affiliate', 'manage'), affiliateController.getMyProgram);
router.post('/programs', authenticate, requirePermission('affiliate', 'manage'), affiliateController.createOrUpdateProgram);
router.get('/vendor-settings', authenticate, requirePermission('affiliate', 'manage'), affiliateController.getVendorSettings);
router.put('/vendor-settings', authenticate, requirePermission('affiliate', 'manage'), affiliateController.updateVendorSettings);

// Affiliates (any user)
router.post('/links', authenticate, affiliateController.generateLink);
router.get('/my-links', authenticate, affiliateController.myLinks);
router.get('/my-referrals', authenticate, affiliateController.myReferrals);
router.post('/payouts', authenticate, affiliateController.requestPayout);
router.get('/my-payouts', authenticate, affiliateController.myPayouts);

// Admin
router.get('/admin/referrals', authenticate, requirePermission('admin', 'manage'), affiliateController.adminListReferrals);
router.get('/admin/settings', authenticate, requireRoles('SUPER_ADMIN'), affiliateController.getAffiliateAdminSettings);
router.put('/admin/accounts/:affiliateId/status', authenticate, requireRoles('SUPER_ADMIN'), affiliateController.updateAffiliateAccountStatus);
router.put('/admin/products/:productId/review', authenticate, requireRoles('SUPER_ADMIN'), affiliateController.reviewAffiliateProduct);
router.put('/admin/policy', authenticate, requireRoles('SUPER_ADMIN'), affiliateController.updateAffiliatePolicy);
router.post('/admin/referrals/:id/approve', authenticate, requirePermission('admin', 'manage'), affiliateController.adminApproveReferral);
router.post('/admin/referrals/:id/reject', authenticate, requirePermission('admin', 'manage'), affiliateController.adminRejectReferral);

export { router as affiliateRoutes };
