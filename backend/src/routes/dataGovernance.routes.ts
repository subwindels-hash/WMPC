
import { Router } from 'express';
import * as c from '../controllers/dataGovernance.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
const router = Router();
router.use(authenticate);
router.get('/catalog', c.listCatalog);
router.post('/catalog', requireRoles('ADMIN','SUPER_ADMIN'), c.createCatalog);
router.get('/quality-reports', c.qualityReports);
router.get('/compliance-reports', c.complianceReports);
export { router as dataGovernanceRoutes };
