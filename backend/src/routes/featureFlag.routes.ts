import { Router } from 'express';
import * as featureFlagController from '../controllers/featureFlag.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Public resolve (no auth) — clients read which flags are on for them
router.get('/', featureFlagController.resolveFlags);

// Admin CRUD
router.get('/admin', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), featureFlagController.listFlags);
router.post('/admin', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), featureFlagController.upsertFlag);
router.delete('/admin/:key', authenticate, requireRoles('ADMIN', 'SUPER_ADMIN'), featureFlagController.deleteFlag);

export { router as featureFlagRoutes };
