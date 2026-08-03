import { Router } from 'express';
import * as refundController from '../controllers/refund.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();
router.use(authenticate);
router.get('/', refundController.listRefunds);
router.post('/', refundController.requestRefund);
router.put('/:id/approve', requireRoles('ADMIN', 'SUPER_ADMIN'), refundController.approveRefund);
router.put('/:id/reject', requireRoles('ADMIN', 'SUPER_ADMIN'), refundController.rejectRefund);

export { router as refundRoutes };
