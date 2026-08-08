import { Router } from 'express';
import * as c from '../controllers/biReporting.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

router.use(authenticate);
router.get('/reports', c.listReports);
router.post('/reports', requireRoles('ADMIN', 'SUPER_ADMIN'), c.createReport);
router.get('/revenue-forecast', c.revenueForecast);
router.post('/marketplace-health', requireRoles('ADMIN', 'SUPER_ADMIN'), c.marketplaceHealth);
router.get('/scheduled', c.scheduledReports);
router.post('/scheduled', requireRoles('ADMIN', 'SUPER_ADMIN'), c.createScheduled);
router.get('/executive-summary', c.executiveSummary);

export { router as biReportingRoutes };
