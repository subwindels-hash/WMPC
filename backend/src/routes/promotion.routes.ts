import { Router } from 'express';
import * as c from '../controllers/promotion.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

router.get('/', c.listPromotions);
router.get('/mine', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'VENDOR'), c.listMyPromotions);
router.get('/:id/validate', authenticate, c.validateAndApply);

router.use(authenticate);
router.post('/', requireRoles('ADMIN', 'SUPER_ADMIN', 'VENDOR'), c.createPromotion);
router.post('/:id/apply', c.validateAndApply);

export { router as promotionRoutes };
