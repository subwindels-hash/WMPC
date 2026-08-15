import { Router } from 'express';
import * as ctrl from '../controllers/developerPortal.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { rbac } from '../middleware/rbac.middleware.js';

const router = Router();
router.use(authenticate);

// Developer registration
router.post('/register', ctrl.register);

// Application management
router.get('/apps', ctrl.listApps);
router.post('/apps', ctrl.createApp);
router.post('/apps/:id/rotate', ctrl.rotateKeys);

// Key health
router.get('/keys/:id/health', ctrl.checkHealth);

// Admin
router.get('/admin/apps', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.adminListApps);
router.patch('/admin/apps/:id/approve', rbac(['ADMIN', 'SUPER_ADMIN']), ctrl.adminApproveApp);

export { router as developerPortalRoutes };