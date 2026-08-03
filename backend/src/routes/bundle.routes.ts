import { Router } from 'express';
import * as bundleController from '../controllers/bundle.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();
router.get('/', bundleController.listBundles);
router.post('/', authenticate, requireRoles('VENDOR', 'SUPER_ADMIN'), bundleController.createBundle);

export { router as bundleRoutes };
