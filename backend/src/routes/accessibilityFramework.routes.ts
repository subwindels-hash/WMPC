import { Router } from 'express';
import * as c from '../controllers/accessibilityFramework.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
const router = Router();
router.use(authenticate);
router.post('/audits', c.createAudit);
router.get('/audits', c.listAudits);
export { router as accessibilityFrameworkRoutes };
