import { Router } from 'express';
import * as c from '../controllers/securityComm.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();
router.use(authenticate);
router.post('/reports', c.report);
router.post('/scan', c.scanContent);
router.get('/reports', requireRoles('ADMIN', 'SUPER_ADMIN'), c.listReports);
router.put('/reports/:id/resolve', requireRoles('ADMIN', 'SUPER_ADMIN'), c.resolveReport);
router.post('/actions', requireRoles('ADMIN', 'SUPER_ADMIN'), c.moderatorAction);
router.post('/investigations', requireRoles('SUPER_ADMIN'), c.createInvestigation);
export { router as securityCommRoutes };
