import { Router } from 'express';
import * as ctrl from '../controllers/dynamicPricing.controller.js';
import { authenticate, optionalAuthenticate } from '../middleware/auth.middleware.js';
import { rbac } from '../middleware/rbac.middleware.js';

const router = Router();

// ---- Public promotion listing ----
router.get('/promotions/active', optionalAuthenticate, ctrl.listActivePromotions);
router.get('/promotions/applicable', optionalAuthenticate, ctrl.getApplicablePromotions);

// ---- Authenticated endpoints ----
router.use(authenticate);

// Promotion CRUD (admin)
router.get('/promotions', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.getAllPromotions);
router.post('/promotions', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.createPromotion);
router.get('/promotions/:id/analytics', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.getPromotionAnalytics);
router.patch('/promotions/:id/toggle', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.togglePromotion);

// Stacking rules (admin)
router.post('/promotions/validate-stack', ctrl.validateStacking);
router.post('/stacking-rules', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.createStackingRule);

// Cart discount calculation
router.post('/cart/discounts', ctrl.calculateCartDiscounts);

// Vendor promotions
router.get('/vendor/promotions', ctrl.listVendorPromotions);
router.post('/vendor/promotions', ctrl.createVendorPromotion);

export { router as dynamicPricingRoutes };