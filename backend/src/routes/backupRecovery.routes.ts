
import { Router } from 'express';
import * as c from '../controllers/backupRecovery.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';
const router = Router();
router.use(authenticate);
router.get('/records', c.listBackups);
router.post('/records', requireRoles('ADMIN','SUPER_ADMIN'), c.createBackup);
router.post('/records/:id/test-restore', requireRoles('ADMIN','SUPER_ADMIN'), c.testRestore);
router.post('/dr-plans', requireRoles('ADMIN','SUPER_ADMIN'), c.createDrPlan);
router.get('/ha-status', c.listHa);
router.post('/failover', requireRoles('ADMIN','SUPER_ADMIN'), c.failover);
export { router as backupRecoveryRoutes };
