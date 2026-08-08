
import { Router } from 'express';
import * as c from '../controllers/supplyChain.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
const router = Router();
router.use(authenticate);
router.post('/forecasts', c.forecast);
router.post('/optimization', c.optimization);
export { router as supplyChainRoutes };
