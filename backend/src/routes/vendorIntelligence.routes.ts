import { Router } from 'express';
import * as ctrl from '../controllers/vendorIntelligence.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { rbac } from '../middleware/rbac.middleware.js';

const router = Router();
router.use(authenticate);

// Vendor intelligence (vendor's OWN data)
router.get('/customers', ctrl.getCustomerInsights);
router.get('/inventory', ctrl.getInventoryInsights);
router.get('/promotions', ctrl.getPromotionPerformance);
router.get('/refunds-reviews', ctrl.getRefundReviewInsights);
router.get('/ai-recommendations', ctrl.getAiRecommendations);
router.get('/summary', ctrl.getIntelligenceSummary);

// Admin: view any vendor's intelligence
router.get('/admin/vendors/:vendorId', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.adminGetVendorIntelligence);

export { router as vendorIntelligenceRoutes };