import { Router } from 'express';
import * as c from '../controllers/vendorSuccess.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';

const router = Router();

router.use(authenticate);
router.get('/performance', c.performance);
router.get('/health-score', c.healthScore);
router.post('/performance', c.record);
router.get('/benchmark', c.benchmark);
router.get('/coach', c.coach);

export { router as vendorSuccessRoutes };
