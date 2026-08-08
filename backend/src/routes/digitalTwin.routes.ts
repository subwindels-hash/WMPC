
import { Router } from 'express';
import * as c from '../controllers/digitalTwin.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
const router = Router();
router.use(authenticate);
router.get('/assets', c.listAssets);
router.post('/assets', c.createAsset);
router.post('/assets/:id/events', c.recordEvent);
router.post('/assets/:id/metrics', c.recordMetric);
router.post('/assets/:id/simulate', c.simulate);
export { router as digitalTwinRoutes };
