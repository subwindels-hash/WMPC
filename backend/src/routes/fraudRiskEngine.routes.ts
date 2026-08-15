import { Router } from 'express';
import * as ctrl from '../controllers/fraudRiskEngine.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { rbac } from '../middleware/rbac.middleware.js';

const router = Router();
router.use(authenticate);

// Risk signals
router.get('/risk-signals', ctrl.getRiskSignals);

// Transaction risk evaluation
router.post('/evaluate-transaction', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.evaluateTransaction);

export { router as fraudRiskEngineRoutes };