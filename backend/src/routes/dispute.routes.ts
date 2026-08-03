import { Router } from 'express';
import * as disputeController from '../controllers/dispute.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();
router.use(authenticate);

router.get('/', disputeController.listDisputes);
router.post('/', disputeController.openDispute);
router.put('/:id/resolve', requireRoles('ADMIN', 'SUPER_ADMIN'), disputeController.resolveDispute);

export { router as disputeRoutes };
