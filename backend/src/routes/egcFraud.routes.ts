import { Router } from 'express';
import * as ctrl from '../controllers/egcFraud.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { rbac } from '../middleware/rbac.middleware.js';

const router = Router();

// Customer-facing: balance and redemption status (authenticated)
router.get('/balance/:orderRef', authenticate, ctrl.checkBalance);
router.get('/redemption-status/:orderRef', authenticate, ctrl.getRedemptionStatus);

// Admin: fraud check, reconciliation, monitoring
router.post('/fraud-check', authenticate, rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.runFraudCheck);
router.get('/reconciliation', authenticate, rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.listReconciliation);
router.get('/reconciliation/:orderRef', authenticate, rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.reconcileOrder);
router.get('/fraud-monitoring', authenticate, rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.getFraudMonitoringSummary);

export { router as egcFraudRoutes };