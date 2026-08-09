import { Router } from 'express';
import * as escrowController from '../controllers/escrow.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

router.use(authenticate);

// Admin: view escrow ledger
router.get(
  '/',
  requireRoles('ADMIN', 'SUPER_ADMIN'),
  escrowController.listEscrow
);
router.get(
  '/stats',
  requireRoles('ADMIN', 'SUPER_ADMIN'),
  escrowController.getEscrowStats
);

// Admin: release, refund, freeze escrow
router.post(
  '/:id/release',
  requireRoles('ADMIN', 'SUPER_ADMIN'),
  escrowController.releaseEscrow
);
router.post(
  '/:id/refund',
  requireRoles('ADMIN', 'SUPER_ADMIN'),
  escrowController.refundEscrow
);
router.post(
  '/:id/freeze',
  requireRoles('SUPER_ADMIN'),
  escrowController.freezeEscrow
);
router.post(
  '/:id/unfreeze',
  requireRoles('SUPER_ADMIN'),
  escrowController.unfreezeEscrow
);

export { router as escrowRoutes };
