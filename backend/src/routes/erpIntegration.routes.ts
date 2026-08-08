
import { Router } from 'express';
import * as c from '../controllers/erpIntegration.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
const router = Router();
router.use(authenticate);
router.get('/integrations', c.listIntegrations);
router.post('/integrations', requireRoles('ADMIN','SUPER_ADMIN'), c.createIntegration);
router.get('/integrations/:id/sync-logs', c.listSyncLogs);
router.post('/integrations/:id/mapping-rules', c.createMapping);
router.get('/integrations/:id/conflicts', c.listConflicts);
router.post('/conflicts/:conflictId/resolve', c.resolveConflict);
export { router as erpIntegrationRoutes };
