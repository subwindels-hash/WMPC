import { Router } from 'express';
import * as couponController from '../controllers/coupon.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

router.use(authenticate);

// Vendor + Admin: manage coupons
router.get('/', requireRoles('VENDOR', 'ADMIN', 'SUPER_ADMIN'), couponController.listCoupons);
router.post('/', requireRoles('VENDOR', 'ADMIN', 'SUPER_ADMIN'), couponController.createCoupon);

// Customer: validate a coupon against a cart subtotal (before checkout)
router.post('/validate', couponController.validateCoupon);

export { router as couponRoutes };
