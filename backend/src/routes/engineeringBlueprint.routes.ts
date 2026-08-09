import { Router } from 'express';
import * as c from '../controllers/engineeringBlueprint.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
const router = Router();
router.use(authenticate);
router.post('/standards', requireRoles('ADMIN', 'SUPER_ADMIN'), c.createStandard);
router.get('/standards', c.listStandards);
export { router as engineeringBlueprintRoutes };
