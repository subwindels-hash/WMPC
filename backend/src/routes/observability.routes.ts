
import { Router } from 'express';
import * as c from '../controllers/observability.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
const router = Router();
router.use(authenticate);
router.post('/logs', c.createLog);
router.post('/metrics', c.createMetric);
router.post('/health', c.health);
router.get('/anomalies', c.anomalies);
export { router as observabilityRoutes };
