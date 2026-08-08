
import { Router } from 'express';
import * as c from '../controllers/learningPlatform.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
const router = Router();
router.use(authenticate);
router.post('/paths', c.createPath);
router.post('/assessments', c.createAssessment);
export { router as learningPlatformRoutes };
