import { Router } from 'express';
import * as fraudController from '../controllers/fraud.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

router.use(authenticate);

// Admin: fraud alert management
router.get(
  '/',
  requireRoles('ADMIN', 'SUPER_ADMIN'),
  fraudController.listFraudAlerts
);
router.get(
  '/stats',
  requireRoles('ADMIN', 'SUPER_ADMIN'),
  fraudController.getFraudStats
);
router.post(
  '/:id/resolve',
  requireRoles('ADMIN', 'SUPER_ADMIN'),
  fraudController.resolveFraudAlert
);
router.post(
  '/score',
  requireRoles('ADMIN', 'SUPER_ADMIN'),
  fraudController.scoreFraud
);

export { router as fraudRoutes };
