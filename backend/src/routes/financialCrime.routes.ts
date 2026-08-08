
import { Router } from 'express';
import * as c from '../controllers/financialCrime.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
const router = Router();
router.use(authenticate);
router.get('/checks', c.listChecks);
router.post('/checks', c.createCheck);
router.post('/aml-monitoring', c.monitor);
export { router as financialCrimeRoutes };
