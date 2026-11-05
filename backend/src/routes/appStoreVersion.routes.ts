import { Router } from 'express';
import {
  createAppStoreVersion,
  listAppStoreVersions,
  getAppStoreVersion,
  getAppStoreVersionByKey,
  getLatestVersion,
  updateAppStoreVersion,
  deleteAppStoreVersion,
} from '../controllers/appStoreVersion.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Internal operations surface: administrators only (F-03). Reads were
// previously anonymous and mutations open to any authenticated user.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.get('/', listAppStoreVersions);
router.get('/:id', getAppStoreVersion);
router.get('/app/:appId/version/:version', getAppStoreVersionByKey);
router.get('/app/:appId/latest', getLatestVersion);

router.post('/', createAppStoreVersion);
router.patch('/:id', updateAppStoreVersion);
router.delete('/:id', deleteAppStoreVersion);

export const appStoreVersionRoutes = router;

export default router;
