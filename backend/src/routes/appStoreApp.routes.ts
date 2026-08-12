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

const router = Router();

// Public routes (read-only)
router.get('/', listAppStoreApps);
router.get('/:id', getAppStoreApp);
router.get('/slug/:slug', getAppStoreAppBySlug);

// Protected routes (require authentication)
router.use(authenticate);
router.post('/', createAppStoreApp);
router.post('/:id/increment-installs', incrementInstallCount);
router.patch('/:id', updateAppStoreApp);
router.delete('/:id', deleteAppStoreApp);

export const appStoreAppRoutes = router;

export default router;
