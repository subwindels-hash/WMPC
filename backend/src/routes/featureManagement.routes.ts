
import { Router } from 'express';
import * as c from '../controllers/featureManagement.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
const router = Router();
router.use(authenticate);
router.post('/rollouts', c.createRollout);
router.post('/rollouts/:id/start', c.startRollout);
router.post('/rollouts/:id/complete', c.completeRollout);
router.post('/kill-switches', c.killSwitch);
router.get('/kill-switches', c.listKillSwitches);
router.post('/accessibility-audits', c.createAccessibilityAudit);
router.get('/sustainability/metrics', c.sustainabilityMetrics);
router.post('/sustainability/carbon-footprint', c.carbonFootprint);
export { router as featureManagementRoutes };
