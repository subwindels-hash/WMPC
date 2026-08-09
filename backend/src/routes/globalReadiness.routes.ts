import { Router } from 'express';
import * as c from '../controllers/globalReadiness.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
const router = Router();
router.use(authenticate);
router.post('/scores', requireRoles('ADMIN', 'SUPER_ADMIN'), c.upsertScore);
router.get('/scores', c.listScores);
export { router as globalReadinessRoutes };
