
import { Router } from 'express';
import * as c from '../controllers/dataPlatform.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
const router = Router();
router.use(authenticate);
router.post('/lakes', c.createLake);
router.post('/etl-jobs', c.createEtl);
export { router as dataPlatformRoutes };
