import { Router } from 'express';
import * as ctrl from '../controllers/commerceDataIntelligence.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { rbac } from '../middleware/rbac.middleware.js';

const router = Router();
router.use(authenticate);

// Executive dashboard (platform-wide analytics)
router.get('/executive', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.getExecutiveDashboard);

// Vendor dashboard (vendor-specific analytics)
router.get('/vendor', ctrl.getVendorDashboard);

export { router as commerceDataIntelligenceRoutes };