import { Router } from 'express';
import {
  createAppStoreApp,
  listAppStoreApps,
  getAppStoreApp,
  getAppStoreAppBySlug,
  incrementInstallCount,
  updateAppStoreApp,
  deleteAppStoreApp,
} from '../controllers/appStoreApp.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRoles } from '../middleware/rbac.middleware.js';

const router = Router();

// Internal operations surface: administrators only (F-03). Reads were
// previously anonymous and mutations open to any authenticated user.
router.use(authenticate, requireRoles('ADMIN', 'SUPER_ADMIN', 'CONTROL_ADMIN'));

router.get('/', listAppStoreApps);
router.get('/:id', getAppStoreApp);
router.get('/slug/:slug', getAppStoreAppBySlug);

router.post('/', createAppStoreApp);
router.post('/:id/increment-installs', incrementInstallCount);
router.patch('/:id', updateAppStoreApp);
router.delete('/:id', deleteAppStoreApp);

export const appStoreAppRoutes = router;

export default router;
