import { Router } from 'express';
import * as slaController from '../controllers/vendorSla.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();
router.use(authenticate, requireRoles('VENDOR', 'ADMIN', 'SUPER_ADMIN'));

router.get('/me', slaController.getMySlaScore);
router.put('/me/config', slaController.updateMySlaConfig);
router.get('/vendors/:vendorId', slaController.getVendorSlaScore);

export { router as vendorSlaRoutes };
